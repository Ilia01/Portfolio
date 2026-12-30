// The harder half of the test page: what real sites do and one tween at a time doesn't cover.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
gsap.registerPlugin(ScrollTrigger);
const $ = (s) => `[data-id="${s}"]`;

// the load
gsap.fromTo(
  $("fade"),
  { autoAlpha: 0, y: 60, rotation: -12 },
  {
    autoAlpha: 1,
    y: 0,
    rotation: 0,
    duration: 1.2,
    delay: 0.2,
    ease: "elastic.out(1,0.5)",
  },
);
gsap.from($("grow"), {
  scale: 0,
  rotation: 90,
  duration: 0.8,
  delay: 0.3,
  ease: "back.out(1.7)",
});
gsap.to($("yoyo"), {
  y: -40,
  duration: 0.5,
  delay: 0.1,
  ease: "sine.inOut",
  repeat: -1,
  yoyo: true,
});
gsap.to($("spin"), { rotation: 360, duration: 1.6, ease: "none", repeat: -1 });
gsap.to($("beat"), {
  scale: 1.3,
  duration: 0.3,
  ease: "power2.out",
  repeat: -1,
  repeatDelay: 0.4,
});
gsap.from($("blur"), {
  filter: "blur(20px)",
  opacity: 0,
  duration: 0.9,
  delay: 0.25,
  ease: "power2.out",
});
gsap.fromTo(
  $("clip"),
  { clipPath: "inset(0% 100% 0% 0%)" },
  {
    clipPath: "inset(0% 0% 0% 0%)",
    duration: 1.1,
    delay: 0.2,
    ease: "power3.inOut",
  },
);
gsap.fromTo(
  $("poly"),
  { clipPath: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)" },
  {
    clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
    duration: 1,
    delay: 0.4,
    ease: "power4.inOut",
  },
);
gsap.to($("colour"), {
  backgroundColor: "#d02020",
  duration: 0.7,
  delay: 0.3,
  ease: "power1.inOut",
});
gsap.from($("skew"), {
  skewY: 10,
  y: 120,
  duration: 1,
  delay: 0.15,
  ease: "power4.out",
});
gsap.from($("flip"), {
  rotationX: -90,
  transformPerspective: 600,
  duration: 1,
  delay: 0.3,
  ease: "power2.out",
});
gsap.to($("steps"), { x: 200, duration: 1, delay: 0.2, ease: "steps(8)" });
gsap.to($("wide"), {
  width: 300,
  duration: 0.8,
  delay: 0.3,
  ease: "power2.inOut",
});
gsap.from(".mid", {
  y: 50,
  duration: 0.6,
  delay: 0.2,
  ease: "power2.out",
  stagger: { each: 0.07, from: "center" },
});
gsap.from(".back", {
  y: 50,
  duration: 0.6,
  delay: 0.2,
  ease: "power2.out",
  stagger: { each: 0.05, from: "end" },
});
gsap.from(".far", {
  x: (i) => 40 * (i + 1),
  duration: 0.7,
  delay: 0.3,
  ease: "power3.out",
  stagger: 0.1,
});
gsap.to($("turn"), {
  rotationX: 360,
  duration: 1,
  delay: 0.2,
  ease: "power1.inOut",
});
// a curve with no name
gsap.to($("odd"), {
  x: 240,
  duration: 1.2,
  delay: 0.2,
  ease: (p) => p - 0.13 * Math.sin(p * Math.PI * 4) * (1 - p),
});

// scrolling
const on = (trigger, start, end, scrub = true) => ({
  trigger,
  start,
  end,
  scrub,
});
gsap.to($("par"), {
  y: -160,
  ease: "none",
  scrollTrigger: on($("sec1"), "top bottom", "bottom top"),
});
gsap.fromTo(
  $("scrub"),
  { x: -300, opacity: 0 },
  {
    x: 0,
    opacity: 1,
    ease: "none",
    scrollTrigger: on($("sec1"), "top 80%", "top 20%"),
  },
);
gsap.to($("lag"), {
  rotation: 180,
  ease: "none",
  scrollTrigger: on($("sec1"), "top bottom", "bottom top", 1),
});
gsap.from($("reveal"), {
  y: 80,
  opacity: 0,
  duration: 0.8,
  ease: "power3.out",
  scrollTrigger: { trigger: $("reveal"), start: "top 80%" },
});
gsap.from(".item", {
  y: 60,
  opacity: 0,
  duration: 0.6,
  stagger: 0.1,
  ease: "power2.out",
  scrollTrigger: { trigger: $("sec2"), start: "top 70%" },
});
gsap.to($("track"), {
  x: -1200,
  ease: "none",
  scrollTrigger: {
    trigger: $("sec3"),
    start: "top top",
    end: "+=1200",
    pin: true,
    scrub: true,
  },
});
// each waits for itself
gsap.utils.toArray(".card").forEach((e) =>
  gsap.from(e, {
    x: -90,
    duration: 0.5,
    ease: "power2.out",
    scrollTrigger: { trigger: e, start: "top 90%" },
  }),
);
new IntersectionObserver(
  (all) => all.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
  { threshold: 0.5 },
).observe(document.querySelector($("seen")));

// here for a moment and then gone from the page
const guest = document
  .querySelector("#top")
  .appendChild(document.createElement("u"));
gsap.to(guest, {
  x: 90,
  duration: 0.6,
  delay: 0.2,
  onComplete: () => guest.remove(),
});

// this one is already on its way when it's added
gsap.delayedCall(0.5, () => {
  const late = document.createElement("i");
  late.id = "late";
  late.style.cssText =
    "position:absolute;left:0;top:0;width:40px;height:40px;background:#234";
  document.querySelector("#top").append(late);
  late.style.opacity = 0;
  const m = late.animate(
    [
      { opacity: 0, transform: "translateY(24px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 600, easing: "cubic-bezier(.16, 1, .3, 1)" },
  );
  m.currentTime = 14;
  // and what stays is only set once it's over
  m.onfinish = () => (late.style.opacity = 1);
});
