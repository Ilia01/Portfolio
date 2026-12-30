/** Pages a recorded move can be tried on: four small ones that are always here, and whatever someone pastes. */

export type Mine = {
  /** one of LAYOUTS, or "own" */
  layout: string;
  html: string;
  selector: string;
  narrow: boolean;
};

const BASE = `body{margin:0;height:100vh;box-sizing:border-box;padding:0 6vw;display:grid;place-content:center;justify-items:center;
font:500 19px/1.4 Text,system-ui,sans-serif;background:#f7f8f4;color:#1b2a21;overflow:hidden}
h1,h3,p,ul{margin:0;padding:0}img{display:block;max-width:100%}`;
const ART = "/motion/shoti-art";

export const LAYOUTS: Record<
  string,
  { label: string; selector: string; html: string }
> = {
  cards: {
    label: "Cards",
    selector: ".card",
    html: `<style>${BASE}
.row{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;width:90vw;max-width:1120px}
.card{background:#fff;border:1px solid #d5dcd3;border-radius:6px;padding:34px 18px 26px}
.card img{height:170px;width:100%;object-fit:contain;margin-bottom:18px}
h3{font-size:25px;line-height:1.2}p{color:#5b6b60;font-size:18px}
@media(max-width:600px){.row{grid-template-columns:1fr 1fr;gap:12px}.card{padding:14px 12px}.card img{height:90px;margin-bottom:10px}h3{font-size:18px}p{font-size:14px}}</style>
<div class="row">
${[
  ["loaf", "A whole one", "Still hot"],
  ["loaf-half", "Half", "For the walk home"],
  ["loaf-ends", "Just the ends", "The best part"],
  ["loaf-bitten", "This one", "Sorry, I was hungry"],
]
  .map(
    ([src, name, note]) =>
      `<div class="card"><img src="${ART}/${src}.webp" alt=""><h3>${name}</h3><p>${note}</p></div>`,
  )
  .join("\n")}
</div>`,
  },
  headline: {
    label: "Headline",
    selector: ".word",
    html: `<style>${BASE}
h1{font:800 min(13vw,150px)/.95 Text,system-ui,sans-serif;letter-spacing:-.035em;max-width:1100px}
.word{display:inline-block;margin-right:.2em}</style>
<h1>${"First bread comes out at seven"
      .split(" ")
      .map((w) => `<span class="word">${w}</span>`)
      .join(" ")}</h1>`,
  },
  list: {
    label: "List",
    selector: "li",
    html: `<style>${BASE}
ul{list-style:none;width:min(88vw,780px)}
li{display:flex;justify-content:space-between;padding:20px 4px;border-bottom:1px solid #b9c5bb;font-size:min(6vw,32px);font-weight:600;line-height:1.2}
li span{font-weight:400;color:#5b6b60}</style>
<ul>
${[
  ["7:00", "First batch"],
  ["9:30", "Second batch"],
  ["12:00", "The big one"],
  ["16:00", "For after work"],
  ["19:00", "Whatever’s left"],
]
  .map(([a, b]) => `<li>${b}<span>${a}</span></li>`)
  .join("\n")}
</ul>`,
  },
  picture: {
    label: "One picture",
    selector: ".picture",
    html: `<style>${BASE}
.picture{width:min(74vw,680px)}</style>
<img class="picture" src="${ART}/loaf.webp" alt="">`,
  },
};

/** Nothing in it may run, load another page or go anywhere. */
export function harmless(html: string): string {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll(
    "script,iframe,object,embed,frame,meta[http-equiv],base",
  ).forEach((e) => e.remove());
  for (const e of d.querySelectorAll("*"))
    for (const { name, value } of [...e.attributes])
      if (/^on/i.test(name) || /^\s*javascript:/i.test(value))
        e.removeAttribute(name);
  return d.documentElement.outerHTML;
}

const safe = (s: string) => CSS.escape(s);
const count = (d: Document, q: string) => [...d.querySelectorAll(q)];
/** A selector for an element and the others like it. */
export function selectorOf(el: Element): string {
  const d = el.ownerDocument,
    tag = el.localName;
  if (el === d.body || el === d.documentElement) return tag;
  // a class says what something is when everything that has it stands in the same kind of place
  const alike = [...el.classList]
    .map((c) => `.${safe(c)}`)
    .map((q) => [q, count(d, q)] as const)
    .filter(([, all]) =>
      all.every(
        (o) =>
          o.localName === tag &&
          (o.parentElement === el.parentElement ||
            (!!o.parentElement?.className &&
              o.parentElement.className === el.parentElement?.className)),
      ),
    )
    .sort((a, b) => b[1].length - a[1].length);
  if (alike.length) return alike[0][0];
  if (el.id && count(d, `#${safe(el.id)}`).length === 1)
    return `#${safe(el.id)}`;
  const up = el.parentElement;
  return !up || up === d.body ? `body > ${tag}` : `${selectorOf(up)} > ${tag}`;
}

/** What a selector finds, or nothing while it's still being typed. */
export function find(d: Document | null | undefined, q: string): HTMLElement[] {
  try {
    return [...(d?.querySelectorAll<HTMLElement>(q) ?? [])].slice(0, 60);
  } catch {
    return [];
  }
}
