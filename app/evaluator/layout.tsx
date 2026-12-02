"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { FaChartBar, FaCheck, FaClipboardCheck } from "react-icons/fa";
import Header from "@/app/components/Header";

const pages = [
  { href: "/evaluator", label: "Overview" },
  { href: "/evaluator/submissions", label: "Submissions" },
];

export default function EvaluatorLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#F2F9FF] font-sans text-[#0A2540]">
      <div className="print:hidden">
        <Header />
      </div>
      <main className="mx-auto w-full max-w-[100rem] space-y-5 px-4 py-5 sm:px-6 sm:py-6 print:max-w-none print:space-y-2 print:px-0 print:py-0">
        <div className="relative isolate flex items-center gap-4 overflow-hidden rounded-[1.75rem] border border-[#0A2540]/10 bg-linear-to-r from-white to-[#F2F9FF] p-5 shadow-sm sm:gap-6 sm:p-7 print:hidden">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-[#E9F5E1] text-2xl text-[#28650C] sm:size-24 sm:text-5xl">
            <FaClipboardCheck />
          </span>
          <div className="min-w-0 sm:border-l sm:border-[#76B947] sm:pl-6">
            <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Evaluator Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600 sm:text-base">Review and track abstract submissions</p>
            <nav aria-label="Evaluator navigation" className="mt-4 flex flex-wrap gap-2">
              {pages.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className="inline-flex items-center gap-2 rounded-full border border-[#0A2540]/15 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-[#E9F5E1] focus-visible:outline-2 focus-visible:outline-offset-2 aria-[current=page]:bg-[#0A2540] aria-[current=page]:text-white"
                >
                  {label === "Submissions" && <FaChartBar aria-hidden />}
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-72 overflow-hidden lg:block">
            <div className="absolute -right-16 -bottom-28 h-52 w-96 -rotate-[18deg] rounded-[50%] bg-[#4FC3F7]/20" />
            <div className="absolute -right-14 -bottom-28 h-44 w-80 -rotate-[18deg] rounded-[50%] bg-[#76B947]/25" />
            <div className="absolute right-12 bottom-[-0.5rem] h-24 w-28 rotate-12 rounded-xl border border-[#0A2540]/10 bg-white/75" />
            <div className="absolute right-24 bottom-2 grid w-24 rotate-12 gap-2 rounded-xl border border-[#0A2540]/15 bg-white p-4 shadow-sm">
              <span className="h-2 rounded-full bg-[#4FC3F7]/45" />
              <span className="h-2 w-4/5 rounded-full bg-[#4FC3F7]/30" />
              <span className="h-2 rounded-full bg-[#4FC3F7]/25" />
              <span className="h-2 w-3/4 rounded-full bg-[#4FC3F7]/25" />
            </div>
            <span className="absolute right-13 bottom-8 grid size-11 place-items-center rounded-full bg-[#28650C] text-white shadow-sm"><FaCheck /></span>
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
