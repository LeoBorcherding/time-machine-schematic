import { useEffect, useState } from "react";
import { loadResearch, tmUrl } from "@/tm/runtime";
import { plotDefs } from "../plots";

// His data scripts outside the lab set (e.g. assets/sim/lattice-data.js), injected unmodified like
// loadResearch() does, once each.
const extras = new Map<string, Promise<void>>();
function injectExtra(src: string) {
  let p = extras.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = tmUrl(src);
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`failed to load ${src}`));
      document.head.appendChild(s);
    });
    extras.set(src, p);
  }
  return p;
}

let ready: Promise<void> | null = null;
export function loadAll() {
  ready ??= loadResearch().then(() =>
    Promise.all([...new Set(plotDefs.flatMap((d) => d.extraScripts ?? []))].map(injectExtra)).then(
      () => undefined,
    ),
  );
  return ready;
}

export function useResearch(): { ready: boolean; error: string | null } {
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({ ready: false, error: null });
  useEffect(() => {
    let live = true;
    loadAll().then(
      () => live && setState({ ready: true, error: null }),
      (e: Error) => live && setState({ ready: false, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}
