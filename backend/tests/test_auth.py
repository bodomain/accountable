"""Token checks, display names, the test-only auth mode and attribution in the API."""

import time

import pytest
from accountable import auth, db
from accountable.crm import sample_data
from accountable.crm.tables import activities, contacts, deals, organizations
from accountable.settings import Settings
from conftest import TEST_TOKEN, TEST_USER_EMAIL, TEST_USER_NAME, TODAY
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.algorithms import ECAlgorithm
from sqlalchemy import select


@pytest.fixture(scope="module")
def keys():
    private = ec.generate_private_key(ec.SECP256R1())
    public = ECAlgorithm.to_jwk(private.public_key(), as_dict=True)
    public.update(kid="key-1", use="sig", alg="ES256")
    other = ec.generate_private_key(ec.SECP256R1())
    return private, public, other


def make_token(
    private, *, kid="key-1", issuer="https://project.supabase.co/auth/v1", audience="authenticated", **claims
):
    body = {
        "sub": "user-1",
        "email": "sam@example.com",
        "iss": issuer,
        "aud": audience,
        "iat": int(time.time()),
        "exp": int(time.time()) + 300,
        **claims,
    }
    return auth.jwt.encode(body, private, algorithm="ES256", headers={"kid": kid})


@pytest.fixture
def supabase(monkeypatch, keys):
    """Production-style settings with fake signing keys, so no request leaves the test."""
    _private, public, _other = keys
    settings = Settings(
        database_url=None,
        supabase_url="https://project.supabase.co",
        supabase_publishable_key="sb_publishable_test",
        test_mode=False,
        test_auth=False,
        test_token=None,
        sqlite_path=None,
    )
    monkeypatch.setattr(auth, "get_settings", lambda: settings)
    calls = []

    def fake_fetch(url: str):
        calls.append(url)
        return {"keys": [public]}

    monkeypatch.setattr(auth, "fetch_jwks", fake_fetch)
    auth.clear_key_cache()
    yield calls
    auth.clear_key_cache()


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_a_valid_token_is_accepted(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private)
    reply = api.get("/api/meta", headers=bearer(token))
    assert reply.status_code == 200
    assert supabase == ["https://project.supabase.co/auth/v1/.well-known/jwks.json"]


def test_the_fixed_test_token_is_accepted_in_test_mode(api):
    assert api.get("/api/meta").status_code == 200
    assert api.get("/api/meta", headers=bearer(TEST_TOKEN)).status_code == 200
    assert auth.current_user(f"Bearer {TEST_TOKEN}") == auth.TEST_USER


def test_the_fixed_test_token_is_refused_when_test_auth_is_off(api, supabase):
    reply = api.get("/api/meta", headers=bearer(TEST_TOKEN))
    assert reply.status_code == 401


def test_a_missing_token_is_refused(api, supabase):
    from accountable.main import app
    from fastapi.testclient import TestClient

    reply = TestClient(app, base_url="http://localhost").get("/api/meta")
    assert reply.status_code == 401
    assert reply.json()["detail"]


def test_a_malformed_token_is_refused(api, supabase):
    assert api.get("/api/meta", headers=bearer("not-a-token")).status_code == 401


def test_a_token_signed_with_another_key_is_refused(api, keys, supabase):
    _private, _public, other = keys
    token = make_token(other)
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401


def test_a_wrong_issuer_is_refused(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private, issuer="https://evil.example/auth/v1")
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401


def test_a_wrong_audience_is_refused(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private, audience="anon")
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401


def test_an_expired_token_is_refused(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private, exp=int(time.time()) - 60)
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401


def test_a_token_without_an_expiry_is_refused(api, keys, supabase):
    private, _public, _other = keys
    token = auth.jwt.encode(
        {
            "sub": "user-1",
            "email": "sam@example.com",
            "iss": "https://project.supabase.co/auth/v1",
            "aud": "authenticated",
        },
        private,
        algorithm="ES256",
        headers={"kid": "key-1"},
    )
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401


def test_an_unknown_key_refetches_once_and_is_still_refused(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private, kid="missing-key")
    assert api.get("/api/meta", headers=bearer(token)).status_code == 401
    assert len(supabase) == 2


def test_signing_keys_are_cached(api, keys, supabase):
    private, _public, _other = keys
    for _ in range(2):
        assert api.get("/api/meta", headers=bearer(make_token(private))).status_code == 200
    assert len(supabase) == 1


def test_a_key_rotation_is_picked_up(api, keys, monkeypatch):
    private, public, other = keys
    rotated = ECAlgorithm.to_jwk(other.public_key(), as_dict=True)
    rotated.update(kid="key-2", use="sig", alg="ES256")
    responses = [{"keys": [public]}, {"keys": [public, rotated]}]
    monkeypatch.setattr(auth, "fetch_jwks", lambda _url: responses.pop(0) if len(responses) > 1 else responses[0])
    settings = Settings(None, "https://project.supabase.co", "sb_pub", False, False, None, None)
    monkeypatch.setattr(auth, "get_settings", lambda: settings)
    auth.clear_key_cache()
    try:
        assert api.get("/api/meta", headers=bearer(make_token(private))).status_code == 200
        assert api.get("/api/meta", headers=bearer(make_token(other, kid="key-2"))).status_code == 200
    finally:
        auth.clear_key_cache()


def test_display_name_comes_from_metadata_or_email():
    assert auth.display_name({"email": "sam@example.com", "user_metadata": {"full_name": "Sam Carter"}}) == "Sam Carter"
    assert auth.display_name({"email": "sam@example.com", "user_metadata": {"name": "Sam", "full_name": " "}}) == "Sam"
    assert auth.display_name({"email": "sam@example.com", "user_metadata": {"full_name": 5}}) == "sam@example.com"
    assert auth.display_name({"email": "sam@example.com", "user_metadata": None}) == "sam@example.com"
    assert auth.display_name({"email": "sam@example.com"}) == "sam@example.com"


def test_the_user_comes_from_the_verified_token_not_a_header(api, keys, supabase):
    private, _public, _other = keys
    token = make_token(private, user_metadata={"full_name": "Sam Carter"})
    reply = api.post(
        "/api/organizations",
        json={"name": "From token", "created_by": "Forged", "updated_by": "Forged"},
        headers={**bearer(token), "X-User": "Forged"},
    )
    assert reply.status_code == 201
    assert reply.json()["created_by"] == "Sam Carter"
    assert reply.json()["updated_by"] == "Sam Carter"


def test_adding_and_editing_records_sets_attribution(api, act_as):
    act_as("Alice")
    organization = api.post("/api/organizations", json={"name": "Harbor & Pine"}).json()
    assert (organization["created_by"], organization["updated_by"]) == ("Alice", "Alice")

    contact = api.post("/api/contacts", json={"name": "Sam Carter", "organization_id": organization["id"]}).json()
    assert (contact["created_by"], contact["updated_by"]) == ("Alice", "Alice")

    deal = api.post(
        "/api/deals",
        json={
            "name": "Annual support",
            "organization_id": organization["id"],
            "main_contact_id": contact["id"],
            "stage": "new",
            "value": 36000,
            "close_date": "2026-12-18",
        },
    ).json()
    assert (deal["created_by"], deal["updated_by"]) == ("Alice", "Alice")

    activity = api.post("/api/activities", json={"deal_id": deal["id"], "description": "First call"}).json()
    assert (activity["created_by"], activity["updated_by"]) == ("Alice", "Alice")

    act_as("Bob")
    organization = api.patch(f"/api/organizations/{organization['id']}", json={"notes": "Edited"}).json()
    assert (organization["created_by"], organization["updated_by"]) == ("Alice", "Bob")
    contact = api.patch(f"/api/contacts/{contact['id']}", json={"job_title": "Owner"}).json()
    assert (contact["created_by"], contact["updated_by"]) == ("Alice", "Bob")
    deal = api.patch(f"/api/deals/{deal['id']}", json={"value": 40000}).json()
    assert (deal["created_by"], deal["updated_by"]) == ("Alice", "Bob")
    activity = api.patch(f"/api/activities/{activity['id']}", json={"description": "Followed up"}).json()
    assert (activity["created_by"], activity["updated_by"]) == ("Alice", "Bob")


def test_ticking_a_follow_up_updates_attribution(api, act_as):
    act_as("Alice")
    deal = api.post(
        "/api/deals",
        json={
            "name": "Tick me",
            "organization_id": api.post("/api/organizations", json={"name": "Org"}).json()["id"],
            "main_contact_id": api.post(
                "/api/contacts",
                json={
                    "name": "Sam",
                    "organization_id": api.post("/api/organizations", json={"name": "Org2"}).json()["id"],
                },
            ).json()["id"],
            "stage": "new",
            "value": 1000,
            "close_date": "2026-12-18",
        },
    ).json()
    activity = api.post(
        "/api/activities",
        json={"deal_id": deal["id"], "description": "Send quote", "follow_up_date": "2026-11-02"},
    ).json()
    act_as("Bob")
    ticked = api.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": True}).json()
    assert ticked["updated_by"] == "Bob"
    assert ticked["created_by"] == "Alice"


def test_request_bodies_cannot_set_attribution(api, act_as):
    act_as("Alice")
    organization = api.post(
        "/api/organizations",
        json={"name": "Ignored fields", "created_by": "Forged", "updated_by": "Forged"},
    ).json()
    assert organization["created_by"] == "Alice"

    act_as("Bob")
    edited = api.patch(
        f"/api/organizations/{organization['id']}",
        json={"name": "Edited", "created_by": "Forged", "updated_by": "Forged"},
    ).json()
    assert edited["created_by"] == "Alice"
    assert edited["updated_by"] == "Bob"


def test_sample_data_marks_who_added_it(database):
    with db.writing() as conn:
        sample_data.fill(conn, TODAY)
    with db.reading() as conn:
        for table in (organizations, contacts, deals, activities):
            rows = conn.execute(select(table)).all()
            assert rows
            assert all(row.created_by == "Sample data" and row.updated_by == "Sample data" for row in rows)


def test_the_test_user_has_the_fixed_identity():
    assert auth.TEST_USER == auth.User(name=TEST_USER_NAME, email=TEST_USER_EMAIL)
    assert auth.TEST_USER.name == "Test User"
