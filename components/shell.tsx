"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import "@/lib/install";

const STALE = 6 * 3600 * 1000;

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const tabs = [
  { href: "/", also: ["/arret", "/bus"], label: "Accueil", icon: icon("M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6") },
  { href: "/favoris", label: "Favoris", icon: icon("m12 3.500 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 17.200l-5.400 3 1.100-6.100-4.500-4.200 6.100-.8z") },
  { href: "/itineraire", label: "Itinéraire", icon: icon("M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z") },
  { href: "/carte", label: "Carte", icon: icon("M9 4 3 6.500v13L9 17l6 3 6-2.500v-13L15 7zM9 4v13M15 7v13") },
  { href: "/lignes", also: ["/ligne"], label: "Lignes", icon: icon("M9 6h12M9 12h12M9 18h12M4 6v.01M4 12v.01M4 18v.01") },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD}`).catch(() => {});
    // Une app installée peut rester ouverte des jours : on repart sur les derniers horaires.
    const opened = Date.now();
    const renew = () => { if (!document.hidden && navigator.onLine && Date.now() - opened > STALE) location.reload(); };
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);
  // Pages de l'app ouvertes avant celle-ci. Sans elles (lien partagé), « Retour » mène à l'accueil.
  const depth = useRef(-1);
  const popped = useRef(false);
  useEffect(() => {
    const pop = () => { popped.current = true; };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    depth.current = Math.max(0, depth.current + (popped.current ? -1 : 1));
    popped.current = false;
  }, [path]);
  const back = () => (depth.current > 0 ? router.back() : router.push("/"));
  return (
    <>
      <a className="skip" href="#contenu">Aller au contenu</a>
      <header className="top">
        {tabs.some((t) => t.href === path) ? (
          <Link href="/" className="brand">
            <img src="/logo.svg" alt="" width="36" height="36" />
            Vitaapp
          </Link>
        ) : (
          <button className="brand" onClick={back}>{icon("M15 5l-7 7 7 7")}Retour</button>
        )}
        <nav aria-label="Principal">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} aria-current={path === t.href || t.also?.includes(path) ? "page" : undefined}>
              {t.icon}
              {t.label}
            </Link>
          ))}
        </nav>
        <Link className="about" href="/infos" aria-label="Infos" aria-current={path === "/infos" ? "page" : undefined}>
          {icon("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01")}
        </Link>
      </header>
      <main id="contenu" className={path === "/carte" ? "wide" : undefined}>{children}</main>
    </>
  );
}
