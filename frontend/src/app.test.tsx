// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./app";

const today = "2026-12-27";
const firm = {
  id: 1,
  name: "Atlas",
  industry: "Tech",
  website: "",
  notes: "Key account",
};
const rival = { ...firm, id: 2, name: "Beacon" };
const contact = {
  id: 1,
  name: "Ava",
  organization_id: 1,
  email: "ava@example.invalid",
  status: "Customer",
};
const deal = {
  id: 1,
  name: "Pilot",
  organization_id: 1,
  contact_id: 1,
  value: 12345,
  probability: "10",
  stage: "New",
  position: 0,
  expected: "2026-12-26",
};
const closed = {
  ...deal,
  id: 2,
  name: "Renewal",
  stage: "Won",
  probability: "100",
  actual: today,
  contact_id: null,
};
const note = {
  id: 1,
  deal_id: 1,
  kind: "Call",
  description: "Follow up with Ava",
  due: today,
  occurred: today + "T12:53:22.187Z",
};
const stageEvent = {
  ...note,
  kind: "Stage",
  description: "Won the deal",
  due: null,
  actual: today,
};
const dashboard = {
  today,
  followups: [note],
  funnel: {
    New: 12345,
    Qualified: 0,
    Proposal: 0,
    Negotiation: 0,
    Won: 12345,
    Lost: 0,
  },
  recent: [stageEvent, { ...note, deal_id: null, contact_id: 1 }],
  months: { "2026-12": { value: 12345, expected: 0, count: 1 } },
};

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const fetchMock =
  vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();

function workspace(path: string) {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return user;
}

const button = (name: string) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const field = (name: string) => dialog().getByLabelText(new RegExp(name, "i"));

// jsdom does not implement the modal dialog methods.
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    this.open = false;
  },
});

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async (path) => {
    switch (path) {
      case "/api/organizations":
        return response({ items: [firm, rival] });
      case "/api/contacts":
        return response({ items: [contact] });
      case "/api/deals":
        return response({ items: [deal, closed] });
      case "/api/dashboard":
        return response(dashboard);
      case "/api/contacts/1/timeline":
        return response([{ ...note, completed: today }, stageEvent]);
      case "/api/deals/1/timeline":
        return response([note]);
      case "/api/deals/2/timeline":
        return response([]);
      default:
        return response({ detail: "Unexpected request" }, 500);
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("loads a workspace, recovers from service failure and navigates to records", async () => {
  fetchMock.mockRejectedValueOnce(Error("offline"));
  const user = workspace("/");
  expect(screen.getByText("Loading workspace…")).toBeTruthy();
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /Unable to load records/,
  );
  await user.click(button("Retry"));
  expect(await screen.findByText("Follow-ups")).toBeTruthy();
  expect(screen.getByRole("group", { name: "2026-12 $123.45" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "2026-12 1" })).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "View Proposal pipeline" })
      .getAttribute("href"),
  ).toBe("/pipeline#Proposal");
  await user.click(screen.getByRole("link", { name: "Organizations" }));
  await user.click(screen.getByRole("link", { name: "Atlas" }));
  expect(screen.getByText("Key account")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Pilot" })).toBeTruthy();
  await user.click(
    within(screen.getByRole("complementary")).getByRole("link", {
      name: "Organizations",
    }),
  );
  await user.click(screen.getByRole("link", { name: "Beacon" }));
  expect(screen.getByText("No linked contacts yet.")).toBeTruthy();
});

it("filters, sorts and pages records with URL-controlled table state", async () => {
  const contacts = Array.from({ length: 26 }, (_, index) => ({
    ...contact,
    id: index + 1,
    name: "Contact " + String(index + 1).padStart(2, "0"),
    status: index === 25 ? "Lead" : "Customer",
  }));
  fetchMock
    .mockResolvedValueOnce(response({ items: [firm] }))
    .mockResolvedValueOnce(response({ items: contacts }));
  const user = workspace("/contacts");
  expect(await screen.findByRole("link", { name: "Contact 01" })).toBeTruthy();
  await user.click(button("Next"));
  expect(screen.getByRole("link", { name: "Contact 26" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Contact 01" })).toBeNull();
  await user.click(button("Previous"));
  await user.click(screen.getByRole("button", { name: /Name/ }));
  expect(
    within(screen.getAllByRole("row")[1]).getByRole("link", {
      name: "Contact 26",
    }),
  ).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("Rows per page"), "50");
  await user.selectOptions(screen.getByLabelText("Status"), "Lead");
  expect(screen.getAllByRole("row")).toHaveLength(2);
  await user.type(screen.getByRole("searchbox"), "unknown");
  await user.click(button("Clear search"));
  expect(screen.getByRole("link", { name: "Contact 01" })).toBeTruthy();
});

it("marks a follow-up done, allows retry, and reopens it from a contact timeline", async () => {
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (path, init) => {
    if (path === "/api/activities/1/completion") {
      if (fetchMock.mock.calls.filter(([url]) => url === path).length === 1)
        return response({}, 500);
      return response({ done: JSON.parse(String(init?.body)).done });
    }
    return normal(path, init);
  });
  const user = workspace("/");
  await user.click(await screen.findByRole("button", { name: "Mark done" }));
  expect(await screen.findByText("Retry")).toBeTruthy();
  await user.click(button("Mark done"));
  expect((await screen.findByRole("status")).textContent).toBe("Completed");
  await user.click(screen.getByRole("link", { name: "Ava" }));
  expect(
    await screen.findByText("Won the deal", { exact: false }),
  ).toBeTruthy();
  await user.click(button("Reopen"));
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("Reopened"),
  );
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/activities/1/completion",
    expect.objectContaining({ method: "PATCH", body: '{"done":false}' }),
  );
});

it("validates and confirms a duplicate organization while preserving draft and focus", async () => {
  const user = workspace("/organizations");
  const add = await screen.findByRole("button", { name: "Add organization" });
  await user.click(add);
  expect(document.activeElement).toBe(field("Name"));
  await user.click(dialog().getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert").textContent).toBe("Required");
  await user.type(field("Name"), "atlas");
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  await user.click(button("Keep editing"));
  expect((field("Name") as HTMLInputElement).value).toBe("atlas");
  await user.click(button("Save"));
  expect(screen.getByRole("alert").textContent).toBe(
    "Another record has this name.",
  );
  fetchMock.mockResolvedValueOnce(response(firm));
  await user.click(button("Save anyway"));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/organizations?confirmed=true",
    expect.objectContaining({ method: "POST", body: '{"name":"atlas"}' }),
  );
  expect((await screen.findByRole("status")).textContent).toBe("Saved");
  expect(document.activeElement).toBe(add);
});

it("checks deal fields, stage defaults and main-contact reassignment", async () => {
  const user = workspace("/deals/1");
  await user.click(await screen.findByRole("button", { name: "Edit deal" }));
  await user.selectOptions(field("Organization"), "2");
  expect((field("Main contact") as HTMLSelectElement).value).toBe("");
  await user.selectOptions(field("Organization"), "1");
  expect((field("Main contact") as HTMLSelectElement).value).toBe("1");
  await user.selectOptions(field("Stage"), "Won");
  expect((field("Actual close date") as HTMLInputElement).value).toBe(today);
  await user.selectOptions(field("Stage"), "New");
  expect((field("Probability") as HTMLInputElement).value).toBe("10");
  await user.clear(field("Probability"));
  await user.click(button("Save"));
  expect(screen.getByRole("alert").textContent).toMatch(/percentage/);
  await user.type(field("Probability"), "33");
  await user.clear(field("Value"));
  await user.type(field("Value"), "0.001");
  await user.click(button("Save"));
  expect(screen.getByRole("alert").textContent).toMatch(/amount/);
  await user.selectOptions(field("Organization"), "2");
  await user.click(button("Save"));
  expect(screen.getByRole("alert").textContent).toMatch(
    /previous main contact/,
  );
  await user.click(button("Cancel"));
  await user.click(button("Discard changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("retries saving an edited activity without losing its exact timestamp", async () => {
  const user = workspace("/deals/1");
  await screen.findByText(note.description);
  await user.click(button("Edit"));
  await user.clear(field("Description"));
  await user.click(button("Save"));
  expect(screen.getByRole("alert").textContent).toBe("Required");
  await user.type(field("Description"), "Send revised proposal");
  fetchMock.mockRejectedValueOnce(Error("offline"));
  await user.click(button("Save"));
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /Connection failed/,
  );
  fetchMock.mockResolvedValueOnce(response(note));
  await user.click(button("Save"));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/activities/1",
    expect.objectContaining({
      method: "PATCH",
      body: expect.stringContaining(note.occurred),
    }),
  );
  expect((await screen.findByRole("status")).textContent).toBe("Saved");
});

it("rechecks a stale deletion preview before deleting and returning to the list", async () => {
  const user = workspace("/organizations/2");
  await screen.findByText("No linked contacts yet.");
  fetchMock.mockRejectedValueOnce(Error("offline"));
  await user.click(button("Delete organization"));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Could not check linked records",
  );
  fetchMock.mockResolvedValueOnce(
    response({ message: "Detach no contacts.", revision: "first" }),
  );
  await user.click(button("Retry"));
  await screen.findByText("Detach no contacts.");
  fetchMock
    .mockResolvedValueOnce(
      response({ detail: { message: "Records changed" } }, 409),
    )
    .mockResolvedValueOnce(
      response({ message: "Detach one contact.", revision: "second" }),
    );
  await user.click(button("Delete"));
  await screen.findByText("Detach one contact.");
  expect((await screen.findByRole("alert")).textContent?.trim()).toBe(
    "Records changed",
  );
  fetchMock.mockResolvedValueOnce(response({ deleted: 2 }));
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/organizations/2?confirmed=true&revision=second",
    expect.objectContaining({ method: "DELETE" }),
  );
  expect((await screen.findByRole("status")).textContent).toBe("Deleted");
  expect(
    await screen.findByRole("heading", { name: "Organizations" }),
  ).toBeTruthy();
});

it("rolls back a failed move and avoids replaying a move already saved by the server", async () => {
  const user = workspace("/pipeline");
  await user.click(await screen.findByRole("button", { name: "Toggle Won" }));
  expect(screen.queryByRole("link", { name: "Renewal" })).toBeNull();
  await user.click(button("Move Pilot"));
  expect(document.activeElement).toBe(screen.getByLabelText("Destination"));
  await user.selectOptions(screen.getByLabelText("Destination"), "Proposal");
  await user.selectOptions(screen.getByLabelText("Position"), "0");
  fetchMock.mockRejectedValueOnce(Error("response lost"));
  await user.click(button("Move here"));
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /Previous order restored/,
  );
  fetchMock.mockResolvedValueOnce(
    response({ items: [{ ...deal, stage: "Proposal" }, closed] }),
  );
  await user.click(button("Retry"));
  expect((await screen.findByRole("status")).textContent).toBe("Deal moved");
  expect(
    fetchMock.mock.calls.filter(([path]) => path.endsWith("/move")),
  ).toHaveLength(1);
  await user.click(button("Move Pilot"));
  await user.click(button("Cancel"));
  expect(screen.queryByRole("button", { name: "Move here" })).toBeNull();
});

it("distinguishes empty collections, missing records and timeline failures", async () => {
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (path, init) => {
    if (path === "/api/organizations") return response({ items: [] });
    if (path === "/api/deals/1/timeline") return response({}, 500);
    return normal(path, init);
  });
  const user = workspace("/organizations/100");
  expect(await screen.findByText(/Record unavailable/)).toBeTruthy();
  await user.click(screen.getAllByRole("link", { name: "Organizations" })[0]);
  expect(
    screen.getByRole("button", { name: "Create organization" }),
  ).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Deals" }));
  expect(screen.getByText("Overdue", { exact: false })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Pilot" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /Timeline unavailable/,
  );
  await user.click(screen.getAllByRole("link", { name: "Deals" })[0]);
  await user.click(screen.getByRole("link", { name: "Renewal" }));
  expect(
    await screen.findByText("Log an activity to start this timeline."),
  ).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(
    fetchMock.mock.calls.filter(([path]) => path === "/api/dashboard"),
  ).toHaveLength(2);
});
