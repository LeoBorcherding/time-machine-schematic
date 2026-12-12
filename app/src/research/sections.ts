// Austin's text is never copied into the app: each section is cut out of his own page at runtime
// (fetched from /tm/) and rendered as his HTML, with only relative links/images re-pointed at /tm/.
import { tmUrl } from "@/tm/runtime";

export type TmPageName = "index.html" | "temporal-mechanics.html" | "time_machine.html";

export interface Section {
  page: TmPageName;
  /** index.html: the <section id>; temporal-mechanics.html: the h2 id ("s5") or "s5.3" for an h3. */
  id: string;
  title: string;
  html: string;
}

const cache = new Map<TmPageName, Promise<Map<string, Section>>>();

function absolutize(root: Element, page: TmPageName) {
  const base = new URL(tmUrl(page), "http://tm.local");
  for (const el of root.querySelectorAll<HTMLElement>("[src],[href]")) {
    for (const attr of ["src", "href"] as const) {
      const v = el.getAttribute(attr);
      if (!v || /^(https?:|mailto:|data:|#)/.test(v)) continue;
      const u = new URL(v, base);
      el.setAttribute(attr, u.pathname + u.hash);
    }
    if (el.tagName === "A" && /^https?:/.test(el.getAttribute("href") ?? "")) {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noreferrer");
    }
  }
  for (const a of root.querySelectorAll("a[href^='#']")) {
    const h = a.getAttribute("href") ?? "";
    a.setAttribute("href", `${tmUrl(page)}${h}`);
    a.setAttribute("target", "_blank");
  }
}

const text = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Splits one of Austin's pages into its sections. Pure (DOM in, sections out) so tests can use it. */
export function splitPage(page: TmPageName, html: string): Map<string, Section> {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = new Map<string, Section>();
  const add = (id: string, title: string, nodes: Element[]) => {
    const box = doc.createElement("div");
    for (const n of nodes) box.appendChild(n.cloneNode(true));
    absolutize(box, page);
    out.set(id, { page, id, title, html: box.innerHTML });
  };

  if (page === "index.html") {
    for (const s of doc.querySelectorAll("section[id]"))
      if (s.querySelector("h2")) add(s.id, text(s.querySelector("h2")), [s]);
  } else if (page === "temporal-mechanics.html") {
    const article = doc.querySelector("article") ?? doc.body;
    const abs = article.querySelector("section#abstract");
    if (abs) add("abstract", text(abs.querySelector("h2")), [abs]);
    let h2: { id: string; title: string; nodes: Element[] } | null = null;
    let h3: { id: string; title: string; nodes: Element[] } | null = null;
    const flush3 = () => {
      if (h3) add(h3.id, h3.title, h3.nodes);
      h3 = null;
    };
    const flush2 = () => {
      flush3();
      if (h2) add(h2.id, h2.title, h2.nodes);
      h2 = null;
    };
    for (const el of [...article.children]) {
      if (el === abs) continue;
      if (el.tagName === "H2" && el.id) {
        flush2();
        h2 = { id: el.id, title: text(el), nodes: [el] };
        continue;
      }
      if (!h2) continue;
      h2.nodes.push(el);
      if (el.tagName === "H3") {
        flush3();
        const num = text(el).match(/^(\d+\.\d+)/)?.[1];
        const ruleNo = text(el).match(/^Rule (\d+)/)?.[1];
        const id = num ? `s${num}` : ruleNo ? `${h2.id}.rule${ruleNo}` : el.id || `${h2.id}.${h2.nodes.length}`;
        h3 = { id, title: text(el), nodes: [el] };
      } else h3?.nodes.push(el);
    }
    flush2();
  } else {
    for (const s of doc.querySelectorAll("section[aria-labelledby]")) {
      const h = s.querySelector("h2[id]");
      if (h) add(h.id, text(h), [s]);
    }
  }
  return out;
}

export function loadPage(page: TmPageName): Promise<Map<string, Section>> {
  let p = cache.get(page);
  if (!p) {
    p = fetch(tmUrl(page))
      .then((r) => {
        if (!r.ok) throw new Error(`${page}: ${r.status}`);
        return r.text();
      })
      .then((h) => splitPage(page, h));
    cache.set(page, p);
  }
  return p;
}
