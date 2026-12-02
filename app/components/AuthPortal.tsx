import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { FaLeaf } from "react-icons/fa";
import Header from "./Header";
import Footer from "./Footer";

const logoUrl = "https://res.cloudinary.com/xbloqjom/image/upload/v1794390154/isda2.png";
const landscapeUrl = "https://res.cloudinary.com/xbloqjom/image/upload/v1794383950/background.jpg";
export const authFieldClass = "h-12 w-full rounded-xl border border-[#0B2A4A]/20 bg-[#F5F6FA]/45 pr-4 pl-11 text-base placeholder:text-[#0A2540]/55 focus:border-[#0B2A4A] focus:outline-2 focus:outline-[#4FC3F7]/50";

type AuthPortalProps = {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
  scrollForm?: boolean;
};

export default function AuthPortal({ title, description, icon, children, scrollForm = false }: AuthPortalProps) {
  return (
    <div className={`flex min-h-dvh flex-col bg-[#F5F6FA] font-sans text-[#0A2540] ${scrollForm ? "lg:h-dvh lg:overflow-hidden" : ""}`}>
      <Header />
      <main className={`relative isolate flex flex-1 items-center overflow-hidden ${scrollForm ? "min-h-0" : ""}`}>
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20">
          <Image src={landscapeUrl} alt="" fill priority sizes="100vw" className="object-cover object-center" />
          <div className="absolute inset-0 bg-white/30" />
        </div>

        <div className={`mx-auto grid w-full max-w-[92rem] items-center gap-7 px-5 pt-8 pb-12 sm:px-10 sm:pt-10 sm:pb-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(22rem,1fr)] lg:gap-8 lg:px-12 xl:gap-10 ${scrollForm ? "lg:h-full lg:grid-rows-[minmax(0,1fr)] lg:pt-4 lg:pb-4" : "lg:pt-12 lg:pb-16"}`}>
          <section aria-label="Symposium" className="min-w-0 text-center sm:text-left">
            <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
              <Link href="/" aria-label="Symposium homepage" className="w-44 shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 sm:w-[38%]">
                <Image src={logoUrl} alt="Agri-Life Symposium logo" width={1000} height={1000} priority
                  sizes="(min-width: 1280px) 300px, (min-width: 640px) 240px, 176px"
                  className="pointer-events-none h-auto w-full scale-125 object-contain drop-shadow-xl sm:scale-150 xl:scale-165" />
              </Link>
              <div className="min-w-0 leading-[1.05]">
                <p className="text-2xl font-black tracking-tight text-[#1b5e20] md:text-3xl xl:text-[clamp(1.8rem,2.8vw,2.75rem)]">INTERNATIONAL</p>
                <p className="my-0.5 text-[clamp(1.5rem,4.5vw,2.5rem)] leading-[1.1] font-black tracking-tighter text-[#0A2540] sm:text-[clamp(1.65rem,3.55vw,3.5rem)]">
                  AGRI-LIFE &amp;<br />BIORESOURCE<br />SCIENCES
                </p>
                <p className="mt-1 text-xl font-bold tracking-[0.15em] text-[#76B947] md:text-2xl xl:text-[clamp(1.5rem,2.35vw,2.25rem)]">SYMPOSIUM</p>
              </div>
            </div>
            <div className="mx-auto mt-5 max-w-[31rem] text-center sm:mt-4 lg:ml-[calc(38%+1rem)] lg:border-l-2 lg:border-[#76B947]/40 lg:pl-4 lg:text-left">
              <span className="inline-flex rounded-full bg-[#76B947] px-3 py-1 text-xs font-bold tracking-wide text-[#0A2540]">THEME</span>
              <p className="mt-2 text-sm font-bold text-[#0A2540] sm:text-base lg:text-lg">Converging Frontiers in Agri-Life and Bioresource Sciences</p>
              <p className="mt-1 text-xs leading-snug text-[#0A2540] sm:text-sm">Science, Innovation, and Collaboration for a Resilient and Sustainable Future</p>
            </div>
          </section>

          <section aria-labelledby="auth-heading" className={`relative isolate mx-auto w-full max-w-[34rem] overflow-hidden rounded-3xl border border-white/80 bg-white/96 p-6 shadow-xl shadow-[#0B2A4A]/15 sm:p-8 xl:px-10 ${scrollForm ? "flex max-h-[75dvh] min-h-0 flex-col lg:max-h-full" : ""}`}>
            <FaLeaf aria-hidden className="pointer-events-none absolute -top-5 -right-4 -z-10 size-28 -rotate-90 text-[#76B947]/20" />
            <header className="mb-5 shrink-0 text-center">
              <div className="mx-auto mb-2.5 grid size-15 place-items-center rounded-full bg-[#0B2A4A] text-2xl text-white sm:size-17">
                {icon}
              </div>
              <h1 id="auth-heading" className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
              <p className="mt-1.5 text-sm text-[#0A2540]/75 sm:text-base">{description}</p>
              <div aria-hidden className="mx-auto mt-3 h-0.5 w-36 bg-linear-to-r from-transparent via-[#1b5e20] to-[#F0C674]" />
            </header>

            {scrollForm ? (
              <div role="region" aria-label={`${title} form`} tabIndex={0}
                className="min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain px-1 pb-1 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-[#4FC3F7]">
                {children}
              </div>
            ) : children}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
