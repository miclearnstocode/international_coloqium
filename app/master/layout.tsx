"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "@/app/lib/api";
import { FaChartBar, FaChartPie, FaFileAlt, FaGavel, FaPen, FaThLarge } from "react-icons/fa";
import Header from "@/app/components/Header";

const pages = [
  { href: "/master", label: "Overview", Icon: FaThLarge },
  { href: "/master/submissions", label: "Submissions", Icon: FaFileAlt },
  { href: "/master/abstract-decisions", label: "Abstract Decisions", Icon: FaGavel },
  { href: "/master/track-change-requests", label: "Track-change requests", Icon: FaPen },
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
    <div className="min-h-screen bg-[#F5F6FA] font-sans text-[#0A2540]">
      <div className="print:hidden">
        <Header />
      </div>
      <main className="mx-auto w-full max-w-[100rem] space-y-5 px-4 py-5 sm:px-6 lg:px-8 print:max-w-none print:space-y-2 print:px-0 print:py-0">
        <section className="relative isolate flex items-start gap-4 overflow-hidden rounded-[1.75rem] border border-[#0A2540]/8 bg-linear-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#4FC3F7]/10 p-5 shadow-sm shadow-[#0A2540]/5 sm:items-center sm:gap-6 sm:p-7 print:hidden">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-[#4FC3F7]/12 text-2xl text-[#0A2540] sm:size-24 sm:text-4xl">
            <FaChartBar />
          </span>
          <div className="min-w-0 sm:border-l sm:border-[#4FC3F7] sm:pl-6 xl:pr-64">
            <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Master Dashboard</h1>
            <p className="mt-1 text-sm text-[#0A2540]/75 sm:text-base">Track pending submissions, evaluator decisions, and reports across all scientific tracks.</p>
            <nav aria-label="Master navigation" className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              {pages.map(({ href, label, Icon }) => (
                <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
                  className="inline-flex items-center gap-2 rounded-full border border-[#0A2540]/10 bg-[#FFFFFF] px-3 py-2 text-sm font-semibold shadow-sm transition-colors hover:bg-[#4FC3F7]/12 focus-visible:outline-2 focus-visible:outline-offset-2 aria-[current=page]:border-[#4FC3F7]/45 aria-[current=page]:bg-[#4FC3F7]/22 sm:px-4">
                  <Icon aria-hidden />
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[34rem] overflow-hidden xl:block">
            <div className="absolute -right-20 -bottom-36 h-64 w-[37rem] -rotate-12 rounded-[50%] bg-[#4FC3F7]/9" />
            <div className="absolute -right-14 -bottom-36 h-64 w-[28rem] -rotate-12 rounded-[50%] bg-[#4FC3F7]/14" />
            <div className="absolute right-12 bottom-3 -skew-x-12 -rotate-3 rounded-xl border-2 border-[#0A2540]/30 bg-[#FFFFFF] p-3 shadow-md shadow-[#0A2540]/10">
              <div className="grid grid-cols-[4rem_3rem] items-end gap-3">
                <div className="space-y-2 text-[#0A2540]/65">
                  <div className="h-1.5 rounded-full bg-[#4FC3F7]/35" />
                  <div className="h-1.5 w-3/4 rounded-full bg-[#4FC3F7]/14" />
                  <FaChartBar className="h-10 w-full" />
                </div>
                <div className="space-y-2">
                  <FaChartPie className="mx-auto size-9 text-[#4FC3F7]" />
                  <div className="h-1.5 rounded-full bg-[#4FC3F7]/35" />
                  <div className="h-1.5 w-3/4 rounded-full bg-[#4FC3F7]/14" />
                </div>
              </div>
            </div>
          </div>
        </section>
        {children}
      </main>
    </div>
  );
}
