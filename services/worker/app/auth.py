"""Request authentication (D43): verify the Supabase access token against the project's JWKS,
then check the user belongs to the org they are acting in."""

from functools import lru_cache
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.config import get_settings
from app.db import read

_bearer = HTTPBearer(auto_error=False)


class AuthUser(BaseModel):
    id: UUID
    email: str | None = None


@lru_cache
def get_jwks_client() -> jwt.PyJWKClient:
    # Caches signing keys and refetches when a token names an unknown key id (rotation).
    return jwt.PyJWKClient(get_settings().jwks_url, cache_keys=True, lifespan=600)


def verify_token(token: str) -> AuthUser:
    """Returns the user for a valid access token; raises 401 otherwise."""
    settings = get_settings()
    try:
        signing_key = get_jwks_client().get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
            # Clocks differ a little between machines (B5.1: Supabase's ran 3 s ahead of a dev
            # Mac, so a fresh token looked issued in the future and was refused for a moment).
            leeway=30,
        )
    except (jwt.PyJWTError, jwt.PyJWKClientError) as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session.") from exc
    return AuthUser(id=UUID(claims["sub"]), email=claims.get("email"))


def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> AuthUser:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in required.")
    return verify_token(credentials.credentials)


CurrentUser = Annotated[AuthUser, Depends(current_user)]


def require_org_member(user: AuthUser, org_id: UUID) -> None:
    """403 unless the user is a member of the org. One statement outside a transaction (B6.6): no
    BEGIN and COMMIT round trips on every request that checks membership."""
    with read() as conn:
        row = conn.execute(
            "select 1 from org_members where org_id = %(org_id)s and user_id = %(user_id)s",
            {"org_id": org_id, "user_id": user.id},
        ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not a member of this workspace.")


def is_staff(user: AuthUser) -> bool:
    """Whether the user is Lander staff (B15.2, D164): only staff are sent what the AI costs us
    (spend, page costs, prices). Everyone else gets counts, with the amounts left out."""
    with read() as conn:
        row = conn.execute(
            "select 1 from staff where user_id = %(user_id)s", {"user_id": user.id}
        ).fetchone()
    return row is not None


def require_staff(user: CurrentUser) -> AuthUser:
    """The admin page's gate (B10.2a, D165): Lander staff only. Anyone else is told there's nothing
    here, as for any unknown address."""
    if not is_staff(user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
    return user


StaffUser = Annotated[AuthUser, Depends(require_staff)]
