"use client";

import AuthPortal, { authFieldClass } from "../components/AuthPortal";
import FeedbackDialog from "../components/FeedbackDialog";
import Link from "next/link";
import { FaUserPlus, FaUser, FaEnvelope, FaLock, FaEye, FaEyeSlash, FaCheckCircle, FaTimesCircle, FaSpinner } from "react-icons/fa";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Real-time validation logic
  const isLengthValid = password.length >= 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const doPasswordsMatch = password.length > 0 && password === confirmPassword;
  
  const isFormValid = 
    fullName.trim() !== "" && 
    email.trim() !== "" && 
    isLengthValid && 
    hasUpperCase && 
    hasNumber && 
    doPasswordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || loading || showSuccessModal) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiFetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: fullName,
          email: email,
          password: password
        }),
      });

      const data = await res.json();

      if (res.ok) {
        // Store the token and user data
        localStorage.setItem("access_token", data.access_token);
        localStorage.setItem("user", JSON.stringify(data.user));

        // Show success modal instead of alert
        setShowSuccessModal(true);
        
        // Redirect to login after a delay (3 seconds)
        setTimeout(() => {
          router.push("/login");
        }, 3000);
      } else {
        setError(data.detail || data.message || "Registration failed. Please try again.");
      }
    } catch (error) {
      console.error("Registration error:", error);
      setError("Failed to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPortal scrollForm title="Create Account" description="Register to submit and manage your abstracts." icon={<FaUserPlus aria-hidden />}>
      {showSuccessModal && (
        <FeedbackDialog
          title="Registration successful"
          message={`Your account is ready, ${fullName.trim().split(/\s+/)[0]}. Redirecting you to sign in…`}
          onDismiss={() => setShowSuccessModal(false)}
        />
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
      )}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="register-name" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <FaUser aria-hidden /> Full Name
          </label>
          <div className="relative">
            <FaUser aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
            <input id="register-name" name="full_name" autoComplete="name" placeholder="Enter your full name"
              value={fullName} onChange={(event) => setFullName(event.target.value)} required className={authFieldClass} />
          </div>
        </div>

        <div>
          <label htmlFor="register-email" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <FaEnvelope aria-hidden /> Email Address
          </label>
          <div className="relative">
            <FaEnvelope aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
            <input id="register-email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
              value={email} onChange={(event) => setEmail(event.target.value)} required className={authFieldClass} />
          </div>
        </div>

        <div>
          <label htmlFor="register-password" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <FaLock aria-hidden /> Password
          </label>
          <div className="relative">
            <FaLock aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
            <input id="register-password" name="password" type={showPassword ? "text" : "password"}
              autoComplete="new-password" placeholder="Create a password" value={password}
              onChange={(event) => setPassword(event.target.value)} aria-describedby="register-password-rules" required
              className={authFieldClass + " pr-12"} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-controls="register-password"
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-[#0B2A4A]/70 hover:text-[#0A2540] focus-visible:outline-2">
              {showPassword ? <FaEyeSlash aria-hidden /> : <FaEye aria-hidden />}
            </button>
          </div>
          <ul id="register-password-rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-[#4FC3F7]/10 px-3 py-2 text-xs">
            {[
              { label: "8+ characters", met: isLengthValid },
              { label: "Uppercase letter", met: hasUpperCase },
              { label: "Number", met: hasNumber },
            ].map(({ label, met }) => (
              <li key={label} className={`flex items-center gap-1.5 ${met ? "text-[#1b5e20]" : "text-[#0A2540]/70"}`}>
                <span className="sr-only">{met ? "Met: " : "Pending: "}</span>
                {met ? <FaCheckCircle aria-hidden /> : <FaTimesCircle aria-hidden />}
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label htmlFor="register-confirm-password" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <FaLock aria-hidden /> Confirm Password
          </label>
          <div className="relative">
            <FaLock aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#0B2A4A]/50" />
            <input id="register-confirm-password" name="confirm_password" type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password" placeholder="Re-enter your password" value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)} required className={authFieldClass + " pr-12"} />
            <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-controls="register-confirm-password"
              aria-label={showConfirmPassword ? "Hide password confirmation" : "Show password confirmation"}
              className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-[#0B2A4A]/70 hover:text-[#0A2540] focus-visible:outline-2">
              {showConfirmPassword ? <FaEyeSlash aria-hidden /> : <FaEye aria-hidden />}
            </button>
          </div>
          {confirmPassword && (
            <p role="status" className={`mt-2 text-xs ${doPasswordsMatch ? "text-[#1b5e20]" : "text-rose-800"}`}>
              {doPasswordsMatch ? "Passwords match" : "Passwords do not match"}
            </p>
          )}
        </div>

        <button type="submit" disabled={!isFormValid || loading || showSuccessModal}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0B2A4A] px-4 text-lg font-bold text-white transition-colors hover:bg-[#0A2540] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55">
          {loading ? <><FaSpinner aria-hidden className="animate-spin" /> Registering…</> : <>Register <FaUserPlus aria-hidden /></>}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-[#0A2540]/75">
        Already have an account?{" "}<Link href="/login" className="font-bold text-[#1b5e20] hover:underline">Login here</Link>
      </p>
    </AuthPortal>
  );
}
