// Everything below the street, carved into the face of the cut: the earth, both lines, their halls,
// the escalators and the trains. Far away it reads as a line, close by as a station.
// One unit is about one pixel on the screen; k is how many metres that is.
import * as THREE from 'three'

const OPEN_AIR = new Set(['Didube', 'Gotsiridze']) // the two stations above ground
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const soft = (t) => t * t * (3 - 2 * t)
const ARC = 9
const ROWS = 6 + ARC
const COLS = 760
const CARS = 4
const TRAINS = 12
const HOP = 6.4 // seconds from one departure to the next, everywhere at once

const PAINT = /* glsl */ `
const vec3 ROCK = vec3(.112, .168, .425), PALE = vec3(.80, .85, 1.);
float grid(float x, float w){ float f = fwidth(x); return (1. - smoothstep(w - f, w + f, abs(fract(x + .5) - .5))) * (1. - smoothstep(.25, .6, f)); }
`

export function openUnder(world, cut, city) {
  const name = (i) => city.st[i].en.replace(/ \d$/, '')
  const lines = [1, 2].map((l) => {
    const ids = city.st.map((_, i) => i).filter((i) => city.st[i].l === l)
    return { l, ids, slip: new Map(), here: 1, want: 1, ride: null, dir: 1, going: 1, seen: 1, lit: 0, rows: [], cols: null }
  })
  const own = { uK: { value: 1 }, uPx: { value: 1 }, uTrain: { value: 0 } }

  const make = (attrs, cols, rows, index) => {
    const geo = new THREE.BufferGeometry()
    for (const [n, size] of Object.entries(attrs)) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(cols * rows * size), size).setUsage(THREE.DynamicDrawUsage))
    const ix = []
    for (let c = 0; c < cols - 1; c++) for (const r of index) ix.push(c * rows + r, c * rows + r + 1, (c + 1) * rows + r, (c + 1) * rows + r, c * rows + r + 1, (c + 1) * rows + r + 1)
    geo.setIndex(ix)
    return geo
  }
  const mesh = (geo, vert, frag, extra = {}, more = {}) => {
    const m = new THREE.Mesh(geo, world.mat(vert, PAINT + frag, { side: THREE.DoubleSide, extra: { ...own, ...extra }, ...more }))
    m.frustumCulled = false
    world.scene.add(m)
    return m
  }

  // ---------- the earth, with the tunnels left out of it ----------
  const face = mesh(
    make({ position: 3, deep: 1, l1: 3, l2: 3 }, COLS, 6, [0, 2, 4]),
    `attribute float deep; attribute vec3 l1, l2; varying float D, S; varying vec3 A, B, P;
    void main(){ D = deep; A = l1; B = l2; P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    `varying float D; varying vec3 A, B, P; uniform float uK, uPx;
    float bed(float x){ float i = floor(x); return mix(hash(i), hash(i + 1.), smoothstep(.35, .65, fract(x))); }
    float glow(vec3 l){ float d = max(max(P.y - l.x, l.y - P.y), 0.) / uK; return l.z * (exp(-d / 5.) * .5 + exp(-d / 21.) * .5); }
    void main(){
      float d = D / uK;
      vec3 c = mix(ROCK, vec3(.075, .108, .285), smoothstep(0., 430., d));
      // beds of rock, bent a little like the land above
      float y = D / uK * .045 + sin(P.x * .0011 + P.z * .0007) * .55;
      c *= 1. + (bed(y) - .5) * .085 + (bed(y * 3.7 + 9.) - .5) * .035;
      c += vec3(.23, .25, .34) * (glow(A) + glow(B));
      c = mix(c * 1.28, c, smoothstep(0., 90., d)); // lighter near the surface
      c = mix(vec3(.975, .975, 1.), c, smoothstep(2.4, 3.2, D / uPx)); // the line of the section
      gl_FragColor = vec4(c, 1.);
    }`,
  )

  // ---------- a tunnel that opens into a hall at every station ----------
  for (const line of lines) {
    line.tube = mesh(
      make({ position: 3, normal: 3, at: 4, is: 3 }, COLS, ROWS, Array.from({ length: ROWS - 1 }, (_, i) => i).filter((i) => i !== 1 && i !== 3 && i !== 5)),
      `attribute vec4 at; attribute vec3 is; varying vec4 A; varying vec3 N, I, P;
      void main(){ A = at; I = is; N = normal; P = position; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      `varying vec4 A; varying vec3 N, I, P; uniform vec3 uHead[${TRAINS}]; uniform float uK;
      void main(){
        float hall = I.x, lit = I.y, part = floor(I.z + .5), x = A.x, q = A.y;
        vec3 dark = vec3(.215, .285, .66), c;
        float on = mix(mix(.66, .84, hall), 1., lit);
        if (part < .5) { // the track
          c = vec3(.10, .135, .35);
          float f = fwidth(q);
          c = mix(c, vec3(.60, .67, .92), (1. - smoothstep(.03 - f, .03 + f, min(abs(q - .28), abs(q - .74)))) * (1. - smoothstep(.12, .4, f)) + .12);
          c *= 1. - .35 * grid(x / 2.6, .22);
        } else if (part < 1.5) c = vec3(.34, .40, .72);
        else if (part < 2.5) { // the platform
          c = vec3(.76, .79, .93) - .08 * grid(x / 5., .04) - .06 * grid(q * 5., .05);
          c = mix(vec3(1.), c, smoothstep(.05, .09, q));
          c *= mix(1.04, .72, q);
        } else {
          // the tunnel: rings of lining, and a lamp now and then
          vec3 t = mix(dark, vec3(.70, .755, .94), lit * .86) * mix(1.12, .72, q);
          t *= 1. - .22 * grid(x / 7., .06);
          t += vec3(.95, .93, .85) * smoothstep(.075, .03, abs(q - .5)) * (1. - smoothstep(.02, .05, abs(fract(x / 42.) - .5))) * .8;
          // the hall: white columns, dark arches between them, a vault with lamps
          float w = (fract(A.z / 14.) - .5) * 14., fw = fwidth(A.z), wide_ = 4.9;
          float arch = q - (.40 + .13 * sqrt(max(1. - w * w / (wide_ * wide_), 0.)));
          float gap = smoothstep(wide_ + fw, wide_ - fw, abs(w)) * smoothstep(fwidth(q), -fwidth(q), arch);
          vec3 vault = mix(vec3(.985, .985, 1.), vec3(.70, .76, .98), smoothstep(.45, 1., q));
          vault = mix(vault, vault * .90, grid(A.z / 14. + .5, .035) * step(.5, q));
          vec3 h = mix(vault, mix(vec3(.17, .22, .55), vec3(.33, .40, .78), smoothstep(.0, .5, q)), gap * mix(.78, 1., smoothstep(3., 1., fw)));
          float lamp = length(vec2(w / 2.4, (q - .70) / .055));
          h = mix(h, vec3(1., .985, .92), smoothstep(1.2, .8, lamp));
          c = mix(t, h, smoothstep(.3, .7, hall));
        }
        // the lamps of a train, running ahead of it
        float beam = 0.;
        for (int i = 0; i < ${TRAINS}; i++) {
          float d = (x - uHead[i].x) * uHead[i].y;
          beam += uHead[i].z * step(0., d) * exp(-d / 26.);
        }
        c *= on * mix(1., .93, hall);
        c += vec3(.62, .60, .48) * min(beam, 1.) * (1. - hall) * .75;
        gl_FragColor = vec4(c, 1.);
      }`,
      { uHead: { value: Array.from({ length: TRAINS }, () => new THREE.Vector3()) } },
    )
    // the edge of the lining, where the cut goes through it
    line.edge = mesh(
      make({ position: 3, is: 2 }, COLS, 4, [0, 2]),
      `attribute vec2 is; varying vec2 I; void main(){ I = is; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      `varying vec2 I; void main(){ gl_FragColor = vec4(mix(mix(vec3(.40, .48, .84), vec3(.62, .69, .98), I.x), vec3(1.), I.y), 1.); }`,
    )
  }

  // ---------- escalators, a groove from the platform up to the street ----------
  const STAIRS = city.st.length
  const stairs = mesh(
    (() => {
      const geo = new THREE.BufferGeometry()
      for (const [n, size] of [['position', 3], ['at', 4]]) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(STAIRS * 4 * size), size).setUsage(THREE.DynamicDrawUsage))
      geo.setIndex(Array.from({ length: STAIRS }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => n + i * 4)).flat())
      return geo
    })(),
    `attribute vec4 at; varying vec4 A; void main(){ A = at; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    `varying vec4 A; uniform float uTime;
    void main(){
      float v = abs(A.y), f = fwidth(A.y);
      float rim = smoothstep(.70 - f, .70 + f, v);
      vec3 c = mix(vec3(.24, .305, .64), vec3(.62, .69, .95), A.z) * (1.1 - .4 * v * v);
      // the treads, each a little lighter at its edge, between two handrails
      float s = (A.x - uTime * 4.) / 2.1, fs = fwidth(s);
      vec3 tread = mix(vec3(.40, .47, .80), vec3(.74, .79, .97), A.z) * mix(1., .72 + .56 * fract(s), 1. - smoothstep(.2, .6, fs));
      c = mix(c, tread, smoothstep(.52 + f, .52 - f, v));
      c = mix(c, mix(vec3(.34, .41, .76), vec3(1.), A.z), rim);
      gl_FragColor = vec4(c, 1.);
    }`,
  )

  // ---------- trains ----------
  const cars = (() => {
    const geo = new THREE.InstancedBufferGeometry()
    const box = new THREE.BoxGeometry(1, 1, 1)
    for (const n of ['position', 'normal']) geo.setAttribute(n, box.getAttribute(n))
    geo.setIndex(box.index)
    for (const n of ['at', 'way']) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(2 * TRAINS * CARS * 4), 4).setUsage(THREE.DynamicDrawUsage))
    return mesh(
      geo,
      `attribute vec4 at, way; uniform float uK; varying vec3 L, N; varying vec4 W; varying float Len;
      void main(){
        vec3 a = normalize(way.xyz), i = normalize(cross(vec3(0., 1., 0.), a)), u = cross(a, i);
        L = position; N = normal; W = way; Len = at.w;
        // the ends are drawn in a little at the top, as on the real cars
        vec3 p = vec3(position.x * at.w * (1. - .035 * step(.2, position.y)), (position.y + .5) * 9.6, position.z * -6.4);
        gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + (a * p.x + u * p.y + i * p.z) * uK, 1.);
      }`,
      `varying vec3 L, N; varying vec4 W; varying float Len;
      void main(){
        float h = L.y + .5, x = (L.x + .5) * Len, end = step(.5, abs(N.x));
        vec3 c = vec3(.95, .96, 1.);
        if (N.y > .5) c = vec3(.66, .70, .86);
        else {
          c = mix(vec3(.24, .30, .62), c, smoothstep(.10, .14, h));
          float fx = fwidth(x), fine = 1. - smoothstep(.5, 1.3, fx);
          // windows, warm inside, with four pairs of doors between them
          float p = Len / 4.2, w = abs(mod(x - Len * .5 + p * .5, p) - p * .5);
          float pane = smoothstep(.36 * p + fx, .36 * p - fx, w);
          float band = smoothstep(.44, .47, h) * smoothstep(.83, .80, h);
          vec3 glass = mix(vec3(1., .93, .74), vec3(.99, .86, .60), smoothstep(.8, .45, h));
          c = mix(c, glass, band * mix(.72, pane, fine) * (1. - end));
          c *= 1. - .22 * smoothstep(.12 + fx, .12, abs(w - .44 * p)) * fine * step(.14, h) * (1. - end);
          c = mix(c, vec3(.20, .28, .66), smoothstep(.30, .32, h) * smoothstep(.39, .37, h) * (1. - end));
          // the face of it: a wide window and two lamps
          if (end > .5) {
            c = mix(c, vec3(.12, .16, .36), step(abs(L.z), .40) * step(.48, h) * step(h, .86));
            c = mix(c, vec3(1., .97, .82), step(abs(abs(L.z) - .30), .09) * step(abs(h - .28), .06) * step(.5, W.w));
          }
        }
        gl_FragColor = vec4(c, 1.);
      }`,
    )
  })()

  // ---------- where the stations hang ----------
  // Along the cut they keep their true place, but never sit on top of each other. A line that folds back
  // is straightened outwards from the part you ride.
  function lay(line, gap, ease) {
    const { ids, ride } = line
    const true_ = ids.map((i) => cut.along(city.st[i].w))
    const [a, b] = ride ? [ids.indexOf(ride[0]), ids.indexOf(ride[1])].sort((x, y) => x - y) : [0, ids.length - 1]
    const side = true_[b] >= true_[a] ? 1 : -1
    const s = true_.map((x) => x * side)
    for (let i = a + 1; i < s.length; i++) s[i] = Math.max(s[i], s[i - 1] + gap)
    for (let i = a - 1; i >= 0; i--) s[i] = Math.min(s[i], s[i + 1] - gap)
    const out = ids.map((id, i) => {
      const want = s[i] * side - true_[i]
      const was = line.slip.get(id) ?? want
      const now = Math.abs(want - was) < gap * 0.01 ? want : was + (want - was) * ease
      line.slip.set(id, now)
      return { id, s: true_[i] + now, moving: now !== want }
    })
    if (side < 0) out.reverse()
    for (let i = 1; i < out.length; i++) out[i].s = Math.max(out[i].s, out[i - 1].s + gap * 0.4)
    return out
  }

  let base = null
  let seen = ''
  const it = { lines, halls: [], k: 1, floor: 0, size: 1, face }

  it.ride = (rides, now) => {
    for (const line of lines) {
      const r = rides?.find((x) => city.st[x[0]].l === line.l) ?? null
      line.ride = r
      line.want = !rides || r ? 1 : 0
      line.lit = 0
      if (now) line.here = line.want
    }
  }

  // m: metres in a pixel, up: the same but upwards; mid and half: the stretch in sight
  it.update = ({ m, up, mid, half, now, dt, still, dips, size, gap }) => {
    const ease = still ? 1 : 1 - Math.exp(-dt * 6)
    face.visible = cut.open > 0.001
    for (const l of lines) l.tube.visible = l.edge.visible = face.visible && l.here > 0.01
    stairs.visible = cars.visible = face.visible
    if (!face.visible) return
    let low = Infinity
    for (let i = 0; i <= 40; i++) low = Math.min(low, cut.at(mid + (i / 20 - 1) * half).top)
    base = base === null || still || Math.abs(low - base) < 0.4 ? low : base + (low - base) * ease
    const k = m * size
    const ky = up * size
    it.k = k
    it.size = size
    own.uK.value = k
    own.uPx.value = m
    let busy = false
    for (const line of lines) {
      if (line.here !== line.want) {
        line.here = still || Math.abs(line.want - line.here) < 0.01 ? line.want : line.here + (line.want - line.here) * ease
        busy = true
      }
      const st = lay(line, gap * m, ease)
      const drop = dips[line.l - 1] * up
      st.forEach((s, i) => {
        const room = Math.min(st[i + 1]?.s - s.s || Infinity, s.s - st[i - 1]?.s || Infinity, 1e5)
        s.air = OPEN_AIR.has(name(s.id))
        s.twin = line.l === 2 && lines[0].here > 0.5 && lines[0].ids.find((j) => name(j) === name(s.id))
        s.half = clamp(room * 0.25, 4 * m, 46 * k)
        s.run = s.air ? 0 : Math.min(drop * 1.73, room * 0.3)
        s.c = s.s + (s.air ? 0 : s.run + s.half)
        const e = cut.at(s.s)
        s.top = e.top
        const g = Math.min(cut.at(s.c).top, cut.at(s.c - s.half).top, cut.at(s.c + s.half).top)
        s.y = s.air ? g - 13 * ky : Math.min(base * 0.86 + g * 0.14 - drop, g - drop * 0.72)
        busy ||= s.moving
      })
      line.st = st
      line.on = line.ride ? st.filter((s) => (s.id - line.ride[0]) * (s.id - line.ride[1]) <= 0) : st
      const [a, b] = line.ride ? [line.on.find((s) => s.id === line.ride[0]), line.on.find((s) => s.id === line.ride[1])] : [st[0], st.at(-1)]
      line.a = a
      line.b = b
      line.dir = b.c >= a.c ? 1 : -1
      line.y = (s) => {
        if (s <= st[0].c) return st[0].y
        for (let i = 1; i < st.length; i++) {
          const [p, q] = [st[i - 1], st[i]]
          if (s > q.c) continue
          const t = clamp((s - p.c - p.half) / (q.c - q.half - p.c - p.half || 1), 0, 1)
          return p.y + (q.y - p.y) * soft(t)
        }
        return st.at(-1).y
      }
      // on a trip the tunnel stops a little past the ends of your ride
      const ends = line.ride ? [-1, 1].map((d) => {
        const last = d < 0 ? line.on[0] : line.on.at(-1)
        const next = st[st.indexOf(last) + d]
        const far = Math.min(46 * k, next ? Math.max(0, Math.abs(next.c - last.c) - next.half - last.half - 8 * k) : 46 * k)
        return last.c + d * (last.half + far)
      }) : [st[0].c - st[0].half - 30 * k, st.at(-1).c + st.at(-1).half + 30 * k]
      line.ends = (line.ends ?? ends).map((x, i) => (still || Math.abs(ends[i] - x) < 0.5 * k ? ends[i] : x + (ends[i] - x) * ease))
      busy ||= line.ends.some((x, i) => x !== ends[i])
    }
    const lit = lines.map((l) => (l.ride ? l.lit : 0).toFixed(3)).join()
    const key = [cut.version, k.toFixed(3), ky.toFixed(3), mid.toFixed(0), half.toFixed(0), base.toFixed(1), dips.join(), lit, lines.map((l) => l.here.toFixed(2) + l.ride)].join('|')
    if (key !== seen || busy) carve(mid, half, k, ky)
    seen = key
    run(k, ky, now, dt, still)
  }

  function carve(mid, half, k, ky) {
    // finer where you look, and exactly at every wall
    const xs = []
    for (let i = 0; i <= 330; i++) xs.push(mid + (i / 165 - 1) * half * 1.3)
    for (let i = 0; i <= 90; i++) {
      const s = cut.from + (i / 90) * cut.len
      if (Math.abs(s - mid) > half * 1.3) xs.push(s)
    }
    for (const l of lines) {
      if (l.here < 0.01) continue
      for (const s of l.st) if (Math.abs(s.c - mid) < half * 1.5 + s.half) xs.push(s.c - s.half - 3 * k, s.c - s.half, s.c + s.half, s.c + s.half + 3 * k)
      xs.push(l.ends[0] - 0.5 * k, l.ends[0], l.ends[1], l.ends[1] + 0.5 * k)
      if (l.ride) {
        const head = l.a.c + (l.b.c - l.a.c) * l.lit
        xs.push(l.a.c - 0.5 * k, l.a.c, head, head + 0.5 * k * l.dir)
      }
    }
    xs.sort((a, b) => a - b)
    const n = Math.min(COLS, xs.length)
    const { ax, pp } = cut
    const f = face.geometry.attributes
    const info = xs.slice(0, n).map((s) => {
      const e = cut.at(s)
      return { s, ...e, l: lines.map((line) => section(line, s, e.top, k, ky)) }
    })
    info.forEach((e, i) => {
      const [p, q] = e.l
      const far = i === 0 ? -9e4 : i === n - 1 ? 9e4 : 0
      const x = e.u + ax[0] * far
      const z = -(e.v + ax[1] * far)
      const ys = [e.top + 0.2, p.top, p.bot, Math.min(q.top, p.bot), Math.min(q.bot, p.bot), e.top - 60000]
      ys.forEach((y, r) => {
        const j = i * 6 + r
        f.position.setXYZ(j, x, y, z)
        f.deep.setX(j, e.top - y)
        f.l1.setXYZ(j, p.top, p.bot, p.glow)
        f.l2.setXYZ(j, q.top, q.bot, q.glow)
      })
      lines.forEach((line, w) => {
        const c = e.l[w]
        const t = line.tube.geometry.attributes
        const g = line.edge.geometry.attributes
        const pts = c.pts
        for (let r = 0; r < ROWS; r++) {
          const [d, y, nd, ny, part, q] = pts[r]
          const j = i * ROWS + r
          t.position.setXYZ(j, e.u + pp[0] * d, y, -(e.v + pp[1] * d))
          t.normal.setXYZ(j, pp[0] * nd, ny, -pp[1] * nd)
          t.at.setXYZW(j, (e.s - line.st[0].s) / k, q, c.x, 0)
          t.is.setXYZ(j, c.hall, c.lit, part)
        }
        const rim = (c.on ? 1.5 : 0) * k * (1 + 0.35 * c.lit)
        ;(c.on ? [c.top + rim, c.top - 0.2 * k, c.bot + 0.2 * k, c.bot - rim] : [c.top, c.top, c.top, c.top]).forEach((y, r) => {
          g.position.setXYZ(i * 4 + r, e.u - pp[0] * 0.25 * k, y, -(e.v - pp[1] * 0.25 * k))
          g.is.setXY(i * 4 + r, c.hall, c.lit)
        })
      })
    })
    for (const [geo, rows, quads] of [[face.geometry, 6, 3], ...lines.flatMap((l) => [[l.tube.geometry, ROWS, ROWS - 4], [l.edge.geometry, 4, 2]])]) {
      geo.setDrawRange(0, (n - 1) * quads * 6)
      for (const a of Object.values(geo.attributes)) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * rows * a.itemSize)
        a.needsUpdate = true
      }
    }
    climb(k, ky)
  }

  // the tunnel at one place along the cut
  function section(line, s, ground, k, ky) {
    const y = line.y(s)
    const on = line.here > 0.01 && s >= line.ends[0] && s <= line.ends[1]
    let hall = 0
    let x = 0
    let near = 1e9
    for (const h of line.st) {
      const d = Math.abs(s - h.c)
      if (d < h.half + 3.2 * k) {
        hall = clamp(1 - (d - h.half) / (3 * k), 0, 1)
        x = (s - h.c) / k
      }
      near = Math.min(near, Math.max(0, d - h.half))
    }
    let lit = 0
    let warm = 0 // the same light on the rock, without an edge
    if (line.ride) {
      const head = line.a.c + (line.b.c - line.a.c) * line.lit
      const [p, q] = [Math.min(line.a.c, head), Math.max(line.a.c, head)]
      warm = line.lit > 0 ? soft(clamp(1 - Math.max(p - s, s - q, 0) / (30 * k), 0, 1)) : 0
      const t = (s - line.a.c) / (line.b.c - line.a.c || 1)
      lit = t >= 0 && t <= line.lit ? 1 : 0
      const h = line.on.find((h) => Math.abs(s - h.c) <= h.half + 3.2 * k)
      if (h && line.lit > 0) lit = Math.max(lit, clamp((line.lit - (h.c - line.a.c) / (line.b.c - line.a.c || 1)) * 30 + 1, 0, 1))
    }
    const r = on ? line.here : 0
    const R = 8.5
    const foot = 0.68 * R
    const high = (R + (17 - R) * hall) * r
    const back = (R * 1.02 + (25 - R * 1.02) * hall) * r
    const step = 3 * hall * r
    const track = (R * 1.0) * r
    const bot = Math.min(y - foot * ky * r, ground)
    const top = Math.min(y + high * ky, ground)
    const pts = [[0, bot, 0, 1, 0, 0], [track * k, bot, 0, 1, 0, 1], [track * k, bot, -1, 0, 1, 0], [track * k, bot + step * ky, -1, 0, 1, 1], [track * k, bot + step * ky, 0, 1, 2, 0], [back * k, bot + step * ky, 0, 1, 2, 1]]
    for (let i = 0; i < ARC; i++) {
      const a = (i / (ARC - 1)) * Math.PI * 0.5
      const [c, d] = [Math.cos(a), Math.sin(a)]
      const lo = bot + step * ky
      pts.push([back * k * c ** 0.7, lo + Math.max(0, top - lo) * d ** 0.85, -c, -d, 3, i / (ARC - 1)])
    }
    const tail = clamp(Math.min(s - line.ends[0], line.ends[1] - s) / (60 * k), 0, 1)
    const glow = on ? (0.10 + 0.34 * Math.exp(-((near / (34 * k)) ** 2)) + warm * 0.3) * line.here * soft(tail) : 0
    return { top: on ? top : y, bot: on ? bot : y, hall, lit, x, on, glow, pts }
  }

  function climb(k, ky) {
    const a = stairs.geometry.attributes
    const { ax, pp } = cut
    let n = 0
    for (const line of lines)
      for (const s of line.st) {
        const o = n++ * 4
        const up = s.twin !== undefined && s.twin !== false && lines[0].st.find((x) => x.id === s.twin)
        const show = !s.air && s.c > line.ends[0] && s.c < line.ends[1] && line.here > 0.5 && (!line.ride || line.on.includes(s) || up) && (!s.twin || up)
        const from = [s.c - s.half + 1.2 * k, s.y - 1.6 * ky]
        const to = up ? [up.c + up.half * 0.45, up.y - 6 * ky] : [s.s, s.top]
        const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
        const l = Math.hypot(dx / k, dy / ky) || 1
        const w = 1.7 + clamp(it.size - 0.9, 0, 1)
        const [nx, ny] = [(-dy / ky / l) * w * k, (dx / k / l) * w * ky]
        const lit = line.ride ? +(line.on.includes(s) && line.lit > 0 && (s === line.a || s === line.b || !!up)) : 0
        ;[[from, -1, 0], [from, 1, 0], [to, -1, l], [to, 1, l]].forEach(([p, v, d], i) => {
          const e = cut.at(p[0] + nx * v)
          const y = Math.min(p[1] + ny * v, up ? 1e9 : e.top)
          const c = 0.4 * k
          if (show) a.position.setXYZ(o + i, e.u - pp[0] * c, y, -(e.v - pp[1] * c))
          else a.position.setXYZ(o + i, 0, 0, 0)
          a.at.setXYZW(o + i, d, v, lit, 0)
        })
      }
    void ax
    a.position.needsUpdate = a.at.needsUpdate = true
  }

  // Trains leave every platform at the same moment, like the hands of a clock.
  function run(k, ky, now, dt, still) {
    const { at, way } = cars.geometry.attributes
    let n = 0
    for (const line of lines) {
      const heads = line.tube.material.uniforms.uHead.value
      heads.forEach((h) => h.set(0, 1, 0))
      if (line.dir !== line.going) {
        line.seen = still ? 0 : Math.max(0, line.seen - dt * 5)
        if (!line.seen) line.going = line.dir
      } else line.seen = still ? 1 : Math.min(1, line.seen + dt * 3)
      if (line.here < 0.9 || line.seen < 0.05) continue
      const on = line.on
      const st = line.going > 0 ? on : [...on].reverse()
      const many = st.length + 1
      const beat = still ? 0 : now / HOP
      for (let j = 0, h = 0; j < Math.ceil(many / 2) && h < TRAINS; j++) {
        const p = ((((beat + j * 2) % (2 * Math.ceil(many / 2))) + 2 * many) % (2 * Math.ceil(many / 2))) - 1
        const i = Math.floor(p)
        const t = soft(clamp((p - i - 0.2) / 0.8, 0, 1)) // a moment at the platform first
        const off = 190 * k * line.going
        const [a, b] = [st[i]?.c ?? st[0].c - off, st[i + 1]?.c ?? st.at(-1).c + off]
        if (i >= st.length) continue
        const size = Math.min(st[clamp(i, 0, st.length - 1)].half, st[clamp(i + 1, 0, st.length - 1)].half)
        const car = clamp((size * 2) / k / (CARS + 0.5), 3.2, 19)
        const x = a + (b - a) * t
        heads[h++].set((x + ((CARS * car) / 2) * k * line.going - line.st[0].s) / k, line.going, (1 - clamp(Math.abs(t - 0.5) * 2, 0, 1) ** 3) * 1)
        for (let c = 0; c < CARS; c++) {
          const s = x + (c - (CARS - 1) / 2) * car * k
          const [e, f, g] = [cut.at(s), cut.at(s - car * 0.4 * k), cut.at(s + car * 0.4 * k)]
          const y = line.y(s) - 0.62 * 8.5 * ky
          if (s < line.ends[0] - 60 * k || s > line.ends[1] + 60 * k) continue
          const front = line.going > 0 ? c === CARS - 1 : c === 0
          at.setXYZW(n, e.u + cut.pp[0] * 4.6 * k, y, -(e.v + cut.pp[1] * 4.6 * k), (car - 0.7) * line.seen)
          way.setXYZW(n++, g.u - f.u, line.y(s + car * 0.4 * k) - line.y(s - car * 0.4 * k), -(g.v - f.v), +front)
        }
      }
    }
    cars.geometry.instanceCount = n
    at.needsUpdate = way.needsUpdate = true
  }
  return it
}
