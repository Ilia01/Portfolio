// Cars and buses on the wide streets. How many there are and how fast they get anywhere follows the hour on the dial.
import * as THREE from 'three'
import { measure } from './ways.js'

// streets put back together from their pieces, always straight on where that is possible
function chains(city) {
  const at = new Map()
  const all = []
  for (let i = 0; i < city.metres.length; i++) {
    if (!city.wide(i)) continue
    all.push(i)
    for (const n of city.pair(i)) at.set(n, [...(at.get(n) ?? []), i])
  }
  const used = new Set()
  const step = (from, to) => {
    const [a, b] = [city.at(from), city.at(to)]
    let best = null
    let turn = 0.6
    for (const i of at.get(to)) {
      if (used.has(i)) continue
      const [p, q] = city.pair(i)
      const next = p === to ? q : p
      const c = city.at(next)
      const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]]
      const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
      if (cos > turn) [turn, best] = [cos, [i, next]]
    }
    return best
  }
  const out = []
  for (const i of all) {
    if (used.has(i)) continue
    used.add(i)
    const line = [...city.pair(i)]
    const ids = [i]
    for (const back of [false, true])
      for (;;) {
        const s = back ? step(line[1], line[0]) : step(line.at(-2), line.at(-1))
        if (!s) break
        used.add(s[0])
        line[back ? 'unshift' : 'push'](s[1])
        ids[back ? 'unshift' : 'push'](s[0])
      }
    const pts = line.map(city.at)
    const d = measure(pts)
    // the big streets carry most of it
    const big = ids.filter(city.main).length / ids.length
    if (d.at(-1) > 160) out.push({ pts, d, ids, long: d.at(-1), load: d.at(-1) * (0.5 + 2.5 * big) })
  }
  return out
}

export function openTraffic(world, city, most) {
  const roads = chains(city)
  const total = roads.reduce((s, r) => s + r.load, 0)
  // spread evenly, in an order that thins out evenly too
  const cars = Array.from({ length: most }, (_, i) => {
    const bus = i % 14 === 0
    let x = (((bus ? i / 14 : i) * 0.6180339887) % 1) * total
    const road = roads.find((r) => (x -= r.load) < 0) ?? roads[0]
    const luck = (i * 0.7548776662) % 1
    return { road, x: ((x + road.load) / road.load) * road.long, way: i % 2 ? 1 : -1, bus, luck, k: 0 }
  })
  const geo = new THREE.InstancedBufferGeometry()
  const parts = [[0, 0.36, 0, 1, 0.42, 1], [-0.04, 0.76, 0, 0.56, 0.4, 0.86]].map((b) => new THREE.BoxGeometry(b[3], b[4], b[5]).translate(b[0], b[1], b[2]).toNonIndexed())
  for (const [k, n] of [['position', 3], ['normal', 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(parts.flatMap((p) => [...p.getAttribute(k).array]), n))
  const at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  const how = new THREE.InstancedBufferAttribute(new Float32Array(cars.flatMap((c) => [c.bus ? 1 : 0, c.luck])), 2)
  at.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('at', at)
  geo.setAttribute('how', how)
  const own = { uBig: { value: 1 } }
  const mesh = new THREE.Mesh(geo, world.mat(
    `attribute vec4 at; attribute vec2 how; uniform float uBig; varying vec3 P, N, L; varying vec2 H;
    void main(){
      L = position; H = how; vec2 d = vec2(cos(at.w), sin(at.w)); vec3 q = position;
      if (how.x > .5 && q.y > .56) q = vec3(q.x / .56 * 1. + .07, q.y, q.z / .86);
      vec3 p = q * mix(vec3(4.5, 1.65, 1.9), vec3(12., 3.1, 2.6), how.x) * uBig;
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, p.y, -p.x * d.y + p.z * d.x);
      N = vec3(normal.x * d.x + normal.z * d.y, normal.y, -normal.x * d.y + normal.z * d.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 P, N, L; varying vec2 H;
    void main(){
      if (cutAt(P) < 0.) discard;
      vec3 c = H.y < .4 ? vec3(.82) : H.y < .62 ? vec3(.10, .11, .13) : H.y < .82 ? vec3(.42, .44, .48) : H.y < .92 ? vec3(.40, .05, .04) : vec3(.07, .14, .34);
      c = mix(c, vec3(1., .56, .02), H.x);
      float glass = step(.57, L.y) * step(L.y, .93) * step(abs(N.y), .5);
      c = mix(c, vec3(.05, .07, .10), glass * .85);
      vec3 o = light(c, normalize(N), 1. - smoothstep(.01, .03, texture2D(uShade, mapAt(P)).r), .9) + H.x * c * .22;
      // lamps, and the light they throw
      float tip = step(.485, abs(L.x)) * step(L.y, .56);
      o += (L.x > 0. ? vec3(3.2, 2.7, 1.8) : vec3(2.6, .09, .05)) * tip * mix(.12, 1.1, uNight);
      o += glass * vec3(1.6, 1.1, .5) * uNight * H.x;
      gl_FragColor = show(air(o, P));
    }`, { extra: own }))
  mesh.frustumCulled = false
  world.scene.add(mesh)
  let gone = 0
  return {
    move(dt, distance, jam, shut, [u, v]) {
      mesh.visible = distance < 9000
      gone += dt * (12 - 9.8 * jam)
      if (!mesh.visible) return
      own.uBig.value = Math.max(1, Math.min(2.6, distance / 1500))
      const reach = Math.max(1200, distance * 1.7)
      let n = 0
      const count = most * (0.45 + 0.55 * jam)
      for (let i = 0; i < count; i++) {
        const c = cars[i]
        const { d, pts, long, ids } = c.road
        const x = (((c.x + c.way * gone * (0.8 + c.luck * 0.4)) % long) + long) % long
        let k = c.k < d.length - 1 ? c.k : 0
        while (k < d.length - 2 && d[k + 1] < x) k++
        while (k > 0 && d[k] > x) k--
        c.k = k
        const [a, b] = [pts[k], pts[k + 1]]
        if (Math.abs(a[0] - u) > reach || Math.abs(a[1] - v) > reach || shut.has(ids[k])) continue
        const l = d[k + 1] - d[k] || 1
        const t = (x - d[k]) / l
        const [du, dv] = [((b[0] - a[0]) / l) * c.way, ((b[1] - a[1]) / l) * c.way]
        const lane = c.bus || c.luck < 0.5 ? 4.9 : 2 // everyone keeps to the right
        const [pu, pv] = [a[0] + (b[0] - a[0]) * t + dv * lane, a[1] + (b[1] - a[1]) * t - du * lane]
        at.setXYZW(n, pu, world.deck(pu, pv) + 0.9, -pv, Math.atan2(dv, du))
        how.setXY(n++, c.bus ? 1 : 0, c.luck)
      }
      geo.instanceCount = n
      at.needsUpdate = how.needsUpdate = true
    },
    count: () => geo.instanceCount,
  }
}
