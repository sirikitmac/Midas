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
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");

    setLoading(true);
    // TODO(db): POST /api/auth/login. The server checks the bcrypt/argon2 hash,
    // logs LOGIN_SUCCESS / LOGIN_FAILED to audit_logs, sets an HTTP-only session
    // cookie and returns the user's role. Mock: admin@... goes to the admin panel.
    await new Promise((r) => setTimeout(r, 500));
    router.push(email.toLowerCase().startsWith("admin@") ? "/admin" : "/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(120%_60%_at_50%_0%,#10172B_0%,#08080A_60%)] px-5 py-10">
      <div className="w-full max-w-[400px]">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo size={26} />
        </Link>

        <div className="rounded-[28px] border border-line bg-panel p-7 shadow-[0_30px_80px_rgba(0,0,0,.5)]">
          <h1 className="num text-[26px] font-semibold">Welcome back</h1>
          <p className="mt-1.5 text-sm text-muted">Sign in to your Midas account.</p>

          <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-[13px] font-medium">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="h-13 rounded-2xl border border-line-2 bg-panel-2 px-4 text-[15px] outline-none transition placeholder:text-dim focus:border-blue-soft"
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-[13px] font-medium">Password</label>
                <a href="#" className="text-[13px] text-blue-tint hover:underline">Forgot password?</a>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="h-13 w-full rounded-2xl border border-line-2 bg-panel-2 pl-4 pr-13 text-[15px] outline-none transition placeholder:text-dim focus:border-blue-soft"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:text-fg"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-[#2A1416] px-3.5 py-2.5 text-[13px] text-danger">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex h-13 items-center justify-center rounded-full bg-blue text-[15px] font-semibold text-white transition hover:bg-blue-soft disabled:opacity-60"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>

            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="mx-auto h-9 rounded-full border border-line-2 px-4 text-[13px] font-medium text-muted transition hover:border-blue-soft hover:text-fg"
            >
              Sign in as guest
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            New to Midas? <a href="#" className="font-medium text-fg hover:underline">Create an account</a>
          </p>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-panel/60 px-4 py-3 text-xs leading-relaxed text-muted">
          <Lock size={14} className="mt-0.5 shrink-0 text-lime" />
          <span>
            Demo: any email with an 8+ character password opens the customer app. Use an email starting with{" "}
            <span className="text-fg">admin@</span> to open the admin dashboard.
          </span>
        </div>
      </div>
    </div>
  );
}
