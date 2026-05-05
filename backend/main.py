"""
main.py — FastAPI application entry point

Routes:
  GET  /                           → health check
  GET  /auth/xero/url              → returns the Xero login URL for the frontend
  GET  /auth/xero/callback         → Xero redirects here after user logs in
  GET  /auth/xero/status           → is the user currently connected?
  POST /auth/xero/disconnect       → log out / clear tokens

  GET  /xero/invoices              → list of invoices from connected org
  GET  /xero/organisation          → org name, currency, country

Run with:
  uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

import xero
from config import settings

# ══════════════════════════════════════════════════════════════════════════════
# Application setup
# ══════════════════════════════════════════════════════════════════════════════

app = FastAPI(
    title="Bank-to-Books API",
    description="Xero OAuth integration + reconciliation backend",
    version="1.0.0",
)

# ── CORS — allow the React dev server to call us ──────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],   # e.g. http://localhost:5173
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Startup: create the database table if it doesn't exist ───────────────────
@app.on_event("startup")
async def startup_event() -> None:
    xero.init_db()
    print("✔  Database initialised")
    print(f"✔  CORS enabled for: {settings.FRONTEND_ORIGIN}")
    print(f"✔  Xero redirect URI: {settings.XERO_REDIRECT_URI}")


# ══════════════════════════════════════════════════════════════════════════════
# Health check
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/", tags=["Health"])
async def root():
    """Simple health check so you can confirm the server is running."""
    return {"status": "ok", "message": "Bank-to-Books API is running"}


# ══════════════════════════════════════════════════════════════════════════════
# Auth routes
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/auth/xero/url", tags=["Auth"])
async def get_xero_auth_url():
    """
    The frontend calls this when the user clicks 'Connect to Xero'.
    Returns the full Xero authorization URL so the frontend can redirect there.

    Example response:
        { "url": "https://login.xero.com/identity/connect/authorize?..." }
    """
    try:
        url = xero.build_authorization_url()
        return {"url": url}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not build auth URL: {exc}")


@app.get("/auth/xero/callback", tags=["Auth"])
async def xero_callback(
    code:  str = Query(..., description="Authorization code from Xero"),
    state: str = Query(..., description="CSRF state token"),
):
    """
    Xero calls this URL after the user logs in and grants permission.
    We exchange the code for tokens, store them, then redirect the
    browser straight to the React dashboard page.

    This is a browser redirect (302), not an API JSON response, because
    Xero follows the standard OAuth redirect flow.
    """
    try:
        await xero.handle_callback(code=code, state=state)
    except ValueError as exc:
        # State mismatch — likely a CSRF attempt or stale link
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        # Token exchange or network failure
        raise HTTPException(status_code=502, detail=str(exc))

    # Redirect the browser to the React dashboard
    return RedirectResponse(url=settings.FRONTEND_DASHBOARD_URL, status_code=302)


@app.get("/auth/xero/status", tags=["Auth"])
async def xero_status():
    """
    The frontend calls this on load to decide whether to show the
    'Connect to Xero' button or the dashboard.

    Example response (connected):
        {
          "connected": true,
          "tenant_name": "Demo Company (Global)",
          "tenant_id": "abc-123",
          "expires_at": 1711929600.0
        }

    Example response (not connected):
        { "connected": false }
    """
    try:
        status = await xero.get_connection_status()
        return status
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/auth/xero/disconnect", tags=["Auth"])
async def xero_disconnect():
    """
    Remove the stored Xero tokens.
    The frontend should redirect to Home after calling this.
    """
    try:
        xero.disconnect()
        return {"message": "Disconnected from Xero successfully."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ══════════════════════════════════════════════════════════════════════════════
# Xero data routes
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/xero/invoices", tags=["Xero"])
async def list_invoices():
    """
    Fetch and return all ACCREC (accounts receivable) invoices from the
    connected Xero organisation, sorted newest first.

    The access token is automatically refreshed if it is close to expiry.

    Example response:
        {
          "count": 12,
          "invoices": [
            {
              "invoice_id": "...",
              "invoice_number": "INV-0023",
              "contact_name": "ACME Corp",
              "date": "2025-03-15",
              "due_date": "2025-04-15",
              "status": "AUTHORISED",
              "amount_due": 1500.00,
              "amount_paid": 0.00,
              "total": 1500.00,
              "currency": "GBP",
              "reference": "PO-4422"
            },
            ...
          ]
        }
    """
    try:
        invoices = await xero.get_invoices()
        return {"count": len(invoices), "invoices": invoices}
    except RuntimeError as exc:
        # Token expired, not connected, etc.
        raise HTTPException(status_code=401, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Xero API error: {exc}")


@app.get("/xero/organisation", tags=["Xero"])
async def get_organisation():
    """
    Return basic details about the connected Xero organisation.
    Used to display the org name and currency in the dashboard header.

    Example response:
        {
          "name": "Demo Company (Global)",
          "legal_name": "Demo Company Ltd",
          "country": "GB",
          "currency": "GBP",
          "financial_year_end": 31
        }
    """
    try:
        org = await xero.get_organisation()
        return org
    except RuntimeError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Xero API error: {exc}")


# ══════════════════════════════════════════════════════════════════════════════
# Global error handler — return JSON instead of HTML for all unhandled errors
# ══════════════════════════════════════════════════════════════════════════════

@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    return JSONResponse(
        status_code=500,
        content={"detail": f"An unexpected error occurred: {str(exc)}"},
    )
