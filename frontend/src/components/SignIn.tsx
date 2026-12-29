import { useState, type FormEvent } from "react";

import { signIn } from "../lib/auth";

type FieldErrors = { email?: string; password?: string; form?: string };

export function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!email.trim()) next.email = "Enter your email";
    if (!password) next.password = "Enter your password";
    if (next.email || next.password) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "Couldn't sign in." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <section className="w-full max-w-[380px] rounded-panel bg-panel p-8">
        <h1 className="text-[19px] leading-6 font-semibold">Accountable</h1>
        <form className="mt-6 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div>
            <label htmlFor="sign-in-email" className="mb-1 block text-[13px] leading-[18px] font-medium">
              Email
            </label>
            <input
              id="sign-in-email"
              name="email"
              type="email"
              autoComplete="email"
              className="input"
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "sign-in-email-error" : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            {errors.email && (
              <p id="sign-in-email-error" className="mt-1 text-[13px] leading-[18px] text-raspberry-text">
                {errors.email}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="sign-in-password" className="mb-1 block text-[13px] leading-[18px] font-medium">
              Password
            </label>
            <input
              id="sign-in-password"
              name="password"
              type="password"
              autoComplete="current-password"
              className="input"
              value={password}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "sign-in-password-error" : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            {errors.password && (
              <p id="sign-in-password-error" className="mt-1 text-[13px] leading-[18px] text-raspberry-text">
                {errors.password}
              </p>
            )}
          </div>
          {errors.form && (
            <p role="alert" className="text-[13px] leading-[18px] text-raspberry-text">
              {errors.form}
            </p>
          )}
          <button type="submit" className="btn btn-primary mt-1" disabled={busy}>
            Sign in
          </button>
        </form>
      </section>
    </main>
  );
}
