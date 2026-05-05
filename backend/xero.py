"""
xero.py — Xero OAuth 2.0 flow + API helpers

Responsibilities:
  1. Build the authorization URL that sends the user to Xero's login page
  2. Exchange the authorization code Xero returns for access + refresh tokens
  3. Persist tokens in a local SQLite database
  4. Automatically refresh the access token before it expires
  5. Provide typed helper functions to fetch Xero data (invoices, connections)

Token lifecycle (Xero-specific):
  - Access token:  valid for 30 minutes
  - Refresh token: valid for 60 days (single-use; a new one is issued on each refresh)
  - We store both and refresh proactively whenever the access token is < 5 min from expiry
"""

import json
import secrets
import sqlite3
import time
import urllib.parse
from typing import Optional

import httpx

from config import settings

# ─────────────────────────────────────────────────────────────────────────────
# In-memory store for OAuth *state* parameter (CSRF protection).
# Key = state string, value = unix timestamp when it was created.
# We reject any callback whose state we don't recognise.
# ─────────────────────────────────────────────────────────────────────────────
_pending_states: dict[str, float] = {}
_STATE_TTL_SECONDS = 600  # 10 minutes — enough for any human login flow


# ══════════════════════════════════════════════════════════════════════════════
# Database helpers
# ══════════════════════════════════════════════════════════════════════════════

def _get_db() -> sqlite3.Connection:
    """Open (and if necessary create) the SQLite database."""
    conn = sqlite3.connect(settings.DB_PATH)
    conn.row_factory = sqlite3.Row       # rows behave like dicts
    return conn


def init_db() -> None:
    """
    Create the tokens table if it doesn't exist yet.
    Called once at application startup from main.py.
    """
    with _get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS xero_tokens (
                id              INTEGER PRIMARY KEY CHECK (id = 1),  -- only one row ever
                access_token    TEXT    NOT NULL,
                refresh_token   TEXT    NOT NULL,
                expires_at      REAL    NOT NULL,   -- unix timestamp
                tenant_id       TEXT,               -- Xero organisation (tenant) ID
                tenant_name     TEXT                -- human-readable org name
            )
        """)
        conn.commit()


def _save_tokens(
    access_token: str,
    refresh_token: str,
    expires_in: int,          # seconds until the access token expires (from Xero)
    tenant_id: str = "",
    tenant_name: str = "",
) -> None:
    """Upsert tokens into the database.  There is always at most one row."""
    expires_at = time.time() + expires_in
    with _get_db() as conn:
        conn.execute("""
            INSERT INTO xero_tokens (id, access_token, refresh_token, expires_at, tenant_id, tenant_name)
            VALUES (1, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                access_token  = excluded.access_token,
                refresh_token = excluded.refresh_token,
                expires_at    = excluded.expires_at,
                tenant_id     = excluded.tenant_id,
                tenant_name   = excluded.tenant_name
        """, (access_token, refresh_token, expires_at, tenant_id, tenant_name))
        conn.commit()


def _load_tokens() -> Optional[sqlite3.Row]:
    """Return the stored token row, or None if the user hasn't connected yet."""
    with _get_db() as conn:
        return conn.execute("SELECT * FROM xero_tokens WHERE id = 1").fetchone()


def _clear_tokens() -> None:
    """Delete stored tokens (disconnect)."""
    with _get_db() as conn:
        conn.execute("DELETE FROM xero_tokens WHERE id = 1")
        conn.commit()


# ══════════════════════════════════════════════════════════════════════════════
# OAuth 2.0 — Authorization URL
# ══════════════════════════════════════════════════════════════════════════════

def build_authorization_url() -> str:
    """
    Generate a Xero authorization URL.

    We create a random *state* value and remember it so we can verify
    it when Xero calls our callback — this prevents CSRF attacks.

    Returns the full URL the browser should be redirected to.
    """
    state = secrets.token_urlsafe(32)
    _pending_states[state] = time.time()

    # Clean up states older than TTL to avoid unbounded growth
    cutoff = time.time() - _STATE_TTL_SECONDS
    expired = [k for k, v in _pending_states.items() if v < cutoff]
    for k in expired:
        del _pending_states[k]

    params = {
        "response_type": "code",
        "client_id":     settings.XERO_CLIENT_ID,
        "redirect_uri":  settings.XERO_REDIRECT_URI,
        "scope":         settings.XERO_SCOPES,
        "state":         state,
    }
    return f"{settings.XERO_AUTHORIZE_URL}?{urllib.parse.urlencode(params)}"


# ══════════════════════════════════════════════════════════════════════════════
# OAuth 2.0 — Token Exchange (callback handler)
# ══════════════════════════════════════════════════════════════════════════════

async def handle_callback(code: str, state: str) -> None:
    """
    Called when Xero redirects back to /auth/xero/callback.

    Steps:
      1. Verify the state parameter matches what we sent (CSRF check)
      2. POST the code to Xero's token endpoint
      3. Fetch the tenant (organisation) ID from /connections
      4. Persist everything to the database
    """
    # ── 1. CSRF check ────────────────────────────────────────────────────────
    if state not in _pending_states:
        raise ValueError("Invalid or expired state parameter — possible CSRF attempt.")
    del _pending_states[state]   # one-time use

    # ── 2. Exchange code for tokens ──────────────────────────────────────────
    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            settings.XERO_TOKEN_URL,
            data={
                "grant_type":   "authorization_code",
                "code":         code,
                "redirect_uri": settings.XERO_REDIRECT_URI,
            },
            auth=(settings.XERO_CLIENT_ID, settings.XERO_CLIENT_SECRET),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=15.0,
        )

    if token_response.status_code != 200:
        raise RuntimeError(
            f"Xero token exchange failed ({token_response.status_code}): "
            f"{token_response.text}"
        )

    token_data = token_response.json()
    access_token  = token_data["access_token"]
    refresh_token = token_data["refresh_token"]
    expires_in    = token_data.get("expires_in", 1800)   # default 30 min

    # ── 3. Discover which Xero tenant (organisation) we connected to ─────────
    tenant_id, tenant_name = await _fetch_tenant(access_token)

    # ── 4. Persist ───────────────────────────────────────────────────────────
    _save_tokens(access_token, refresh_token, expires_in, tenant_id, tenant_name)


async def _fetch_tenant(access_token: str) -> tuple[str, str]:
    """
    Call GET /connections to get the list of authorised organisations.
    We use the first one (Demo Company for new Xero developer accounts).
    Returns (tenant_id, tenant_name).
    """
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            settings.XERO_CONNECTIONS_URL,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type":  "application/json",
            },
            timeout=10.0,
        )

    if resp.status_code != 200:
        return "", "Unknown Organisation"

    connections = resp.json()
    if not connections:
        return "", "No Organisation"

    first = connections[0]
    return first.get("tenantId", ""), first.get("tenantName", "Xero Organisation")


# ══════════════════════════════════════════════════════════════════════════════
# Token Refresh
# ══════════════════════════════════════════════════════════════════════════════

async def _get_valid_access_token() -> str:
    """
    Return a valid access token, refreshing it proactively if it will
    expire within the next 5 minutes.

    Raises RuntimeError if the user has never connected (no tokens stored).
    """
    row = _load_tokens()
    if not row:
        raise RuntimeError("Not connected to Xero. Please authenticate first.")

    # Five-minute buffer so we never make an API call with an expiring token
    needs_refresh = time.time() >= (row["expires_at"] - 300)
    if not needs_refresh:
        return row["access_token"]

    # ── Refresh ──────────────────────────────────────────────────────────────
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            settings.XERO_TOKEN_URL,
            data={
                "grant_type":    "refresh_token",
                "refresh_token": row["refresh_token"],
            },
            auth=(settings.XERO_CLIENT_ID, settings.XERO_CLIENT_SECRET),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=15.0,
        )

    if resp.status_code != 200:
        # Refresh token has expired or been revoked — force re-auth
        _clear_tokens()
        raise RuntimeError(
            "Xero session expired. Please reconnect via the Connect button."
        )

    data = resp.json()
    _save_tokens(
        access_token  = data["access_token"],
        refresh_token = data["refresh_token"],
        expires_in    = data.get("expires_in", 1800),
        tenant_id     = row["tenant_id"]   or "",
        tenant_name   = row["tenant_name"] or "",
    )
    return data["access_token"]


# ══════════════════════════════════════════════════════════════════════════════
# Xero API — public helpers used by main.py route handlers
# ══════════════════════════════════════════════════════════════════════════════

async def get_connection_status() -> dict:
    """
    Returns a small status dict that the frontend uses to decide whether
    to show the Connect button or the dashboard.
    """
    row = _load_tokens()
    if not row:
        return {"connected": False}
    return {
        "connected":   True,
        "tenant_name": row["tenant_name"],
        "tenant_id":   row["tenant_id"],
        "expires_at":  row["expires_at"],
    }


async def get_invoices() -> list[dict]:
    """
    Fetch all invoices from the connected Xero organisation.

    Xero returns invoices in two types:
      ACCPAY — Accounts Payable (bills from suppliers)
      ACCREC — Accounts Receivable (invoices to customers)

    We fetch ACCREC (sales invoices) sorted by date descending.
    Adjust the query params below if you need payable bills instead.
    """
    token     = await _get_valid_access_token()
    row       = _load_tokens()
    tenant_id = row["tenant_id"] if row else ""

    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{settings.XERO_API_BASE}/Invoices",
            params={
                "Type":    "ACCREC",       # Accounts Receivable
                "order":   "Date DESC",
                "page":    1,              # 100 per page (Xero default)
            },
            headers={
                "Authorization": f"Bearer {token}",
                "Xero-Tenant-Id": tenant_id,
                "Accept":         "application/json",
            },
            timeout=20.0,
        )

    if resp.status_code == 401:
        _clear_tokens()
        raise RuntimeError("Xero session expired. Please reconnect.")

    if resp.status_code != 200:
        raise RuntimeError(
            f"Xero API error ({resp.status_code}): {resp.text}"
        )

    raw_invoices = resp.json().get("Invoices", [])

    # ── Normalise into clean dicts for the frontend ──────────────────────────
    results = []
    for inv in raw_invoices:
        contact = inv.get("Contact", {})
        results.append({
            "invoice_id":     inv.get("InvoiceID", ""),
            "invoice_number": inv.get("InvoiceNumber", "—"),
            "contact_name":   contact.get("Name", "Unknown"),
            "date":           _parse_xero_date(inv.get("Date", "")),
            "due_date":       _parse_xero_date(inv.get("DueDate", "")),
            "status":         inv.get("Status", "UNKNOWN"),
            "amount_due":     inv.get("AmountDue", 0.0),
            "amount_paid":    inv.get("AmountPaid", 0.0),
            "total":          inv.get("Total", 0.0),
            "currency":       inv.get("CurrencyCode", ""),
            "reference":      inv.get("Reference", ""),
        })

    return results


async def get_organisation() -> dict:
    """
    Fetch organisation details (name, country, currency, etc.)
    Useful for the dashboard header.
    """
    token     = await _get_valid_access_token()
    row       = _load_tokens()
    tenant_id = row["tenant_id"] if row else ""

    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{settings.XERO_API_BASE}/Organisation",
            headers={
                "Authorization":  f"Bearer {token}",
                "Xero-Tenant-Id": tenant_id,
                "Accept":         "application/json",
            },
            timeout=10.0,
        )

    if resp.status_code != 200:
        return {}

    orgs = resp.json().get("Organisations", [])
    if not orgs:
        return {}

    org = orgs[0]
    return {
        "name":          org.get("Name", ""),
        "legal_name":    org.get("LegalName", ""),
        "country":       org.get("CountryCode", ""),
        "currency":      org.get("BaseCurrency", ""),
        "financial_year_end": org.get("FinancialYearEndDay"),
    }


def disconnect() -> None:
    """Remove all stored tokens (user has disconnected from Xero)."""
    _clear_tokens()


# ── Internal utility ──────────────────────────────────────────────────────────

def _parse_xero_date(xero_date_str: str) -> str:
    """
    Xero returns dates as '/Date(1711929600000+0000)/' — a Unix timestamp
    in milliseconds embedded in a JSON string.  We convert it to YYYY-MM-DD.

    If the format is not recognised we return the raw string unchanged.
    """
    if not xero_date_str:
        return ""
    try:
        # Extract the numeric part between /Date( and the first + or )
        start = xero_date_str.index("(") + 1
        end   = xero_date_str.index(")", start)
        ms_str = xero_date_str[start:end]
        # Strip timezone offset if present e.g. 1711929600000+0000
        ms = int(ms_str.split("+")[0].split("-")[0])
        from datetime import datetime, timezone
        dt = datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
        return dt.strftime("%Y-%m-%d")
    except (ValueError, IndexError):
        return xero_date_str   # return as-is if parsing fails
