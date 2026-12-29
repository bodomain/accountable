import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLocation } from "react-router";

import { mockApi, renderApp, user } from "../test-utils";
import { SearchBox } from "./SearchBox";

function Address() {
  return <output data-testid="address">{useLocation().pathname}</output>;
}

function show(routes: Record<string, unknown>) {
  const calls = mockApi(routes);
  renderApp(
    <>
      <SearchBox />
      <Address />
    </>,
  );
  return calls;
}

function input() {
  return screen.getByRole("combobox", { name: "Search organizations, contacts and deals" }) as HTMLInputElement;
}

function type(value: string) {
  fireEvent.change(input(), { target: { value } });
}

const EMPTY = { organizations: [], contacts: [], deals: [] };

describe("the search box", () => {
  it("asks the backend as you type with the query as written", async () => {
    const calls = show({
      "GET /search?q=HarBor": {
        organizations: [{ id: 1, name: "Harbor & Pine" }],
        contacts: [],
        deals: [],
      },
    });
    expect(screen.getByPlaceholderText("Search organizations, contacts and deals")).toBeTruthy();
    type("HarBor");
    await screen.findByRole("option", { name: "Harbor & Pine" });
    expect(calls.map((call) => call.path)).toEqual(["/search?q=HarBor"]);
  });

  it("does not ask anything for a blank search", () => {
    const calls = show({});
    type("");
    type("   ");
    expect(calls).toEqual([]);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("groups results as Organizations, Contacts and Deals with a contact's or deal's organization", async () => {
    show({
      "GET /search?q=a": {
        organizations: [{ id: 1, name: "Harbor & Pine" }],
        contacts: [{ id: 2, name: "Sam Carter", organization_name: "Harbor & Pine" }],
        deals: [{ id: 3, name: "Annual support", organization_name: "Lantern Hotels" }],
      },
    });
    type("a");
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByRole("group", { name: "Organizations" })).toBeTruthy();
    expect(within(listbox).getByRole("group", { name: "Contacts" })).toBeTruthy();
    expect(within(listbox).getByRole("group", { name: "Deals" })).toBeTruthy();
    expect(within(listbox).getByRole("option", { name: /Sam Carter/ })).toBeTruthy();
    expect(within(listbox).getByRole("option", { name: /Annual support/ })).toBeTruthy();
  });

  it("shows at most ten results of each kind", async () => {
    show({
      "GET /search?q=match": {
        organizations: Array.from({ length: 12 }, (_, index) => ({ id: index + 1, name: `Org ${index + 1}` })),
        contacts: Array.from({ length: 12 }, (_, index) => ({
          id: index + 1,
          name: `Contact ${index + 1}`,
          organization_name: null,
        })),
        deals: Array.from({ length: 12 }, (_, index) => ({
          id: index + 1,
          name: `Deal ${index + 1}`,
          organization_name: null,
        })),
      },
    });
    type("match");
    const listbox = await screen.findByRole("listbox");
    for (const group of ["Organizations", "Contacts", "Deals"]) {
      expect(within(listbox).getByRole("group", { name: group }).querySelectorAll('[role="option"]')).toHaveLength(10);
    }
  });

  it("ignores an older reply that arrives after a newer one", async () => {
    let releaseFirst: (value: unknown) => void = () => {};
    const first = new Promise((resolve) => {
      releaseFirst = resolve;
    });
    show({
      "GET /search?q=ho": () => first as Promise<{ body: unknown }>,
      "GET /search?q=hou": {
        organizations: [{ id: 2, name: "Second result" }],
        contacts: [],
        deals: [],
      },
    });
    type("ho");
    type("hou");
    await screen.findByRole("option", { name: "Second result" });
    await act(async () => {
      releaseFirst({ body: { organizations: [{ id: 1, name: "First result" }], contacts: [], deals: [] } });
      await first;
    });
    expect(screen.queryByRole("option", { name: "First result" })).toBeNull();
    expect(screen.getByRole("option", { name: "Second result" })).toBeTruthy();
  });

  it("opens a record when clicked", async () => {
    show({
      "GET /search?q=harbor": {
        organizations: [{ id: 7, name: "Harbor & Pine" }],
        contacts: [],
        deals: [],
      },
    });
    type("harbor");
    const option = await screen.findByRole("option", { name: "Harbor & Pine" });
    expect(option.getAttribute("href")).toBe("/organizations/7");
    await user().click(option);
    expect(screen.getByTestId("address").textContent).toBe("/organizations/7");
    expect(input().value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("moves through results with the arrow keys and opens the highlighted one with Enter", async () => {
    show({
      "GET /search?q=sam": {
        organizations: [{ id: 1, name: "Harbor & Pine" }],
        contacts: [
          { id: 2, name: "Sam Carter", organization_name: "Harbor & Pine" },
          { id: 3, name: "Sam Smith", organization_name: null },
        ],
        deals: [],
      },
    });
    type("sam");
    await screen.findByRole("option", { name: /Sam Carter/ });
    const combo = input();
    combo.focus();

    fireEvent.keyDown(combo, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Harbor & Pine" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(combo, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /Sam Carter/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(combo, { key: "ArrowUp" });
    expect(screen.getByRole("option", { name: "Harbor & Pine" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(combo, { key: "ArrowDown" });
    fireEvent.keyDown(combo, { key: "Enter" });
    expect(screen.getByTestId("address").textContent).toBe("/contacts/2");
  });

  it("clears and closes on Escape, and closes when clicking outside", async () => {
    show({
      "GET /search?q=pine": {
        organizations: [{ id: 1, name: "Harbor & Pine" }],
        contacts: [],
        deals: [],
      },
    });
    type("pine");
    await screen.findByRole("listbox");
    const combo = input();
    fireEvent.keyDown(combo, { key: "Escape" });
    expect(combo.value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();

    type("pine");
    await screen.findByRole("listbox");
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input().value).toBe("pine");
  });

  it("says No matches without an error when nothing matches", async () => {
    show({ "GET /search?q=zzz": EMPTY });
    type("zzz");
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByText("No matches.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reopens on focus after an outside click", async () => {
    show({
      "GET /search?q=pine": {
        organizations: [{ id: 1, name: "Harbor & Pine" }],
        contacts: [],
        deals: [],
      },
    });
    type("pine");
    await screen.findByRole("listbox");
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    fireEvent.focus(input());
    expect(screen.getByRole("listbox")).toBeTruthy();
  });
});
