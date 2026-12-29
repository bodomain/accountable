import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";

import { queryDefaults } from "./App";
import { STAGES } from "./crm/deals";
import type { Stage } from "./crm/queries";
import { TEST_AUTH_SESSION, TEST_AUTH_STORAGE_KEY, initAuth } from "./lib/auth";
import type { AccountableConfig } from "./lib/api";

export const META = {
  stages: [
    { key: "new", name: "New", probability: 5, open: true },
    { key: "qualified", name: "Qualified", probability: 20, open: true },
    { key: "proposal", name: "Proposal", probability: 40, open: true },
    { key: "negotiation", name: "Negotiation", probability: 70, open: true },
    { key: "won", name: "Won", probability: 100, open: false },
    { key: "lost", name: "Lost", probability: 0, open: false },
  ],
  statuses: ["lead", "qualified", "customer"],
  activity_types: ["note", "call", "email"],
};

export type Call = {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
};

export const TEST_CONFIG: AccountableConfig = {
  supabaseUrl: "",
  supabasePublishableKey: "",
  testAuth: true,
  testToken: TEST_AUTH_SESSION.token,
};

/** The script the backend's /config.js serves, for tests that start the app. */
export function configScript(overrides: Partial<AccountableConfig> = {}) {
  return `window.AccountableConfig = ${JSON.stringify({ ...TEST_CONFIG, ...overrides })};`;
}

export async function signedInTestUser() {
  localStorage.setItem(TEST_AUTH_STORAGE_KEY, JSON.stringify(TEST_AUTH_SESSION));
  await initAuth(TEST_CONFIG);
}

export async function signedOutTestUser() {
  localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
  await initAuth(TEST_CONFIG);
}

type HandlerResult = { status?: number; body?: unknown; contentType?: string };
type Handler = (body: unknown) => HandlerResult | Promise<HandlerResult>;

function headersRecord(init: RequestInit): Record<string, string> {
  if (!init.headers) return {};
  if (init.headers instanceof Headers) {
    return Object.fromEntries(init.headers.entries());
  }
  if (Array.isArray(init.headers)) {
    return Object.fromEntries(init.headers);
  }
  const record: Record<string, string> = {};
  for (const [name, value] of Object.entries(init.headers)) {
    if (typeof value === "string") record[name] = value;
  }
  return record;
}

/** Stands in for the backend. Keys are "METHOD /path". Returns the calls made. */
export function mockApi(routes: Record<string, unknown | Handler>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(/^\/api/, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const headers = headersRecord(init);
    const call = { method, path, body } as Call;
    Object.defineProperty(call, "headers", { value: headers, enumerable: false });
    calls.push(call);
    const route = routes[`${method} ${path}`];
    if (route === undefined) {
      return new Response(JSON.stringify({ detail: "No route in the test" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      });
    }
    const answer = typeof route === "function" ? await (route as Handler)(body) : { body: route };
    if (answer.status === 204) return new Response(null, { status: 204 });
    if (path === "/config.js" && typeof answer.body === "string") {
      return new Response(answer.body, {
        status: answer.status ?? 200,
        headers: { "content-type": "application/javascript" },
      });
    }
    return new Response(JSON.stringify(answer.body), {
      status: answer.status ?? 200,
      headers: { "content-type": answer.contentType ?? "application/json" },
    });
  });
  return calls;
}

export function renderApp(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: queryDefaults });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

export function user() {
  // Radix sets pointer-events on the body while a dialog is open.
  return userEvent.setup({ pointerEventsCheck: 0 });
}

// The board's layout. jsdom lays nothing out, so dnd-kit would find every card and
// column at 0,0. This gives the board a plain layout: six columns side by side,
// each with its cards stacked under a header.
export const COLUMN_WIDTH = 200;
const CARD_WIDTH = 190;
const HEADER_HEIGHT = 150;
const LIST_HEIGHT = 700;
const LIST_PADDING = 8;
const CARD_HEIGHT = 100;
const CARD_STEP = 108;

function offsetInList(card: HTMLElement): number {
  const cards = [...card.parentElement!.querySelectorAll("[data-deal-id]")];
  return LIST_PADDING + cards.indexOf(card) * CARD_STEP;
}

function layOut(element: HTMLElement): DOMRect {
  // The card that follows the pointer, which dnd-kit places with inline styles.
  const lifted = element.closest<HTMLElement>('[style*="position: fixed"]');
  if (lifted) {
    const { left, top, width, height } = lifted.style;
    return new DOMRect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
  }
  const column = element.closest<HTMLElement>('section[data-testid^="column-"]');
  if (!column) return new DOMRect();
  const left = STAGES.indexOf(column.dataset.testid!.replace("column-", "") as Stage) * COLUMN_WIDTH;
  const card = element.closest<HTMLElement>("[data-deal-id]");
  if (card) return new DOMRect(left, HEADER_HEIGHT + offsetInList(card), CARD_WIDTH, CARD_HEIGHT);
  return new DOMRect(left, HEADER_HEIGHT, CARD_WIDTH, LIST_HEIGHT);
}

/** Lays the board out until the test ends, when vitest's restoreMocks undoes it. */
export function layOutBoard() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return layOut(this);
  });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? offsetInList(this) : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? CARD_HEIGHT : 0;
  });
}

/** The middle of an element, where a pointer would press it. */
export function middleOf(element: HTMLElement) {
  const { left, top, width, height } = layOut(element);
  return { clientX: left + width / 2, clientY: top + height / 2 };
}
