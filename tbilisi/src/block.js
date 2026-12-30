// The city as one solid block: a lid with everything that stands on the ground, and below it the metro.
// Whatever there is to say is written on its sides.
import * as THREE from 'three'

export const SPLIT = -900 // where the lid ends and the lower half begins
export const FLOOR = -2200
const N = 720
const W = 6144
const H = 512

// a smooth outline around the part of the city people ride through
export function outline(points, room) {
  const mid = [0, 0]
  for (const k of [0, 1]) mid[k] = (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2
  // how far the points reach each way, smoothed: from that comes a line that bulges everywhere and never dents
  let h = new Float32Array(N)
  const turn = (i) => (i / N) * 2 * Math.PI - Math.PI
  for (let i = 0; i < N; i++) h[i] = Math.max(...points.map((p) => (p[0] - mid[0]) * Math.cos(turn(i)) + (p[1] - mid[1]) * Math.sin(turn(i))))
  for (let k = 0; k < 420; k++) h = h.map((_, i) => (h[(i + N - 5) % N] + h[i] * 2 + h[(i + 5) % N]) / 4)
  const rim = Array.from(h, (_, i) => {
    const d = (h[(i + 1) % N] - h[(i + N - 1) % N]) / ((4 * Math.PI) / N)
    const [c, s] = [Math.cos(turn(i)), Math.sin(turn(i))]
    return [(h[i] + room) * c - d * s, (h[i] + room) * s + d * c]
  })
  const r = new Float32Array(N)
  let k = 0
  for (let i = 0; i < N; i++) {
    const a = turn(i)
    const off = (p) => Math.sin(Math.atan2(p[1], p[0]) - a)
    let best = Infinity
    for (let j = 0; j < N; j++) {
      const [p, q] = [rim[j], rim[(j + 1) % N]]
      if (off(p) > 0 || off(q) < 0 || p[0] * Math.cos(a) + p[1] * Math.sin(a) < 0) continue
      const t = off(p) / (off(p) - off(q) || 1)
      best = Math.min(best, Math.hypot(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    }
    r[i] = best < Infinity ? best : r[k]
    k = i
  }
  return { mid, r }
}

export function rimMap(r) {
  const t = new THREE.DataTexture(THREE.DataUtils ? Uint16Array.from(r, (x) => THREE.DataUtils.toHalfFloat(x)) : r, N, 1, THREE.RedFormat, THREE.HalfFloatType)
  t.wrapS = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function ring({ mid, r }, top, low, grow = 0) {
  const pos = []
  const run = []
  const high = []
  const ix = []
  let s = 0
  let last
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * 2 * Math.PI - Math.PI
    const p = [mid[0] + Math.cos(a) * (r[i % N] + grow), mid[1] + Math.sin(a) * (r[i % N] + grow)]
    if (last) s += Math.hypot(p[0] - last[0], p[1] - last[1])
    last = p
    pos.push(p[0], top(...p), -p[1], p[0], low, -p[1])
    run.push(s, s)
    high.push(1, 0)
    if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('run', new THREE.Float32BufferAttribute(run, 1))
  geo.setAttribute('high', new THREE.Float32BufferAttribute(high, 1))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return [geo, s, run.filter((_, i) => i % 2 === 0)]
}

const VERT = `attribute float run, high; varying vec3 P, N; varying float R, vHigh; void main(){ P = position; N = normal; R = run; vHigh = high; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`

export function openBlock(world, shape, { lower, rigid, height }) {
  const side = (top, low, u, grow, tone = 1) => {
    const paper = Object.assign(document.createElement('canvas'), { width: W, height: H })
    const pen = paper.getContext('2d')
    const map = new THREE.CanvasTexture(paper)
    map.anisotropy = 8
    const [geo, long, runs] = ring(shape, top, low, grow)
    const own = { uText: { value: map }, uWhere: { value: new THREE.Vector4(0, long, low + 120, 1) }, uTall: { value: 1 }, uTop: { value: 1 } }
    const m = new THREE.Mesh(geo, u(VERT, `varying vec3 P, N; varying float R, vHigh; uniform sampler2D uText; uniform vec4 uWhere; uniform float uTall, uTop;
      void main(){
        vec3 n = normalize(N);
        float d = abs(dot(n, normalize(vec3(cameraPosition.x, 0., cameraPosition.z) - vec3(P.x, 0., P.z))));
        vec3 c = mix(vec3(.004, .008, .052), vec3(.013, .027, .175), d * d * d);
        // lit from the upper left, darker towards the bottom, and a thin bright edge where it was cut
        c *= (.72 + .45 * max(dot(n * sign(dot(n, vec3(cameraPosition.x - P.x, 0., cameraPosition.z - P.z))), normalize(vec3(-cameraPosition.z, 0., cameraPosition.x))) * -1., 0.)) * mix(.74, 1.12, vHigh) * ${tone.toFixed(2)};
        c += vec3(.10, .15, .42) * smoothstep(1. - fwidth(vHigh) * 2.2, 1., vHigh);
        float s = R - uWhere.x; s -= uWhere.y * floor(s / uWhere.y + .5);
        vec2 q = vec2(s / (uTall * ${(W / H).toFixed(1)}) + .5, (P.y - uWhere.z) / uTall);
        vec4 t = texture2D(uText, clamp(q, 0., 1.));
        gl_FragColor = show(c);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, t.rgb / max(t.a, .001), t.a * uWhere.w * step(0., q.y) * step(q.y, 1.));
      }`, { side: THREE.DoubleSide, extra: own }))
    m.frustumCulled = false
    m.renderOrder = -1
    world.scene.add(m)
    let was = ''
    let at = null
    let slide = 0
    return {
      mesh: m, long,
      get slide() {
        return slide
      },
      set slide(v) {
        slide = v
      },
      // free drawing, so many metres wide
      paint(fn, tall, floor) {
        own.uTall.value = tall
        own.uWhere.value.z = floor
        pen.clearRect(0, 0, W, H)
        fn(pen, W, H)
        map.needsUpdate = true
      },
      // tall: letters in metres
      write(parts, tall, floor) {
        own.uTall.value = tall / 0.62
        own.uWhere.value.z = floor
        const key = JSON.stringify(parts)
        if (key === was) return
        was = key
        pen.clearRect(0, 0, W, H)
        const size = H * 0.8
        let x = 0
        const put = (draw) => {
          x = 0
          for (const p of parts) {
            if (p.bar) {
              if (draw) {
                pen.fillStyle = '#ffc21a'
                pen.fillRect(x + size * 0.12, H * 0.5, p.bar * size, size * 0.11)
              }
              x += (p.bar + 0.24) * size
              continue
            }
            pen.font = `${p.w ?? 800} condensed ${size * (p.size ?? 1)}px "Noto Georgian", sans-serif`
            pen.fillStyle = p.color ?? '#f6f7ff'
            pen.globalAlpha = p.faint ?? 1
            if (draw) pen.fillText(p.t, x, H * 0.78)
            pen.globalAlpha = 1
            x += pen.measureText(p.t).width + size * (p.gap ?? 0.02)
          }
        }
        put(false)
        const k = Math.min(1, (W - 40) / x)
        pen.setTransform(k, 0, 0, k, (W - x * k) / 2, (H * (1 - k)) / 2)
        put(true)
        pen.setTransform(1, 0, 0, 1, 0, 0)
        map.needsUpdate = true
      },
      // the words keep to the side you are looking at
      face(angle, dt) {
        const i = ((angle + Math.PI) / (2 * Math.PI)) * N
        const a = ((i % N) + N) % N
        const goal = runs[a | 0] + (runs[(a | 0) + 1] - runs[a | 0]) * (a % 1)
        if (at === null) at = goal
        let d = goal - at
        d -= long * Math.round(d / long)
        at += d * (dt === null ? 1 : 1 - Math.exp(-dt * 7))
        own.uWhere.value.x = at + slide
      },
    }
  }
  const lid = side(height, SPLIT, rigid.lid)
  const base = side(() => SPLIT, FLOOR, rigid.base)
  // the dial it all stands on, with the hours of the day going round
  const dial = side(() => FLOOR - 110, FLOOR - 1000, rigid.base, 520, 0.8)
  // the floor the metro lies on, and the underside of the lid
  const disc = new THREE.PlaneGeometry(26000, 26000, 220, 220).rotateX(-Math.PI / 2).translate(shape.mid[0], SPLIT, -shape.mid[1])
  const floor = new THREE.Mesh(disc, lower(
    `varying vec3 P; void main(){ P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; uniform float uGap;
    void main(){
      float e = cutAt(P);
      if (e < 0.) discard;
      vec3 c = vec3(.021, .050, .33);
      float w = texture2D(uWater, mapAt(P)).r;
      c = mix(c, vec3(.028, .070, .40), smoothstep(.4, .6, w) * .8);
      // the lid's shadow, soft and moving off to the right as it rises
      vec2 q = bend(vec2(P.x, -P.z)) - uMid.xy - vec2(uGap * .34, -uGap * .12);
      float in_ = texture2D(uRim, vec2(atan(q.y, q.x) / 6.2831853 + .5, .5)).r - length(q), soft = 260. + uGap * .42;
      c *= mix(1., .40, smoothstep(-soft, soft, in_) * exp(-uGap / 9000.));
      gl_FragColor = show(air(c, P));
    }`))
  floor.frustumCulled = false
  world.scene.add(floor)
  // the step between the block and the dial
  const N2 = shape.r.length
  const step = new THREE.BufferGeometry()
  const pos = []
  const ix = []
  for (let i = 0; i <= N2; i++) {
    const a = (i / N2) * 2 * Math.PI - Math.PI
    for (const g of [-200, 520]) pos.push(shape.mid[0] + Math.cos(a) * (shape.r[i % N2] + g), FLOOR - 110, -shape.mid[1] - Math.sin(a) * (shape.r[i % N2] + g))
    if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1)
  }
  step.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  step.setIndex(ix)
  const ledge = new THREE.Mesh(step, rigid.base(
    `varying vec3 P; void main(){ P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; void main(){ gl_FragColor = show(vec3(.012, .026, .155)); }`, { side: THREE.DoubleSide }))
  ledge.frustumCulled = false
  world.scene.add(ledge)
  // what it stands on: nothing but its own shadow
  const table = new THREE.Mesh(new THREE.PlaneGeometry(70000, 70000).rotateX(-Math.PI / 2).translate(shape.mid[0], FLOOR - 1010, -shape.mid[1]), rigid.base(
    `varying vec3 P; void main(){ P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P;
    float into(vec2 q){ return texture2D(uRim, vec2(atan(q.y, q.x) / 6.2831853 + .5, .5)).r + 520. - length(q); }
    void main(){
      vec2 q = vec2(P.x, -P.z) - uMid.xy;
      float a = .42 * smoothstep(-5200., 900., into(q - vec2(1500., -900.))) + .5 * smoothstep(-520., 60., into(q));
      gl_FragColor = vec4(vec3(.055, .075, .20), 1.) * min(a, .82);
    }`, { transparent: true, depthWrite: false, premultipliedAlpha: true }))
  table.frustumCulled = false
  table.renderOrder = -3
  world.scene.add(table)
  // the lid's top edge follows whatever ground has come to the rim
  const top = lid.mesh.geometry.getAttribute('position')
  const brim = (fn) => {
    for (let i = 0; i <= N; i++) top.setY(2 * i, fn(i % N))
    top.needsUpdate = true
  }
  return { lid, base, dial, floor, brim }
}

// The metro in the lower half: tunnels in relief, halls, and trains with their windows lit.
export function openMetro(world, city, lower) {
  const st = city.st
  const group = new THREE.Group()
  const paint = (v, f, more) => lower(v, f, more)
  const lines = [1, 2].map((l) => {
    const ids = st.map((_, i) => i).filter((i) => st[i].l === l)
    const pts = city.rail(ids)
    const curve = new THREE.CatmullRomCurve3(pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 5).map((p) => new THREE.Vector3(p[0], SPLIT + 70 + (l - 1) * 40, -p[1])))
    const long = curve.getLength()
    const geo = new THREE.TubeGeometry(curve, 420, 62, 10)
    const own = { uRide: { value: new THREE.Vector4(-1, -1, 0, 0) } }
    const m = new THREE.Mesh(geo, paint(
      `varying vec3 P, N; varying float T; void main(){ P = position; N = normal; T = uv.x; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      `varying vec3 P, N; varying float T; uniform vec4 uRide;
      void main(){
        float d = .45 + .55 * max(normalize(N).y, 0.);
        float on = step(uRide.x, T) * step(T, uRide.y);
        vec3 c = mix(vec3(.085, .16, .62) * d, vec3(1.7, 1.75, 2.) * d, on);
        gl_FragColor = show(c);
      }`, { extra: own }))
    m.frustumCulled = false
    group.add(m)
    // where each station lies along the line
    const at = new Map()
    const fine = curve.getSpacedPoints(1600)
    for (const i of ids) {
      let k = 0
      let best = Infinity
      fine.forEach((p, j) => {
        const d = Math.hypot(p.x - st[i].w[0], p.z + st[i].w[1])
        if (d < best) [best, k] = [d, j]
      })
      at.set(i, k / 1600)
    }
    return { l, ids, curve, long, own, at }
  })
  const hall = new THREE.InstancedBufferGeometry()
  const box = new THREE.BoxGeometry(1, 1, 1)
  hall.setAttribute('position', box.getAttribute('position'))
  hall.setAttribute('normal', box.getAttribute('normal'))
  hall.setIndex(box.index)
  const put = new THREE.InstancedBufferAttribute(new Float32Array(st.length * 4), 4)
  const lit = new THREE.InstancedBufferAttribute(new Float32Array(st.length), 1)
  for (const line of lines)
    for (const i of line.ids) {
      const p = line.curve.getPointAt(line.at.get(i))
      const t = line.curve.getTangentAt(line.at.get(i))
      put.setXYZW(i, p.x, p.y, p.z, Math.atan2(-t.z, t.x))
    }
  hall.setAttribute('at', put)
  hall.setAttribute('lit', lit)
  hall.instanceCount = st.length
  const halls = new THREE.Mesh(hall, paint(
    `attribute vec4 at; attribute float lit; varying vec3 P, N, L; varying float K;
    void main(){ L = position; K = lit; vec3 p = position * vec3(430., 190., 230.); vec2 d = vec2(cos(at.w), sin(at.w));
      P = at.xyz + vec3(p.x * d.x - p.z * -d.y, p.y + 45., -(p.x * d.y) + p.z * d.x); N = normal; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, N, L; varying float K;
    void main(){
      float a = fract(L.x * 6.); float arch = step(.24, a) * step(a, .76) * step(L.y, .18) * step(abs(N.x) + abs(N.y), .5);
      vec3 c = mix(vec3(.42, .52, 1.05), vec3(2.2, 2.2, 2.4), K) * (N.y > .5 ? 1. : .62);
      c = mix(c, mix(vec3(.05, .09, .36), vec3(1.6, .98, .16), K), arch);
      gl_FragColor = show(c);
    }`))
  halls.frustumCulled = false
  group.add(halls)
  const MANY = 7
  const train = new THREE.InstancedBufferGeometry()
  train.setAttribute('position', box.getAttribute('position'))
  train.setAttribute('normal', box.getAttribute('normal'))
  train.setIndex(box.index)
  const run = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 8), 4)
  train.setAttribute('at', run)
  train.instanceCount = MANY * 2
  const trains = new THREE.Mesh(train, paint(
    `attribute vec4 at; varying vec3 P, N, L; void main(){ L = position; N = normal; vec3 p = position * vec3(520., 110., 96.); vec2 d = vec2(cos(at.w), sin(at.w));
      P = at.xyz + vec3(p.x * d.x + p.z * d.y, p.y + 60., -(p.x * d.y) + p.z * d.x); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P, N, L; void main(){ float w = step(.16, fract(L.x * 12.)) * step(-.1, L.y) * step(L.y, .28) * step(abs(N.y), .5);
      gl_FragColor = show(mix(vec3(1.5, 1.55, 1.7) * (N.y > .5 ? 1. : .7), vec3(2.6, 1.7, .5), w)); }`))
  trains.frustumCulled = false
  group.add(trains)
  // the way down: a thread from each hall to its door in the street
  const thread = new THREE.BufferGeometry()
  thread.setAttribute('position', new THREE.Float32BufferAttribute(st.flatMap((s) => [s.w[0], SPLIT + 150, -s.w[1], s.w[0], SPLIT, -s.w[1]]), 3))
  thread.setAttribute('end', new THREE.Float32BufferAttribute(st.flatMap(() => [0, 1]), 1))
  thread.setAttribute('lit', new THREE.Float32BufferAttribute(st.flatMap(() => [0, 0]), 1))
  const threads = new THREE.LineSegments(thread, paint(
    `attribute float end, lit; varying vec3 P; varying float K; uniform vec4 uUp; void main(){ P = position; K = lit; P.y += end * uUp.x; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying vec3 P; varying float K; uniform vec4 uUp; void main(){ gl_FragColor = vec4(vec3(.72, .79, 1.), mix(.34, 1., K) * uUp.y); }`,
    { transparent: true, extra: { uUp: { value: new THREE.Vector4() } } }))
  threads.frustumCulled = false
  group.add(threads)
  world.scene.add(group)
  return {
    group, lines, halls,
    move(now) {
      lines.forEach((line, l) => {
        for (let i = 0; i < MANY; i++) {
          const t = (now * 0.006 * (l ? 1.6 : 1) + i / MANY) % 1
          const there = t < 0.5 ? t * 2 : 2 - t * 2
          const p = line.curve.getPointAt(there)
          const g = line.curve.getTangentAt(there)
          run.setXYZW(l * MANY + i, p.x, p.y, p.z, Math.atan2(-g.z, g.x))
        }
      })
      run.needsUpdate = true
    },
    lift(up) {
      threads.material.uniforms.uUp.value.set(up, Math.min(1, up / 1400), 0, 0)
    },
    // which stretch you ride and how much of it is behind you, from 0 to 1
    ride(legs, done) {
      lit.array.fill(0)
      thread.getAttribute('lit').array.fill(0)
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
          thread.getAttribute('lit').array[2 * i] = thread.getAttribute('lit').array[2 * i + 1] = 1
        }
      }
      lit.needsUpdate = thread.getAttribute('lit').needsUpdate = true
    },
  }
}
