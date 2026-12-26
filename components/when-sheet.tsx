"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { dayKey } from "@/lib/schedule";
import { days, localTime, readTime, roundUp, STEP, whenLabel } from "@/lib/when";
import { Views } from "./ui";

export type Mode = "depart" | "arrivee";

const pad = (n: number) => String(n).padStart(2, "0");
const hours = Array.from({ length: 24 }, (_, i) => pad(i));
const minutes = Array.from({ length: 60 / STEP }, (_, i) => pad(i * STEP));

/** Molette : on la fait glisser, on touche une valeur, ou on utilise les flèches du clavier. */
function Wheel({ label, values, index, pick }: { label: string; values: string[]; index: number; pick: (index: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const row = () => (box.current!.firstElementChild as HTMLElement).offsetHeight;
  const go = (i: number, behavior: ScrollBehavior = "auto") => box.current!.scrollTo({ top: Math.min(values.length - 1, Math.max(0, i)) * row(), behavior });
  // Après l'ouverture du panneau : caché, il ne défile pas.
  useEffect(() => { go(index); }, []);
  return (
    <div
      ref={box} className="wheel" role="spinbutton" tabIndex={0} aria-label={label}
      aria-valuenow={+values[index]} aria-valuetext={values[index]} aria-valuemin={0} aria-valuemax={+values.at(-1)!}
      onScroll={() => { const i = Math.min(values.length - 1, Math.max(0, Math.round(box.current!.scrollTop / row()))); if (i !== index) pick(i); }}
      onKeyDown={(e) => {
        const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: values.length - 1 }[e.key];
        if (to !== undefined) { e.preventDefault(); go(to); }
      }}
    >
      {values.map((v, i) => <div key={v} aria-hidden="true" data-on={i === index || undefined} onClick={() => go(i, "smooth")}>{v}</div>)}
    </div>
  );
}

/** Panneau de choix du jour et de l'heure d'un trajet. */
export function WhenSheet({ mode: first, start, now, last, done, close }: {
  mode: Mode; start: number; now: number;
  /** Dernier jour des horaires, AAAAMMJJ. */
  last: string;
  /** Rend l'heure choisie au format de `localTime`, vide pour « maintenant ». */
  done: (time: string, mode: Mode) => void;
  close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(first);
  const [initial] = useState(() => localTime(roundUp(Math.max(start, now))));
  const list = days(now, last);
  const [day, setDay] = useState(() => { const key = dayKey(readTime(initial)!); return list.some((d) => d.key === key) ? key : list[0].key; });
  const [hour, setHour] = useState(+initial.slice(11, 13));
  const [minute, setMinute] = useState(+initial.slice(14, 16) / STEP);
  useLayoutEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  useEffect(() => { box.current!.querySelector(".day[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest" }); }, []);
  const time = readTime(`${day.replace(/(....)(..)(..)/, "$1-$2-$3")}T${hours[hour]}:${minutes[minute]}`)!;
  const past = time < now - 60;
  return (
    <dialog ref={box} className="sheet" aria-label="Choisir le jour et l'heure" onClose={close} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <div className="sheet-in">
        <Views label="Type d'horaire" value={mode} pick={setMode} options={{ depart: "Partir à", arrivee: "Arriver à" }} />
        <div className="days" role="group" aria-label="Jour">
          {list.map((d) => (
            <button key={d.key} className="day" aria-pressed={d.key === day} aria-label={d.full} onClick={() => setDay(d.key)}>
              <small>{d.top}</small><strong>{d.number}</strong><small>{d.month}</small>
            </button>
          ))}
        </div>
        <div className="wheels">
          <Wheel label="Heure" values={hours} index={hour} pick={setHour} />
          <b aria-hidden="true">:</b>
          <Wheel label="Minutes" values={minutes} index={minute} pick={setMinute} />
        </div>
        <p role="status" className={past ? "trouble" : "muted"}>{past ? "Cette heure est déjà passée." : whenLabel(time, now)}</p>
        <div className="sheet-actions">
          <button className="button" onClick={() => done("", "depart")}>Maintenant</button>
          <button className="button primary" disabled={past} onClick={() => done(localTime(time), mode)}>Valider</button>
        </div>
      </div>
    </dialog>
  );
}
