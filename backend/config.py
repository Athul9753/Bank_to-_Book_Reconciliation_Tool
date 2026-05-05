"""
config.py — Application configuration loaded from .env

All secrets live in .env and are NEVER committed to Git.
Import `settings` anywhere in the app to access them.
"""

import os
from dotenv import load_dotenv

# Load .env file from the same directory as this file
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"))


def _require(key: str) -> str:
    """Read an env variable; raise a clear error if it is missing."""
    value = os.getenv(key)
    if not value:
        raise RuntimeError(
            f"Missing required environment variable: {key}\n"
            f"Add it to your backend/.env file."
        )
    return value


class Settings:
    # ── Xero OAuth ────────────────────────────────────────────────────────────
    XERO_CLIENT_ID:     str = _require("XERO_CLIENT_ID")
    XERO_CLIENT_SECRET: str = _require("XERO_CLIENT_SECRET")
    XERO_REDIRECT_URI:  str = _require("XERO_REDIRECT_URI")

    # Scopes we need:
    #   openid / profile / email  → identify the user
    #   accounting.invoices.read   → read invoices and bank transactions
    #   accounting.contacts       → read contact names for matching
    #   offline_access            → get a refresh token
    XERO_SCOPES: str = (
        "openid profile email "
        "accounting.invoices.read "
        "accounting.contacts.read "
        "offline_access"
    )

    # Xero endpoints (these are fixed; never change)
    XERO_AUTHORIZE_URL: str = "https://login.xero.com/identity/connect/authorize"
    XERO_TOKEN_URL:     str = "https://identity.xero.com/connect/token"
    XERO_CONNECTIONS_URL: str = "https://api.xero.com/connections"
    XERO_API_BASE:      str = "https://api.xero.com/api.xro/2.0"

    # ── Frontend ──────────────────────────────────────────────────────────────
    FRONTEND_DASHBOARD_URL: str = os.getenv(
        "FRONTEND_DASHBOARD_URL", "http://localhost:5173/dashboard"
    )
    FRONTEND_ORIGIN: str = os.getenv(
        "FRONTEND_ORIGIN", "http://localhost:5173"
    )

    # ── Database ──────────────────────────────────────────────────────────────
    # SQLite file stored in the backend folder — simple and zero-config
    DB_PATH: str = os.path.join(os.path.dirname(__file__), "tokens.db")


settings = Settings()
