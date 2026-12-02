"use client";

import AuthPortal, { authFieldClass } from "../components/AuthPortal";
import Link from "next/link";
import { FaSignInAlt, FaEnvelope, FaLock, FaEye, FaEyeSlash, FaSpinner } from "react-icons/fa";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState(0);

  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setTimeout(() => setRetryAfter(0), retryAfter * 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter]);

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  // Check existing session and load remembered email
  useEffect(() => {
    const checkSessionAndPrefill = async () => {
      // 1. Pre-fill remembered email if saved
      const savedEmail = localStorage.getItem("remembered_email");
      const isRemembered = localStorage.getItem("remember_me") === "true";
      if (isRemembered && savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }

      // 2. Check if user already has an active, valid session
      const token = localStorage.getItem("access_token");
      const userStr = localStorage.getItem("user");

      if (token && userStr) {
        try {
          const res = await apiFetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (res.ok) {
            const user = await res.json();
            // User is already logged in — auto-redirect so they don't have to login every time
            if (user.role === "evaluator") {
              router.replace("/evaluator");
              return;
            } else if (user.role === "master") {
              router.replace("/master");
              return;
            } else if (user.role === "admin") {
              router.replace("/dashboard");
              return;
            } else {
              router.replace("/submission");
              return;
            }
          } else {
            // Token expired or invalid: clear stale credentials
            localStorage.removeItem("access_token");
            localStorage.removeItem("refresh_token");
            localStorage.removeItem("user");
          }
        } catch (err) {
          console.warn("[LoginPage] Auto-login check failed:", err);
        }
      }

      setCheckingAuth(false);
    };

    checkSessionAndPrefill();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || retryAfter) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiFetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, remember_me: rememberMe }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const seconds = Number(data.retry_after);
        setRetryAfter(Number.isFinite(seconds) && seconds > 0 ? Math.min(60, seconds) : 60);
        return;
      }

      if (res.ok) {
        // Store the token and user data
        localStorage.setItem("access_token", data.access_token);
        localStorage.setItem("refresh_token", data.refresh_token);
        localStorage.setItem("user", JSON.stringify(data.user));

        // Manage Remember Me persistence
        if (rememberMe) {
          localStorage.setItem("remember_me", "true");
          localStorage.setItem("remembered_email", email);
        } else {
          localStorage.removeItem("remember_me");
          localStorage.removeItem("remembered_email");
        }

        // Redirect based on role
        if (data.user.role === "evaluator") {
          router.push("/evaluator");
        } else if (data.user.role === "master") {
          router.push("/master");
        } else if (data.user.role === "admin") {
          router.push("/dashboard");
        } else {
          router.push("/submission");
        }
      } else {
        setError(res.status === 401 ? "Invalid credentials" : data.detail || "Invalid credentials");
      }
    } catch (error) {
      console.error("Login error:", error);
      setError("Failed to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPortal title="Welcome Back" description="Login to manage your abstract submissions" icon={<FaSignInAlt aria-hidden />}>
    {checkingAuth ? (
      <div role="status" className="grid min-h-56 content-center justify-items-center gap-3 text-sm text-[#0A2540]/75">
        <FaSpinner aria-hidden className="animate-spin text-2xl text-[#0B2A4A]" />
        Checking your session…
      </div>
    ) : (
      <>
        {(error || retryAfter > 0) && (
          <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {retryAfter > 0 ? `Too many sign-in attempts. Try again in ${retryAfter} seconds.` : error}
          </div>
        )}
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="login-email" className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <FaEnvelope aria-hidden /> Email Address
            </label>
            <div className="relative">
              <FaEnvelope aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
              <input id="login-email" name="email" type="email" autoComplete="username" placeholder="you@example.com"
                value={email} onChange={(event) => setEmail(event.target.value)} required className={authFieldClass} />
            </div>
          </div>
          <div>
            <label htmlFor="login-password" className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <FaLock aria-hidden /> Password
            </label>
            <div className="relative">
              <FaLock aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
              <input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
                placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)}
                required className={authFieldClass + " pr-12"} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-controls="login-password"
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-[#0B2A4A]/70 hover:text-[#0A2540] focus-visible:outline-2">
                {showPassword ? <FaEyeSlash aria-hidden /> : <FaEye aria-hidden />}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#0A2540]/75">
              <input type="checkbox" name="remember_me" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)}
                className="size-4 accent-[#0B2A4A] focus-visible:outline-2 focus-visible:outline-offset-2" />
              Remember me
            </label>
            <Link href="/contact-us" className="font-semibold text-[#1b5e20] hover:underline">Forgot password?</Link>
          </div>
          <button type="submit" disabled={loading || retryAfter > 0}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0B2A4A] px-4 text-lg font-bold text-white transition-colors hover:bg-[#0A2540] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55">
            {loading ? <><FaSpinner aria-hidden className="animate-spin" /> Logging in…</> : <>Login <FaSignInAlt aria-hidden /></>}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-[#0A2540]/75">
          Don&apos;t have an account?{" "}<Link href="/register" className="font-bold text-[#1b5e20] hover:underline">Register here</Link>
        </p>
      </>
    )}
    </AuthPortal>
  );
}
