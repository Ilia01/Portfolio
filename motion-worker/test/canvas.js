// Six canvases with movements whose answers are known: two of three.js, one of Pixi, one shader of its own and two 2D.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as THREE from "three";
import { Application, Graphics } from "pixi.js";
gsap.registerPlugin(ScrollTrigger);
const $ = (id) => document.getElementById(id);

const world = (canvas) => {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true }),
    scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(50, 420 / 300, 0.1, 100);
  renderer.setSize(420, 300, false);
  camera.position.z = 8;
  const go = () => {
    renderer.render(scene, camera);
    requestAnimationFrame(go);
  };
  go();
  return { scene, camera };
};
const ball = (x, y, color, material) =>
  new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    material ?? new THREE.MeshBasicMaterial({ color, transparent: true }),
  )
    .translateX(x)
    .translateY(y);
{
  const { scene } = world($("world"));
  const planet = ball(-3, 0, "#a33");
  planet.name = "Planet";
  scene.add(planet);
  gsap.from(planet.position, {
    y: -4,
    duration: 1.2,
    delay: 0.3,
    ease: "power3.out",
  });
  gsap.fromTo(
    planet.material,
    { opacity: 0 },
    { opacity: 1, duration: 0.6, delay: 0.3, ease: "none" },
  );
  gsap.to(planet.rotation, {
    y: Math.PI * 2,
    duration: 2,
    ease: "none",
    repeat: -1,
  });
  const row = [0, 1, 2, 3].map((k) => ball(-1 + k * 1.1, 2, "#368"));
  scene.add(...row);
  gsap.from(
    row.map((b) => b.scale),
    {
      x: 0,
      y: 0,
      z: 0,
      duration: 0.7,
      delay: 0.4,
      stagger: 0.12,
      ease: "back.out(1.7)",
    },
  );
  const paint = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uProgress: { value: 0 } },
    vertexShader:
      "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "uniform float uProgress,uTime;void main(){gl_FragColor=vec4(uProgress,sin(uTime)*.2+.3,.4,1.);}",
  });
  scene.add(ball(2, -1, "", paint));
  gsap.to(paint.uniforms.uProgress, {
    value: 1,
    duration: 1.5,
    delay: 0.2,
    ease: "power2.inOut",
  });
  gsap.ticker.add((t) => (paint.uniforms.uTime.value = t));
}
{
  const { scene, camera } = world($("deep"));
  scene.add(ball(0, 0, "#383"));
  gsap.to(camera.position, {
    z: 3,
    ease: "none",
    scrollTrigger: { start: 300, end: 1300, scrub: true },
  });
}
{
  const gl = $("raw").getContext("webgl"),
    p = gl.createProgram();
  for (const [kind, text] of [
    [
      gl.VERTEX_SHADER,
      "attribute vec2 p;uniform vec2 uShift;void main(){gl_Position=vec4(p+uShift,0.,1.);}",
    ],
    [
      gl.FRAGMENT_SHADER,
      "precision mediump float;uniform float uMix,uTime;void main(){gl_FragColor=vec4(uMix,.2,sin(uTime)*.1+.5,1.);}",
    ],
  ]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-0.5, -0.5, 0.5, -0.5, 0, 0.5]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (n) => gl.getUniformLocation(p, n),
    [mix, time, shift] = ["uMix", "uTime", "uShift"].map(at);
  const go = (t) => {
    const x = Math.min(1, Math.max(0, (t - 400) / 1000)),
      y = Math.min(1, Math.max(0, (t - 400) / 800));
    gl.uniform1f(time, t / 1000);
    gl.uniform1f(mix, 1 - (1 - x) ** 3);
    gl.uniform2fv(
      shift,
      new Float32Array([-0.4 + 0.8 * (y * y * (3 - 2 * y)), 0]),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}
{
  const x = $("flat").getContext("2d"),
    s = { x: 60, r: 20, turn: 0, a: 0, fill: "#224466" };
  gsap.to(s, { fill: "#cc8844", duration: 0.9, delay: 0.3, ease: "none" });
  gsap.to(s, { x: 320, duration: 1, delay: 0.3, ease: "power2.inOut" });
  gsap.to(s, { r: 40, duration: 0.6, delay: 0.5, ease: "power1.out" });
  gsap.to(s, { turn: 90, duration: 0.9, delay: 0.3, ease: "back.out(1.7)" });
  gsap.to(s, { a: 1, duration: 0.8, delay: 0.6, ease: "none" });
  gsap.ticker.add(() => {
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.clearRect(0, 0, 420, 300);
    x.fillStyle = "#933";
    x.beginPath();
    x.arc(s.x, 80, s.r, 0, Math.PI * 2);
    x.fill();
    x.save();
    x.translate(200, 190);
    x.rotate((s.turn * Math.PI) / 180);
    x.fillStyle = s.fill;
    x.fillRect(-40, -15, 80, 30);
    x.restore();
    x.globalAlpha = s.a;
    x.fillText("Ink", 60, 260);
    x.globalAlpha = 1;
  });
}
{
  const x = $("crowd").getContext("2d"),
    all = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  gsap.ticker.add(() => {
    if (all.length < 200)
      all.push([210, 150, random() * 4 - 2, random() * 4 - 2]);
    x.fillStyle = "#222";
    x.fillRect(0, 0, 420, 300);
    x.fillStyle = "#fc6";
    for (const q of all) {
      q[0] = (q[0] + q[2] + 420) % 420;
      q[1] = (q[1] + q[3] + 300) % 300;
      x.fillRect(q[0], q[1], 3, 3);
    }
  });
}
(async () => {
  const app = new Application();
  await app.init({
    width: 420,
    height: 300,
    background: "#456",
    preference: "webgl",
  });
  $("sprites").append(app.canvas);
  const card = new Graphics().rect(0, 0, 80, 50).fill("#fff");
  card.label = "Card";
  card.y = 100;
  app.stage.addChild(card);
  gsap.to(card, { x: 280, duration: 1, delay: 0.3, ease: "expo.out" });
  gsap.fromTo(
    card,
    { alpha: 0 },
    { alpha: 1, duration: 0.5, delay: 0.3, ease: "none" },
  );
})();
