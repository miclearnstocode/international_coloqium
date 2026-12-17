"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

export type CSSVariableStyle = CSSProperties & {
  [key: `--${string}`]: string | number | undefined;
};

export function scrollOffsetStyle(offset: number): CSSVariableStyle {
  return { "--scroll-y": `${offset}px` };
}

export function useInView<T extends HTMLElement>(options?: IntersectionObserverInit) {
  const [element, setElement] = useState<T | null>(null);
  const attach = useCallback((node: T | null) => setElement(node), []);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.unobserve(element);
        }
      },
      { threshold: 0.15, ...options },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, options]);

  return [attach, inView] as const;
}

export function useScrollProgress<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const attach = useCallback((node: T | null) => setElement(node), []);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!element) return;
    let raf = 0;
    const update = () => {
      const rect = element.getBoundingClientRect();
      const total = rect.height + window.innerHeight;
      const passed = window.innerHeight - rect.top;
      setProgress(Math.max(0, Math.min(1, passed / total)));
    };
    const scheduleUpdate = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [element]);

  return [attach, progress] as const;
}
