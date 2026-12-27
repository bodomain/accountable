from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from .store import (
    activity,
    contact,
    deal,
    defaults,
    engine,
    init,
    initialize_schema,
    meta,
    org,
    save,
    sequences,
    write,
)

companies = [
    "Lumen Studio",
    "Orbit Systems",
    "Atlas Labs",
    "Oak & Pine",
    "Form & Field",
    "Northstar",
    "Cedar Health",
    "Relay Works",
    "Blue Harbor",
    "Westend",
    "Paper Plane",
    "Clearwater",
    "Summit",
    "Daybreak",
    "Juniper",
    "Salt Supply",
    "Millworks",
    "Bright Path",
    "Stonebridge",
    "Beacon",
]
industries = ["Design", "Technology", "Research", "Retail", "Manufacturing"]
names = [
    "Ava",
    "Liam",
    "Maya",
    "Noah",
    "Mia",
    "Leo",
    "Grace",
    "Kai",
    "Elise",
    "Sam",
    "Sofia",
    "James",
    "Nadia",
    "Robin",
    "Ella",
    "Ali",
    "Alex",
    "Owen",
    "Julia",
    "Max",
]
surnames = [
    "Patel",
    "Howard",
    "Kim",
    "Reed",
    "Santos",
    "Brown",
    "Zhang",
    "Lopez",
    "Wells",
    "Miller",
]
products = [
    "Studio fit-out",
    "Team licenses",
    "Annual support",
    "Platform renewal",
    "Cloud upgrade",
    "Regional launch",
    "Retail pilot",
    "Store refresh",
    "Office expansion",
    "Data migration",
    "Site survey",
    "Service contract",
    "Brand strategy",
    "Spring campaign",
    "Design sprint",
    "Partner training",
    "Warehouse rollout",
    "Market research",
    "Equipment lease",
    "Product launch",
]
tasks = [
    "Call about renewal",
    "Send revised pricing",
    "Confirm license count",
    "Review floor plan",
    "Schedule a walkthrough",
    "Check delivery dates",
    "Discuss service terms",
    "Share project brief",
    "Arrange team training",
    "Review pilot results",
]


def populate(c, today):
    def day(n):
        return (today + timedelta(days=n)).isoformat()

    def time(n, i):
        return (
            datetime.combine(today + timedelta(days=n), datetime.min.time(), UTC)
            .replace(hour=8 + i % 10, minute=i % 60)
            .isoformat()
        )

    orgs = [
        save(
            c,
            org,
            {
                "name": name,
                "industry": industries[i % 5],
                "website": "https://"
                + name.lower().replace(" ", "").replace("&", "")
                + ".example",
            },
        )
        for i, name in enumerate(companies)
    ]
    contacts = []
    for i in range(50):
        name = names[i % 20] + " " + surnames[(i // 10 + i) % 10]
        contacts.append(
            save(
                c,
                contact,
                {
                    "name": name,
                    "email": name.lower().replace(" ", ".") + "@example.com",
                    "organization_id": orgs[i % 20],
                    "status": ["Lead", "Qualified", "Customer"][i % 3],
                    "job_title": ["Director", "Buyer", "Operations lead"][i % 3],
                },
            )
        )
    deals = []
    for i in range(40):
        stage = list(defaults)[i % 4] if i < 20 else "Won" if i < 35 else "Lost"
        end = -(i * 29 % 345) if i >= 20 else -(i % 6 + 1)
        id = save(
            c,
            deal,
            {
                "name": products[i % 20] + (" extension" if i >= 20 else ""),
                "organization_id": orgs[i % 20],
                "contact_id": contacts[i],
                "value": (2500 + i * 3751 % 47000) * 100,
                "expected": day(end + 5 if i >= 20 else i * 5 - 12),
            },
            stamp=time(end - 50, i),
        )
        deals.append(id)
        path = list(defaults)[1 : min(4, list(defaults).index(stage) + 1)]
        if i >= 20:
            path.append(stage)
        for j, dest in enumerate(path):
            n = end - 10 * (len(path) - j - 1)
            save(c, deal, {"stage": dest}, id, stamp=time(n, i), today=day(n))
    for i in range(100):
        owner = (
            {"contact_id": contacts[i % 50]}
            if i % 2
            else {"deal_id": deals[(i // 2) % 40]}
        )
        save(
            c,
            activity,
            owner
            | {
                "kind": ["Call", "Email", "Note"][i % 3],
                "description": tasks[i % 10],
                "occurred": time(-1 - i // 5, 99 - i),
                "due": day([-4, -2, 0, 0, 1, 3, 7, 8][i]) if i < 8 else None,
            },
        )
    write(c, init, {"id": 1})


def initialize(db, reset=False, today=None):
    with db.begin() as c:
        initialize_schema(c)
        if reset:
            for t in reversed(meta.sorted_tables):
                if t is not sequences:
                    c.execute(t.delete())
        if not c.scalar(select(init.c.id)):
            populate(c, today or date.today())


if __name__ == "__main__":
    if input("All local records will be replaced. Type RESET to continue: ") == "RESET":
        initialize(engine(), True)
        print("Sample data restored.")
    else:
        print("Cancelled.")
