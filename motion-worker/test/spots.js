// A page of things a recorder likes to miss: springs, hover and click, shadow roots, frames, canvases, scroll-timeline.
import { animate } from "motion";
const $ = (s) => document.querySelector(`[data-id="${s}"]`);
const spring = (id, x, o) =>
  animate($(id), { x }, { type: "spring", delay: 0.2, ...o });
spring("s-under", 200, { stiffness: 300, damping: 20 });
spring("s-mass", 200, { stiffness: 100, damping: 12, mass: 2 });
spring("s-over", 200, { stiffness: 100, damping: 40 });
spring("s-vel", 200, { stiffness: 200, damping: 18, velocity: 900 });
spring("s-time", 200, { duration: 0.8, bounce: 0.4 });
spring("s-crit", 200, { stiffness: 170, damping: 26 });
const slide = (e, x) =>
  e.animate([{ transform: "none" }, { transform: `translateX(${x}px)` }], {
    duration: 800,
    delay: 300,
    easing: "cubic-bezier(.7,0,.2,1)",
    fill: "forwards",
  });
slide($("css"), 180);
for (const mode of ["open", "closed"])
  customElements.define(
    `x-${mode}`,
    class extends HTMLElement {
      connectedCallback() {
        const root = this.attachShadow({ mode });
        root.innerHTML = `<div class="in" style="width:60px;height:60px;background:#246"></div>`;
        slide(root.firstChild, mode === "open" ? 150 : 120);
      }
    },
  );
document.querySelector(".same").srcdoc =
  `<body style="margin:0"><style>@keyframes f{to{transform:translateX(140px)}}</style><div class="fr" style="width:60px;height:60px;background:#642;animation:f .9s .3s ease-in-out both"></div>`;
document.querySelector(".acc").addEventListener("click", (e) => {
  const on = document.querySelector(".panel").classList.toggle("open");
  e.target.setAttribute("aria-expanded", on);
});
document
  .querySelector(".dlg")
  .addEventListener("click", () =>
    document.querySelector(".modal").classList.toggle("open"),
  );
// a list that uses its rows again further down
const list = document.querySelector(".list");
for (let i = 0; i < 6; i++) {
  const r = document.createElement("div");
  r.className = "row";
  r.style.cssText = "position:absolute;width:200px;height:90px;background:#ddd";
  list.append(r);
}
const place = () => {
  const first = Math.max(0, Math.floor((scrollY - 600) / 100));
  [...list.children].forEach((_, k) => {
    const n = first + k;
    const row = list.children[n % 6];
    row.textContent = "Row " + n;
    row.style.transform = `translateY(${n * 100}px)`;
  });
};
addEventListener("scroll", place);
place();
// a ball crossing a 2D canvas with power2.out, and a triangle doing the same in WebGL
const t0 = performance.now(),
  c = document.querySelector("#c2d").getContext("2d"),
  gl = document.querySelector("#gl").getContext("webgl"),
  at = (t) => 1 - (1 - Math.min(1, Math.max(0, (t - 300) / 1000))) ** 3;
const shader = (type, src) => {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
};
let where;
if (gl) {
  const p = gl.createProgram();
  gl.attachShader(
    p,
    shader(
      gl.VERTEX_SHADER,
      "attribute vec2 a;uniform vec2 at;void main(){gl_Position=vec4(a+at,0.,1.);}",
    ),
  );
  gl.attachShader(
    p,
    shader(
      gl.FRAGMENT_SHADER,
      "precision mediump float;void main(){gl_FragColor=vec4(.8,.1,.1,1.);}",
    ),
  );
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-0.2, -0.3, 0.2, -0.3, 0, 0.3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  where = gl.getUniformLocation(p, "at");
}
(function draw(now) {
  const e = at((now ?? t0) - t0);
  c.clearRect(0, 0, 300, 150);
  c.fillStyle = "#c22";
  c.beginPath();
  c.arc(30 + 220 * e, 75, 20, 0, 7);
  c.fill();
  if (gl) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(where, -0.7 + 1.4 * e, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(draw);
})();
