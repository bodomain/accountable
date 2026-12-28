import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, expect, type Locator, type Page } from "@playwright/test";
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("ERR_FAILED"))
      errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const themeButton = (p: Page) =>
  p.getByRole("button", { name: /^(Dark|Light) mode$/ });
async function save(p: Page) {
  await button(p, "Save").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
}

function luminance(color: string) {
  const [red, green, blue] = color.match(/\d+(?:\.\d+)?/g)!.map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

async function expectReadable(
  text: Locator,
  surface = text,
  property: "color" | "fill" = "color",
) {
  const foreground = await text.evaluate(
    (el, property) => getComputedStyle(el)[property],
    property,
  );
  const background = await surface.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  const a = luminance(foreground);
  const b = luminance(background);
  expect(
    (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
  ).toBeGreaterThanOrEqual(4.5);
}

test("dark mode defaults to light and restores both choices after reload", async ({
  page: p,
}) => {
  await p.emulateMedia({ colorScheme: "dark" });
  await p.goto("/");
  const toggle = themeButton(p);
  const root = p.locator("html");
  const title = p.getByRole("heading", { name: "Dashboard" });
  await expect(toggle).toHaveAccessibleName("Dark mode");
  await expect(root).toHaveCSS("background-color", "rgb(240, 244, 245)");
  await expect(title).toHaveCSS("color", "rgb(7, 59, 76)");

  await button(p, "Add deal").focus();
  await p.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await p.keyboard.press("Space");
  await expect(toggle).toHaveAccessibleName("Light mode");
  await expect(toggle).toBeFocused();
  await expect(root).toHaveCSS("background-color", "rgb(4, 35, 46)");
  await expect(title).toHaveCSS("color", "rgb(205, 216, 219)");

  await p.reload();
  await expect(toggle).toHaveAccessibleName("Light mode");
  await expect(root).toHaveCSS("background-color", "rgb(4, 35, 46)");

  await toggle.press("Enter");
  await expect(toggle).toHaveAccessibleName("Dark mode");
  await expect(root).toHaveCSS("background-color", "rgb(240, 244, 245)");
  await p.reload();
  await expect(toggle).toHaveAccessibleName("Dark mode");
  await expect(root).toHaveCSS("background-color", "rgb(240, 244, 245)");
});

test("an invalid saved theme falls back to light", async ({ page: p }) => {
  await p.addInitScript(() =>
    localStorage.setItem("accountable-theme", "sepia"),
  );
  await p.goto("/");
  await expect(button(p, "Dark mode")).toHaveAccessibleName("Dark mode");
  await expect(p.locator("html")).toHaveCSS(
    "background-color",
    "rgb(240, 244, 245)",
  );
});

test("dark mode can switch when browser storage is unavailable", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage unavailable", "SecurityError");
      },
    });
  });
  await p.goto("/");
  const toggle = themeButton(p);
  await expect(toggle).toHaveAccessibleName("Dark mode");
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Light mode");
  await expect(p.locator("html")).toHaveCSS(
    "background-color",
    "rgb(4, 35, 46)",
  );
  await p.reload();
  await expect(toggle).toHaveAccessibleName("Dark mode");
});

test("the theme applies across routes, record details and editors", async ({
  page: p,
}) => {
  await p.goto("/");
  const toggle = themeButton(p);
  await toggle.click();
  const panels = p.locator("main section");
  const darkPanel = "rgb(16, 47, 57)";
  const lightPanel = "rgb(255, 255, 255)";
  await expect(panels.first()).toHaveCSS("background-color", darkPanel);
  const rail = p.locator("aside");
  await expect(rail).toHaveCSS("background-color", "rgb(7, 59, 76)");

  for (const [section, path] of [
    ["Organizations", "organizations"],
    ["Contacts", "contacts"],
    ["Deals", "deals"],
  ]) {
    await rail.getByRole("link", { name: section, exact: true }).click();
    await expect(toggle).toHaveAccessibleName("Light mode");
    await expect(panels.first()).toHaveCSS("background-color", darkPanel);
    await p.locator(`tbody a[href^="/${path}/"]`).first().click();
    await expect(toggle).toHaveAccessibleName("Light mode");
    await expect(panels.first()).toHaveCSS("background-color", darkPanel);
  }

  await button(p, "Edit deal").click();
  const drawer = p.getByRole("dialog");
  await expect(drawer).toHaveCSS("background-color", darkPanel);
  await expectReadable(drawer.getByLabel("Name"));
  await p.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await toggle.press("Enter");
  await rail.getByRole("link", { name: "Pipeline", exact: true }).click();
  await expect(toggle).toHaveAccessibleName("Dark mode");
  const card = p.locator(".card").first();
  await expect(card).toHaveCSS("background-color", lightPanel);
  await toggle.click();
  await expect(card).toHaveCSS("background-color", darkPanel);
  await expectReadable(card);
});

test("dashboard charts stay readable and keep their values in both themes", async ({
  page: p,
}) => {
  await p.goto("/");
  const toggle = themeButton(p);
  const panel = p.locator("section").filter({
    has: p.getByRole("heading", { name: "Revenue won" }),
  });
  const chart = panel.getByRole("group");
  await expect(chart).toHaveAttribute("aria-label", /\$[\d,.]+/);
  const values = await chart.getAttribute("aria-label");
  const tooltip = panel.locator(".recharts-default-tooltip");

  for (const dark of [false, true]) {
    await expect(toggle).toHaveAccessibleName(
      dark ? "Light mode" : "Dark mode",
    );
    await expect(chart).toHaveAttribute("aria-label", values!);
    await expectReadable(
      chart.locator(".recharts-cartesian-axis-tick-value").first(),
      panel,
      "fill",
    );
    await chart.getByRole("application").hover();
    await expect(tooltip).toBeVisible();
    await expect
      .poll(() =>
        tooltip.evaluate((element) => {
          const panel = element.closest("section")!.getBoundingClientRect();
          const tooltip = element.getBoundingClientRect();
          return tooltip.top >= panel.top && tooltip.top < panel.bottom;
        }),
      )
      .toBe(true);
    await expect(tooltip).toContainText(/Revenue won\s*:\s*\$[\d,.]+/);
    await expectReadable(tooltip.locator(".recharts-tooltip-item"), tooltip);
    if (!dark) await toggle.click();
  }

  const plot = chart.getByRole("application");
  await p.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await plot.focus();
  await p.keyboard.press("ArrowRight");
  await expect(tooltip).toBeVisible();
});

test("dashboard, offline fonts and follow-up history", async ({ page: p }) => {
  await p.goto("/");
  await expect(p.getByText("Today", { exact: false }).first()).toBeInViewport();
  await expect(p.locator(".groups h3").first()).toBeInViewport();
  await expect(p.locator(".chart svg")).toHaveCount(2);
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(
      () =>
        document.fonts.check("14px Instrument") &&
        document.fonts.check("12px Jet"),
    ),
  ).toBeTruthy();
  await button(p, "Mark done").first().click();
  await expect(button(p, "Mark done")).toHaveCount(6);
  await p.goto("/deals/1");
  await button(p, "Reopen").click();
  await expect(button(p, "Mark done")).toHaveCount(1);
});
test("list navigation, filters and drawers", async ({ page: p }) => {
  await p.goto("/contacts");
  await button(p, "Next").click();
  await p.locator("tbody a").first().click();
  await p.goBack();
  await expect(p.getByText("2 / 2")).toBeVisible();
  await p.getByLabel("Rows per page").selectOption("100");
  await p.getByLabel("Status").selectOption("Customer");
  await p.getByRole("searchbox").fill("NOTFOUND");
  await button(p, "Clear search").click();
  await p.locator("th button").first().click();
  await button(p, "Add contact").click();
  await p.getByLabel("Name").fill("New person");
  await p.mouse.click(10, 10);
  await button(p, "Keep editing").click();
  await p.keyboard.press("Escape");
  await button(p, "Discard changes").click();
  await p.goto("/organizations");
  await button(p, "Add organization").click();
  await p.getByLabel("Name").fill("atlas labs");
  await button(p, "Save").click();
  await button(p, "Save anyway").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.getByRole("link", { name: "atlas labs", exact: true }).click();
  await button(p, "Edit organization").click();
  await p.getByLabel("Name").fill("Test firm");
  await save(p);
  await expect(p.locator("h1")).toContainText("Test firm");
  await button(p, "Delete organization").click();
  await button(p, "Delete").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.goto("/organizations/1");
  await button(p, "Delete organization").click();
  await expect(p.getByText(/Reassign or delete/)).toBeVisible();
  await button(p, "Cancel").click();
});
test("board creation, override, ordering, rollback and retry", async ({
  page: p,
}) => {
  await p.goto("/pipeline");
  await button(p, "Toggle Won").click();
  await expect(p.locator("#Won .card")).toHaveCount(0);
  await button(p, "Add in Proposal").click();
  await p.getByLabel("Name").fill("Browser pilot");
  await p.getByLabel("Organization").selectOption("1");
  await p.getByLabel("Main contact").selectOption("1");
  await p.getByLabel("Value").fill("0.001");
  await button(p, "Save").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await p.getByLabel("Value").fill("1000");
  await save(p);
  await p.getByRole("link", { name: "Browser pilot" }).click();
  await button(p, "Edit deal").click();
  await p.getByLabel("Probability").fill("33");
  await save(p);
  await p.getByRole("link", { name: "Pipeline" }).click();
  await button(p, "Dark mode").click();
  await button(p, "Move Browser pilot").press("Enter");
  await expectReadable(p.getByText(/^Move deal/));
  await expectReadable(p.getByLabel("Destination"));
  await expectReadable(p.getByLabel("Position"));
  await expectReadable(button(p, "Cancel"));
  await p.getByLabel("Position").selectOption("2");
  await button(p, "Move here").click();
  await expect(p.getByRole("status")).toHaveText("Deal moved");
  await p.reload();
  const card = p.locator("#Proposal .card").nth(2);
  await expect(card).toContainText("Browser pilot");
  await expect(card).toContainText("33%");
  await p.route("**/move", (route) => route.abort(), { times: 1 });
  await button(p, "Move Browser pilot").click();
  await p.getByLabel("Destination").selectOption("Negotiation");
  await button(p, "Move here").click();
  await expect(button(p, "Retry")).toBeVisible();
  await expectReadable(p.getByRole("alert"), p.locator("html"));
  await expectReadable(button(p, "Retry"));
  await expectReadable(button(p, "Dismiss"));
  await expect(card).toContainText("33%");
  await button(p, "Retry").click();
  await expect(p.locator("#Negotiation .card").first()).toContainText("75%");
  await p.getByRole("link", { name: "Browser pilot" }).click();
  await expect(p.getByText(/Moved from Proposal/)).toHaveCount(1);
  await button(p, "Log activity").click();
  await p.getByLabel("Description").fill("Check ownership");
  await save(p);
  await p.getByRole("link", { name: "Ava Patel" }).click();
  await p
    .locator("article")
    .filter({ hasText: "Check ownership" })
    .getByLabel("Edit")
    .click();
  await p.getByLabel("Description").fill("Checked ownership");
  await save(p);
  await p
    .locator("article")
    .filter({ hasText: "Checked ownership" })
    .getByLabel("Delete")
    .click();
  await p.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(p.getByText("Checked ownership")).toHaveCount(0);
  await p.goto("/deals");
  await p.getByRole("searchbox").fill("browser pilot");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await button(p, "Delete").click();
  await p.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(button(p, "Clear search")).toBeVisible();
});
test("pointer drop persists, lost response does not duplicate history", async ({
  page: p,
}) => {
  await p.goto("/pipeline");
  const from = p.locator("#New .card").first();
  const name = await from.locator("a").innerText();
  const target = p.locator("#Qualified .card").first();
  const a = (await from.boundingBox())!,
    b = (await target.boundingBox())!;
  await p.mouse.move(a.x + 40, a.y + 50);
  await p.mouse.down();
  await p.mouse.move(a.x + 55, a.y + 50, { steps: 5 });
  await p.mouse.move(b.x + 50, b.y + 15, { steps: 20 });
  await p.mouse.up();
  await expect(p.getByRole("status")).toHaveText("Deal moved");
  await p.reload();
  await expect(target).toContainText(name);
  await p.route(
    "**/move",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await button(p, "Move " + name).click();
  await p.getByLabel("Destination").selectOption("Lost");
  await button(p, "Move here").click();
  await button(p, "Retry").click();
  await p
    .locator("#Lost .card")
    .first()
    .getByRole("link", { name, exact: true })
    .click();
  await expect(
    p.getByText("Moved from Qualified to Lost", { exact: false }),
  ).toHaveCount(1);
});
test("contact, win, reopening and reassignment", async ({ page: p }) => {
  await p.goto("/contacts");
  await button(p, "Add contact").click();
  await p.getByLabel("Name").fill("Jamie Browser");
  await p.getByLabel("Organization").selectOption("1");
  await p.getByLabel("Email").fill("AVA.PATEL@example.com");
  await button(p, "Save").click();
  await button(p, "Save anyway").click();
  await p.getByRole("searchbox").fill("Jamie Browser");
  await p.getByRole("link", { name: "Jamie Browser" }).click();
  await button(p, "Log activity").click();
  await p.getByLabel("Description").fill("New opportunity");
  await p.getByLabel("Type").selectOption("Call");
  await save(p);
  await expect(p.getByText("New opportunity", { exact: false })).toBeVisible();
  await p.getByRole("link", { name: "Lumen Studio" }).click();
  await button(p, "Add deal").click();
  await p.getByLabel("Name").fill("Win workflow");
  await p.getByLabel("Main contact").selectOption({ label: "Jamie Browser" });
  await p.getByLabel("Value").fill("12000");
  await p.getByRole("dialog").getByLabel("Stage").selectOption("Won");
  await save(p);
  await p.getByRole("link", { name: "Win workflow" }).click();
  await button(p, "Edit deal").click();
  await p.getByLabel("Stage").selectOption("Negotiation");
  await save(p);
  await expect(p.getByText("75%")).toBeVisible();
  await p.getByRole("link", { name: "Jamie Browser" }).click();
  await expect(p.getByText("Customer")).toBeVisible();
  await button(p, "Edit contact").click();
  await p.getByLabel("Organization").selectOption("2");
  await p.getByLabel("Email").fill("");
  await button(p, "Save").click();
  await expect(p.getByRole("alert")).toContainText("Remove this main contact");
  await button(p, "Save anyway").click();
  await expect(p.getByRole("link", { name: "Orbit Systems" })).toBeVisible();
  await button(p, "Delete contact").click();
  await expect(p.getByRole("dialog")).toContainText("Delete 1 activity");
  await p.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(p.getByRole("searchbox")).toBeVisible();
});
test("loading, unavailable service and empty collection", async ({
  page: p,
}) => {
  await p.route("**/api/organizations", (route) => route.abort(), { times: 1 });
  await p.goto("/organizations");
  await expect(button(p, "Retry")).toBeVisible();
  const toggle = themeButton(p);
  await toggle.press("Enter");
  await expect(toggle).toHaveAccessibleName("Light mode");
  await expectReadable(p.getByRole("alert"), p.locator("html"));
  await expectReadable(button(p, "Retry"));
  await p.route(
    "**/api/organizations",
    async (route) => {
      await expect(p.getByText("Loading workspace…")).toBeVisible();
      await expect(toggle).toBeVisible();
      await route.fulfill({ json: { items: [], total: 0 } });
    },
    { times: 1 },
  );
  await button(p, "Retry").click();
  await expect(button(p, "Create organization")).toBeVisible();
  await expect(toggle).toHaveAccessibleName("Light mode");
});

test("dashboard ring opens the selected stage", async ({ page: p }) => {
  await p.goto("/");
  const segment = p.getByRole("link", { name: "View Proposal pipeline" });
  const ring = (await p.locator(".ring svg").boundingBox())!;
  await p.mouse.click(ring.x + ring.width * 0.53, ring.y + ring.height * 0.06);
  await expect(p).toHaveURL(/pipeline#New$/);
  await p.goto("/");
  await segment.press("Enter");
  await expect(p).toHaveURL(/pipeline#Proposal$/);
  await expect(p.locator("#Proposal")).toBeInViewport();
});

test("board defaults survive switching stages and contacts survive switching back", async ({
  page: p,
}) => {
  await p.goto("/pipeline");
  await button(p, "Add in Won").click();
  await p.getByLabel("Name").fill("Round trip");
  await p.getByLabel("Organization").selectOption("1");
  await p.getByLabel("Main contact").selectOption("1");
  await p.getByLabel("Value").fill("15");
  await p.getByRole("dialog").getByLabel("Stage").selectOption("New");
  await p.getByRole("dialog").getByLabel("Stage").selectOption("Won");
  await expect(p.getByLabel("Probability")).toHaveValue("100");
  await expect(p.getByLabel("Actual close date")).toHaveValue(
    /\d{4}-\d{2}-\d{2}/,
  );
  await save(p);
  await p.getByRole("link", { name: "Round trip" }).click();
  await button(p, "Edit deal").click();
  await p.getByLabel("Organization").selectOption("2");
  await p.getByLabel("Organization").selectOption("1");
  await expect(p.getByLabel("Main contact")).toHaveValue("1");
  await save(p);
});

test("editing a description preserves the exact timestamp", async ({
  page: p,
  request,
}) => {
  const entry = await (
    await request.post("/api/activities", {
      data: {
        contact_id: 1,
        kind: "Note",
        description: "Precise entry",
        occurred: "2026-03-10T10:35:47.123456Z",
      },
    })
  ).json();
  await p.goto("/contacts/1");
  await p
    .getByRole("article")
    .filter({ hasText: "Precise entry" })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await p.getByLabel("Description").fill("Changed only text");
  await save(p);
  const updated = await (
    await request.get("/api/activities/" + entry.id)
  ).json();
  expect(updated.occurred).toBe(entry.occurred);
  expect(updated.description).toBe("Changed only text");
});

test("Vite excludes database files outside the frontend", async ({
  request,
}) => {
  const dir = await mkdtemp(join(process.cwd(), "vite-test-"));
  try {
    const file = join(dir, "sample.test.sqlite3");
    await writeFile(file, "disposable test fixture");
    const result = await request.get("/@fs/" + file.replaceAll("\\", "/"));
    expect(result.status()).toBe(403);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
