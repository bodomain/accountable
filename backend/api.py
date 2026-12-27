import hashlib
import json
from contextlib import asynccontextmanager
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from threading import RLock

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .seed import initialize
from .store import (
    activity,
    closed,
    conflict,
    contact,
    deal,
    defaults,
    engine,
    event,
    fail,
    get,
    org,
    rows,
    save,
    tables,
    write,
)

lock = RLock()


def report(c, today):
    deals = {d["id"]: d for d in rows(c, deal)}

    def amount(items):
        items = list(items)
        weighted = sum(
            (
                Decimal(d["value"])
                * (
                    100
                    if d["stage"] == "Won"
                    else 0
                    if d["stage"] == "Lost"
                    else Decimal(d["probability"])
                )
                / 100
                for d in items
            ),
            Decimal(0),
        )
        return {
            "count": len(items),
            "value": sum(d["value"] for d in items),
            "expected": int(weighted.to_integral(ROUND_HALF_UP)),
        }

    columns = {
        stage: amount(d for d in deals.values() if d["stage"] == stage)
        for stage in defaults
    }
    summary = amount(d for d in deals.values() if d["stage"] not in closed)
    months = {}
    first = today.replace(day=1)
    for _ in range(12):
        months[first.isoformat()[:7]] = {"count": 0, "value": 0}
        first = (first - timedelta(days=1)).replace(day=1)
    for d in deals.values():
        if d["stage"] == "Won" and (m := months.get(d["actual"][:7])):
            m["count"] += 1
            m["value"] += d["value"]
    funnel = dict.fromkeys(defaults, 0)
    seen = set()
    events = rows(c, event)
    for e in sorted(events, key=lambda e: e["id"]):
        key = e["deal_id"], e["stage"]
        if key not in seen:
            seen.add(key)
            funnel[e["stage"]] += e["value"]
    manual = rows(c, activity)
    upcoming = [
        a
        for a in manual
        if a["due"]
        and not a["completed"]
        and a["due"] <= (today + timedelta(days=7)).isoformat()
    ]
    return {
        "today": today,
        "columns": columns,
        "summary": summary,
        "months": dict(sorted(months.items())),
        "funnel": funnel,
        "followups": sorted(upcoming, key=lambda a: a["due"]),
        "recent": timeline(manual, events)[:12],
    }


def timeline(manual, events):
    return sorted(
        manual
        + [
            e
            | {
                "kind": "Stage",
                "description": f"Moved from {e['previous']} to {e['stage']}"
                if e["previous"]
                else "Created in " + e["stage"],
            }
            for e in events
        ],
        key=lambda a: (a["occurred"], a["id"]),
        reverse=True,
    )


def impact(c, t, id):
    affected = {t.name: [get(c, t, id)]}

    def linked(target, condition):
        records = rows(c, target, condition)
        affected[target.name] = sorted(records, key=lambda row: row["id"])
        return records

    def revision():
        return hashlib.sha256(json.dumps(affected, sort_keys=True).encode()).hexdigest()

    if t is org:
        contacts = len(linked(contact, contact.c.organization_id == id))
        deals = len(linked(deal, deal.c.organization_id == id))
        return {
            "revision": revision(),
            "blocked": bool(deals),
            "counts": {"deals": deals, "contacts": contacts},
            "message": f"Reassign or delete all {deals} deals first."
            if deals
            else f"Detach {contacts} contacts and keep their records.",
        }
    if t is contact:
        count = len(linked(deal, deal.c.contact_id == id))
        entries = linked(
            activity,
            (activity.c.logged_contact_id == id) | (activity.c.contact_id == id),
        )
        shared = sum(a["logged_contact_id"] == id for a in entries)
        msg = f"Clear {count} deal links. Keep deal history and {shared} shared activities."
        owned = [a for a in entries if a["contact_id"] == id]
    elif t is deal:
        msg = f"Keep contacts and organization. Remove {len(linked(event, event.c.deal_id == id))} stage entries."
        owned = linked(activity, activity.c.deal_id == id)
    else:
        msg = "Remove this entry from all timelines."
        owned = affected[t.name]
    due = sum(bool(a["due"]) for a in owned)
    activities = "activity" if len(owned) == 1 else "activities"
    followups = "follow-up" if due == 1 else "follow-ups"
    return {
        "revision": revision(),
        "counts": {"activities": len(owned), "followups": due},
        "message": f"{msg} Delete {len(owned)} {activities} and {due} {followups}.",
    }


def table(resource):
    if resource not in tables:
        raise HTTPException(404)
    return tables[resource]


class Move(BaseModel):
    stage: str
    index: int


class Completion(BaseModel):
    done: bool


def create_app(database=None):
    @asynccontextmanager
    async def lifespan(app):
        app.state.db = database or engine()
        initialize(app.state.db)
        yield
        app.state.db.dispose()

    app = FastAPI(lifespan=lifespan)

    def db():
        return app.state.db.begin()

    @app.get("/api/dashboard")
    @app.get("/api/pipeline")
    def dashboard():
        with db() as c:
            return report(c, date.today())

    @app.get("/api/{resource}")
    def listing(resource: str):
        with db() as c:
            items = rows(c, table(resource))
            return {"items": items, "total": len(items)}

    @app.get("/api/{resource}/{id}")
    def detail(resource: str, id: int):
        with db() as c:
            return get(c, table(resource), id)

    @app.get("/api/{resource}/{id}/timeline")
    def history(resource: str, id: int):
        with db() as c:
            get(c, table(resource), id)
            if resource == "deals":
                return timeline(
                    rows(c, activity, activity.c.deal_id == id),
                    rows(c, event, event.c.deal_id == id),
                )
            if resource != "contacts":
                raise HTTPException(404)
            return timeline(
                rows(
                    c,
                    activity,
                    (activity.c.contact_id == id)
                    | (activity.c.logged_contact_id == id),
                ),
                [],
            )

    @app.get("/api/{resource}/{id}/impact")
    def preview(resource: str, id: int):
        with db() as c:
            return impact(c, table(resource), id)

    @app.delete("/api/{resource}/{id}")
    def delete(resource: str, id: int, confirmed: bool = False, revision: str = ""):
        with lock, db() as c:
            t = table(resource)
            info = impact(c, t, id)
            if info.get("blocked") or not confirmed:
                conflict(info["message"], **info.get("counts", {}))
            if revision != info["revision"]:
                conflict(
                    "Records changed. Review the updated impact before deleting.",
                    **info["counts"],
                )
            c.execute(t.delete().where(t.c.id == id))
            return {"deleted": id}

    @app.post("/api/{resource}")
    def add(resource: str, data: dict, confirmed: bool = False):
        with lock, db() as c:
            t = table(resource)
            return get(c, t, save(c, t, data, confirmed=confirmed))

    @app.patch("/api/{resource}/{id}")
    def edit(resource: str, id: int, data: dict, confirmed: bool = False):
        with lock, db() as c:
            t = table(resource)
            return get(c, t, save(c, t, data, id, confirmed=confirmed))

    @app.post("/api/deals/{id}/move")
    def move(id: int, data: Move):
        with lock, db() as c:
            save(c, deal, {"stage": data.stage}, id, index=data.index)
            return get(c, deal, id)

    @app.patch("/api/activities/{id}/completion")
    def complete(id: int, data: Completion):
        with lock, db() as c:
            if not get(c, activity, id)["due"]:
                fail("due")
            write(
                c,
                activity,
                {"completed": date.today().isoformat() if data.done else None},
                id,
            )
            return get(c, activity, id)

    return app


app = create_app()
