"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { FiLogIn } from "react-icons/fi";
import { isPageVisible, usePageVisibility } from "@/app/context/PageVisibility";
import { useEffect, useState } from "react";

const navItems = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Program", href: "/program" },
  { label: "Scientific Tracks", href: "/scientific-tracks" },
  { label: "Abstract Submission", href: "/abstract-submission" },
  { label: "Registration", href: "/registration" },
  { label: "Guidelines", href: "/presentation-guidelines" },
  { label: "Partner Institutions", href: "/partner-institutions" },
  { label: "Hotel & Mapping", href: "/hotel-mapping" },
  { label: "Contact Us", href: "/contact-us" },
];
const loginButtonClass = "group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-[#0B2A4A] py-1 pl-3.5 pr-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#163F59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2A4A]";
const loginIconClass = "grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-[#F0C674] transition-colors group-hover:bg-white/20";

export default function Header({ showNavigation = true }: { showNavigation?: boolean }) {
  const pathname = usePathname();
  const { visibility } = usePageVisibility();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);

  // Show logout in authenticated work areas.
  const isSubmissionPage = pathname === "/submission" || pathname.startsWith("/submission/");
  const isEvaluatorPage = pathname === "/evaluator" || pathname.startsWith("/evaluator/");
  const showWorkspaceLogout = isLoggedIn && (isSubmissionPage || isEvaluatorPage);
  const visibleNavItems = navItems.filter(({ href }) => isPageVisible(href, visibility));
  const logoHref = visibleNavItems[0]?.href ?? "/login";
  const HeaderContent = showNavigation ? "nav" : "div";


  // Subtle shadow once the page is scrolled
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Check login state on mount, route changes, or storage events
  useEffect(() => {
    const checkAuth = () => {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      const userStr = typeof window !== "undefined" ? localStorage.getItem("user") : null;
      if (token && userStr) {
        try {
          const u = JSON.parse(userStr);
          setIsLoggedIn(true);
          setUserName(u.full_name || u.email || "User");
        } catch {
          setIsLoggedIn(true);
        }
      } else {
        setIsLoggedIn(false);
        setUserName(null);
      }
    };

    checkAuth();
    window.addEventListener("storage", checkAuth);
    return () => window.removeEventListener("storage", checkAuth);
  }, [pathname]);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    sessionStorage.removeItem("_adminVerified");
    setIsLoggedIn(false);
    setUserName(null);
    setMenuOpen(false);
    router.push("/login");
  };

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-all duration-300 ${
        scrolled
          ? "bg-white/90 backdrop-blur-md border-gray-200/80 shadow-[0_4px_24px_-8px_rgba(11,42,74,0.18)]"
          : "bg-white/95 backdrop-blur-sm border-gray-100"
      }`}
    >
      <HeaderContent
        className={`mx-auto flex w-full items-center ${showNavigation ? "max-w-350 justify-center min-[1700px]:max-w-[100rem]" : "max-w-7xl flex-wrap justify-between gap-y-2 px-4 sm:px-6"}`}
        style={{
          paddingInline: showNavigation ? "clamp(1rem, 2vw, 2rem)" : undefined,
          paddingBlock: "clamp(0.6rem, 0.7vw, 0.85rem)",
        }}
      >
        {/* ── Logo ── */}
        <Link href={logoHref} aria-label="Symposium website" className="group shrink-0 mr-8 lg:mr-5">
          <div
            className="relative rounded-full overflow-hidden bg-white ring-2 ring-[#D5A54D] ring-offset-2 ring-offset-white shadow-md transition-all duration-300 group-hover:scale-105 group-hover:shadow-lg"
            style={{
              width: "clamp(2.5rem, 3vw, 3.75rem)",
              height: "clamp(2.5rem, 3vw, 3.75rem)",
            }}
          >
            <Image
              src="https://res.cloudinary.com/xbloqjom/image/upload/v1794390273/logo3.png"
              alt="Symposium Logo"
              fill
              className="object-cover scale-110"
              priority
            />
          </div>
        </Link>

        {showNavigation ? (
          <>
            {/* ── Desktop navigation ── */}
            <div className="hidden xl:flex items-center gap-2">
              <ul className="flex items-center text-[13px] 2xl:text-sm font-semibold gap-0.5 2xl:gap-1">
                {visibleNavItems.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        className={`group relative block whitespace-nowrap rounded-lg px-2 py-2 2xl:px-2.5 transition-colors duration-200 ${
                          isActive
                            ? "text-[#0B2A4A]"
                            : "text-gray-500 hover:text-[#0B2A4A] hover:bg-[#0B2A4A]/5"
                        }`}
                      >
                        {item.label}
                        {/* Gold indicator */}
                        <span
                          aria-hidden
                          className={`absolute inset-x-2 2xl:inset-x-2.5 -bottom-0.5 h-0.5 rounded-full bg-[#D5A54D] origin-center transition-transform duration-300 ${
                            isActive
                              ? "scale-x-100"
                              : "scale-x-0 group-hover:scale-x-50"
                          }`}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {isLoggedIn ? (
                <div className={`flex items-center border-l border-gray-200 ${isEvaluatorPage ? "ml-2 flex-col gap-1 pl-2" : "ml-4 gap-2 pl-4"}`}>
                  {isEvaluatorPage && userName && (
                    <span className="max-w-20 truncate text-xs font-semibold text-[#0B2A4A]" title={userName}>{userName}</span>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 hover:text-red-700 border border-red-200 transition-all duration-200 shadow-xs cursor-pointer"
                    title={userName ? `Logout (${userName})` : "Logout"}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Logout</span>
                  </button>
                </div>
              ) : (
                <Link href="/login" className={loginButtonClass + " ml-4 min-h-10 2xl:ml-16 min-[1700px]:ml-40"}>
                  Login
                  <span aria-hidden="true" className={loginIconClass}>
                    <FiLogIn className="size-3.5" />
                  </span>
                </Link>
              )}
            </div>

            {/* ── Mobile / tablet right controls ── */}
            <div className="xl:hidden flex min-w-0 items-center gap-2 ml-auto">
              {isEvaluatorPage && showWorkspaceLogout && userName && (
                <span className="max-w-24 truncate text-xs font-semibold text-[#0B2A4A] sm:max-w-40" title={userName}>{userName}</span>
              )}
              {showWorkspaceLogout && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-600 text-xs font-bold hover:bg-red-100 transition-colors cursor-pointer"
                  title="Logout"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>Logout</span>
                </button>
              )}

              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 text-[#0B2A4A] hover:bg-gray-50 transition-colors"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  viewBox="0 0 24 24"
                >
                  {menuOpen ? (
                    <path d="M6 6l12 12M18 6L6 18" />
                  ) : (
                    <path d="M4 7h16M4 12h16M4 17h16" />
                  )}
                </svg>
              </button>
            </div>
          </>
        ) : isEvaluatorPage ? (showWorkspaceLogout && (
          <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-[#0B2A4A] sm:flex-none">
            <span className="truncate text-sm font-semibold" title={userName ?? undefined}>{userName}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="shrink-0 rounded-lg border border-[#0B2A4A]/20 px-3 py-2 text-sm font-semibold hover:bg-[#0B2A4A]/5"
            >
              Sign out
            </button>
          </div>
        )
        ) : showWorkspaceLogout && (
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-[#0B2A4A]/20 px-4 py-2 text-sm font-semibold text-[#0B2A4A] hover:bg-[#0B2A4A]/5"
          >
            Sign out
          </button>
        )}
      </HeaderContent>

      {/* ── Mobile / tablet panel ── */}
      {showNavigation && (
        <div
          id="mobile-nav"
          className={`xl:hidden grid transition-[grid-template-rows] duration-300 ease-out ${
            menuOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            <ul className="mx-auto max-w-7xl px-4 pb-4 pt-1 grid gap-1 sm:grid-cols-2">
              {visibleNavItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                        isActive
                          ? "bg-[#0B2A4A] text-white"
                          : "text-[#0B2A4A] hover:bg-[#0B2A4A]/5"
                      }`}
                    >
                      {item.label}
                      {isActive && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#F0C674]" />
                      )}
                    </Link>
                  </li>
                );
              })}

              {isLoggedIn ? (
                <li className="sm:col-span-2 pt-3 mt-1 border-t border-gray-100 flex items-center justify-between px-2">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="text-xs text-gray-500 font-medium truncate max-w-45">
                      {userName ? `Logged in as ${userName}` : "Logged in"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    tabIndex={menuOpen ? 0 : -1}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Logout</span>
                  </button>
                </li>
              ) : (
                <li className="mt-1 border-t border-gray-100 px-2 pt-3 sm:col-span-2">
                  <Link
                    href="/login"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => setMenuOpen(false)}
                    className={loginButtonClass + " min-h-11"}
                  >
                    Login
                    <span aria-hidden="true" className={loginIconClass}>
                      <FiLogIn className="size-3.5" />
                    </span>
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </header>
  );
}