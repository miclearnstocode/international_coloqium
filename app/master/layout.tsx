"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "@/app/lib/api";
import Header from "@/app/components/Header";

const pages = [
  { href: "/master", label: "Overview" },
  { href: "/master/submissions", label: "Submissions" },
];

export default function MasterLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied" | "error">("checking");

  useEffect(() => {
    const controller = new AbortController();
    async function checkAccess() {
      try {
        const result = await apiFetch("/api/auth/me", { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (result.status === 401 || result.status === 422) {
          router.replace("/login");
          return;
        }
        if (!result.ok) throw new Error("Could not verify access.");
        const user = await result.json();
        if (!controller.signal.aborted) setAccess(user.role === "master" ? "allowed" : "denied");
      } catch {
        if (!controller.signal.aborted) setAccess("error");
      }
    }
    void checkAccess();
    return () => controller.abort();
  }, [router]);

  if (access !== "allowed") {
    return (
      <p role={access === "checking" ? "status" : "alert"} className="mx-auto max-w-7xl p-6 text-sm text-[#0A2540]">
        {access === "checking" ? "Checking access…" : access === "denied" ? "Master access is required." : "Could not verify access. Refresh to try again."}
      </p>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] font-sans text-[#0A2540]">
      <div className="print:hidden">
        <Header />
      </div>
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 print:max-w-none print:space-y-2 print:px-0 print:py-0">
        <div className="rounded-2xl border border-zinc-100 bg-white p-6 shadow-sm print:hidden">
          <h1 className="text-2xl font-bold">Master Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">Track pending submissions, evaluator decisions, and reports across all scientific tracks.</p>
          <nav aria-label="Master navigation" className="mt-5 flex flex-wrap gap-2 border-t border-zinc-100 pt-4">
            {pages.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-zinc-100 focus-visible:outline-2 aria-[current=page]:bg-[#0A2540] aria-[current=page]:text-white"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        {children}
      </main>
    </div>
  );
}
