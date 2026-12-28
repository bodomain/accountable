import Decimal from "decimal.js";
import { createContext, useContext } from "react";
export const stages = [
  "New",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
];
export const probabilities = [10, 25, 50, 75, 100, 0];
export const stageColors = [
  "var(--green)",
  "var(--marigold)",
  "var(--coral)",
  "var(--stage-negotiation)",
  "var(--green)",
  "var(--raspberry)",
];
export const statuses = ["Lead", "Qualified", "Customer"];
export const resources = ["organizations", "contacts", "deals"] as const;
export type List = (typeof resources)[number];
export type Kind = List | "activities";
export type Row = {
  id: number;
  name: string;
  organization_id: number;
  contact_id: number;
  deal_id: number;
  value: number;
  probability: string;
  stage: string;
  expected: string;
  actual: string;
  position: number;
  status: string;
  kind: string;
  description: string;
  due: string;
  completed: string;
  occurred: string;
  [key: string]: string | number;
};
export type Summary = { value: number; expected: number; count: number };
export type Dashboard = {
  today: string;
  months: Record<string, Summary>;
  funnel: Record<string, number>;
  recent: Row[];
  followups: Row[];
};
export type Data = Record<List, Row[]> & { dashboard: Dashboard };
export const singular = {
  organizations: "organization",
  contacts: "contact",
  deals: "deal",
  activities: "activity",
};
export type Editor = { kind: Kind; row: Partial<Row> };
export type Workspace = {
  data: Data;
  edit: (kind: Kind, row?: Partial<Row>) => void;
  remove: (kind: Kind, r: Row) => void;
  refresh: () => Promise<void>;
  notify: (msg: string) => void;
};
export const Context = createContext<Workspace | null>(null);
export function useCRM() {
  return useContext(Context)!;
}
export const money = (value: number) =>
  (value / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const date = (v: string) =>
  v
    ? new Date(v + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No close date";
export function local(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function group(due: string, today: string) {
  const days = (Date.parse(due) - Date.parse(today)) / 86400000;
  return days < 0
    ? "Overdue"
    : days === 0
      ? "Today"
      : days <= 7
        ? "Upcoming"
        : "";
}
export const closed = (stage: string) => stages.indexOf(stage) >= 4;
export const late = (r: Row, today: string) =>
  !closed(r.stage) && r.expected && r.expected < today;
export function cents(input: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(input.trim())) return null;
  const v = new Decimal(input.trim()).times(100).toNumber();
  return Number.isSafeInteger(v) ? v : null;
}
export function totals(deals: Row[]) {
  let value = 0,
    expected = new Decimal(0);
  for (const d of deals) {
    value += d.value;
    expected = expected.plus(
      new Decimal(d.value)
        .times(d.stage === "Won" ? 100 : d.stage === "Lost" ? 0 : d.probability)
        .div(100),
    );
  }
  return {
    value,
    expected: expected.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    count: deals.length,
  };
}
export const column = (rows: Row[], stage: string) =>
  rows.filter((r) => r.stage === stage).sort((a, b) => a.position - b.position);
export function preview(
  rows: Row[],
  id: number,
  stage: string,
  index: number,
  today: string,
) {
  const card = rows.find((d) => d.id === id)!;
  const next =
    card.stage === stage
      ? card
      : {
          ...card,
          stage,
          probability: String(probabilities[stages.indexOf(stage)]),
          actual: closed(stage) ? today : "",
        };
  const result = rows.filter((d) => d.id !== id);
  const dest = column(result, stage);
  dest.splice(index, 0, next);
  return [
    ...result.filter((d) => d.stage !== stage),
    ...dest.map((d, position) => ({ ...d, position })),
  ];
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public field?: string,
  ) {
    super(message);
  }
}
export async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))).detail;
    throw new ApiError(
      detail?.message ||
        (typeof detail === "string" ? detail : "Could not save. Try again."),
      res.status,
      detail?.field,
    );
  }
  return res.json();
}
export async function read(kind: List): Promise<Row[]> {
  return (await api(kind)).items;
}
