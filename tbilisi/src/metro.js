// The metro in the lower half, open from above: twin tunnels, halls you can look down into, escalators,
// and trains of four cars that stop at every station. From far away everything is drawn larger than life, close by it is true to size.
import * as THREE from 'three'
import { SPLIT } from './block.js'

const HALF = 56 // half a hall, metres
const TRACK = 9.6 // from the middle of the platform to the middle of a track
const OPEN_AIR = new Set(['Didube', 'Gotsiridze'])
const CARS = 4
const CAR = 19.6
const STAND = 22 // seconds at a platform
const FAST = 13.5 // metres a second between them

const soft = (t) => t * t * (3 - 2 * t)

// one hall, in metres: x along the tracks, y up, z across
function hallShape() {
  const pos = []
  const nor = []
  const col = []
  const say = [] // 0 stays, 1 is the escalator, 2 is a lamp
  const quad = (p, n, c, k = 0) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[i])
      nor.push(...n)
      col.push(...c)
      say.push(k)
    }
  }
  const box = (x, y, z, w, h, l, c, k = 0) => {
    const [a, b, d, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - l / 2, z + l / 2]
    quad([[a, e, g], [b, e, g], [b, e, f], [a, e, f]], [0, 1, 0], c, k)
    quad([[a, d, g], [b, d, g], [b, e, g], [a, e, g]], [0, 0, 1], c, k)
    quad([[b, d, f], [a, d, f], [a, e, f], [b, e, f]], [0, 0, -1], c, k)
    quad([[b, d, g], [b, d, f], [b, e, f], [b, e, g]], [1, 0, 0], c, k)
    quad([[a, d, f], [a, d, g], [a, e, g], [a, e, f]], [-1, 0, 0], c, k)
  }
  const wall = [0.34, 0.43, 0.92]
  const stone = [0.80, 0.84, 1.12]
  const dark = [0.07, 0.11, 0.42]
  box(0, -1.4, 0, HALF * 2, 1.4, 31, dark)
  for (const s of [-1, 1]) {
    box(0, 0, s * 15.6, HALF * 2 + 1.2, 7.4, 1.2, wall)
    // rails and the edge of the platform
    for (const r of [-0.76, 0.76]) box(0, 0, s * TRACK + r, HALF * 2, 0.22, 0.16, [0.75, 0.82, 1.2])
    box(0, 1.25, s * 5.75, HALF * 2 - 8, 0.06, 0.5, [1.7, 1.7, 1.8])
    for (const e of [-1, 1]) box(e * HALF, 0, s * 3.2, 1.2, 7.4, 6.4, wall)
  }
  box(0, 0, 0, HALF * 2 - 8, 1.25, 12, stone)
  for (let x = -36; x <= 36; x += 18) box(x, 1.25, 0, 4.2, 0.5, 0.9, [0.30, 0.20, 0.16])
  const far = pos.length / 3
  // pillars and the ribs of the vault above them
  for (let x = -45; x <= 45; x += 9) {
    for (const s of [-1, 1]) {
      box(x, 1.25, s * 4.1, 1.7, 5.4, 1.1, [1.25, 1.27, 1.42])
      box(x, 6.4, s * 4.1, 2.5, 0.5, 1.7, [1.25, 1.27, 1.42])
      box(x + 4.5, 5.6, s * 4.1, 0.9, 0.34, 0.9, [2.8, 2.2, 1.2], 2)
    }
    let last = null
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (i / 12)
      const p = [Math.cos(a) * 15.2, 7.2 + Math.sin(a) * 5.4]
      if (last) {
        const [w, t] = [0.55, 0.7]
        const [n0, n1] = [(p[1] - last[1]) / 4, -(p[0] - last[0]) / 4]
        quad([[x - w, last[1] + t, last[0]], [x + w, last[1] + t, last[0]], [x + w, p[1] + t, p[0]], [x - w, p[1] + t, p[0]]], [0, Math.abs(n1) + 0.3, -n0], stone)
        for (const s of [-1, 1]) quad([[x + s * w, last[1], last[0]], [x + s * w, p[1], p[0]], [x + s * w, p[1] + t, p[0]], [x + s * w, last[1] + t, last[0]]], [s, 0, 0], stone)
      }
      last = p
    }
  }
  // the way up: three escalators side by side, thirty degrees
  const [x0, up, run] = [HALF - 14, 46, 46 / Math.tan(Math.PI / 6)]
  for (const [z, w, y, c] of [[-2.9, 0.5, 1.1, stone], [2.9, 0.5, 1.1, stone], [0, 5.4, 0, [0.42, 0.52, 1.05]], [-0.95, 0.22, 0.9, stone], [0.95, 0.22, 0.9, stone]]) {
    const [a, b] = [z - w / 2, z + w / 2]
    quad([[x0, 1.3 + y, b], [x0 + run, 1.3 + up + y, b], [x0 + run, 1.3 + up + y, a], [x0, 1.3 + y, a]], [-0.5, 0.87, 0], c, 1)
    for (const s of [a, b]) quad([[x0, 0.2, s], [x0 + run, up - 1.2, s], [x0 + run, 1.3 + up + y, s], [x0, 1.3 + y, s]], [0, 0, s < z ? -1 : 1], c, 1)
  }
  const top = pos.length / 3
  box(x0 + run + 4, up - 1, 0, 9, 1.6, 9, [1.5, 1.5, 1.7], 1)
  for (let i = top; i < pos.length / 3; i++) say[i] = 1
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('say', new THREE.Float32BufferAttribute(say, 1))
  geo.userData = { far, all: pos.length / 3 }
  return geo
}

export function openMetro(world, city, lower) {
  const st = city.st
  const own = { uBig: { value: 4 }, uPix: { value: 20 } }
  const group = new THREE.Group()
  const add = (geo, vert, frag, extra = {}, more = {}) => {
    const m = new THREE.Mesh(geo, lower(vert, frag, { side: THREE.DoubleSide, extra: { ...own, ...extra }, ...more }))
    m.frustumCulled = false
    group.add(m)
    return m
  }

  // the wide streets of the city above, traced on the floor so you know where you are
  const net = []
  for (let i = 0; i < city.metres.length; i++) if (city.wide(i)) for (const p of city.ends(i)) net.push(p[0], SPLIT + 4, -p[1])
  const plan = new THREE.BufferGeometry()
  plan.setAttribute('position', new THREE.Float32BufferAttribute(net, 3))
  const traced = new THREE.LineSegments(plan, lower(
    `varying vec3 P; void main(){ P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; uniform float uPix; void main(){ if (cutAt(P) < 0.) discard; gl_FragColor = vec4(.60, .71, 1., mix(.42, .13, smoothstep(2., 18., uPix))); }`,
    { transparent: true, depthWrite: false, extra: own }))
  traced.frustumCulled = false
  group.add(traced)

  const lines = [1, 2].map((l) => {
    const ids = st.map((_, i) => i).filter((i) => st[i].l === l)
    const raw = city.rail(ids).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 5)
    const curve = new THREE.CatmullRomCurve3(raw.map((p) => new THREE.Vector3(p[0], SPLIT + (l - 1) * 26, -p[1])))
    curve.arcLengthDivisions = 1200
    const long = curve.getLength()
    const n = Math.ceil(long / 28)
    const fine = curve.getSpacedPoints(n)
    const way = fine.map((p, i) => new THREE.Vector3().subVectors(fine[Math.min(n, i + 1)], fine[Math.max(0, i - 1)]).normalize())
    // where each station lies along the line
    const at = new Map()
    for (const i of ids) {
      let k = 0
      let best = Infinity
      fine.forEach((p, j) => {
        const d = Math.hypot(p.x - st[i].w[0], p.z + st[i].w[1])
        if (d < best) [best, k] = [d, j]
      })
      at.set(i, (k / n) * long)
    }
    const stops = ids.map((i) => at.get(i)).sort((a, b) => a - b)
    const RING = 13
    const pos = []
    const side = []
    const data = [] // angle, metres along, metres to the nearest station
    const ix = []
    for (const s of [-1, 1]) {
      const from = pos.length / 3
      fine.forEach((p, i) => {
        const x = (i / n) * long
        const d = Math.min(...stops.map((q) => Math.abs(q - x)))
        for (let r = 0; r < RING; r++) {
          pos.push(p.x, p.y, p.z)
          side.push(-way[i].z, way[i].x, s)
          data.push(((152 + (236 * r) / (RING - 1)) * Math.PI) / 180, x, d)
        }
        if (i) for (let r = 0; r < RING - 1; r++) {
          const a = from + (i - 1) * RING + r
          ix.push(a, a + 1, a + RING, a + RING, a + 1, a + RING + 1)
        }
      })
    }
    const geo = new THREE.BufferGeometry()
    for (const [k, v] of [['position', pos], ['side', side], ['data', data]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))
    geo.setIndex(ix)
    const ride = { uRide: { value: new THREE.Vector4(-1, -1, 0, 0) } }
    add(geo,
      `attribute vec3 side, data; uniform float uBig, uPix; varying vec3 P, N, D;
      void main(){
        float r = max(4.4 * uBig, uPix * 1.9), a = data.x;
        vec3 s = vec3(side.x, 0., side.y);
        N = s * cos(a) + vec3(0., sin(a), 0.); D = data;
        P = position + s * (side.z * ${TRACK.toFixed(1)} * uBig) + N * r + vec3(0., 3.6 * uBig, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
      }`,
      `varying vec3 P, N, D; uniform vec4 uRide; uniform float uBig, uPix;
      void main(){
        if (D.z < ${HALF.toFixed(1)} * uBig) discard;
        float on = step(uRide.x, D.y) * step(D.y, uRide.y);
        float a = D.x * 57.29578, x = D.y / uBig, near = 1. - smoothstep(1.2, 4., uPix / uBig);
        vec3 c;
        if (dot(N, cameraPosition - P) > 0.) {
          c = mix(vec3(.075, .135, .50), vec3(1.5, 1.55, 1.8), on) * (.5 + .5 * max(N.y, 0.) + .12 * abs(N.x));
        } else {
          // inside: rings of lining, a lamp now and then, sleepers and rails at the bottom
          float ring = smoothstep(.06, .02, abs(fract(x / 6.) - .5));
          c = mix(vec3(.20, .28, .80), vec3(1.05, 1.1, 1.4), on) * mix(1.25, .8, smoothstep(180., 265., a)) * (1. - .32 * ring * near);
          float lamp = smoothstep(4., 2., abs(a - 188.)) * smoothstep(.06, .03, abs(fract(x / 24.) - .5));
          c = mix(c, vec3(3., 2.4, 1.4), lamp * near);
          float z = (a - 270.) / 13.;
          if (abs(z) < 1.9) c = mix(c, mix(vec3(.05, .08, .32), vec3(.16, .20, .52), step(.6, fract(x / 1.1)) * near), .85);
          c = mix(c, vec3(1.5, 1.6, 2.), smoothstep(.16, .08, abs(abs(z) - .8)) * near);
        }
        // the cut edge
        c = mix(c, mix(vec3(.55, .68, 1.6), vec3(2.6), on), step(abs(abs(a - 270.) - 118.), 7.));
        gl_FragColor = show(c);
      }`, ride)
    // what a train does along the line: stand, pull out, run, brake
    const table = []
    let t = 0
    stops.forEach((x, i) => {
      if (i) t += (x - stops[i - 1]) / FAST + 14
      table.push([t, x])
      t += STAND
      table.push([t, x])
    })
    const where = (s) => {
      let i = 1
      while (i < table.length - 1 && table[i][0] < s) i++
      const [a, b] = [table[i - 1], table[i]]
      return a[1] + (b[1] - a[1]) * soft(Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0] || 1))))
    }
    return { l, ids, curve, long, own: ride, at, where, total: t }
  })

  const hall = hallShape()
  const put = new THREE.InstancedBufferAttribute(new Float32Array(st.length * 4), 4)
  const lit = new THREE.InstancedBufferAttribute(new Float32Array(st.length), 1)
  const deep = new THREE.InstancedBufferAttribute(new Float32Array(st.length), 1)
  for (const line of lines)
    for (const i of line.ids) {
      const p = line.curve.getPointAt(line.at.get(i) / line.long)
      const t = line.curve.getTangentAt(line.at.get(i) / line.long)
      put.setXYZW(i, p.x, p.y + 2, p.z, Math.atan2(-t.z, t.x))
      deep.setX(i, OPEN_AIR.has(st[i].en) ? 0 : 1)
    }
  hall.setAttribute('at', put)
  hall.setAttribute('lit', lit)
  hall.setAttribute('deep', deep)
  hall.instanceCount = st.length
  add(hall,
    `attribute vec3 color; attribute vec4 at; attribute float lit, say, deep; uniform float uBig, uPix; varying vec3 P, N, L, K; varying float On, Say;
    void main(){
      L = position; On = lit; Say = say; K = color;
      vec3 p = position * uBig * (1. + .55 * lit * smoothstep(8., 19., uPix)); if (say == 1. && deep < .5) p *= 0.;
      vec2 d = vec2(cos(at.w), sin(at.w));
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, p.y, -p.x * d.y + p.z * d.x);
      N = vec3(normal.x * d.x + normal.z * d.y, normal.y, -normal.x * d.y + normal.z * d.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 P, N, L, K; varying float On, Say; uniform float uPix, uBig;
    void main(){
      vec3 n = normalize(N);
      float near = 1. - smoothstep(.15, .5, uPix / uBig);
      vec3 c = K * (.50 + .42 * max(n.y, 0.) + .16 * n.x + .10 * n.z);
      if (Say < .5) {
        // paving on the platform, tiles on the walls, and light that falls from the lamps
        if (n.y > .5) { vec2 g = abs(fract(L.xz / 1.5) - .5); c *= 1. - .10 * near * step(.46, max(g.x, g.y)); c *= .86 + .22 * exp(-pow(abs(L.z) - 4., 2.) * .18); }
        else { vec2 g = abs(fract(vec2(L.x / 3., L.y / 1.2)) - .5); c *= 1. - .14 * near * step(.47, max(g.x, g.y)); c *= mix(1.15, .72, L.y / 9.); }
      } else if (Say < 1.5 && n.y > .5 && abs(L.z) < 2.5) c *= mix(1., .55 + .7 * fract(L.x / .8), near);
      if (Say > 1.5) c = K;
      c *= mix(1.25, 2.1, On);
      gl_FragColor = show(mix(c, c + vec3(.5, .4, .2), On * .4));
    }`)

  const MANY = 9 // trains each way on a line
  const total = MANY * 2 * lines.length * CARS
  const box = new THREE.BoxGeometry(1, 1, 1)
  const train = new THREE.InstancedBufferGeometry()
  train.setAttribute('position', box.getAttribute('position'))
  train.setAttribute('normal', box.getAttribute('normal'))
  train.setIndex(box.index)
  const run = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
  run.setUsage(THREE.DynamicDrawUsage)
  const which = new THREE.InstancedBufferAttribute(new Float32Array(total * 2), 2)
  train.setAttribute('at', run)
  train.setAttribute('which', which)
  train.instanceCount = total
  add(train,
    `attribute vec4 at; attribute vec2 which; uniform float uBig, uPix; varying vec3 N, L; varying vec2 W; varying vec3 P;
    void main(){
      L = position; N = normal; W = which;
      float fat = max(1., uPix * 3.4 / (3.4 * uBig));
      vec3 p = vec3(position.x * ${(CAR - 0.7).toFixed(1)}, (position.y + .5) * 3.8, position.z * 2.9 * fat) * uBig; vec2 d = vec2(cos(at.w), sin(at.w));
      p.z += which.x * ${TRACK.toFixed(1)} * uBig; p.y += .7 * uBig + (fat - 1.) * 4. * uBig;
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, p.y, -p.x * d.y + p.z * d.x); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
    }`,
    `varying vec3 N, L, P; varying vec2 W; uniform float uPix, uBig;
    void main(){
      float h = L.y + .5, x = (L.x + .5) * ${CAR.toFixed(1)}, near = 1. - smoothstep(.12, .5, uPix / uBig);
      vec3 c = vec3(1.3, 1.34, 1.5);
      if (N.y > .5) c = vec3(1.55, 1.58, 1.75) * (1. - .16 * near * step(.44, abs(fract(x / 4.9) - .5)));
      else if (abs(N.z) > .5) {
        // windows with four pairs of doors between them
        float p = 4.9, w = abs(mod(x, p) - p * .5);
        float pane = mix(.7, step(w, 1.55), near) * step(.44, h) * step(h, .82);
        c = mix(c, vec3(.16, .26, .85), step(h, .34));
        c = mix(c, vec3(3., 2.35, 1.2), pane);
        c *= 1. - .35 * near * step(abs(w - 2.15), .06);
      } else {
        c = mix(c, vec3(.05, .08, .25), step(abs(L.z), .40) * step(.46, h) * step(h, .86));
        c = mix(c, W.y > 0. ? vec3(3.4, 3.1, 2.3) : vec3(2., .1, .06), step(.5, abs(W.y)) * step(abs(abs(L.z) - .32), .08) * step(abs(h - .27), .06));
      }
      gl_FragColor = show(c);
    }`)

  // from the top of the escalators a thread to the door in the street
  const thread = new THREE.BufferGeometry()
  thread.setAttribute('position', new THREE.Float32BufferAttribute(st.flatMap((s) => [s.w[0], SPLIT + 30, -s.w[1], s.w[0], SPLIT, -s.w[1]]), 3))
  thread.setAttribute('end', new THREE.Float32BufferAttribute(st.flatMap(() => [0, 1]), 1))
  thread.setAttribute('lit', new THREE.Float32BufferAttribute(st.flatMap(() => [0, 0]), 1))
  const threads = new THREE.LineSegments(thread, lower(
    `attribute float end, lit; varying vec3 P; varying float K; uniform vec4 uUp; void main(){ P = position; K = lit; P.y += end * uUp.x; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; varying float K; uniform vec4 uUp; void main(){ gl_FragColor = vec4(vec3(.80, .86, 1.), mix(.22, 1., K) * uUp.y); }`,
    { transparent: true, extra: { uUp: { value: new THREE.Vector4() } } }))
  threads.frustumCulled = false
  group.add(threads)
  world.scene.add(group)

  // both ends of a hall as it is drawn now, and half its width
  const hallAt = (i) => {
    const [c, s] = [Math.cos(put.getW(i)), Math.sin(put.getW(i))]
    const r = HALF * own.uBig.value
    return { ends: [-1, 1].map((k) => [put.getX(i) + c * r * k, -put.getZ(i) + s * r * k]), y: put.getY(i), wide: 17 * own.uBig.value }
  }

  let clock = 1000
  let was = ''
  const [p, g] = [new THREE.Vector3(), new THREE.Vector3()]
  return {
    lines,
    hallAt,
    // from far away time runs faster too, or nothing would seem to move
    move(dt, distance, metre) {
      const big = Math.min(4.4, Math.max(1, distance / 1500))
      own.uBig.value = big
      own.uPix.value = metre
      hall.setDrawRange(0, distance > 24000 ? hall.userData.far : hall.userData.all)
      clock += dt * Math.min(24, Math.max(1.6, distance / 1900))
      let n = 0
      for (const line of lines)
        for (const way of [1, -1])
          for (let i = 0; i < MANY; i++) {
            const t = (clock + (i / MANY) * line.total + (way > 0 ? 0 : 97)) % line.total
            const head = line.where(way > 0 ? t : line.total - t)
            for (let c = 0; c < CARS; c++, n++) {
              const x = Math.min(line.long, Math.max(0, head + (c - (CARS - 1) / 2) * CAR * big))
              line.curve.getPointAt(x / line.long, p)
              line.curve.getTangentAt(x / line.long, g)
              run.setXYZW(n, p.x, p.y + 2, p.z, Math.atan2(-g.z, g.x))
              which.setXY(n, way, c === (way > 0 ? CARS - 1 : 0) ? 1 : c === (way > 0 ? 0 : CARS - 1) ? -1 : 0)
            }
          }
      run.needsUpdate = which.needsUpdate = true
    },
    lift(up) {
      group.visible = up > 1
      threads.material.uniforms.uUp.value.set(up, Math.min(1, up / 1400), 0, 0)
    },
    // which stretch you ride and how much of it is behind you, from 0 to 1
    ride(legs, done) {
      const ends = thread.getAttribute('lit')
      const key = legs.length ? legs.map((x) => `${x}${done(st[x[0]].l).toFixed(4)}`).join() : ''
      if (key === was) return
      was = key
      lit.array.fill(0)
      ends.array.fill(0)
      for (const line of lines) {
        const ids = legs.find((x) => line.ids.includes(x[0]))
        if (!ids) {
          line.own.uRide.value.set(-1, -1, 0, 0)
          continue
        }
        const [a, b] = [line.at.get(ids[0]), line.at.get(ids.at(-1))]
        const d = Math.min(1, Math.max(0, done(line.l)))
        const h = a + (b - a) * d
        line.own.uRide.value.set(Math.min(a, h), Math.max(a, h), 0, 0)
        for (const i of [ids[0], ids.at(-1)]) {
          if (i !== ids[0] && d < 1) continue
          lit.array[i] = 1
          ends.array[2 * i] = ends.array[2 * i + 1] = 1
        }
      }
      lit.needsUpdate = ends.needsUpdate = true
    },
  }
}
