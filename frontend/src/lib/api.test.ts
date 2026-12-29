import { QueryClient, onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { queryDefaults } from "../App";
import {
  ApiError,
  CONNECTION_MESSAGE,
  api,
  isConnectionLost,
  loadConfig,
  onReconnect,
  setTokenGetter,
  setUnauthorizedHandler,
} from "./api";

function reply(status: number, body?: unknown, contentType = "application/json") {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": contentType },
  });
}

async function failure(path = "/deals/1"): Promise<ApiError> {
  try {
    await api(path);
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
}

afterEach(async () => {
  vi.stubGlobal("fetch", async () => reply(200, {}));
  await api("/meta");
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

describe("api", () => {
  it("returns the reply's JSON", async () => {
    vi.stubGlobal("fetch", async () => reply(200, { name: "Acme" }));
    await expect(api("/organizations/1")).resolves.toEqual({ name: "Acme" });
  });

  it("sends bodies as JSON", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/organizations", { method: "POST", body: { name: "Acme" } });
    const init = fetchMock.mock.calls[0][1];
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer accountable-test-token",
    });
    expect(init.body).toBe('{"name":"Acme"}');
  });

  it("attaches the bearer token from the registered getter", async () => {
    setTokenGetter(async () => "fresh-token");
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/organizations");
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer fresh-token" });
  });

  it("sends no authorization header when there is no token", async () => {
    setTokenGetter(() => null);
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/meta");
    expect(fetchMock.mock.calls[0][1].headers).toBeUndefined();
  });

  it("turns a 401 into an unauthorized error and calls the callback", async () => {
    const unauthorized = vi.fn();
    setUnauthorizedHandler(unauthorized);
    vi.stubGlobal("fetch", async () => reply(401, { detail: "Sign in to continue." }));
    const error = await failure();
    expect(error.kind).toBe("unauthorized");
    expect(unauthorized).toHaveBeenCalledOnce();
  });

  it("does not call the unauthorized callback for other errors", async () => {
    const unauthorized = vi.fn();
    setUnauthorizedHandler(unauthorized);
    vi.stubGlobal("fetch", async () => reply(500, { detail: "Something went wrong." }));
    await failure();
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it("turns a 422 into messages per field", async () => {
    vi.stubGlobal("fetch", async () => reply(422, { detail: "Check the form.", fields: { name: "Enter a name" } }));
    const error = await failure();
    expect(error.kind).toBe("fields");
    expect(error.fields).toEqual({ name: "Enter a name" });
  });

  it("turns a 404 into a missing record", async () => {
    vi.stubGlobal("fetch", async () => reply(404, { detail: "Deal not found" }));
    expect((await failure()).kind).toBe("missing");
  });

  it("turns no reply into the connection-lost state", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    const error = await failure();
    expect(error.kind).toBe("connection");
    expect(error.message).toBe(CONNECTION_MESSAGE);
    expect(isConnectionLost()).toBe(true);
  });

  it("treats the dev server's empty 500 as a lost connection", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 500, headers: { "content-type": "text/plain" } }));
    expect((await failure()).kind).toBe("connection");
    expect(isConnectionLost()).toBe(true);
  });

  it("treats the backend's own 500 as a server error", async () => {
    vi.stubGlobal("fetch", async () => reply(500, { detail: "Something went wrong." }));
    expect((await failure()).kind).toBe("server");
    expect(isConnectionLost()).toBe(false);
  });

  it("clears the connection-lost state when a reply arrives", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await failure();
    vi.stubGlobal("fetch", async () => reply(200, {}));
    await api("/meta");
    expect(isConnectionLost()).toBe(false);
  });

  it("says once when the connection comes back, whichever reply shows it", async () => {
    const back = vi.fn();
    const stop = onReconnect(back);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await failure();
    expect(back).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", async () => reply(200, {}));
    await api("/deals");
    await api("/contacts");
    expect(back).toHaveBeenCalledOnce();
    stop();
  });
});

describe("after the browser reports offline", () => {
  it("still runs reads", async () => {
    onlineManager.setOnline(false);
    vi.stubGlobal("fetch", async () => reply(200, { ok: true }));
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const data = await client.fetchQuery({ queryKey: ["test"], queryFn: () => api("/meta") });
    expect(data).toEqual({ ok: true });
  });

  it("still runs saves", async () => {
    onlineManager.setOnline(false);
    vi.stubGlobal("fetch", async () => reply(200, { saved: true }));
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => api("/deals/1", { method: "PATCH", body: {} }),
    });
    await expect(mutation.execute(undefined)).resolves.toEqual({ saved: true });
  });
});

describe("loading the config script", () => {
  it("reads the public values from window.AccountableConfig", async () => {
    const script =
      'window.AccountableConfig = {"supabaseUrl":"https://project.supabase.co","supabasePublishableKey":"sb_pub","testAuth":false};';
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () => new Response(script, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadConfig()).resolves.toEqual({
      supabaseUrl: "https://project.supabase.co",
      supabasePublishableKey: "sb_pub",
      testAuth: false,
    });
    expect(fetchMock.mock.calls[0][0]).toBe("/config.js");
  });

  it("includes the test auth values when the backend is in test mode", async () => {
    const script =
      'window.AccountableConfig = {"supabaseUrl":"","supabasePublishableKey":"","testAuth":true,"testToken":"fixed"};';
    vi.stubGlobal("fetch", async () => new Response(script, { status: 200 }));
    await expect(loadConfig()).resolves.toEqual({
      supabaseUrl: "",
      supabasePublishableKey: "",
      testAuth: true,
      testToken: "fixed",
    });
  });

  it("turns a failed config request into the connection error", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(loadConfig()).rejects.toMatchObject({ kind: "connection", message: CONNECTION_MESSAGE });
    expect(isConnectionLost()).toBe(true);
  });

  it.each([
    ["an HTTP error", async () => new Response("Not Found", { status: 404 })],
    ["an unreadable script", async () => new Response("not javascript", { status: 200 })],
    ["a missing value", async () => new Response("window.AccountableConfig = {};", { status: 200 })],
  ])("turns %s into the connection error", async (_name, makeReply) => {
    vi.stubGlobal("fetch", makeReply);
    await expect(loadConfig()).rejects.toMatchObject({ kind: "connection" });
    expect(isConnectionLost()).toBe(true);
  });
});
