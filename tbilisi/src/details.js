// What you see once you come closer: crossings, traffic lights, stops, railways, and the cable cars at work.
import * as THREE from 'three'
import { bands } from './load.js'
import { measure, along } from './ways.js'

const PLAIN = 'varying vec3 P, N, K; void main(){ P = position; N = normal; K = color; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }'
const LIT = `varying vec3 P, N, K; void main(){ if (cutAt(P) < 0.) discard; gl_FragColor = show(air(light(K, normalize(N), 1., 1.) + max(K - 1., 0.) * uNight, P)); }`

export async function openDetails(world, city) {
  const d = await (await fetch('/tbilisi/details.json')).json()
  const { deck, height, mat, scene } = world
  const group = new THREE.Group()
  const fine = new THREE.Group() // only drawn from close by
  group.add(fine)
  scene.add(group)
  const add = (geo, m, to = group) => {
    const x = new THREE.Mesh(geo, m)
    x.frustumCulled = false
    to.add(x)
    return x
  }

  // stripes on the ground, laid the way the street runs
  const strip = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  strip.setAttribute('position', quad.getAttribute('position'))
  strip.setAttribute('uv', quad.getAttribute('uv'))
  strip.setIndex(quad.index)
  strip.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from(d.crossings.flatMap(([u, v, a, w]) => [u, deck(u, v) + 1.05, -v, a / 100 + w * 100])), 4))
  strip.instanceCount = d.crossings.length
  add(strip, mat(
    `attribute vec4 at; varying vec3 P; varying vec2 q; varying float W;
    void main(){ W = floor((at.w + 10.) / 100.); float a = at.w - W * 100.; vec3 p = position * vec3(3.4, 1., W); vec2 d = vec2(cos(a), sin(a)); q = uv;
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, 0., -p.x * d.y + p.z * d.x); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; varying vec2 q; varying float W;
    void main(){ if (cutAt(P) < 0. || fract(q.y * W) > .5) discard; gl_FragColor = show(air(light(vec3(.92), vec3(0., 1., 0.), 1. - smoothstep(.004, .02, texture2D(uShade, mapAt(P)).r), 1.), P)); }`,
    { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide }), fine)

  // small things built of boxes, one shape many times over
  const many = (boxes, places) => {
    const pos = []
    const nor = []
    const col = []
    for (const [x, y, z, w, h, l, c] of boxes) {
      const b = new THREE.BoxGeometry(w, h, l).translate(x, y, z).toNonIndexed()
      pos.push(...b.getAttribute('position').array)
      nor.push(...b.getAttribute('normal').array)
      for (let i = 0; i < 36; i++) col.push(...c)
    }
    const geo = new THREE.InstancedBufferGeometry()
    for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, 3))
    geo.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from(places), 4))
    geo.instanceCount = places.length / 4
    return geo
  }
  const stood = mat(
    `attribute vec3 color; attribute vec4 at; varying vec3 P, N, K; void main(){ K = color; vec2 d = vec2(cos(at.w), sin(at.w)); vec3 p = position;
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, p.y, -p.x * d.y + p.z * d.x); N = vec3(normal.x * d.x + normal.z * d.y, normal.y, -normal.x * d.y + normal.z * d.x); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`, LIT)
  const dark = [0.05, 0.06, 0.09]
  add(many(
    [[0, 2.6, 0, 0.16, 5.2, 0.16, dark], [0, 4.7, 0.2, 0.42, 1.25, 0.4, dark], [0, 5.08, 0.42, 0.26, 0.26, 0.06, [2.4, 0.16, 0.1]], [0, 4.7, 0.42, 0.26, 0.26, 0.06, [0.5, 0.3, 0.04]], [0, 4.32, 0.42, 0.26, 0.26, 0.06, [0.06, 0.4, 0.14]]],
    d.signals.flatMap(([u, v, a, w]) => {
      const t = a / 100
      const [x, y] = [u - Math.sin(t) * (w / 2 + 0.8), v + Math.cos(t) * (w / 2 + 0.8)]
      return [x, deck(x, y), -y, t + Math.PI / 2]
    })), stood, fine)
  // a stop: roof, back wall and a pole with the yellow sign
  const yellow = [1.0, 0.54, 0.03]
  add(many(
    [[0, 2.5, 0, 4.2, 0.12, 1.5, [0.62, 0.66, 0.72]], [0, 1.25, -0.68, 4.2, 2.3, 0.06, [0.3, 0.38, 0.46]], [-2, 1.25, 0, 0.08, 2.5, 0.08, dark], [2, 1.25, 0, 0.08, 2.5, 0.08, dark], [0, 0.45, -0.35, 3, 0.08, 0.4, [0.4, 0.28, 0.17]], [2.9, 1.5, 0.3, 0.09, 3, 0.09, dark], [2.9, 2.8, 0.3, 0.9, 0.7, 0.08, yellow]],
    city.stops.flatMap(([, u, v]) => [u, deck(u, v), -v, (u * 0.37 + v * 0.11) % 6.28])), stood, fine)

  // railway: ballast and two rails
  const lines = d.rails.map(([, , pts]) => ({ pts, w: 4.4 }))
  const bed = bands(lines, (u, v) => deck(u, v), 0.9)
  add(bed, mat(
    `attribute vec4 run; varying vec3 P; varying vec4 R; void main(){ P = position; R = run; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; varying vec4 R;
    void main(){ if (cutAt(P) < 0.) discard; float f = fwidth(R.x); float x = abs(abs(R.x) - .35);
      float rail = smoothstep(.05 + f, .02, x), wood = step(.55, fract(R.y / .75)) * step(abs(R.x), .6) * (1. - smoothstep(.2, .8, fwidth(R.y / .75)));
      vec3 c = mix(mix(vec3(.27, .24, .22), vec3(.15, .12, .10), wood), vec3(.62, .62, .66), rail * (1. - smoothstep(.3, 1., f)));
      gl_FragColor = show(air(light(c, vec3(0., 1., 0.), 1. - smoothstep(.004, .02, texture2D(uShade, mapAt(P)).r), 1.), P)); }`,
    { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }))

  // cable cars: posts from the map, a rope that hangs a little, cabins that go there and back
  const ropes = d.wires.map(([, name, pts]) => {
    const at = []
    const run = { pts, d: measure(pts) }
    const long = run.d.at(-1)
    const [a, b] = [height(...pts[0]) + 14, height(...pts.at(-1)) + 14]
    for (let i = 0; i <= 40; i++) {
      const p = along(run, (i / 40) * long)
      const y = a + ((b - a) * i) / 40 - Math.sin((i / 40) * Math.PI) * long * 0.018
      at.push(new THREE.Vector3(p[0], Math.max(y, height(...p) + 16), -p[1]))
    }
    return { name, long, curve: new THREE.CatmullRomCurve3(at) }
  })
  const rope = mat(PLAIN.replace('varying', 'attribute vec3 color; varying'), LIT)
  for (const r of ropes) {
    const g = new THREE.TubeGeometry(r.curve, 60, 0.9, 4)
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(dark).flat(), 3))
    add(g, rope)
  }
  const each = 3
  const at = new Float32Array(ropes.length * each * 4)
  const cabins = many([[0, -3.4, 0, 6, 3.6, 3.4, [1.1, 0.1, 0.07]], [0, -3, 0, 6.1, 1.5, 3.5, [0.5, 0.62, 0.72]], [0, -0.8, 0, 0.3, 2, 0.3, dark]], at)
  add(cabins, stood)
  const seat = cabins.getAttribute('at')
  seat.setUsage(THREE.DynamicDrawUsage)
  return {
    areas: d.areas,
    wires: ropes,
    update(now, distance) {
      fine.visible = distance < 5200
      group.visible = distance < 30000
      ropes.forEach((r, i) => {
        for (let k = 0; k < each; k++) {
          const t = (now / (r.long / 5) + k / each) % 2
          const p = r.curve.getPoint(t < 1 ? t : 2 - t)
          const g = r.curve.getTangent(t < 1 ? t : 2 - t)
          seat.setXYZW(i * each + k, p.x, p.y, p.z, Math.atan2(-g.z, g.x))
        }
      })
      seat.needsUpdate = true
    },
  }
}
