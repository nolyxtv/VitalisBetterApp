"use client";
import { useEffect, useState } from "react";
import { searchAddresses, type Address } from "../address";

const none: Address[] = [];

/** Adresses proposées pendant la frappe, demandées après une courte pause. */
export function useAddresses(query: string): { list: Address[]; status: "idle" | "loading" | "ok" | "down" } {
  const [state, setState] = useState<{ query: string; list?: Address[] }>({ query: "", list: none });
  // Le service refuse moins de 3 caractères.
  const wanted = query.length >= 3;
  useEffect(() => {
    if (!wanted) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchAddresses(query, AbortSignal.any([abort.signal, AbortSignal.timeout(8000)])).then(
        (list) => { if (!abort.signal.aborted) setState({ query, list }); },
        () => { if (!abort.signal.aborted) setState({ query }); },
      );
    }, 300);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [query, wanted]);
  if (!wanted) return { list: none, status: "idle" };
  if (state.query !== query) return { list: none, status: "loading" };
  return state.list ? { list: state.list, status: "ok" } : { list: none, status: "down" };
}
