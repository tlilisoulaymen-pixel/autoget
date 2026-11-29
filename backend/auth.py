"""Session authentication and Owner/Observer RBAC dependencies for FastAPI."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import Depends, Header, HTTPException, Query, status

from database.db import get_control_conn, row_to_dict, utc_now_iso
from database.seed import hash_password


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    pw_hash = hash_password(password)
    with get_control_conn() as conn:
        user = row_to_dict(
            conn.execute(
                "SELECT id, email, full_name, honorific_name, role, created_at FROM users WHERE LOWER(email) = LOWER(?) AND password_hash = ?",
                (email.strip(), pw_hash),
            ).fetchone()
        )
        if not user:
            return None
        token = f"agt_{secrets.token_urlsafe(28)}"
        expires = (datetime.now(timezone.utc) + timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token, user["id"], expires, utc_now_iso()),
        )
        return {"token": token, "expires_at": expires, "user": user}


def revoke_session(token: str) -> None:
    with get_control_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    token_query: Optional[str] = Query(default=None, alias="token"),
) -> Dict[str, Any]:
    raw_token = None
    if authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization[7:].strip()
    elif token_query:
        raw_token = token_query.strip()

    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    with get_control_conn() as conn:
        sess = conn.execute("SELECT user_id, expires_at FROM sessions WHERE token = ?", (raw_token,)).fetchone()
        if not sess:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session token.")
        user = row_to_dict(
            conn.execute(
                "SELECT id, email, full_name, honorific_name, role, created_at FROM users WHERE id = ?",
                (sess["user_id"],),
            ).fetchone()
        )
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User session not found.")
        return user


def require_owner(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if user.get("role") != "OWNER":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner board authority required. Observer role is read-only.",
        )
    return user
