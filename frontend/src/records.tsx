import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlarmClock,
  ArrowUpDown,
  Check,
  Pencil,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  createTable,
} from "@tanstack/react-table";
import {
  api,
  date,
  late,
  money,
  singular,
  statuses,
  useCRM,
  type Data,
  type Kind,
  type List,
  type Row,
} from "./model";

const labels: Record<string, string> = {
  name: "Name",
  industry: "Industry",
  website: "Website",
  organization_id: "Organization",
  job_title: "Job title",
  email: "Email",
  phone: "Phone",
  status: "Status",
  contact_id: "Main contact",
  stage: "Stage",
  value: "Value",
  probability: "Probability",
  close: "Close date",
  notes: "Notes",
  actual: "Actual close date",
  expected: "Expected close date",
};
const fields = {
  organizations: ["name", "industry", "website"],
  contacts: [
    "name",
    "organization_id",
    "job_title",
    "email",
    "phone",
    "status",
  ],
  deals: [
    "name",
    "organization_id",
    "contact_id",
    "stage",
    "value",
    "probability",
    "close",
  ],
};
export function source(a: Row, data: Data) {
  const kind = a.deal_id ? "deals" : "contacts";
  const id = a.deal_id || a.contact_id;
  return (
    <Link to={"/" + kind + "/" + id}>
      {data[kind].find((r) => r.id === id)?.name}
    </Link>
  );
}
function raw(data: Data, r: Row, key: string) {
  switch (key) {
    case "organization_id":
      return (
        data.organizations.find((o) => o.id === r.organization_id)?.name || ""
      );
    case "contact_id":
      return data.contacts.find((c) => c.id === r.contact_id)?.name || "";
    case "close":
      return r.actual || r.expected || "";
    case "probability":
      return Number(r.probability);
    default:
      return r[key] ?? "";
  }
}
function format(data: Data, r: Row, k: string) {
  if (k === "value") return money(r.value);
  if (k === "probability") return r.probability + "%";
  if (["close", "actual", "expected"].includes(k))
    return date(String(raw(data, r, k)));
  return String(raw(data, r, k));
}
export function CloseDate({ row }: { row: Row }) {
  const { data } = useCRM();
  return (
    <small>
      {late(row, data.dashboard.today) && (
        <>
          <AlarmClock className="alert" />
          Overdue ·{" "}
        </>
      )}
      {date(row.actual || row.expected)}
    </small>
  );
}
function Cell({ kind, row: r, k }: { kind: List; row: Row; k: string }) {
  const { data } = useCRM();
  const value = format(data, r, k);
  if (!value) return <>—</>;
  if (k === "close") return <CloseDate row={r} />;
  if (k === "name") return <Link to={"/" + kind + "/" + r.id}>{value}</Link>;
  if (k.endsWith("_id"))
    return (
      <Link
        to={
          k === "organization_id"
            ? "/organizations/" + r.organization_id
            : "/contacts/" + r.contact_id
        }
      >
        {value}
      </Link>
    );
  return <>{value}</>;
}
function Actions({ kind, r }: { kind: Kind; r: Row }) {
  const { edit, remove } = useCRM();
  return (
    <div className="actions">
      <button aria-label="Edit" onClick={() => edit(kind, r)}>
        <Pencil />
      </button>
      <button aria-label="Delete" onClick={() => remove(kind, r)}>
        <Trash2 />
      </button>
    </div>
  );
}
export function Records({ kind }: { kind: List }) {
  const [p, set] = useSearchParams();
  const { data, edit } = useCRM();
  const keys = fields[kind];
  const query = p.get("q") || "",
    status = p.get("status"),
    size = Number(p.get("size")) || 25,
    sort = p.get("sort") || "name",
    desc = p.has("desc");
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(p);
    next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    set(next, { replace: true });
  }
  const filtered = data[kind].filter(
    (r) =>
      (!status || status === r.status) &&
      keys.some((k) =>
        [format(data, r, k), raw(data, r, k)].some((s) =>
          String(s).toLowerCase().includes(query.toLowerCase()),
        ),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    page = Math.min(pages, Math.max(1, Number(p.get("page")) || 1));
  const table = createTable<Row>({
    onStateChange: () => {},
    renderFallbackValue: null,
    data: filtered,
    columns: [...keys, "id"].map((k) => ({
      id: k,
      accessorFn: (r) => raw(data, r, k),
    })),
    state: {
      pagination: { pageIndex: page - 1, pageSize: size },
      sorting: [
        { id: sort, desc },
        { id: "id", desc: false },
      ],
    },
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  return (
    <section>
      <div className="actions">
        <input
          type="search"
          placeholder={"Search " + kind}
          value={query}
          onChange={(e) => update({ q: e.target.value })}
        />
        {kind === "contacts" && (
          <select
            aria-label="Status"
            value={status || ""}
            onChange={(e) => update({ status: e.target.value })}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        <small>
          {filtered.length} {kind}
        </small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k} className={k === "value" ? "amount" : ""}>
                  <button
                    onClick={() =>
                      update({ sort: k, desc: k === sort && !desc ? "1" : "" })
                    }
                  >
                    {labels[k]}
                    {sort === k ? desc ? "↓" : "↑" : <ArrowUpDown />}
                  </button>
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map(({ original: r }) => (
              <tr key={r.id}>
                {keys.map((k) => (
                  <td className={k === "value" ? "amount" : ""} key={k}>
                    <Cell kind={kind} row={r} k={k} />
                  </td>
                ))}
                <td>
                  <Actions kind={kind} r={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length &&
        (data[kind].length ? (
          <p>
            No matches. <button onClick={() => set({})}>Clear search</button>
          </p>
        ) : (
          <p>
            No {kind} yet.{" "}
            <button onClick={() => edit(kind)}>Create {singular[kind]}</button>
          </p>
        ))}
      <footer>
        <select
          aria-label="Rows per page"
          value={size}
          onChange={(e) => update({ size: e.target.value })}
        >
          {[25, 50, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <button
          disabled={page === 1}
          onClick={() => update({ page: String(page - 1) })}
        >
          Previous
        </button>
        {page} / {pages}
        <button
          disabled={page >= pages}
          onClick={() => update({ page: String(page + 1) })}
        >
          Next
        </button>
      </footer>
    </section>
  );
}
export function Completion({ a }: { a: Row }) {
  const { refresh, notify } = useCRM();
  const [failed, setFailed] = useState(false);
  async function toggle() {
    try {
      await api("activities/" + a.id + "/completion", "PATCH", {
        done: !a.completed,
      });
      setFailed(false);
      await refresh();
      notify(a.completed ? "Reopened" : "Completed");
    } catch {
      setFailed(true);
    }
  }
  return (
    <button
      className="check"
      title={a.completed ? "Reopen" : "Mark done"}
      aria-label={a.completed ? "Reopen" : "Mark done"}
      onClick={toggle}
    >
      {failed ? "Retry" : a.completed ? <Undo2 /> : <Check />}
    </button>
  );
}
export function Detail({ kind, row }: { kind: List; row: Row }) {
  const { data, edit, remove } = useCRM();
  const [items, setItems] = useState<Row[]>(),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    if (kind !== "organizations")
      api(kind + "/" + row.id + "/timeline")
        .then((v) => {
          if (active) {
            setItems(v);
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    return () => {
      active = false;
    };
  }, [data, kind, row.id]);
  const keys = fields[kind]
    .filter((k) => k !== "close")
    .concat(
      kind === "organizations"
        ? ["notes"]
        : kind === "deals"
          ? ["expected", "actual"]
          : [],
    );
  const log = () =>
    edit("activities", {
      [kind === "contacts" ? "contact_id" : "deal_id"]: row.id,
    });
  return (
    <div className="details">
      <section>
        <h2>Details</h2>
        <dl>
          {keys.map((k) => (
            <React.Fragment key={k}>
              <dt>{labels[k]}</dt>
              <dd>
                <Cell kind={kind} row={row} k={k} />
              </dd>
            </React.Fragment>
          ))}
        </dl>
        <button onClick={() => remove(kind, row)}>
          Delete {singular[kind]}
        </button>
      </section>
      {kind === "organizations" ? (
        <div>
          {(["contacts", "deals"] as const).map((list) => {
            const linked = data[list].filter(
              (r) => r.organization_id === row.id,
            );
            return (
              <section key={list}>
                <div className="row">
                  <h2>{list === "contacts" ? "Contacts" : "Deals"}</h2>
                  <button
                    onClick={() => edit(list, { organization_id: row.id })}
                  >
                    Add {singular[list]}
                  </button>
                </div>
                {linked.map((r) => (
                  <p key={r.id}>
                    <Cell kind={list} row={r} k="name" />
                  </p>
                ))}
                {!linked.length && <p>No linked {list} yet.</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <section>
          <div className="row">
            <h2>Timeline</h2>
            <button className="primary" onClick={log}>
              Log activity
            </button>
          </div>
          {failed ? (
            <p role="alert">
              Timeline unavailable.{" "}
              <button onClick={() => location.reload()}>Retry</button>
            </p>
          ) : !items ? (
            "Loading…"
          ) : !items.length ? (
            "Log an activity to start this timeline."
          ) : (
            items.map((a) => (
              <article key={a.kind + a.id}>
                <div className="row">
                  <strong>{a.kind}</strong>
                  <small>
                    {new Date(a.occurred).toLocaleString("en-US", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </small>
                  {a.kind !== "Stage" && <Actions kind="activities" r={a} />}
                </div>
                {a.description}
                {a.actual && " · " + date(a.actual)}
                {a.deal_id && kind === "contacts" && <> · {source(a, data)}</>}
                {a.due && (
                  <p>
                    <Completion a={a} />{" "}
                    {a.completed
                      ? "Completed " + date(a.completed)
                      : "Due " + date(a.due)}
                  </p>
                )}
              </article>
            ))
          )}
        </section>
      )}
    </div>
  );
}
