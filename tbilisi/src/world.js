// The city itself: ground, streets, buildings and trees in one light.
import * as THREE from 'three'
import { COMMON, EARTH, PIXEL } from './glsl.js'
import { loadCity, ground, buildings, streets, trees } from './load.js'
import { marks } from './marks.js'

const NAMED = { cream: '#efe6cf', yellow_brick: '#c9b07c' }

export async function openWorld(renderer, { phone, rest, model }) {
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
  const el = (23 * Math.PI) / 180
  const u = {
    uShade: { value: shade }, uNook: { value: nook }, uWater: { value: water }, uGreen: { value: green },
    uBox: { value: new THREE.Vector4(head.u0, head.v0, (head.nu - 1) * head.g, (head.nv - 1) * head.g) },
    uSun: { value: new THREE.Vector3(-0.978 * Math.cos(el), Math.sin(el), 0.208 * Math.cos(el)) },
    uDay: { value: 1 }, uNight: { value: 0 }, uRise: { value: 1 },
    ...model,
    uGrid: { value: new THREE.Vector3(head.uc, head.vc, head.q) },
  }
  const mat = (vertexShader, fragmentShader, { extra, ...more } = {}) =>
    new THREE.ShaderMaterial({
      uniforms: { ...u, ...extra },
      vertexShader: COMMON + vertexShader.replace('viewMatrix * vec4(P, 1.)', 'viewMatrix * vec4(put(P), 1.)'),
      fragmentShader: COMMON + PIXEL + fragmentShader, ...more,
    })

  const scene = new THREE.Scene()
  const land = new THREE.Mesh(ground(city), mat(
    `varying vec3 P, N; void main(){ P = position; N = normal; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, N;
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
      vec3 grass = mix(vec3(.60, .535, .40), vec3(.40, .41, .20), smoothstep(.12, .7, g.r));
      vec3 soil = mix(grass, mix(vec3(.045, .10, .085), vec3(.15, .24, .11), crown), smoothstep(.35, .8, g.g));
      float lit = 1. - smoothstep(.004, .02, texture2D(uShade, m).r);
      float off = smoothstep(4., 14., length(fwidth(P.xz))); // seen from far off
      float nk = mix(1., texture2D(uNook, m).r, mix(.75, .45, off));
      vec3 c = light(soil, normalize(N), lit, nk);
      vec3 v = normalize(cameraPosition - P);
      float f = pow(1. - max(v.y, 0.), 3.);
      float rip = sin(P.x * .21 + sin(P.z * .13) * 2.) * sin(P.z * .17 + sin(P.x * .11) * 2.) * .5 * (1. - smoothstep(.2, 1.4, fwidth(P.x * .21)));
      // brown after rain, as the Mtkvari is, with the sun on it
      vec3 river = mix(mix(vec3(.30, .265, .15), vec3(.07, .20, .27), smoothstep(490., 530., P.y)), mix(vec3(.86, .82, .74), vec3(.62, .80, .92), smoothstep(490., 530., P.y)), .12 + .6 * f + rip * .05) * mix(.55, 1., lit) * mix(.4, 1., uDay);
      river = mix(river, vec3(.10, .30, .44) * mix(.35, 1., uDay), off * .85);
      river += vec3(2.6, 2.0, 1.2) * pow(max(dot(normalize(vec3(-v.x, v.y, -v.z) + vec3(rip, 0., rip) * .12), uSun), 0.), 40.) * lit;
      gl_FragColor = show(air(mix(c, river, wet), P));
    }`, { side: THREE.DoubleSide }))
  land.frustumCulled = false
  scene.add(land)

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
      // from far off the big streets hold the city together
      float off = smoothstep(3., 12., length(fwidth(P.xz))) * smoothstep(7., 12., R.z);
      tar = mix(tar, vec3(.93, .88, .78), off * .8);
      vec3 c = light(tar, vec3(0., 1., 0.), mix(lit, 1., off * .6), mix(texture2D(uNook, m).r, 1., off * .8));
      // street lamps, every 34 metres, one glow once they run together
      float lamp = exp(-pow(length(vec2((fract(R.y / 34.) - .5) * 34., (abs(R.x) - .8) * R.z * .5)) / 7., 2.) * 2.);
      c += vec3(2.1, 1.12, .34) * uNight * mix(lamp, .3, smoothstep(4., 14., d)) * mix(.4, 1.5, smoothstep(6., 12., R.z)) * (1. + smoothstep(8., 34., d) * mix(.6, 5., smoothstep(8., 13., R.z)));
      gl_FragColor = show(air(c, P));
    }`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }))
  road.frustumCulled = false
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
    `attribute vec4 spot, tag; varying vec3 P; flat varying vec3 O; flat varying vec4 T; varying float H, Up; uniform float uRise;
    void main(){
      P = (modelMatrix * vec4(spot.x * .1, spot.z * .1, -spot.y * .1, 1.)).xyz;
      T = tag; Up = step(15.5, tag.w); T.w -= 16. * Up; H = spot.w * .1; O = P;
      // the city comes up out of the ground, a wave from the front to the back
      if (uRise < 1.) { float t = clamp(uRise * 2.2 - max(-P.z + 500., 0.) / 9000. - fract(sin(floor(tag.x) * 12.9) * 43758.) * .12, 0., 1.); P.y -= max(H, 0.) * pow(1. - t, 3.); }
      gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 P; flat varying vec3 O; flat varying vec4 T; varying float H, Up; uniform sampler2D uPal;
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
      vec3 flat_ = mix(mix(vec3(.50, .475, .43), vec3(.29, .295, .32), a), vec3(.60, .57, .52), step(.8, b));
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
      // close by: frames around the glass, a taller ground floor, a ledge where the wall ends
      float close = 1. - smoothstep(.04, .16, max(f.x, f.y));
      vec2 fr = z + mix(.045, .02, stone);
      float frame = step(r.x, fr.x) * step(r.y, fr.y) * (1. - glass) * step(1., w.y);
      walls = mix(walls, vec3(.80, .78, .72), frame * close * .55);
      walls = mix(walls, walls * vec3(.62, .60, .62), step(H, 3.2) * (1. - stone) * step(0., H) * close * .7);
      float rest = (1. - Up) * length(vec2(dFdx(H), dFdy(H))) / max(length(vec2(dFdx(Up), dFdy(Up))), 1e-6);
      float ledge = step(rest, .75) * (1. - smoothstep(.2, .9, fwidth(H))) * (1. - roof);
      walls = mix(walls, vec3(.86, .82, .74), ledge * .8);
      // sheets on a flat roof, some patched
      vec2 rp = mat2(.94, .34, -.34, .94) * P.xz / vec2(1.2, 7.);
      float seam = smoothstep(.44, .49, abs(fract(rp.x) - .5)) * (1. - smoothstep(.15, .5, fwidth(rp.x)));
      top *= 1. - (1. - house) * (.14 * seam + (hash(dot(floor(rp), vec2(3.1, 17.7)) + s) - .5) * .13 * (1. - smoothstep(.15, .6, fwidth(rp.x))));
      vec3 col = mix(walls, top, roof);
      vec3 q = P + vec3(n.x, 0., n.z) * 4.5;
      vec2 m = mapAt(q);
      float sh = texture2D(uShade, m).r * 127.5;
      float lit = smoothstep(-1.2, .6, H + mix(.6, 2.6, roof) - sh);
      float nk = mix(mix(texture2D(uNook, m).r, 1., smoothstep(0., 16., H)), 1., roof * .8);
      // from far off single walls no longer matter, only that people live here
      float off = smoothstep(4., 15., length(fwidth(P)));
      col = mix(col, vec3(.72, .665, .60) * mix(.86, 1.1, b), off * .55);
      vec3 c = light(col, normalize(mix(n, vec3(0., 1., 0.), off * .55)), mix(lit, 1., off * .5), mix(nk, 1., off * .6));
      // somebody is home behind every third window
      float home = step(.66, hash(dot(floor(w), vec2(17.3, 5.9)) + s));
      c += vec3(1.9, 1.08, .36) * uNight * (1. - roof) * mix(.19, glass * home, seen);
      gl_FragColor = show(air(c, P));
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
      // leaves in clumps, lighter where they face the sky
      vec3 b = P / 1.7; float clump = sin(b.x * 2.1 + sin(b.z * 1.7) * 1.5) * sin(b.y * 2.6 + b.x) * sin(b.z * 2.3 + b.y * 1.4);
      vec3 c = mix(vec3(.075, .150, .080), vec3(.185, .235, .085), S) * (1. + .38 * clump * (1. - smoothstep(.3, 1.2, fwidth(b.x))) + .30 * normalize(N).y);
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
  return { scene, u, blocks, height, deck: city.deck, head, done, lod, mat }
}
