"""Supabase access-token checks and the signed-in person.

The test-only auth mode accepts one fixed token for one fixed user, and only
when ACCOUNTABLE_TEST_AUTH=1 is set on the server. Production verifies Supabase
tokens against the project's public signing keys.
"""

import threading
import time
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Annotated, Any

import httpx
import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWK, PyJWTError

from accountable.settings import Settings, get_settings

TEST_TOKEN = "accountable-test-token"
ALGORITHMS = ("ES256", "RS256", "ES384", "RS384", "ES512", "RS512")
AUDIENCE = "authenticated"
KEYS_TTL_SECONDS = 3600
UNAUTHORIZED_MESSAGE = "Sign in to continue."


@dataclass(frozen=True)
class User:
    name: str
    email: str

    @property
    def display_name(self) -> str:
        return self.name


TEST_USER = User(name="Test User", email="test@example.com")

_keys_lock = threading.Lock()
_keys_cache: dict[str, tuple[float, dict[str, PyJWK]]] = {}


class InvalidToken(Exception):
    """A token that isn't valid for this Supabase project."""


def supabase_base(supabase_url: str) -> str:
    return supabase_url.rstrip("/")


def issuer_for(supabase_url: str) -> str:
    return f"{supabase_base(supabase_url)}/auth/v1"


def jwks_url_for(supabase_url: str) -> str:
    return f"{supabase_base(supabase_url)}/auth/v1/.well-known/jwks.json"


def display_name(claims: Mapping[str, Any]) -> str:
    metadata = claims.get("user_metadata")
    if isinstance(metadata, Mapping):
        for key in ("full_name", "name"):
            value = metadata.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    email = claims.get("email")
    if isinstance(email, str) and email.strip():
        return email.strip()
    return "Unknown"


def fetch_jwks(url: str) -> dict[str, Any]:
    response = httpx.get(url, timeout=5.0)
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        raise InvalidToken("Signing keys are not readable.")
    return data


def clear_key_cache() -> None:
    with _keys_lock:
        _keys_cache.clear()


def _parse_keys(data: Mapping[str, Any]) -> dict[str, PyJWK]:
    entries = data.get("keys")
    if not isinstance(entries, list):
        raise InvalidToken("Signing keys are not readable.")
    keys: dict[str, PyJWK] = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        try:
            key = PyJWK(entry)
        except PyJWTError:
            continue
        keys[key.key_id or ""] = key
    if not keys:
        raise InvalidToken("Signing keys are not readable.")
    return keys


def _keys_for(supabase_url: str, *, refresh: bool = False) -> dict[str, PyJWK]:
    url = jwks_url_for(supabase_url)
    now = time.monotonic()
    with _keys_lock:
        cached = _keys_cache.get(url)
        if not refresh and cached is not None and now - cached[0] < KEYS_TTL_SECONDS:
            return cached[1]
    try:
        fetched = fetch_jwks(url)
        keys = _parse_keys(fetched)
    except (httpx.HTTPError, ValueError, InvalidToken, PyJWTError):
        raise InvalidToken("Signing keys are not readable.") from None
    with _keys_lock:
        _keys_cache[url] = (now, keys)
    return keys


def _header(token: str) -> dict[str, Any]:
    try:
        header = jwt.get_unverified_header(token)
    except PyJWTError:
        raise InvalidToken("Malformed token.") from None
    if header.get("alg") not in ALGORITHMS:
        raise InvalidToken("Unsupported token algorithm.")
    return header


def _candidate_keys(token: str, supabase_url: str, header: Mapping[str, Any]) -> list[PyJWK]:
    kid = header.get("kid")
    keys = _keys_for(supabase_url)
    if kid is not None:
        if kid in keys:
            return [keys[kid]]
        keys = _keys_for(supabase_url, refresh=True)
        if kid in keys:
            return [keys[kid]]
        raise InvalidToken("Signing key not found.")
    if not keys:
        raise InvalidToken("Signing keys are not readable.")
    return list(keys.values())


def verify_token(token: str, *, issuer: str, keys: Iterable[PyJWK], audience: str = AUDIENCE) -> dict[str, Any]:
    """Checks signature, issuer, audience and expiry against the given keys."""
    header = _header(token)
    algorithm = header["alg"]
    for key in keys:
        try:
            return jwt.decode(
                token,
                key.key,
                algorithms=[algorithm],
                audience=audience,
                issuer=issuer,
                options={"require": ["exp", "iss", "aud"]},
            )
        except PyJWTError:
            continue
    raise InvalidToken("Invalid token.")


def _bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise InvalidToken("Missing token.")
    scheme, separator, token = authorization.partition(" ")
    token = token.strip()
    if not separator or scheme.lower() != "bearer" or not token or " " in token:
        raise InvalidToken("Malformed authorization header.")
    return token


def _unauthorized() -> HTTPException:
    return HTTPException(401, UNAUTHORIZED_MESSAGE, headers={"WWW-Authenticate": "Bearer"})


def _verify_supabase(token: str, settings: Settings) -> User:
    if not settings.supabase_url:
        raise InvalidToken("Supabase isn't configured.")
    header = _header(token)
    keys = _candidate_keys(token, settings.supabase_url, header)
    claims = verify_token(
        token,
        issuer=issuer_for(settings.supabase_url),
        keys=keys,
    )
    raw_email = claims.get("email")
    email = raw_email if isinstance(raw_email, str) else ""
    return User(name=display_name(claims), email=email)


def current_user(authorization: Annotated[str | None, Header()] = None) -> User:
    settings = get_settings()
    try:
        token = _bearer_token(authorization)
        if settings.test_auth:
            if token != settings.test_token:
                raise InvalidToken("Wrong test token.")
            return TEST_USER
        return _verify_supabase(token, settings)
    except InvalidToken:
        raise _unauthorized() from None


CurrentUser = Annotated[User, Depends(current_user)]
