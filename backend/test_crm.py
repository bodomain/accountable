import sys
from datetime import date, timedelta
from subprocess import run

import pytest
from fastapi.testclient import TestClient

from .api import create_app, report
from .seed import initialize
from .store import (
    activity,
    contact,
    deal,
    engine,
    event,
    get,
    init,
    initialize_schema,
    org,
    rows,
    save,
    write,
)


@pytest.fixture
def db(tmp_path):
    db = engine(tmp_path / "crm.test.sqlite3")
    with db.begin() as c:
        initialize_schema(c)
        write(c, init, {"id": 1})
        save(c, org, {"name": "Acme"})
        save(c, contact, {"name": "A", "organization_id": 1})
    yield db
    db.dispose()


def new(**overrides):
    return {
        "name": "Pilot",
        "organization_id": 1,
        "contact_id": 1,
        "value": 1000000,
    } | overrides


def test_funnel(db):
    today = date(2026, 12, 15)
    with db.begin() as c:
        id = save(c, deal, new(expected="2026-10-01"))
        for stage, value in [("Proposal", 1500000), ("New", 1500000), ("Won", 1200000)]:
            save(c, deal, {"stage": stage, "value": value}, id, today="2026-11-30")
        save(c, deal, {"probability": 20}, id)
        r = report(c, today)
        assert r["funnel"] == {
            "New": 1000000,
            "Qualified": 0,
            "Proposal": 1500000,
            "Negotiation": 0,
            "Won": 1200000,
            "Lost": 0,
        }
        assert r["months"]["2026-11"] == {"count": 1, "value": 1200000}
        assert len(r["months"]) == 12
        assert r["columns"]["Won"]["expected"] == 1200000
        save(c, deal, {"stage": "Negotiation"}, id)
        r = report(c, today)
        assert r["summary"]["expected"] == 900000
        assert r["months"]["2026-11"] == {"count": 0, "value": 0}
        assert r["funnel"]["Won"] == 1200000
        assert get(c, contact, 1)["status"] == "Customer"
        assert get(c, deal, id)["actual"] is None
        assert get(c, deal, id)["expected"] == "2026-10-01"
        save(c, deal, {"stage": "Won"}, id, today=today.isoformat())
        assert report(c, today)["months"]["2026-12"]["count"] == 1


def test_atomic_moves(db):
    with TestClient(create_app(db)) as client:
        for _ in range(2):
            client.post("/api/deals", json=new())
        client.patch("/api/deals/1", json={"probability": 33})

        def move(stage, index):
            return client.post(
                "/api/deals/1/move", json={"stage": stage, "index": index}
            )

        assert move("New", 0).json()["probability"] == "33"
        assert move("Won", 50).status_code == 422
        assert client.get("/api/deals/1").json()["stage"] == "New"
        assert move("Won", 0).json()["probability"] == "100"
        move("Won", 0)
        assert len(client.get("/api/deals/1/timeline").json()) == 2
        assert client.delete("/api/organizations/1?confirmed=true").status_code == 409
        client.post("/api/organizations", json={"name": "Other"})
        assert (
            client.patch("/api/contacts/1", json={"organization_id": 2}).status_code
            == 409
        )
        assert client.get("/api/deals/1").json()["contact_id"] == 1
        client.patch("/api/contacts/1?confirmed=true", json={"organization_id": 2})
        assert client.get("/api/deals/1").json()["contact_id"] is None


def delete_current(client, path):
    revision = client.get(path + "/impact").json()["revision"]
    assert (
        client.delete(
            path, params={"confirmed": True, "revision": revision}
        ).status_code
        == 200
    )


def test_deleted_ids_stay_retired(db):
    with TestClient(create_app(db)) as client:
        delete_current(client, "/api/contacts/1")
        replacement = client.post("/api/contacts", json={"name": "B"}).json()
        assert replacement["id"] > 1
        assert client.patch("/api/contacts/1", json={"name": "C"}).status_code == 404


def test_stale_delete(db):
    with TestClient(create_app(db)) as client:
        path = "/api/contacts/1"
        revision = client.get(path + "/impact").json()["revision"]
        client.post(
            "/api/activities",
            json={
                "contact_id": 1,
                "kind": "Call",
                "description": "Follow up",
                "occurred": "2026-12-01T10:00Z",
                "due": "2026-12-03",
            },
        )
        assert (
            client.delete(
                path, params={"confirmed": True, "revision": revision}
            ).status_code
            == 409
        )
        assert client.get(path + "/impact").json()["counts"]["followups"] == 1
        delete_current(client, path)


def test_shared_and_owned(db):
    with TestClient(create_app(db)) as client:
        client.post("/api/deals", json=new())
        client.post("/api/contacts", json={"name": "B", "organization_id": 1})
        a = {
            "kind": "Call",
            "description": "Visit",
            "occurred": "2026-12-01T10:00Z",
            "due": date.today().isoformat(),
        }
        client.post("/api/activities", json=a | {"deal_id": 1})
        client.patch("/api/deals/1", json={"contact_id": 2})
        client.patch("/api/activities/1", json={"description": "Edited"})

        def history(id):
            return client.get(f"/api/contacts/{id}/timeline").json()

        assert history(1)[0]["description"] == "Edited" and not history(2)
        client.patch("/api/activities/1/completion", json={"done": True})
        assert not client.get("/api/dashboard").json()["followups"]
        client.patch("/api/activities/1/completion", json={"done": False})
        assert len(client.get("/api/dashboard").json()["followups"]) == 1
        client.post("/api/activities", json=a | {"contact_id": 1})
        delete_current(client, "/api/contacts/1")
        assert client.get("/api/activities").json()["total"] == 1
        delete_current(client, "/api/deals/1")
        assert client.get("/api/activities").json()["total"] == 0
        assert not client.get("/api/dashboard").json()["recent"]
        delete_current(client, "/api/organizations/1")
        assert client.get("/api/contacts/2").json()["organization_id"] is None


def test_seed_restart(tmp_path, monkeypatch):
    path = tmp_path / "restart.test.sqlite3"
    monkeypatch.setenv("ACCOUNTABLE_TEST", "1")
    monkeypatch.delenv("TEST_DATABASE", raising=False)
    with pytest.raises(RuntimeError):
        engine()
    monkeypatch.setenv("TEST_DATABASE", str(path))
    db = engine()
    initialize(db, today=date(2000, 1, 1))
    with db.begin() as c:
        assert [len(rows(c, t)) for t in (org, contact, deal, activity)] == [
            20,
            50,
            40,
            100,
        ]
        assert len(rows(c, event)) > 40
        assert len(report(c, date(2000, 1, 1))["followups"]) == 7
        assert len(report(c, date(2000, 1, 2))["followups"]) == 8
        save(c, org, {"name": "Edited"}, 1)
    db.dispose()

    def reset(answer):
        run(
            [sys.executable, "-m", "backend.seed"],
            input=answer + "\n",
            text=True,
            check=True,
        )

    reset("no")
    initialize(db)
    with db.begin() as c:
        assert get(c, org, 1)["name"] == "Edited"
        for t in (deal, contact, org):
            c.execute(t.delete())
    initialize(db)
    with db.begin() as c:
        assert not rows(c, org)
    reset("RESET")
    with db.begin() as c:
        assert len(rows(c, org)) == 20
        assert (
            get(c, activity, 101)["due"]
            == (date.today() - timedelta(days=4)).isoformat()
        )


def test_rounding(db):
    with db.begin() as c:
        for _ in range(5):
            save(c, deal, new(value=1))
        assert report(c, date.today())["summary"]["expected"] == 1


def test_closed_creation_and_validation(db):
    with TestClient(create_app(db)) as client:
        for invalid in [
            new(value=-1),
            new(value=0.1),
            new(name=" "),
            new(organization_id=None),
        ]:
            assert client.post("/api/deals", json=invalid).status_code == 422
        won = client.post("/api/deals", json=new(stage="Won", value=0)).json()
        assert won["actual"] == date.today().isoformat()
        assert client.get("/api/contacts/1").json()["status"] == "Customer"
        client.patch("/api/deals/1", json={"actual": "2024-12-01"})
        client.patch("/api/deals/1", json={"stage": "Lost", "value": 500})
        client.patch("/api/deals/1", json={"probability": 80})
        assert client.get("/api/pipeline").json()["columns"]["Lost"]["expected"] == 0
        assert client.get("/api/deals/1/timeline").json()[-1]["actual"] == "2024-12-01"
        assert (
            client.post("/api/organizations", json={"name": " acme "}).status_code
            == 409
        )
        client.post("/api/organizations", json={"name": "Other"})
        assert client.post("/api/deals", json=new(organization_id=2)).status_code == 422
        assert (
            client.patch("/api/deals/1", json={"organization_id": 2}).status_code == 409
        )
        assert (
            client.patch(
                "/api/deals/1?confirmed=true", json={"organization_id": 2}
            ).json()["contact_id"]
            is None
        )


def test_upgrade_preserves_existing_ids(tmp_path):
    from .store import sequences

    db = engine(tmp_path / "upgrade.test.sqlite3")
    with db.begin() as c:
        initialize_schema(c)
        write(c, init, {"id": 1})
        save(c, org, {"name": "Legacy"})
        sequences.drop(c)
    initialize(db)
    with db.begin() as c:
        assert get(c, org, 1)["name"] == "Legacy"
        c.execute(org.delete())
    initialize(db)
    with db.begin() as c:
        assert save(c, org, {"name": "Replacement"}) == 2
    db.dispose()
