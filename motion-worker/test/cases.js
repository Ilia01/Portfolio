// Everything here has a known answer, see cases-score.js.
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
gsap.registerPlugin(Flip);
const $ = (s) => document.querySelector(s),
  id = (i) => `[data-id="${i}"]`;
const part = new URLSearchParams(location.search).get("part");
for (const s of ["turns", "looks", "hands"])
  if (s !== part) $("#" + s).remove();
const box = (i, more = "") =>
  $("#turns").insertAdjacentHTML(
    "beforeend",
    `<div class="t ${more}" data-id="${i}"></div>`,
  );
if (part === "turns") {
  for (const i of "spin tumble edge apart3 mixed mirror over".split(" "))
    box(i);
  box("corner", "corner");
  box("middle");
  box("sole");
  gsap.to(id("spin"), {
    rotation: 540,
    x: 200,
    duration: 1.2,
    delay: 0.3,
    ease: "power2.inOut",
  });
  gsap.fromTo(
    id("tumble"),
    { transformPerspective: 600, rotationY: -120, rotationX: 20 },
    { rotationY: 240, rotationX: 20, duration: 1.2, delay: 0.3, ease: "none" },
  );
  // straight through the angle where turns in space can be read two ways
  gsap.to(id("edge"), {
    transformPerspective: 600,
    rotationY: 180,
    x: 90,
    duration: 1,
    delay: 0.3,
    ease: "sine.inOut",
  });
  // the separate properties, each on its own clock
  const e = $(id("apart3")),
    o = { fill: "both", delay: 300 };
  e.animate([{ translate: "0px 0px" }, { translate: "150px 0px" }], {
    ...o,
    duration: 1000,
    easing: "ease-out",
  });
  e.animate([{ rotate: "0deg" }, { rotate: "270deg" }], {
    ...o,
    duration: 700,
    easing: "linear",
  });
  e.animate([{ scale: "1" }, { scale: "1.5" }], {
    ...o,
    duration: 500,
    easing: "ease-in",
  });
  // a separate translate goes on outside the transform
  const m = $(id("mixed"));
  m.style.transform = "rotate(90deg)";
  m.animate([{ translate: "0px 0px" }, { translate: "120px 0px" }], {
    ...o,
    duration: 800,
    easing: "ease-in-out",
  });
  gsap.to(id("mirror"), {
    scaleX: -1,
    duration: 0.8,
    delay: 0.3,
    ease: "power1.inOut",
  });
  $(id("over")).animate([{ rotate: "y 0deg" }, { rotate: "y 180deg" }], {
    ...o,
    duration: 900,
    easing: "ease-in-out",
  });
  // GSAP turns things in an SVG around a point by moving them along at the same time
  gsap.to(id("hand"), {
    rotation: 90,
    svgOrigin: "50 30",
    duration: 0.8,
    delay: 0.3,
    ease: "power2.out",
  });
  gsap.to(id("corner"), {
    rotation: 45,
    duration: 0.8,
    delay: 0.3,
    ease: "power2.out",
  });
  gsap.to(id("middle"), {
    rotation: 45,
    duration: 0.8,
    delay: 0.3,
    ease: "power3.out",
  });
  gsap.to(id("sole"), {
    rotation: 90,
    transformOrigin: "100% 0%",
    duration: 0.8,
    delay: 0.3,
    ease: "power2.in",
  });
}
if (part === "looks") {
  const o = { fill: "both", delay: 300, duration: 800, easing: "ease-in-out" };
  const go = (i, a, b) => $(id(i)).animate([a, b], o);
  go("mask", { maskSize: "0% 100%" }, { maskSize: "100% 100%" });
  go(
    "glass",
    { backdropFilter: "blur(0px)" },
    { backdropFilter: "blur(12px)" },
  );
  go("paint", { "--part": "0%" }, { "--part": "100%" });
  go("wipe", { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%" });
  go(
    "shadow",
    { boxShadow: "0px 0px 0px 0px rgba(0,0,0,0)" },
    { boxShadow: "0px 20px 40px 0px rgba(0,0,0,0.5)" },
  );
  go(
    "clip",
    { clipPath: "inset(0 0 100% 0)" },
    { clipPath: "inset(0 0 0% 0)" },
  );
  go(
    "morph",
    { d: 'path("M0 30 L100 0 L200 30 Z")' },
    { d: 'path("M0 30 L100 60 L200 30 Z")' },
  );
  gsap.to(id("dot"), {
    attr: { cx: 190 },
    duration: 0.8,
    delay: 0.3,
    ease: "power2.inOut",
  });
  go("left", { left: "0px" }, { left: "300px" });
}
if (part === "hands") {
  $(".rows").innerHTML = "<div class=row></div>".repeat(15);
  const open = (b, f) =>
    $(b).addEventListener("click", () => {
      const e = $(b).getAttribute("aria-expanded") === "false";
      $(b).setAttribute("aria-expanded", e);
      f(e);
    });
  open(".b-fold", (e) => $(".fold").classList.toggle("on", e));
  open(".b-pad", (e) => $(".pad").classList.toggle("on", e));
  open(".b-flip", (e) => {
    const s = Flip.getState(".flips:not(.two) i");
    $(".flips").classList.toggle("right", e);
    Flip.from(s, { duration: 0.6, ease: "power2.inOut" });
  });
  open(".b-view", (e) =>
    document.startViewTransition(() => $(".two").classList.toggle("right", e)),
  );
}
if (part === "groups") {
  document.body.innerHTML = `<div id=page>
    <header class=bar style="width:300px;height:30px;background:#ccc"></header>
    <div class=side style="width:120px;height:90px;background:#aac"></div>
    <main style="padding:20px"><div class=hero style="width:400px;height:80px;background:#caa"></div>
    <section><div class=promo style="width:200px;height:50px;background:#aca"></div></section></main>
    <ul>${"<li class=item style='height:20px;width:200px;background:#eda;margin:3px'></li>".repeat(5)}</ul>
    <div class=fast><div class="q q2" ></div><div class="q q3"></div><div class="q qc"></div></div></div>`;
  document
    .querySelectorAll(".q")
    .forEach(
      (e) =>
        (e.style.cssText =
          "width:120px;height:20px;background:#357;margin:4px"),
    );
  const o = { y: 40, opacity: 0, duration: 0.6, ease: "power2.out" };
  [".bar", ".side", ".hero", ".promo"].forEach((s, i) =>
    gsap.from(s, { ...o, delay: 0.2 + [0, 0.1, 0.17, 0.35][i] }),
  );
  // one stagger, every item with a way of its own to go
  gsap.from(".item", {
    y: (i) => [-120, -140, -90, -120, -60][i],
    duration: 0.6,
    ease: "power3.out",
    stagger: 0.08,
    delay: 0.3,
  });
  gsap.to(".q2", { x: 40, duration: 0.1, delay: 0.5, ease: "power2.out" });
  gsap.to(".q3", { x: 40, duration: 0.1, delay: 0.5, ease: "power3.out" });
  gsap.to(".qc", { x: 40, duration: 0.1, delay: 0.5, ease: "circ.out" });
}
if (part === "smooth") {
  // the page itself is a tall empty thing, what's on it hangs in a fixed box that runs after the scrollbar
  document.body.style.height = "4000px";
  const p = $("#page");
  p.style.cssText = "position:fixed;top:0;left:0;width:100%;height:4000px";
  p.innerHTML = [...Array(12)]
    .map(
      (_, i) =>
        `<div class="still s${i}" style="position:absolute;top:${i * 320}px;left:80px;width:300px;height:120px;background:#9ab"></div>`,
    )
    .join("");
  p.insertAdjacentHTML(
    "beforeend",
    `<div class=real style="position:absolute;top:1500px;left:600px;width:120px;height:120px;background:#a43;opacity:0"></div>`,
  );
  let y = 0;
  gsap.ticker.add(() => {
    y += (scrollY - y) * 0.1;
    if (Math.abs(scrollY - y) < 0.05) y = scrollY;
    p.style.transform = `translate3d(0,${-y}px,0)`;
  });
  new IntersectionObserver(([e], w) => {
    if (!e.isIntersecting) return;
    w.disconnect();
    gsap.fromTo(
      ".real",
      { opacity: 0, x: -60 },
      { opacity: 1, x: 0, duration: 0.7, ease: "power2.out" },
    );
  }).observe($(".real"));
}
