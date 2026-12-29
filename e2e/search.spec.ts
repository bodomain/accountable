import { expect, test, testSignedOut } from "./fixtures";
import { addContact, addDeal, addOrganization } from "./helpers";

function searchBox(page: import("@playwright/test").Page) {
  return page.getByRole("combobox", { name: "Search organizations, contacts and deals" });
}

test.describe("top-bar search", () => {
  test("finds an organization, a contact and a deal by part of a name in any case and opens them", async ({
    page,
    request,
  }) => {
    const organization = await addOrganization(request, "Zebra Search Org");
    const contact = await addContact(request, "Quentin Search Contact", organization.id);
    const dealOrganization = await addOrganization(request, "Nimbus Search Org");
    const dealContact = await addContact(request, "Toby Search Contact", dealOrganization.id);
    const deal = await addDeal(request, "Quasar Search Deal", {
      organization_id: dealOrganization.id,
      main_contact_id: dealContact.id,
    });

    await page.goto("/");
    await expect(page.getByTestId("summary")).toBeVisible();

    for (const [query, name, path] of [
      ["zEBra", "Zebra Search Org", `/organizations/${organization.id}`],
      ["QuenTin", "Quentin Search Contact", `/contacts/${contact.id}`],
      ["qUASar", "Quasar Search Deal", `/deals/${deal.id}`],
    ] as const) {
      await searchBox(page).fill(query);
      const option = page.getByRole("option").filter({ hasText: name }).first();
      await expect(option).toBeVisible();
      await option.click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    }
  });

  test("works by keyboard, says No matches, closes on Escape and outside click", async ({ page, request }) => {
    const organization = await addOrganization(request, "Nimbus Holdings");
    const contact = await addContact(request, "Toby Person", organization.id);
    await addDeal(request, "Keyboard Search Deal", {
      organization_id: organization.id,
      main_contact_id: contact.id,
    });
    await page.goto("/");
    await expect(page.getByTestId("summary")).toBeVisible();
    const box = searchBox(page);

    await box.fill("keyboard search");
    await expect(page.getByRole("option").filter({ hasText: "Keyboard Search Deal" }).first()).toBeVisible();
    await box.press("ArrowDown");
    await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/deals\/\d+$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Keyboard Search Deal");

    await box.fill("definitely no record with this name");
    await expect(page.getByRole("listbox")).toContainText("No matches.");
    await box.press("Escape");
    await expect(box).toHaveValue("");
    await expect(page.getByRole("listbox")).toHaveCount(0);

    await box.fill("keyboard search");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });
});

testSignedOut("the search box is hidden on the sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(searchBox(page)).toHaveCount(0);
});
