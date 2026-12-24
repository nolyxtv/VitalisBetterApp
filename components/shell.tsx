"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import "@/lib/install";

const STALE = 6 * 3600 * 1000;

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const tabs = [
  { href: "/", also: "/arret", label: "Arrêts", icon: icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5") },
  { href: "/itineraire", label: "Itinéraire", icon: icon("M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z") },
  { href: "/lignes", also: "/ligne", label: "Lignes", icon: icon("M6 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM18 15.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8.500 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.500") },
  { href: "/carte", label: "Carte", icon: icon("M9 4 3 6.500v13L9 17l6 3 6-2.500v-13L15 7zM9 4v13M15 7v13") },
  { href: "/infos", label: "Infos", icon: icon("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01") },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD}`).catch(() => {});
    // Une app installée peut rester ouverte des jours : on repart sur les derniers horaires.
    const opened = Date.now();
    const renew = () => { if (!document.hidden && navigator.onLine && Date.now() - opened > STALE) location.reload(); };
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);
  return (
    <>
      <a className="skip" href="#contenu">Aller au contenu</a>
      <header className="top">
        <Link href="/" className="brand">
          <img src="/logo.svg" alt="" width="36" height="36" />
          Vitaapp
        </Link>
        <nav aria-label="Principal">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} aria-current={path === t.href || path === t.also ? "page" : undefined}>
              {t.icon}
              {t.label}
            </Link>
          ))}
        </nav>
      </header>
      <main id="contenu" className={path === "/carte" ? "wide" : undefined}>{children}</main>
    </>
  );
}
