"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import "@/lib/install";
import { Icon, type IconName } from "./icons";

const STALE = 6 * 3600 * 1000;

const tabs: { href: string; also?: string[]; label: string; icon: IconName; on: IconName }[] = [
  { href: "/", also: ["/arret", "/bus"], label: "Accueil", icon: "house", on: "houseOn" },
  { href: "/favoris", label: "Favoris", icon: "star", on: "starOn" },
  { href: "/itineraire", label: "Itinéraire", icon: "path", on: "pathOn" },
  { href: "/carte", label: "Carte", icon: "map", on: "mapOn" },
  { href: "/lignes", also: ["/ligne"], label: "Lignes", icon: "bus", on: "busOn" },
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
          <button className="brand" onClick={back}><Icon name="back" size={22} />Retour</button>
        )}
        <nav aria-label="Principal">
          {tabs.map((t) => {
            const here = path === t.href || t.also?.includes(path);
            return (
              <Link key={t.href} href={t.href} aria-current={here ? "page" : undefined}>
                <Icon name={here ? t.on : t.icon} />
                {t.label}
              </Link>
            );
          })}
        </nav>
        <Link className="about" href="/infos" aria-label="Infos" aria-current={path === "/infos" ? "page" : undefined}>
          <Icon name={path === "/infos" ? "infoOn" : "info"} />
        </Link>
      </header>
      <main id="contenu" className={path === "/carte" ? "wide" : undefined}>{children}</main>
    </>
  );
}
