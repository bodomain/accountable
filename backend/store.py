import os
import sqlite3
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

import sqlalchemy as s
from fastapi import HTTPException
from sqlalchemy import event as sqlalchemy_event

ROOT = Path(__file__).resolve().parents[1]
USER_DB = ROOT / "accountable.sqlite3"
meta = s.MetaData()


def table(name, *cols):
    return s.Table(name, meta, s.Column("id", s.Integer, primary_key=True), *cols)


def col(n, t=s.String, optional=False):
    return s.Column(n, t, nullable=optional)


def link(n, target, policy="SET NULL"):
    return s.Column(
        n,
        s.Integer,
        s.ForeignKey(target + ".id", ondelete=policy),
        nullable=policy != "RESTRICT",
    )


sequences = s.Table(
    "sequences",
    meta,
    s.Column("resource", s.String, primary_key=True),
    col("last_id", s.Integer),
)


def initialize_schema(c):
    meta.create_all(c)
    # Bootstrap existing databases before any record can be deleted.
    tracked = set(c.scalars(s.select(sequences.c.resource)))
    for t in (*tables.values(), event):
        if t.name not in tracked:
            last = c.scalar(s.select(s.func.max(t.c.id))) or 0
            c.execute(sequences.insert().values(resource=t.name, last_id=last))


init = table("initialized")
org = table("organizations", col("name"), col("industry"), col("website"), col("notes"))
contact = table(
    "contacts",
    col("name"),
    link("organization_id", "organizations"),
    col("email"),
    col("phone"),
    col("job_title"),
    col("status"),
)
deal = table(
    "deals",
    col("name"),
    link("organization_id", "organizations", "RESTRICT"),
    link("contact_id", "contacts"),
    col("value", s.Integer),
    col("stage"),
    col("probability"),
    col("position", s.Integer),
    col("expected", optional=True),
    col("actual", optional=True),
)
activity = table(
    "activities",
    link("deal_id", "deals", "CASCADE"),
    link("contact_id", "contacts", "CASCADE"),
    link("logged_contact_id", "contacts"),
    col("kind"),
    col("description"),
    col("occurred"),
    col("due", optional=True),
    col("completed", optional=True),
    s.CheckConstraint(
        (s.column("deal_id") == None) != (s.column("contact_id") == None)
    ),
)
event = table(
    "events",
    link("deal_id", "deals", "CASCADE"),
    col("stage"),
    col("previous", optional=True),
    col("occurred"),
    col("value", s.Integer),
    col("actual", optional=True),
)
tables = {t.name: t for t in (org, contact, deal, activity)}
defaults = {
    "New": 10,
    "Qualified": 25,
    "Proposal": 50,
    "Negotiation": 75,
    "Won": 100,
    "Lost": 0,
}
closed = ("Won", "Lost")


def engine(path=None):
    if os.getenv("ACCOUNTABLE_TEST") or path:
        path = path or os.getenv("TEST_DATABASE")
        if (
            not path
            or Path(path).resolve() == USER_DB.resolve()
            or not Path(path).name.endswith(".test.sqlite3")
        ):
            raise RuntimeError("Dedicated test database required")
    db = s.create_engine(
        s.URL.create("sqlite", database=str(path or USER_DB)),
        connect_args={"autocommit": False},
    )

    @sqlalchemy_event.listens_for(db, "connect")
    def configure(conn, _):
        conn.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, True)

    return db


def rows(c, t, *where):
    return [dict(r) for r in c.execute(s.select(t).where(*where)).mappings()]


def get(c, t, id):
    found = rows(c, t, t.c.id == id)
    if not found:
        raise HTTPException(404, "Record not found")
    return found[0]


def write(c, t, data, id=None):
    if id is None:
        if t is not init:
            data = data | {
                "id": c.execute(
                    sequences.update()
                    .where(sequences.c.resource == t.name)
                    .values(last_id=sequences.c.last_id + 1)
                    .returning(sequences.c.last_id)
                ).scalar_one()
            }
        return c.execute(t.insert().values(**data)).inserted_primary_key[0]
    c.execute(t.update().where(t.c.id == id).values(**data))
    return id


def fail(field, message="Required"):
    raise HTTPException(422, {"field": field, "message": message})


def conflict(message, **counts):
    raise HTTPException(409, {"message": message, "counts": counts})


def calendar(v, k):
    if not v:
        return None
    try:
        return date.fromisoformat(v).isoformat()
    except (ValueError, TypeError):
        fail(k, "Enter a valid date")


def number(v, k, maximum):
    try:
        d = Decimal(str(v))
        if not d.is_finite() or d < 0 or d > maximum:
            raise ValueError
        return d
    except (InvalidOperation, ValueError):
        fail(k, f"Enter a number from 0 to {maximum}")


def reference(c, t, v, k):
    if v in (None, ""):
        return None
    if (
        not str(v).isascii()
        or not str(v).isdigit()
        or len(str(v)) > 18
        or not rows(c, t, t.c.id == int(v))
    ):
        fail(k, "Choose an existing record")
    return int(v)


def field(data, key, required=False):
    value = data.get(key, "")
    if not isinstance(value, str) or required and not value:
        fail(key)
    return value


def save(c, t, data, id=None, *, today=None, stamp=None, index=None, confirmed=False):
    today = today or date.today().isoformat()
    stamp = stamp or datetime.now(UTC).isoformat()
    old = get(c, t, id) if id else {}
    d = old | {k: v.strip() if isinstance(v, str) else v for k, v in data.items()}

    if t is activity:
        return save_activity(c, id, d, old)
    out = {"name": field(d, "name", True)}
    if t in (org, contact):
        check_duplicate(c, t, id, d, confirmed)
    if t is org:
        return write(
            c, t, out | {k: field(d, k) for k in ("website", "industry", "notes")}, id
        )
    oid = reference(c, org, d.get("organization_id"), "organization_id")
    out.update(organization_id=oid)
    if t is contact:
        return save_contact(c, id, d, old, out, oid, confirmed)
    if not oid:
        fail("organization_id")
    cid = reference(c, contact, d.get("contact_id"), "contact_id")
    cid = validate_deal_contact(c, cid, oid, old, confirmed)
    return save_deal(c, id, d, old, out, cid, data.get("actual"), today, stamp, index)


def save_activity(c, id, d, old):
    owner = old or d
    did = reference(c, deal, owner.get("deal_id"), "deal_id")
    cid = reference(c, contact, owner.get("contact_id"), "contact_id")
    if bool(did) == bool(cid):
        fail("description", "Choose one source")
    if d.get("kind") not in ("Note", "Call", "Email"):
        fail("kind")
    try:
        occurred = datetime.fromisoformat(d["occurred"]).astimezone(UTC).isoformat()
    except (KeyError, ValueError, TypeError):
        fail("occurred", "Enter date and time")
    due = calendar(d.get("due"), "due")
    logged = (
        old["logged_contact_id"]
        if old
        else get(c, deal, did)["contact_id"]
        if did
        else None
    )
    return write(
        c,
        activity,
        {
            "deal_id": did,
            "contact_id": cid,
            "logged_contact_id": logged,
            "kind": d["kind"],
            "description": field(d, "description", True),
            "occurred": occurred,
            "due": due,
            "completed": old.get("completed") if due else None,
        },
        id,
    )


def check_duplicate(c, t, id, d, confirmed):
    key = "name" if t is org else "email"
    val = field(d, key)
    if (
        val
        and not confirmed
        and any(
            r["id"] != id and r[key].casefold() == val.casefold() for r in rows(c, t)
        )
    ):
        conflict(f"Another record has this {key}.")


def save_contact(c, id, d, old, out, oid, confirmed):
    status = d.get("status", "Lead")
    if status not in ("Lead", "Qualified", "Customer"):
        fail("status")
    if old and oid != old["organization_id"]:
        affected = deal.c.contact_id == id
        count = len(rows(c, deal, affected))
        if count and not confirmed:
            conflict(f"Remove this main contact from {count} deals?", deals=count)
        c.execute(deal.update().where(affected).values(contact_id=None))
    return write(
        c,
        contact,
        {
            **out,
            "status": status,
            "email": field(d, "email"),
            "phone": field(d, "phone"),
            "job_title": field(d, "job_title"),
        },
        id,
    )


def validate_deal_contact(c, cid, oid, old, confirmed):
    if old.get("contact_id") and oid != old["organization_id"] and not confirmed:
        conflict("Remove the previous main contact from this deal?", deals=1)
    if cid and get(c, contact, cid)["organization_id"] != oid:
        if confirmed and cid == old.get("contact_id") and oid != old["organization_id"]:
            return None
        else:
            fail("contact_id", "Choose a contact at this organization")
    return cid


def save_deal(c, id, d, old, out, cid, close_date, today, stamp, index):
    # The JSON contract and storage both use integer cents.
    value = number(d.get("value"), "value", 2**53 - 1)
    if value != value.to_integral():
        fail("value", "Enter whole cents")
    stage = d.get("stage", "New")
    if not isinstance(stage, str) or stage not in defaults:
        fail("stage")
    previous = old.get("stage")
    changed = stage != previous
    prob = (
        defaults[stage] if changed else number(d.get("probability"), "probability", 100)
    )
    actual = None
    if stage in closed:
        actual = calendar(close_date if changed else d.get("actual"), "actual") or today
    expected = calendar(d.get("expected"), "expected")
    if index is not None and not changed:
        return reorder(c, id, stage, index)
    out.update(
        contact_id=cid,
        value=int(value),
        stage=stage,
        probability=str(prob),
        actual=actual,
        expected=expected,
        position=old.get("position", 0),
    )
    id = write(c, deal, out, id)
    if changed:
        reorder(c, id, stage, index if index is not None else 0)
        if previous:
            reorder(c, None, previous, 0)
        if stage == "Won" and cid:
            write(c, contact, {"status": "Customer"}, cid)
        write(
            c,
            event,
            {
                "deal_id": id,
                "stage": stage,
                "previous": previous,
                "occurred": stamp,
                "value": int(value),
                "actual": actual,
            },
        )
    elif actual != old["actual"]:
        last = max(rows(c, event, event.c.deal_id == id), key=lambda e: e["id"])
        write(c, event, {"actual": actual}, last["id"])
    return id


def reorder(c, id, stage, index):
    ordered = [
        r["id"]
        for r in sorted(
            rows(c, deal, deal.c.stage == stage), key=lambda r: (r["position"], r["id"])
        )
        if r["id"] != id
    ]
    if not 0 <= index <= len(ordered):
        fail("index", "Invalid position")
    if id:
        ordered.insert(index, id)
    for i, key in enumerate(ordered):
        write(c, deal, {"position": i}, key)
    return id
