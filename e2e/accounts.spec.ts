import { expect, test, testSignedOut } from "./fixtures";
import { addActivity, addContact, addLinkedDeal, addOrganization, isoDay, resetToSampleData } from "./helpers";

const ADDRESSES = [
  "/",
  "/organizations",
  "/contacts",
  "/deals",
  "/pipeline",
  "/organizations/1",
  "/contacts/1",
  "/deals/1",
  "/no/such/page",
];

testSignedOut.describe("signed out", () => {
  testSignedOut("every address shows the sign-in screen and makes no API request", async ({ page }) => {
    const apiRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api")) apiRequests.push(request.url());
    });
    for (const path of ADDRESSES) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
      await expect(page.getByLabel("Email")).toBeVisible();
      await expect(page.getByLabel("Password")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(0);
      await expect(page.getByRole("searchbox", { name: "Search organizations, contacts and deals" })).toHaveCount(0);
    }
    expect(apiRequests).toEqual([]);
  });

  testSignedOut("signing in returns to the requested address", async ({ page }) => {
    await page.goto("/deals");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await page.getByLabel("Email").fill("test@example.com");
    await page.getByLabel("Password").fill("any-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
    await expect(page).toHaveURL(/\/deals$/);
  });
});

test.describe("signed in", () => {
  test("the session survives a reload", async ({ page }) => {
    await page.goto("/contacts");
    await expect(page.getByRole("heading", { level: 1, name: "Contacts" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Contacts" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  });

  test("the user menu shows initials and signs out to the sign-in screen", async ({ page }) => {
    await page.goto("/");
    const menuButton = page.getByRole("button", { name: "Account menu Test User" });
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveText("TU");
    await menuButton.click();
    await expect(page.getByRole("menu")).toContainText("Test User");
    await expect(page.getByRole("menu")).toContainText("test@example.com");
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test.describe("attribution", () => {
    test("new records, timelines, follow-ups and recent activity show who added them", async ({ page, request }) => {
      const organization = await addOrganization(request, "Attribution Org");
      const contact = await addContact(request, "Attribution Person", organization.id);
      const { deal } = await addLinkedDeal(request, "Attribution Deal");
      await addActivity(request, {
        deal_id: deal.id,
        description: "Attribution follow-up",
        follow_up_date: isoDay(1),
      });

      await page.goto("/organizations?q=Attribution Org");
      await expect(page.getByRole("columnheader", { name: "Added by" })).toBeVisible();
      await expect(page.getByRole("row", { name: /Attribution Org/ })).toContainText("Test User");

      await page.goto(`/organizations/${organization.id}`);
      await expect(page.getByText("Added by", { exact: true })).toBeVisible();
      await expect(page.getByText("Last changed by", { exact: true })).toBeVisible();
      await expect(page.getByText("Test User").first()).toBeVisible();

      await page.goto(`/contacts/${contact.id}`);
      await expect(page.getByText("Added by", { exact: true })).toBeVisible();
      await expect(page.getByText("Last changed by", { exact: true })).toBeVisible();

      await page.goto(`/deals/${deal.id}`);
      await expect(page.getByText("Added by", { exact: true })).toBeVisible();
      await expect(page.getByText("Last changed by", { exact: true })).toBeVisible();
      await expect(page.getByText("Added by Test User")).toBeVisible();

      await page.goto("/");
      await expect(
        page.getByTestId("follow-up").filter({ hasText: "Attribution follow-up" }).getByText("Added by Test User"),
      ).toBeVisible();
      await expect(
        page.getByTestId("recent-entry").filter({ hasText: "Attribution follow-up" }).getByText("Added by Test User"),
      ).toBeVisible();
    });

    test("sample records show Sample data", async ({ page, request }) => {
      resetToSampleData();
      const organizations = await (await request.get("/api/organizations")).json();
      const harbor = organizations.find((item: { name: string }) => item.name === "Harbor & Pine");
      await page.goto("/organizations?q=Harbor");
      await expect(page.getByRole("row", { name: /Harbor & Pine/ })).toContainText("Sample data");

      await page.goto(`/organizations/${harbor.id}`);
      await expect(page.getByRole("heading", { level: 1, name: "Harbor & Pine" })).toBeVisible();
      await expect(page.getByText("Last changed by", { exact: true })).toBeVisible();
      await expect(page.getByText("Sample data").first()).toBeVisible();
      await expect(
        page.getByTestId("timeline-entry").filter({ hasText: "Added by Sample data" }).first(),
      ).toBeVisible();
      await expect(page.getByTestId("timeline-entry").filter({ hasText: "Moved from" }).first()).not.toContainText(
        "Added by",
      );

      await page.goto("/");
      await expect(page.getByTestId("follow-up").first().getByText("Added by Sample data")).toBeVisible();
      await expect(page.getByTestId("recent-entry").filter({ hasText: "Moved from" }).first()).not.toContainText(
        "Added by",
      );
      await expect(
        page
          .getByTestId("recent-entry")
          .filter({ has: page.getByText("Added by Sample data") })
          .first(),
      ).toBeVisible();
    });
  });
});
