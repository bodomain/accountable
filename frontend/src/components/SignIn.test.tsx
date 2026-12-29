import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { signIn } from "../lib/auth";
import { user } from "../test-utils";
import { SignIn } from "./SignIn";

vi.mock("../lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/auth")>();
  return { ...actual, signIn: vi.fn() };
});

beforeEach(() => {
  vi.mocked(signIn).mockReset();
  vi.mocked(signIn).mockResolvedValue(undefined);
});

describe("the sign-in screen", () => {
  it("has Email and Password fields, a Sign in button and no other account links", () => {
    render(<SignIn />);
    expect(screen.getByText("Accountable")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryByText(/sign up|google|magic link|forgot|reset/i)).toBeNull();
  });

  it("asks for both fields before sending anything", async () => {
    render(<SignIn />);
    await user().click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Enter your email")).toBeTruthy();
    expect(screen.getByText("Enter your password")).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
    expect(screen.getByText("Enter your email").classList.contains("text-raspberry-text")).toBe(true);
  });

  it("signs in with what was typed", async () => {
    render(<SignIn />);
    await user().type(screen.getByLabelText("Email"), "test@example.com");
    await user().type(screen.getByLabelText("Password"), "secret");
    await user().click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(signIn).toHaveBeenCalledWith("test@example.com", "secret"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a plain error beside the form when sign-in fails", async () => {
    vi.mocked(signIn).mockRejectedValueOnce(new Error("Couldn't sign in. Check your email and password."));
    render(<SignIn />);
    await user().type(screen.getByLabelText("Email"), "test@example.com");
    await user().type(screen.getByLabelText("Password"), "wrong");
    await user().click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Couldn't sign in. Check your email and password.");
    expect(alert.classList.contains("text-raspberry-text")).toBe(true);
  });

  it("shows a plain error when Supabase can't be reached", async () => {
    vi.mocked(signIn).mockRejectedValueOnce(
      new Error("Can't reach Supabase. Check your internet connection and try again."),
    );
    render(<SignIn />);
    await user().type(screen.getByLabelText("Email"), "test@example.com");
    await user().type(screen.getByLabelText("Password"), "secret");
    await user().click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Can't reach Supabase");
  });
});
