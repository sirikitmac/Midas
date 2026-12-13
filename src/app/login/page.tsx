"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Logo from "@/components/Logo";
import { Eye, EyeOff, Lock } from "@/components/Icons";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");

    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 300));
      router.push(trimmed.toLowerCase().startsWith("admin@") ? "/admin" : "/dashboard");
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setLoading(false);
    }
  }

  function signInAsGuest() {
    if (loading) return;
    setLoading(true);
    router.push("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink bg-[radial-gradient(90%_50%_at_50%_0%,rgba(59,111,245,0.1)_0%,rgba(11,13,17,0)_60%)] px-5 py-10">
      <div className="w-full max-w-[400px]">
        <Link href="/" className="mb-8 flex justify-center">
          <Logo size={22} />
        </Link>

        <div className="rounded-2xl border border-line bg-panel p-7">
          <h1 className="num text-2xl font-semibold tracking-[-0.02em]">Sign in to Midas</h1>
          <p className="mt-1.5 text-sm text-muted">Access your custodial wallet or admin ledger.</p>

          <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-xs font-medium text-muted">Email address</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error.includes("email") || undefined}
                placeholder="you@midas.test"
                className="h-11 rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm text-fg outline-none transition-colors placeholder:text-dim focus:border-blue-soft"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-xs font-medium text-muted">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setNotice("Password resets are managed by your cooperative administrator in this demo.");
                  }}
                  className="text-xs font-medium text-blue-tint transition-colors hover:text-fg"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={error.includes("Password") || undefined}
                  placeholder="At least 8 characters"
                  className="h-11 w-full rounded-lg border border-line-2 bg-panel-2 pl-3.5 pr-11 text-sm text-fg outline-none transition-colors placeholder:text-dim focus:border-blue-soft"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:text-fg"
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-danger/25 bg-[#281418] px-3.5 py-2.5 text-xs text-danger">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-lg border border-line-2 bg-panel-2 px-3.5 py-2.5 text-xs text-muted">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 flex h-11 items-center justify-center rounded-lg bg-blue text-sm font-semibold text-white transition-colors hover:bg-blue-soft disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={signInAsGuest}
              className="flex h-10 items-center justify-center rounded-lg border border-line-2 bg-transparent text-sm font-medium text-muted transition-colors hover:border-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue as guest
            </button>
          </form>

          <p className="mt-6 border-t border-line pt-5 text-center text-xs text-muted">
            New to Midas?{" "}
            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("Use any email + 8-character password (or Continue as guest) to explore the demo.");
              }}
              className="font-medium text-fg hover:underline"
            >
              Create an account
            </button>
          </p>
        </div>

        <div className="mt-5 flex items-start gap-2.5 px-1 text-xs leading-relaxed text-muted">
          <Lock size={14} className="mt-0.5 shrink-0 text-lime" />
          <span>
            Demo access: any email with an 8+ character password opens the customer dashboard. Prefix with{" "}
            <span className="mono-num text-fg">admin@</span> for the admin console.
          </span>
        </div>
      </div>
    </div>
  );
}
