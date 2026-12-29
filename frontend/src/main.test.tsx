import { act, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CONNECTION_MESSAGE } from "./lib/api";
import { resetAuth } from "./lib/auth";
import { META, configScript, mockApi } from "./test-utils";

afterEach(() => {
  document.getElementById("root")?.remove();
});

function makeRoot() {
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  return root;
}

describe("starting the app", () => {
  it("loads config and auth first, then opens on the Dashboard", async () => {
    mockApi({
      "GET /config.js": () => ({ body: configScript() }),
      "GET /meta": META,
    });
    const root = makeRoot();

    await act(async () => {
      await import("./main");
    });

    const page = within(root);
    expect((await page.findByRole("heading", { level: 1 })).textContent).toBe("Dashboard");
    expect(page.getByRole("navigation", { name: "Sections" })).toBeTruthy();
  });

  it("still shows the connection message when the config can't be loaded", async () => {
    const { start } = await import("./main");
    resetAuth();
    localStorage.clear();
    mockApi({});
    const root = makeRoot();

    await act(async () => {
      await start();
    });

    const page = within(root);
    expect((await page.findByRole("alert")).textContent).toBe(CONNECTION_MESSAGE);
    expect(page.getByRole("button", { name: "Sign in" })).toBeTruthy();
  });
});
