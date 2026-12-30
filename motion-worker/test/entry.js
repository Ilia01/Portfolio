import { gsap } from "gsap";
import { animate, spring } from "motion";
import { animate as anime, eases } from "animejs";
const $ = (s) => `[data-id="${s}"]`;
window.gsap = undefined; // library is bundled and not exposed, as on real sites
gsap.to($("g-power2"), {
  x: 300,
  duration: 0.8,
  delay: 0.2,
  ease: "power2.out",
});
gsap.to($("g-expo"), { y: 120, duration: 1.4, delay: 0.3, ease: "expo.inOut" });
gsap.from($("g-back"), {
  scale: 0.4,
  duration: 0.6,
  delay: 0.5,
  ease: "back.out(1.7)",
});
gsap.to($("g-back3"), {
  x: 200,
  duration: 0.9,
  delay: 0.1,
  ease: "back.out(3)",
});
// several moves with no pause between them
gsap
  .timeline({ delay: 0.3 })
  .to($("g-hop"), { y: -90, duration: 0.3, ease: "power1.out" })
  .to($("g-hop"), { y: 0, duration: 0.35, ease: "power2.in" });
gsap
  .timeline({ delay: 0.25 })
  .to($("g-squash"), { scaleY: 0.8, duration: 1 / 24, ease: "none" })
  .to($("g-squash"), {
    scaleY: 1,
    duration: 0.625,
    ease: "elastic.out(1,0.4)",
  });
gsap.to($("g-elastic"), {
  x: 200,
  duration: 1.5,
  delay: 0.2,
  ease: "elastic.out(1,0.3)",
});
gsap.to($("g-bounce"), {
  y: 150,
  duration: 1.1,
  delay: 0.4,
  ease: "bounce.out",
});
gsap.to($("g-expoout"), {
  x: 400,
  duration: 1.2,
  delay: 0.25,
  ease: "expo.out",
});
gsap.to($("g-rot"), {
  rotation: 270,
  duration: 1,
  delay: 0.2,
  ease: "power1.inOut",
});
gsap.to($("g-circ"), {
  opacity: 0.2,
  duration: 0.7,
  delay: 0.6,
  ease: "circ.in",
});
gsap.from(".st", {
  y: 40,
  opacity: 0,
  duration: 0.5,
  stagger: 0.08,
  delay: 0.3,
  ease: "power3.out",
});
animate(
  $("m-bez"),
  { x: 250 },
  { duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] },
);
animate(
  $("m-spring"),
  { x: 200 },
  { type: "spring", stiffness: 120, damping: 10, mass: 1, delay: 0.2 },
);
animate(
  $("m-op"),
  { opacity: 0.1 },
  { duration: 0.5, delay: 0.4, ease: "easeInOut" },
);
anime($("a-quart"), {
  translateX: 220,
  duration: 1000,
  delay: 150,
  ease: "outQuart",
});
anime($("a-sine"), {
  translateY: 90,
  duration: 650,
  delay: 300,
  ease: "inOutSine",
});
setTimeout(() => document.querySelector($("c-trans")).classList.add("go"), 350);
document
  .querySelector($("w-api"))
  .animate([{ transform: "none" }, { transform: "translateX(180px)" }], {
    duration: 750,
    delay: 200,
    easing: "cubic-bezier(.7,0,.2,1)",
    fill: "forwards",
  });
