// The city itself: ground, streets, buildings and trees in one light, and the cut through all of it.
import * as THREE from 'three'
import { COMMON, EARTH, PIXEL } from './glsl.js'
import { loadCity, ground, hills, buildings, streets, trees } from './load.js'
import { marks } from './marks.js'

const CUTS = 512
const NAMED = { cream: '#efe6cf', yellow_brick: '#c9b07c' }

export async function openWorld(renderer, { phone, rest }) {
  const city = await loadCity()
  const { head, height } = city
  const tex = (f) =>
    new Promise((ok, no) =>
      new THREE.TextureLoader().load(f, (t) => {
        t.flipY = false
        t.anisotropy = 8
        ok(t)
      }, undefined, no),
    )
  const [shade, nook, water, green] = await Promise.all(['shade', 'nook', 'water', 'green'].map((n) => tex(`/tbilisi/${n}.webp`)))
  const line = new Float32Array(CUTS).fill(-1e6)
  const cut = new THREE.DataTexture(line, CUTS, 1, THREE.RedFormat, THREE.FloatType) // read smoothly in the shader, phones can't filter floats
  cut.needsUpdate = true
  const el = (23 * Math.PI) / 180
  const u = {
    uShade: { value: shade }, uNook: { value: nook }, uWater: { value: water }, uGreen: { value: green }, uCut: { value: cut },
    uBox: { value: new THREE.Vector4(head.u0, head.v0, (head.nu - 1) * head.g, (head.nv - 1) * head.g) },
    uAxis: { value: new THREE.Vector4(1, 0, 0, 1) }, uSpan: { value: new THREE.Vector4(-9000, 18000, 0, 0) },
    uSun: { value: new THREE.Vector3(-0.978 * Math.cos(el), Math.sin(el), 0.208 * Math.cos(el)) },
    uDay: { value: 1 }, uRise: { value: 1 }, uFar: { value: 20000 }, uTime: { value: 0 },
    uGrid: { value: new THREE.Vector3(head.uc, head.vc, head.q) },
  }
  const mat = (vertexShader, fragmentShader, { extra, ...more } = {}) =>
    new THREE.ShaderMaterial({ uniforms: { ...u, ...extra }, vertexShader: COMMON + vertexShader, fragmentShader: COMMON + PIXEL + fragmentShader, ...more })

  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(ground(city), mat(
    `varying vec3 P, N; void main(){ P = position; N = normal; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, N; uniform float uTime;
    void main(){
      if (cutAt(P) < 0.) discard;
      if (!gl_FrontFacing) { gl_FragColor = show(air(${EARTH}, P)); return; }
      vec2 m = mapAt(P);
      float w = texture2D(uWater, m).r;
      vec2 g = texture2D(uGreen, m).rg;
      float wet = smoothstep(.5 - fwidth(w), .5 + fwidth(w), w);
      // tree crowns seen from above, only where they are bigger than a pixel
      vec2 k = P.xz / 9., kf = fwidth(k);
      vec2 c0 = floor(k); float d0 = 9.;
      for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
        vec2 e = c0 + vec2(i, j); float h = fract(sin(dot(e, vec2(127.1, 311.7))) * 43758.5);
        d0 = min(d0, length(k - e - vec2(h, fract(h * 57.3))) - h * .18);
      }
      float crown = mix(mix(.55, smoothstep(.8, .05, d0), smoothstep(.02, .12, max(kf.x, kf.y)) * .75 + .25), .55, smoothstep(.3, 1.1, max(kf.x, kf.y)));
      vec3 grass = mix(vec3(.64, .54, .375), vec3(.42, .41, .19), smoothstep(.12, .7, g.r));
      vec3 soil = mix(grass, mix(vec3(.045, .10, .085), vec3(.15, .24, .11), crown), smoothstep(.35, .8, g.g));
      float lit = 1. - smoothstep(.004, .02, texture2D(uShade, m).r);
      float nk = mix(1., texture2D(uNook, m).r, .75);
      vec3 c = light(soil, normalize(N), lit, nk);
      vec3 v = normalize(cameraPosition - P);
      float f = pow(1. - max(v.y, 0.), 3.);
      float rip = sin(P.x * .21 + sin(P.z * .13) * 2.) * sin(P.z * .17 + sin(P.x * .11) * 2.) * .5 * (1. - smoothstep(.2, 1.4, fwidth(P.x * .21)));
      // brown after rain, as the Mtkvari is, with the sun on it
      vec3 river = mix(vec3(.30, .265, .15), vec3(.86, .82, .74), .12 + .6 * f + rip * .05) * mix(.55, 1., lit) * mix(.4, 1., uDay);
      river += vec3(2.6, 2.0, 1.2) * pow(max(dot(normalize(vec3(-v.x, v.y, -v.z) + vec3(rip, 0., rip) * .12), uSun), 0.), 40.) * lit;
      gl_FragColor = show(air(mix(c, river, wet), P));
    }`, { side: THREE.DoubleSide })))

  scene.add(new THREE.Mesh(hills(city), mat(
    `varying vec3 P, N; void main(){ P = position; N = normal; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, N;
    float puff(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5)
      return mix(mix(H(vec2(0.)), H(vec2(1., 0.)), f.x), mix(H(vec2(0., 1.)), H(vec2(1.)), f.x), f.y); }
    void main(){
      if (cutAt(P) < 0.) discard;
      if (!gl_FrontFacing) { gl_FragColor = show(air(${EARTH}, P)); return; }
      vec3 n = normalize(N);
      vec2 q = P.xz;
      float patchy = puff(q / 900.) * .5 + puff(q / 330.) * .3 + puff(q / 120.) * .2;
      // woods on the high ground and on the slopes away from the sun, dry grass elsewhere
      float wood = smoothstep(.42, .62, patchy + (P.y - 760.) / 1500. - dot(n.xz, uSun.xz) * .55);
      vec2 m = mapAt(P), o = abs(m - clamp(m, 0., 1.)) * uBox.zw;
      vec2 g = mix(texture2D(uGreen, clamp(m, .004, .996), 5.).rg, vec2(.45 + patchy * .4, wood), smoothstep(0., 420., max(o.x, o.y)));
      vec3 soil = mix(mix(vec3(.56, .49, .33), vec3(.42, .41, .19), smoothstep(.12, .7, g.r)), vec3(.10, .165, .10) * (.75 + patchy * .5), smoothstep(.35, .8, g.g));
      gl_FragColor = show(air(light(soil, n, 1., .9), P));
    }`, { side: THREE.DoubleSide })))

  const road = new THREE.Mesh(streets(city), mat(
    `attribute vec4 run; varying vec3 P; varying vec4 R; void main(){ P = position; R = run; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; varying vec4 R;
    void main(){
      if (cutAt(P) < 0.) discard;
      vec2 m = mapAt(P);
      float lit = 1. - smoothstep(.004, .02, texture2D(uShade, m).r);
      vec3 tar = mix(vec3(.60, .555, .49), vec3(.42, .41, .42), smoothstep(6., 10., R.z));
      float d = fwidth(R.y);
      float dash = step(.5, fract(R.y / 9.)) * smoothstep(.05, .03, abs(R.x)) * step(8., R.z) * (1. - smoothstep(1.2, 3., d));
      tar = mix(tar, vec3(.95), dash);
      if (abs(R.x) > 1.01) tar = vec3(.62, .58, .52);
      lit = mix(lit, 1., smoothstep(1., 3., R.w));
      gl_FragColor = show(air(light(tar, vec3(0., 1., 0.), lit, texture2D(uNook, m).r), P));
    }`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }))
  scene.add(road)

  // a colour someone wrote down for a wall or a roof beats any of ours
  const pal = new Uint8Array(256 * 4)
  const paint = new THREE.Color()
  head.pal.forEach((c, i) => {
    const known = NAMED[c] ?? (c in THREE.Color.NAMES || /^#([\da-f]{3}|[\da-f]{6})$/.test(c) ? c : 0)
    if (!known) return
    paint.set(known)
    pal.set([paint.r * 255, paint.g * 255, paint.b * 255, 255].map(Math.round), i * 4)
  })
  u.uPal = { value: new THREE.DataTexture(pal, 256, 1) }
  u.uPal.value.needsUpdate = true
  const wall = mat(
    `attribute vec4 spot, tag; varying vec3 P; flat varying vec3 O; flat varying vec4 T; varying float H; uniform float uRise;
    void main(){
      P = (modelMatrix * vec4(spot.x * .1, spot.z * .1, -spot.y * .1, 1.)).xyz;
      T = tag; H = spot.w * .1; O = P;
      // the city comes up out of the ground, a wave from the cut to the hills
      if (uRise < 1.) { float t = clamp(uRise * 2.2 - max(-P.z + 500., 0.) / 9000. - fract(sin(floor(tag.x) * 12.9) * 43758.) * .12, 0., 1.); P.y -= max(H, 0.) * pow(1. - t, 3.); }
      gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 P; flat varying vec3 O; flat varying vec4 T; varying float H; uniform sampler2D uPal;
    vec3 calm(vec3 c){ float l = dot(c, vec3(.3, .59, .11)); return mix(vec3(l), c, .62) * .82 + .03; }
    void main(){
      if (cutAt(P) < 0.) discard;
      if (!gl_FrontFacing) { gl_FragColor = show(air(${EARTH}, P)); return; }
      vec3 n = normalize(cross(dFdx(P), dFdy(P)));
      if (dot(n, cameraPosition - P) < 0.) n = -n;
      float s = floor(T.x + .5), a = hash(s), b = hash(s + 7.), stone = step(3.5, T.w), house = step(.5, T.w) * (1. - stone);
      float roof = smoothstep(.3, .4, n.y);
      vec3 plaster = mix(mix(vec3(.74, .68, .575), vec3(.74, .575, .36), step(.5, a)), vec3(.60, .37, .255), step(.82, a));
      vec3 block = mix(vec3(.66, .625, .565), vec3(.62, .52, .40), step(.55, b));
      vec3 walls = mix(block, plaster, house) * mix(.86, 1.08, b);
      vec4 own = texture2D(uPal, vec2((T.y + .5) / 256., .5));
      walls = mix(walls, vec3(.74, .62, .44) * mix(.9, 1.06, b), stone);
      walls = mix(walls, calm(own.rgb), own.a);
      vec3 tile = mix(mix(vec3(.42, .125, .085), vec3(.33, .15, .11), step(.2, b)), mix(vec3(.50, .53, .565), vec3(.17, .29, .25), step(.86, b)), step(.38, b));
      vec3 flat_ = mix(vec3(.60, .555, .48), vec3(.38, .37, .375), a);
      vec3 top = mix(flat_, tile, house);
      own = texture2D(uPal, vec2((T.z + .5) / 256., .5));
      top = mix(top, mix(vec3(.36, .42, .42), vec3(.46, .24, .17), step(.5, a)), step(4.5, T.w));
      top = mix(top, calm(own.rgb), own.a);
      // windows, faded to one tone once they are smaller than a pixel
      vec2 t = normalize(vec2(-n.z, n.x) + 1e-5);
      vec2 w = vec2(dot(P.xz - O.xz, t), H) / mix(vec2(3.4, 3.1), vec2(6.5, 9.), stone);
      vec2 f = fwidth(w);
      float seen = 1. - smoothstep(.25, .7, max(f.x, f.y));
      vec2 r = abs(fract(w) - .5);
      vec2 z = mix(vec2(.24, .30), vec2(.055, .24), stone);
      float glass = smoothstep(z.x + f.x, z.x - f.x, r.x) * smoothstep(z.y + f.y, z.y - f.y, r.y) * step(mix(1., .0, stone), w.y);
      walls *= 1. - mix(mix(.13, .03, stone), glass * .74, seen) * (1. - roof);
      vec3 col = mix(walls, top, roof);
      vec3 q = P + vec3(n.x, 0., n.z) * 4.5;
      vec2 m = mapAt(q);
      float sh = texture2D(uShade, m).r * 127.5;
      float lit = smoothstep(-1.2, .6, H + mix(.6, 2.6, roof) - sh);
      float nk = mix(mix(texture2D(uNook, m).r, 1., smoothstep(0., 16., H)), 1., roof * .8);
      gl_FragColor = show(air(light(col, n, lit, nk), P));
    }`, { side: THREE.DoubleSide })
  const blocks = new THREE.Group()
  scene.add(blocks)

  const leaf = mat(
    `attribute vec4 at; varying vec3 P, N; varying float S;
    void main(){
      float s = mix(2.6, 5.4, at.w); S = at.w;
      P = at.xyz + position * vec3(s, s * 1.15, s) + vec3(0., s * .8, 0.); N = normal;
      gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 P, N; varying float S;
    void main(){
      if (cutAt(P) < 0.) discard;
      vec2 m = mapAt(P + uSun * 9.);
      float lit = 1. - smoothstep(.06, .12, texture2D(uShade, m).r);
      vec3 c = mix(vec3(.055, .115, .075), vec3(.125, .175, .075), S);
      gl_FragColor = show(air(light(c, normalize(N), max(lit, .25), .85), P));
    }`)
  const [fine, plain] = trees(city, phone ? 60000 : 130000)
  const wood = new THREE.Mesh(plain, leaf)
  wood.frustumCulled = false
  scene.add(wood)

  const iron = mat(
    `attribute vec3 color; varying vec3 P, K; void main(){ P = position; K = color; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, K;
    void main(){
      if (cutAt(P) < 0.) discard;
      vec3 n = normalize(cross(dFdx(P), dFdy(P)));
      if (dot(n, cameraPosition - P) < 0.) n = -n;
      gl_FragColor = show(air(light(K, n, 1., 1.), P));
    }`, { side: THREE.DoubleSide })
  scene.add(new THREE.Mesh(marks(height), iron))

  const done = buildings(city, wall, blocks, rest)

  // fewer small houses far away
  const lod = (cam, near, dist) => {
    wood.geometry = dist < 2200 ? fine : plain
    for (const b of blocks.children) {
      const { all, steps, at } = b.userData
      const d = at.distanceTo(cam.position) / near
      b.geometry.setDrawRange(0, d < 1 ? all : steps[d < 1.8 ? 2 : d < 3 ? 1 : 0])
    }
  }
  const setCut = (axis, from, len, fn) => {
    u.uAxis.value.set(...axis)
    u.uSpan.value.set(from, len, 0, 0)
    for (let i = 0; i < CUTS; i++) line[i] = fn(from + ((i + 0.5) / CUTS) * len)
    cut.needsUpdate = true
  }
  return { scene, u, height, wide: head.far, deck: city.deck, head, done, lod, setCut, mat }
}
