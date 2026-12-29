import pytest
from accountable.crm.routers import search
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.sql import Select


def find(api, text: str) -> dict:
    reply = api.get("/api/search", params={"q": text})
    assert reply.status_code == 200
    return reply.json()


def test_finds_organizations_contacts_and_deals_by_part_of_a_name_in_any_case(api, make):
    organization = make.organization("Harbor & Pine")
    contact = make.contact("Sam Carter", organization_id=organization)
    deal = make.deal("Annual Support")

    for term in ("harb", "HARB", "pine", "PinE"):
        found = find(api, term)
        assert [item["id"] for item in found["organizations"]] == [organization]
        assert found["contacts"] == []
        assert found["deals"] == []

    for term in ("sam", "CARTER"):
        found = find(api, term)
        assert found["contacts"] == [{"id": contact, "name": "Sam Carter", "organization_name": "Harbor & Pine"}]

    for term in ("annual", "SUPPORT"):
        found = find(api, term)
        assert found["deals"] == [{"id": deal, "name": "Annual Support", "organization_name": None}]


def test_a_blank_query_returns_empty_lists(api, make):
    make.organization("Harbor & Pine")
    for term in ("", "   "):
        assert find(api, term) == {"organizations": [], "contacts": [], "deals": []}


def test_matches_names_only_not_other_fields(api, make):
    organization = make.organization(
        "Harbor & Pine", website="https://needle.example", industry="Needle", notes="needle"
    )
    contact = make.contact(
        "Sam Carter",
        organization_id=organization,
        email="needle@example.com",
        phone="555-needle",
        job_title="Needle Manager",
    )
    make.deal("Annual Support", organization_id=organization, main_contact_id=contact)

    assert find(api, "needle") == {"organizations": [], "contacts": [], "deals": []}
    # The organization name in a contact or deal isn't what the contact or deal matches on.
    assert find(api, "harbor")["contacts"] == []
    assert find(api, "harbor")["deals"] == []


def test_percent_and_underscore_match_themselves(api, make):
    percent = make.organization("100% Cotton")
    underscore = make.organization("under_score")
    other = make.organization("underXscore")
    plain = make.organization("Plain")

    assert [item["id"] for item in find(api, "%")["organizations"]] == [percent]
    assert {item["id"] for item in find(api, "_")["organizations"]} == {underscore}
    assert [item["id"] for item in find(api, "under_")["organizations"]] == [underscore]
    assert [item["id"] for item in find(api, "under_")["organizations"]] != [other]
    assert [item["id"] for item in find(api, "0%")["organizations"]] == [percent]
    assert find(api, "plain")["organizations"][0]["id"] == plain


def test_returns_at_most_ten_of_each_kind(api, make):
    for number in range(12):
        make.organization(f"Match Org {number:02d}")
        make.contact(f"Match Contact {number:02d}")
        make.deal(f"Match Deal {number:02d}")

    found = find(api, "match")
    assert len(found["organizations"]) == 10
    assert len(found["contacts"]) == 10
    assert len(found["deals"]) == 10
    assert [item["name"] for item in found["organizations"]] == [f"Match Org {number:02d}" for number in range(10)]


def test_groups_results_and_orders_by_name(api, make):
    make.organization("Zebra Corp")
    make.organization("Alpha Corp")
    found = find(api, "corp")
    assert found["organizations"] == [
        {"id": found["organizations"][0]["id"], "name": "Alpha Corp"},
        {"id": found["organizations"][1]["id"], "name": "Zebra Corp"},
    ]


@pytest.mark.parametrize("dialect", [sqlite.dialect(), postgresql.dialect()], ids=["sqlite", "postgres"])
def test_queries_use_lower_like_with_escaped_lower_case_patterns(dialect):
    for query in (
        search.organization_query("Harb%_or"),
        search.contact_query("Harb%_or"),
        search.deal_query("Harb%_or"),
    ):
        assert isinstance(query, Select)
        compiled = query.compile(dialect=dialect, compile_kwargs={"literal_binds": False})
        sql = str(compiled)
        assert "lower(" in sql
        assert "LIKE" in sql
        assert "ESCAPE" in sql
        assert " LIMIT " in sql
        values = list(compiled.params.values())
        assert "%harb\\%\\_or%" in values
        assert all(value == value.lower() for value in values if isinstance(value, str) and value.startswith("%"))
