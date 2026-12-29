from fastapi import APIRouter
from sqlalchemy import Select, func, select

from accountable import db
from accountable.crm import schemas
from accountable.crm.tables import contacts, deals, organizations

router = APIRouter(prefix="/search")

LIMIT = 10
ESCAPE = "\\"


def like_pattern(text: str) -> str:
    escaped = text.lower().replace(ESCAPE, ESCAPE + ESCAPE).replace("%", ESCAPE + "%").replace("_", ESCAPE + "_")
    return f"%{escaped}%"


def organization_query(term: str) -> Select:
    pattern = like_pattern(term)
    return (
        select(organizations.c.id, organizations.c.name)
        .where(func.lower(organizations.c.name).like(pattern, escape=ESCAPE))
        .order_by(func.lower(organizations.c.name), organizations.c.name, organizations.c.id)
        .limit(LIMIT)
    )


def contact_query(term: str) -> Select:
    pattern = like_pattern(term)
    return (
        select(contacts.c.id, contacts.c.name, organizations.c.name.label("organization_name"))
        .select_from(contacts.outerjoin(organizations))
        .where(func.lower(contacts.c.name).like(pattern, escape=ESCAPE))
        .order_by(func.lower(contacts.c.name), contacts.c.name, contacts.c.id)
        .limit(LIMIT)
    )


def deal_query(term: str) -> Select:
    pattern = like_pattern(term)
    return (
        select(deals.c.id, deals.c.name, organizations.c.name.label("organization_name"))
        .select_from(deals.outerjoin(organizations))
        .where(func.lower(deals.c.name).like(pattern, escape=ESCAPE))
        .order_by(func.lower(deals.c.name), deals.c.name, deals.c.id)
        .limit(LIMIT)
    )


@router.get("")
def search(q: str = "") -> schemas.SearchResults:
    term = q.strip()
    if not term:
        return schemas.SearchResults(organizations=[], contacts=[], deals=[])
    with db.reading() as conn:
        found_organizations = conn.execute(organization_query(term)).all()
        found_contacts = conn.execute(contact_query(term)).all()
        found_deals = conn.execute(deal_query(term)).all()
    return schemas.SearchResults(
        organizations=[schemas.SearchOrganization(**row._mapping) for row in found_organizations],
        contacts=[schemas.SearchContact(**row._mapping) for row in found_contacts],
        deals=[schemas.SearchDeal(**row._mapping) for row in found_deals],
    )
