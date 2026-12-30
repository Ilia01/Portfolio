// The city in your hands: turn it, lift it off the metro, pull a trip across it.
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import gsap from 'gsap'
import { openCity } from './city.js'
import { openWorld } from './world.js'
import { openMetro } from './metro.js'
import { openTraffic } from './traffic.js'
import { openBlock, outline, rimMap, SPLIT, FLOOR } from './block.js'
import { openDetails } from './details.js'
import { trail, measure, along } from './ways.js'
import { openFinder } from './find.js'
import { WORDS, tidy, latin } from './words.js'

const $ = (id) => document.getElementById(id)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const INK = '#131f5c'
const YELLOW = '#ffc21a'
const phone = () => innerWidth <= 760 && innerHeight > innerWidth
const tight = () => !phone() && (innerHeight < 680 || innerWidth < 1100) // the words need a side of their own
const calm = matchMedia('(prefers-reduced-motion: reduce)')
CameraControls.install({ THREE })

const canvas = $('city')
let lang = /[?&]en\b/.test(location.search) ? 'en' : 'ka'
let T = WORDS[lang]
if (!document.createElement('canvas').getContext('webgl2')) {
  $('tell').textContent = T.sorry
  throw new Error('no WebGL')
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
renderer.setClearColor(0, 0)
renderer.outputColorSpace = THREE.LinearSRGBColorSpace
const city = await openCity()
await Promise.all([document.fonts.load('800 condensed 80px "Noto Georgian"', 'სად'), document.fonts.load('800 condensed 80px "Noto Georgian"', '47')])

// ---------- the block ----------
const shape = outline(city.st.map((s) => s.w), 1500)
const G = 96
const empty = () => {
  const t = new THREE.DataTexture(new Uint16Array(G * G * 2), G, G, THREE.RGFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
const rim = rimMap(shape.r)
const model = {
  uRim: { value: rim }, uWarp: { value: empty() }, uMid: { value: new THREE.Vector4(...shape.mid, 0, 0) }, uRings: { value: 0 },
}
const world = await openWorld(renderer, { phone: phone(), rest: () => new Promise((r) => setTimeout(r)), model })
const under = { uWarp: { value: empty() }, uMid: { value: new THREE.Vector4(...shape.mid, 0, 0) }, uGap: { value: 0 } }
const lower = (v, f, o = {}) => world.mat(v, f, { ...o, extra: { ...under, ...o.extra } })
// the sides never bend, only what lies on them
const lidAt = { uMid: { value: new THREE.Vector4(...shape.mid, 0, 0) } }
const baseAt = { uMid: { value: new THREE.Vector4(...shape.mid, 0, 0) } }
const rigid = Object.fromEntries([['lid', lidAt], ['base', baseAt]].map(([k, u]) => [k, (v, f, o = {}) => world.mat(v, f, { ...o, extra: { ...u, ...o.extra } })]))
const block = openBlock(world, shape, { lower, rigid, height: world.height })
const metro = openMetro(world, city, lower)
const details = await openDetails(world, city)
const traffic = openTraffic(world, city, phone() ? 5000 : 15000)
const areas = details.areas.map(([ka, en, u, v]) => ({ ka, en, w: [u, v], n: city.near(u, v) }))
const inside = (q, more = 0) => {
  const a = Math.atan2(q[1] - shape.mid[1], q[0] - shape.mid[0])
  return Math.hypot(q[0] - shape.mid[0], q[1] - shape.mid[1]) < shape.r[Math.round(((a + Math.PI) / (2 * Math.PI)) * shape.r.length) % shape.r.length] + more
}

// ---------- the view ----------
const cam = new THREE.PerspectiveCamera(24, 1, 200, 160000)
const hand = new CameraControls(cam, canvas)
hand.mouseButtons.left = CameraControls.ACTION.ROTATE
hand.mouseButtons.right = CameraControls.ACTION.TRUCK
hand.touches.one = CameraControls.ACTION.TOUCH_ROTATE
hand.touches.two = CameraControls.ACTION.TOUCH_DOLLY_TRUCK
Object.assign(hand, { minPolarAngle: 0.45, maxPolarAngle: 1.36, minDistance: 160, maxDistance: 90000, dollyToCursor: true, smoothTime: 0.28, draggingSmoothTime: 0.1 })
const up = { t: 0 } // how far the lid is up, 0 to 1
const UP = () => (phone() ? 7600 : 5900)
const time = { t: 0, jam: 0 } // how far the city has gone over to minutes; clear roads or jams
let az = Math.PI - 0.5
const levels = [[SPLIT, 1], [700, 1], [FLOOR - 1000, 0]]
const eye = new THREE.PerspectiveCamera()
// The camera steps back until the whole block, and the dial under it, stands in the window.
function fit(goal = goal_, sec = 0.9) {
  goal_ = goal
  const pol = goal ? (phone() ? 1.02 : 1.1) : phone() ? 0.86 : 0.98
  const g = goal * UP()
  const room = phone() ? { l: -90, r: innerWidth + 90, t: 190, b: innerHeight - 142 } : { l: innerWidth * (tight() ? 0.34 : 0.13), r: innerWidth * (tight() ? 0.86 : 0.97), t: goal || tight() ? 54 : 74, b: innerHeight - 14 }
  let dist = 40000
  let y = (FLOOR + g) / 2
  let x = 0
  eye.copy(cam)
  const D = [Math.sin(az) * Math.sin(pol), Math.cos(pol), Math.cos(az) * Math.sin(pol)]
  for (let k = 0; k < 7; k++) {
    const t = [shape.mid[0] + Math.cos(az) * x, y, -shape.mid[1] - Math.sin(az) * x]
    eye.position.set(t[0] + D[0] * dist, t[1] + D[1] * dist, t[2] + D[2] * dist)
    eye.lookAt(...t)
    eye.updateMatrixWorld()
    const b = [1e9, 1e9, -1e9, -1e9]
    for (const [h, lid] of levels)
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * 2 * Math.PI - Math.PI
        const q = shape.r[i * 12] + (lid ? 0 : 520)
        V.set(shape.mid[0] + Math.cos(a) * q, h + (lid ? g : 0), -shape.mid[1] - Math.sin(a) * q).project(eye)
        const [px, py] = [((V.x + 1) / 2) * innerWidth, ((1 - V.y) / 2) * innerHeight]
        b[0] = Math.min(b[0], px)
        b[1] = Math.min(b[1], py)
        b[2] = Math.max(b[2], px)
        b[3] = Math.max(b[3], py)
      }
    const m = (dist * 2 * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight
    y -= (((room.t + room.b) / 2 - (b[1] + b[3]) / 2) * m) / Math.sin(pol) * -1
    x -= ((room.l + room.r) / 2 - (b[0] + b[2]) / 2) * m
    dist *= Math.max((b[2] - b[0]) / (room.r - room.l), (b[3] - b[1]) / (room.b - room.t))
  }
  const t = [shape.mid[0] + Math.cos(az) * x, y, -shape.mid[1] - Math.sin(az) * x]
  hand.smoothTime = calm.matches ? 0.01 : Math.max(0.01, sec / 2.6)
  hand.setLookAt(t[0] + D[0] * dist, t[1] + D[1] * dist, t[2] + D[2] * dist, ...t, true)
}
let goal_ = 0
let ease_ = 1 // how much sharpness a slow device gives up to keep moving
const V = new THREE.Vector3()
function size() {
  cam.aspect = innerWidth / innerHeight
  cam.fov = phone() ? 34 : 24
  cam.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * ease_)
  renderer.setSize(innerWidth, innerHeight, false)
  const d = Math.min(devicePixelRatio || 1, 2)
  Object.assign($('over'), { width: innerWidth * d, height: innerHeight * d })
}
size()

addEventListener('resize', () => (size(), fit()))

const warpAt = (tex, q, k) => {
  if (!k) return q
  const { data } = tex.image
  const { u0, v0, g, nu, nv } = world.head
  const a = clamp(((q[0] - u0) / ((nu - 1) * g)) * G - 0.5, 0, G - 1.001)
  const b = clamp(((q[1] - v0) / ((nv - 1) * g)) * G - 0.5, 0, G - 1.001)
  const [i, j] = [a | 0, b | 0]
  const at = (x, y, c) => THREE.DataUtils.fromHalfFloat(data[((j + y) * G + i + x) * 2 + c])
  return [0, 1].map((c) => q[c] + k * ((at(0, 0, c) * (1 - a + i) + at(1, 0, c) * (a - i)) * (1 - b + j) + (at(0, 1, c) * (1 - a + i) + at(1, 1, c) * (a - i)) * (b - j)))
}
const onScreen = (u, y, v) => {
  V.set(u, y, -v).project(cam)
  return [((V.x + 1) / 2) * innerWidth, ((1 - V.y) / 2) * innerHeight, V.z < 1]
}
const above = (q, lift = 0) => {
  const w = warpAt(model.uWarp.value, q, model.uMid.value.w)
  const p = onScreen(w[0], world.deck(...q) + model.uMid.value.z + lift, w[1])
  p[2] &&= inside(w)
  return p
}
const below = (q, y = SPLIT + 70) => {
  const w = warpAt(under.uWarp.value, q, under.uMid.value.w)
  const p = onScreen(w[0], y, w[1])
  p[2] &&= inside(w)
  return p
}
// what a finger is on: the city, the side of the lid, or the lower half
const ray = new THREE.Raycaster()
function touch(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), cam)
  const { origin: o, direction: d } = ray.ray
  const lift = model.uMid.value.z
  const top = 1300 + lift
  const from = Math.max(0, (top - o.y) / d.y)
  const to = (FLOOR - 1000 - o.y) / d.y
  const n = 700
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n
    const p = [o.x + d.x * t, -(o.z + d.z * t)]
    const h = o.y + d.y * t
    if (h < FLOOR - 100 ? !inside(p, 520) : !inside(p)) continue
    if (h > SPLIT + lift && h < 1300 + lift) {
      const q = unbend(p, polar)
      const g = world.height(...q) + lift
      if (h < g) return { part: h > g - 260 ? 'city' : 'lid', q }
    }
    if (h < SPLIT && h > FLOOR) return { part: 'base', q: p }
    if (h < FLOOR - 110) return { part: 'dial', q: p }
  }
  return null
}

// ---------- the hour ----------
// How full the streets are, from 0 to 1. Made up until there are real bus positions to learn it from.
const jamAt = (h) => {
  const hill = (at, wide_, tall) => tall * Math.exp(-(((h - at) / wide_) ** 2))
  return clamp(hill(9.2, 1.3, 0.82) + hill(13.8, 2.6, 0.4) + hill(18.4, 1.8, 0.98) + 0.05, 0, 1)
}
const now = () => {
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Tbilisi', hour: '2-digit', minute: '2-digit' }).split(':').map(Number)
  return h < 6 ? 9 : h + m / 60
}
const day = { h: /[?&]step\b/.test(location.search) ? 15 : now(), arrive: false }
const clockText = (h) => {
  const m = Math.round(h * 60)
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
const HOUR = 2300 // metres of the dial for an hour
block.dial.paint((pen, W, H) => {
  const k = W / (19 * HOUR) // pixels a metre
  pen.textAlign = 'center'
  for (let q = 0; q <= 18 * 6; q++) {
    const h = 6 + q / 6
    const x = W / 2 + (h - 15) * HOUR * k
    const j = jamAt(h)
    pen.fillStyle = j > 0.62 ? '#ffc21a' : 'rgba(214,223,255,.7)'
    pen.fillRect(x - 4, H - 153, 8, 4 + j * 24)
    if (q % 6) continue
    pen.fillStyle = '#f6f7ff'
    pen.font = '750 condensed 104px "Noto Georgian", sans-serif'
    pen.fillText(`${h}`, x, H - 44)
  }
}, 19 * HOUR / 12, FLOOR - 1000 - 200)
// it gets dark towards evening, and light again in the morning
const dusk = (h) => {
  const s = (a, b) => ((x) => x * x * (3 - 2 * x))(clamp((h - a) / (b - a), 0, 1))
  return Math.max(s(16.9, 19.2), 1 - s(7, 8.6))
}
const sky = { t: -1 }
function dim(k, dt) {
  sky.t = sky.t < 0 || dt === null ? k : sky.t + (k - sky.t) * (1 - Math.exp(-dt * 5))
  world.u.uNight.value = sky.t
  world.u.uDay.value = 1 - 0.95 * sky.t
  document.body.style.setProperty('--dusk', sky.t.toFixed(3))
}
function setHour(h) {
  day.h = clamp(Math.round(h * 60) / 60, 6, 24)
  block.dial.slide = (15 - day.h) * HOUR
  if (trip) again()
  else words()
  if (time.t > 0) later(refield)
}
let timer = 0
const later = (fn) => (clearTimeout(timer), (timer = setTimeout(fn, 60)))

// ---------- closed streets ----------
const closed = [] // each with the stretches it takes away and a place for its sign
const shut = () => new Set(closed.flatMap((c) => [...c.edges]))
function closeAt(w, text, reach_ = 260, real = false) {
  const n = city.near(...w, true)
  const at = city.at(n)
  const was = closed.findIndex((c) => Math.hypot(c.w[0] - at[0], c.w[1] - at[1]) < 260)
  if (was >= 0) {
    for (const m of closed[was].lines) world.scene.remove(m)
    closed.splice(was, 1)
  } else {
    const edges = city.around(n, reach_)
    const lines_ = [...edges].map((i) => {
      const g = trail(world, city.ends(i), { color: '#d42a22', wide: 7 })
      g.userData.own.uFast.value = g.userData.own.uUpto.value = 1e6
      world.scene.add(g)
      return g
    })
    closed.push({ w: at, edges, lines: lines_, name: text ?? city.nameAt(n) ?? '', real })
  }
}
// what the city itself has closed, and until when
for (const [en, r, until] of [['Freedom Square', 170, '2027-01-01T12:00+04:00']]) if (Date.now() < Date.parse(until)) closeAt(city.places.find((p) => p.en === en).w, null, r, true)

// ---------- the trip ----------
const place = (en) => city.st.map((s) => ({ ...s, ka: s.ka.replace(/ \d$/, '') })).find((s) => s.en === en)
const say = (p) => (lang === 'en' ? (p.en?.replace(/ \d$/, '') ?? latin(tidy(p.ka))) : tidy(p.ka))
let start = place('Isani')
let trip = null
let lines = []
let ghost = [] // the way it was before you closed something
const onFoot = (w) => Math.round(w.legs.filter((l) => l.how === 'foot').reduce((s, l) => s + l.t1 - l.t0, 0))
function plan(end, begin = start, at = day.arrive ? day.h - 0.7 : day.h) {
  const j = jamAt(at)
  const gone = shut()
  const go = (o) => city.way(begin.n, end.n, { shut: gone, jam: j, ...o })
  let bus = go({ metro: false })
  if (bus && !bus.bus) bus = null
  const fits = (w) => w?.metro && onFoot(w) <= Math.min(25, w.high * 0.45)
  const sure = [go({ careful: true }), go({ bus: false })].find(fits) ?? null
  let feet = go({ bus: false, metro: false })
  if (!feet || feet.high > 20 || (sure && sure.high <= feet.high)) feet = null
  return { start: begin, end, bus, sure: feet ?? sure, feet: !!feet }
}
const rides = (t) => {
  const ids = t?.sure?.legs.filter((l) => l.how === 'metro').flatMap((l) => l.ids) ?? []
  return [1, 2].map((l) => ids.filter((i) => city.st[i].l === l)).filter((x) => x.length > 1)
}
const clock = { t: 0, max: 1 }
function draw() {
  for (const l of lines) {
    world.scene.remove(l)
    l.children[0].geometry.dispose()
    l.children.forEach((m) => m.material.dispose())
  }
  lines = []
  if (!trip) return
  for (const [w, bus] of [[trip.bus, true], [trip.sure, false]])
    for (const l of w?.legs ?? []) {
      if (l.pts.length < 2 || l.how === 'metro') continue
      const g = trail(world, l.pts, l.how === 'bus' ? { color: YELLOW, wide: 9, edge: 0.3 } : { color: INK, wide: 6, dots: 1.9 })
      g.userData.leg = { l, w, bus }
      world.scene.add(g)
      lines.push(g)
    }
}
function wipe() {
  for (const l of ghost) {
    world.scene.remove(l)
    l.children[0].geometry.dispose()
    l.children.forEach((m) => m.material.dispose())
  }
  ghost = []
}
function haunt(w) {
  for (const l of w.legs) {
    if (l.how !== 'bus' || l.pts.length < 2) continue
    const g = trail(world, l.pts, { color: '#ffffff', wide: 6, dots: 1.9 })
    g.userData.own.uFast.value = 1e9
    g.userData.own.uUpto.value = 1e9
    world.scene.add(g)
    ghost.push(g)
  }
}
function set(t) {
  wipe()
  trip = t
  clock.max = Math.max(t?.bus?.high ?? 0, t?.sure?.high ?? 0, 1)
  draw()
  words()
}
// the same trip under new conditions: the numbers go straight over
function again() {
  gsap.killTweensOf(clock)
  set(plan(trip.end))
  clock.t = clock.max
  words()
}
function go(end, begin = start) {
  start = begin
  // turned so the trip runs across the window
  const [u, v] = [end.w[0] - start.w[0], end.w[1] - start.w[1]]
  let a = Math.atan2(-v, u)
  a = -a
  while (a - az > Math.PI / 2) a -= Math.PI
  while (a - az < -Math.PI / 2) a += Math.PI
  az += (a - az) * 0.75
  fields_()
  set(plan(end))
  gsap.killTweensOf(clock)
  clock.t = 0
  gsap.to(clock, { t: clock.max, duration: calm.matches ? 0 : 2.6, delay: 0.25, ease: 'power1.inOut' })
  raise(1)
}
function raise(to) {
  gsap.to(up, { t: to, duration: calm.matches ? 0 : 1.05, ease: 'power3.inOut', overwrite: true })
  fit(to, 1.05)
}
function leave() {
  set(null)
  fields_()
  raise(+!!time.on)
}

// ---------- the city by minutes ----------
const [RA, RR] = [160, 72]
function gridOf(mins) {
  const { u0, v0, g, nu, nv } = world.head
  const [w, h] = [(nu - 1) * g, (nv - 1) * g]
  const t = new Float32Array(G * G)
  const many = new Float32Array(G * G)
  for (let i = 0; i < city.n; i++) {
    if (!Number.isFinite(mins[i])) continue
    const q = city.at(i)
    const k = Math.floor(((q[1] - v0) / h) * G) * G + Math.floor(((q[0] - u0) / w) * G)
    t[k] += mins[i]
    many[k]++
  }
  for (let k = 0; k < G * G; k++) t[k] = many[k] ? t[k] / many[k] : Infinity
  // where there are no streets you walk in from the nearest one
  const step = w / G / 80
  for (const way of [1, -1, 1, -1])
    for (let a = 0; a < G * G; a++) {
      const k = way > 0 ? a : G * G - 1 - a
      if (many[k]) continue
      const [i, j] = [k % G, (k / G) | 0]
      if (i) t[k] = Math.min(t[k], t[k - 1] + step)
      if (j) t[k] = Math.min(t[k], t[k - G] + step)
      if (i < G - 1) t[k] = Math.min(t[k], t[k + 1] + step)
      if (j < G - 1) t[k] = Math.min(t[k], t[k + G] + step)
    }
  return { t, many }
}
const far = 15000
const reachOf = (a) => {
  const n = shape.r.length
  return shape.r[((Math.round((a / (2 * Math.PI) + 0.5) * n) % n) + n) % n]
}
// from a point on the block back to the real place that has come to lie there
function unbend(q, p) {
  if (!p || time.t < 0.5) return q
  const d = [q[0] - shape.mid[0], q[1] - shape.mid[1]]
  const a = Math.atan2(d[1], d[0])
  const t = (Math.hypot(...d) / reachOf(a)) * 60
  const j = Math.round(((a / (2 * Math.PI)) * RA + RA) % RA) % RA
  let i = 1
  while (i < RR - 1 && p[j * RR + i] < t) i++
  const [x, y] = [p[j * RR + i - 1], p[j * RR + i]]
  const r_ = (i - 1 + clamp((t - x) / (y - x || 1), 0, 1)) * (far / RR)
  return [start.w[0] + Math.cos(a) * r_, start.w[1] + Math.sin(a) * r_]
}
let brimmed = -1
let stale = false
function edge() {
  brimmed = time.t
  stale = false
  const n = shape.r.length
  block.brim((i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI
    const q = [shape.mid[0] + Math.cos(a) * shape.r[i], shape.mid[1] + Math.sin(a) * shape.r[i]]
    const flat = world.height(...q)
    return time.t < 0.01 || !polar ? flat : flat + (world.height(...unbend(q, polar)) - flat) * time.t
  })
}
let polar = null // minutes in every direction, by bus
const mins = { bus: null, metro: null, free: null, key: '' } // to every crossing in the city
function pullOf(mins) {
  const { t, many } = gridOf(mins)
  const { u0, v0, g, nu, nv } = world.head
  const [w, h] = [(nu - 1) * g, (nv - 1) * g]
  const sample = (u, v) => {
    const a = clamp(((u - u0) / w) * G - 0.5, 0, G - 1.001)
    const b = clamp(((v - v0) / h) * G - 0.5, 0, G - 1.001)
    const [i, j] = [a | 0, b | 0]
    const k = j * G + i
    return (t[k] * (1 - a + i) + t[k + 1] * (a - i)) * (1 - b + j) + (t[k + G] * (1 - a + i) + t[k + G + 1] * (a - i)) * (b - j)
  }
  const seen = (u, v) => {
    const [i, j] = [Math.floor(((u - u0) / w) * G), Math.floor(((v - v0) / h) * G)]
    return i >= 0 && j >= 0 && i < G && j < G ? many[j * G + i] : 0
  }
  // Minutes along every direction from here. The ground must not fold over itself, so they may only grow:
  // where a place further on is reached sooner, the stretch between is averaged, streets counting for more than hills.
  const least = far / RR / 800
  const p = new Float32Array(RA * RR)
  for (let a = 0; a < RA; a++) {
    const [c, s] = [Math.cos((a / RA) * 2 * Math.PI), Math.sin((a / RA) * 2 * Math.PI)]
    const runs = []
    let last = 0
    for (let i = 1; i < RR; i++) {
      const [u, v] = [start.w[0] + (c * i * far) / RR, start.w[1] + (s * i * far) / RR]
      const k = seen(u, v)
      if (k) last = i
      let run = { t: sample(u, v) - i * least, k: 0.02 + Math.min(k, 6), n: 1 }
      while (runs.length && runs.at(-1).t > run.t) {
        const b = runs.pop()
        run = { t: (b.t * b.k + run.t * run.k) / (b.k + run.k), k: b.k + run.k, n: b.n + run.n }
      }
      runs.push(run)
    }
    let i = 1
    for (const r_ of runs) for (let n = 0; n < r_.n; n++, i++) p[a * RR + i] = Math.max(0, r_.t) + i * least
    // the map ends somewhere; past the last street the ground is drawn out until an hour is full
    const wall = Math.min(c > 0 ? (u0 + w - start.w[0]) / c : (u0 - start.w[0]) / c, s > 0 ? (v0 + h - start.w[1]) / s : (v0 - start.w[1]) / s) / (far / RR) - 2
    const short = 64 - p[a * RR + Math.min(RR - 1, Math.max(0, wall | 0))]
    if (short > 0) for (let i = 0; i < RR; i++) p[a * RR + i] += short * clamp((i - last) / Math.max(1, wall - last), 0, 1.5)
  }
  for (let n = 0; n < 5; n++) {
    const o = p.slice()
    for (let a = 0; a < RA; a++) for (let i = 1; i < RR - 1; i++) p[a * RR + i] = (o[((a + 1) % RA) * RR + i] + o[((a + RA - 1) % RA) * RR + i] + 2 * o[a * RR + i] + (i > 3 ? o[a * RR + i - 1] + o[a * RR + i + 1] : 2 * o[a * RR + i])) / 6
  }
  return p
}
const lay = (p) => {
  const { u0, v0, g, nu, nv } = world.head
  const [w, h] = [(nu - 1) * g, (nv - 1) * g]
  const out = new Float32Array(G * G * 2)
  for (let k = 0; k < G * G; k++) {
    const q = [u0 + (((k % G) + 0.5) / G) * w - start.w[0], v0 + ((((k / G) | 0) + 0.5) / G) * h - start.w[1]]
    const r_ = Math.hypot(...q) || 1
    const x = Math.min(RR - 1.001, (r_ / far) * RR)
    const i = x | 0
    const a = ((Math.atan2(q[1], q[0]) / (2 * Math.PI)) * RA + RA) % RA
    const j = a | 0
    const at = (b, c) => p[(b % RA) * RR + c]
    const t = (at(j, i) * (1 - x + i) + at(j, i + 1) * (x - i)) * (1 - a + j) + (at(j + 1, i) * (1 - x + i) + at(j + 1, i + 1) * (x - i)) * (a - j)
    // you go to the middle, everything else as far out as it takes to get there
    const to = (t / 60) * reachOf(Math.atan2(q[1], q[0]))
    out[2 * k] = shape.mid[0] + (q[0] / r_) * to - start.w[0] - q[0]
    out[2 * k + 1] = shape.mid[1] + (q[1] / r_) * to - start.w[1] - q[1]
  }
  return out
}
// Below only the stations count: each lies exactly as far out as it takes to get there, the floor follows the nearest ones.
function layStations(mins) {
  const { u0, v0, g, nu, nv } = world.head
  const [w, h] = [(nu - 1) * g, (nv - 1) * g]
  const pins = [[...start.w, shape.mid[0] - start.w[0], shape.mid[1] - start.w[1]]]
  for (const s of city.st) {
    const d = [s.w[0] - start.w[0], s.w[1] - start.w[1]]
    const l = Math.hypot(...d)
    if (l < 60 || !Number.isFinite(mins[s.n])) continue
    const to = (Math.min(58, mins[s.n]) / 60) * reachOf(Math.atan2(d[1], d[0]))
    pins.push([...s.w, shape.mid[0] + (d[0] / l) * to - s.w[0], shape.mid[1] + (d[1] / l) * to - s.w[1]])
  }
  const out = new Float32Array(G * G * 2)
  for (let k = 0; k < G * G; k++) {
    const [u, v] = [u0 + (((k % G) + 0.5) / G) * w, v0 + ((((k / G) | 0) + 0.5) / G) * h]
    let [a, b, all] = [0, 0, 0]
    for (const p of pins) {
      const near = 1 / ((u - p[0]) ** 2 + (v - p[1]) ** 2 + 900) ** 1.25
      a += p[2] * near
      b += p[3] * near
      all += near
    }
    out[2 * k] = a / all
    out[2 * k + 1] = b / all
  }
  return out
}
const busField = (h) => {
  const j = jamAt(h)
  const how = (k) => ({ bus: true, wait: 8 + 6 * k, slower: 1.02 + 0.88 * k, shut: shut() })
  mins.bus = city.minutes(start.n, how(j))
  // the same with empty streets, to know what the traffic takes
  const key = `${start.n} ${closed.map((c) => c.w).join()}`
  if (key !== mins.key) [mins.free, mins.key] = [city.minutes(start.n, how(0)), key]
  polar = pullOf(mins.bus)
  return lay(polar)
}
const load = (tex, f) => {
  const d = tex.image.data
  f.forEach((x, i) => (d[i] = THREE.DataUtils.toHalfFloat(x)))
  tex.needsUpdate = true
  stale = true
}
let field = null // where the ground is pulled now
const swing = { t: 1 }
function refield() {
  const next = busField(day.h)
  const was = field ?? next
  words()
  gsap.killTweensOf(swing)
  swing.t = 0
  gsap.to(swing, { t: 1, duration: calm.matches ? 0 : 0.7, ease: 'power2.out', onUpdate: () => load(model.uWarp.value, (field = next.map((x, i) => was[i] + (x - was[i]) * swing.t))) })
}
function fields_() {
  if (time.t === 0 && !time.on) return
  mins.metro = city.minutes(start.n, { metro: true })
  load(under.uWarp.value, layStations(mins.metro))
  field = busField(day.h)
  load(model.uWarp.value, field)
}
function reshape(on) {
  $('km').ariaPressed = String(!on)
  $('mins').ariaPressed = String(on)
  time.on = on
  if (on) fields_()
  if (on || !trip) raise(+(on || !!trip))
  gsap.to(time, { t: on ? 1 : 0, duration: calm.matches ? 0 : 1.5, ease: 'power3.inOut', overwrite: true })
  words()
}

// ---------- words on the sides ----------
// the part of the city the traffic takes furthest away from you
function lost() {
  const by = areas.slice(0, 18).filter((a) => inside(a.w)).map((a) => [a, mins.bus ? Math.round(mins.bus[a.n] - mins.free[a.n]) : 0]).filter((x) => Number.isFinite(x[1])).sort((a, b) => b[1] - a[1])[0]
  return by?.[1] >= 8 ? T.worst(say(by[0]), by[1]) : T.tellTime
}
let list = [] // what the search has found
let picked = 0
let box = null // the field being typed in
function words() {
  const small = (t) => ({ t, size: 0.5, w: 600 })
  const side = (way, how, none, bar) => {
    if (!way) return [{ t: none, size: 0.6 }]
    if (day.arrive) return T.leaveAt(clockText(day.h - way.high / 60), how).map((t, i) => (i === 1 ? { t } : small(t)))
    const t = Math.round(clock.t)
    const [lo, hi] = [Math.min(way.low, t), Math.min(way.high, t)]
    const span = way.high - way.low
    if (bar) return [{ t: `${lo}` }, ...(hi > lo ? [{ bar: clamp(span / 34, 0.4, 2.2) * ((hi - lo) / Math.max(1, span)) }, { t: `${hi}` }] : []), small(T.takes(how))]
    return [{ t: span > 1 && t >= way.high ? `${lo}–${hi}` : `${hi}` }, small(T.takes(how))]
  }
  if (trip) {
    block.lid.write(side(trip.bus, T.byBus, T.busNone, true), 1000, SPLIT + 70)
    block.base.write(side(trip.sure, trip.feet ? T.byFoot : T.byMetro, T.metroNone), 780, FLOOR + 50)
  } else {
    const q = box?.id === 'to' ? $('to').value : ''
    const hit = q && list[0] ? say(list[0]) : ''
    block.lid.write(q ? [{ t: q }, { t: hit.toLowerCase().startsWith(q.toLowerCase()) ? hit.slice(q.length) : '', faint: 0.4 }] : [{ t: time.on ? T.byBus : T.ask }], 1000, SPLIT + 70)
    block.base.write([{ t: time.on ? T.byMetro : T.under, size: time.on ? 1 : 0.7, w: time.on ? 800 : 650 }], 780, FLOOR + 50)
  }
  $('away').hidden = !trip
  $('when').textContent = (day.arrive ? T.arriving : T.leaving)(clockText(day.h))
  if (box?.id !== 'from') $('from').value = say(start)
  if (box?.id !== 'to') $('to').value = trip ? say(trip.end) : ''
  const [b, m_] = [trip?.bus, trip?.sure]
  if (trip && !gsap.isTweening(clock)) $('say').textContent = `${say(start)} – ${say(trip.end)}. ${b ? `${b.low}–${b.high}${T.takes(T.byBus)}` : T.busNone}. ${m_ ? `${m_.high}${T.takes(trip.feet ? T.byFoot : T.byMetro)}` : T.metroNone}.`
  $('tell').textContent = document.body.classList.contains('shutting') ? T.tellShut
    : time.on ? lost()
    : trip && day.arrive ? T.tellArrive
    : b && m_ && !trip.feet ? T.versus(b.low, b.high, m_.high)
    : trip ? ''
    : T.tellFirst
}
function speak(to) {
  lang = to
  T = WORDS[lang]
  document.documentElement.lang = lang
  document.title = `${T.title} ${T.city}`
  for (const [id, t] of [['l-from', T.begin], ['l-to', T.to], ['shutter', T.shutter], ['km', T.dist], ['mins', T.mins], ['lang', T.other], ['about', T.sketch], ['whole', T.whole], ['me', T.me]]) $(id).textContent = t
  $('to').placeholder = T.hint
  $('away').ariaLabel = T.again
  $('note').firstElementChild.textContent = T.note
  $('when').title = T.hour
  canvas.ariaLabel = T.canvas
  $('lang').lang = lang === 'en' ? 'ka' : 'en'
  show()
  words()
}
$('lang').onclick = () => {
  speak(lang === 'en' ? 'ka' : 'en')
  history.replaceState(null, '', lang === 'en' ? '?en' : location.pathname)
}
$('about').onclick = () => {
  $('note').hidden = !$('note').hidden
  $('about').ariaExpanded = String(!$('note').hidden)
}

// ---------- hands ----------
let on = null
const home = () => above(start.w)
const near = (p, x, y, r) => p[2] && Math.hypot(p[0] - x, p[1] - y) < r
const metre = () => (hand.distance * 2 * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight
addEventListener('pointerdown', (e) => {
  const own = e.target === $('when')
  if ((e.target !== canvas && !own) || e.button) return
  const [x, y] = [e.clientX, e.clientY]
  if (own) {
    on = { x, y, id: e.pointerId, h: day.h, what: 'dial' }
    e.target.setPointerCapture(e.pointerId)
    return
  }
  const r = e.pointerType === 'mouse' ? 24 : 36
  const pin = near(home(), x, y, r) || near([home()[0], home()[1] - 40, true], x, y, r)
  const t = touch(x, y)
  on = { x, y, id: e.pointerId, h: day.h, what: pin ? 'pull' : t?.part === 'dial' ? 'dial' : t?.part === 'lid' || t?.part === 'base' ? 'side' : 'turn', up: up.t, last: y }
  if (on.what === 'turn') return
  hand.enabled = false
  canvas.setPointerCapture?.(e.pointerId)
  e.stopPropagation()
}, true)
addEventListener('pointermove', (e) => {
  if (!on || e.pointerId !== on.id) return
  const [dx, dy] = [e.clientX - on.x, e.clientY - on.y]
  if (!on.moved && Math.hypot(dx, dy) < 6) return
  if (!on.moved && on.what === 'side' && Math.abs(dx) > Math.abs(dy)) on.what = 'spin'
  on.moved = true
  if (on.what === 'dial') setHour(on.h - (dx * metre()) / HOUR)
  if (on.what === 'pull') on.to = [e.clientX, e.clientY]
  if (on.what === 'spin') hand.rotate(-(e.clientX - (on.px ?? on.x)) * 0.006, 0, true)
  if (on.what === 'side') {
    gsap.killTweensOf(up)
    up.t = clamp(on.up - dy / (innerHeight * 0.42), -0.02, 1.06)
    on.way = e.clientY - on.last
    on.last = e.clientY
  }
  on.px = e.clientX
}, true)
addEventListener('pointerup', (e) => {
  if (!on || e.pointerId !== on.id) return
  const o = on
  on = null
  dragged = !!o.moved && o.what === 'dial'
  hand.enabled = true
  if (o.what === 'side') raise(o.moved ? +(Math.abs(o.way ?? 0) > 2 ? o.way < 0 : up.t > 0.5) : +(up.t < 0.5))
  if (o.what === 'pull' && trip && o.moved) {
    gsap.killTweensOf(clock)
    raise(1)
  }
  if (o.what === 'turn' && !o.moved) {
    const t = touch(o.x, o.y)
    if (t?.part === 'city' && $('shutter').ariaPressed === 'true') {
      const old = trip?.bus
      const was = old?.high
      closeAt(t.q)
      if (trip) again()
      for (const c of closed) c.cost = 0
      if (was && trip.bus && closed.length) closed.at(-1).cost = trip.bus.high - was
      if (old && trip.bus && trip.bus.high > was) haunt(old)
      if (time.on) refield()
    } else if (t?.part === 'city') go(spotAt(t.q))
  }
}, true)
const spotAt = (q) => {
  const n = city.near(...q)
  const w = city.at(n)
  const s = city.st.find((s) => Math.hypot(s.w[0] - w[0], s.w[1] - w[1]) < 220)
  return s ? place(s.en) : { ka: city.nameAt(n) ?? '', w, n }
}
function follow() {
  if (!on?.to) return
  const t = touch(...on.to)
  on.to = null
  if (t?.part !== 'city') return
  const p = spotAt(t.q)
  if (p.n === start.n || p.n === trip?.end.n) return
  const next = plan(p)
  if (!next.bus && !next.sure) return
  gsap.killTweensOf(clock)
  set(next)
  clock.t = clock.max
  words()
}
$('away').onclick = leave
$('whole').onclick = () => fit(goal_, 1.4)
$('km').onclick = () => reshape(false)
$('mins').onclick = () => reshape(true)
$('when').onkeydown = (e) => {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
  if (!by) return
  e.preventDefault()
  setHour(day.h + by / 6)
}
canvas.onkeydown = (e) => {
  const k = e.key
  if (k === 'ArrowLeft' || k === 'ArrowRight') hand.rotate(k === 'ArrowLeft' ? -0.25 : 0.25, 0, true)
  else if (k === 'ArrowUp' || k === 'ArrowDown') raise(+(k === 'ArrowUp'))
  else if (k === '+' || k === '=' || k === '-') hand.dolly(hand.distance * (k === '-' ? -0.3 : 0.25), true)
  else return
  e.preventDefault()
}
$('shutter').onclick = (e) => {
  e.currentTarget.ariaPressed = String(e.currentTarget.ariaPressed !== 'true')
  document.body.classList.toggle('shutting', e.currentTarget.ariaPressed === 'true')
  words()
}
let dragged = false // a pull on the window turns the dial, a tap on it switches
$('when').onclick = () => {
  if (dragged) return
  day.arrive = !day.arrive
  if (trip) again()
  else words()
}
const known = [...new Map([...city.st.map((s) => ({ ...place(s.en), kind: 'metro' })), ...city.places, ...city.stops.map(([ka, u, v, n]) => ({ ka, w: [u, v], n, kind: 'stop' }))].map((p) => [tidy(p.ka).replace(/^მეტრო /, ''), p]).reverse()).values()].reverse().filter((p) => /[\u10d0-\u10fa]/.test(p.ka) && inside(p.w))
const search = openFinder(known)
const first = ['Rustaveli', 'State University', 'Didube', 'Station Square 1', 'Varketili']
function show() {
  $('found').hidden = !box
  for (const id of ['from', 'to']) $(id).ariaExpanded = String(box?.id === id)
  if (!box) return
  $('found').replaceChildren(...list.map((p, i) => {
    const li = Object.assign(document.createElement('li'), { role: 'option', id: `f${i}`, ariaSelected: String(i === picked) })
    li.append(say(p), Object.assign(document.createElement('small'), { textContent: T.kind[p.kind] ?? '' }))
    li.onpointerdown = (e) => (e.preventDefault(), choose(i))
    return li
  }))
  box.setAttribute('aria-activedescendant', list.length ? `f${picked}` : '')
}
function look() {
  list = search(box.value, 6) ?? first.map((en) => ({ ...place(en), kind: 'metro' }))
  picked = 0
  show()
  words()
}
function choose(i) {
  const p = list[i]
  const b = box
  if (!p) return
  b.blur()
  if (b.id === 'to') go(p)
  else if (trip) go(trip.end, p)
  else {
    start = p
    fields_()
    words()
    $('to').focus()
  }
}
for (const id of ['from', 'to']) {
  $(id).onfocus = () => {
    box = $(id)
    box.value = ''
    look()
  }
  $(id).oninput = look
  $(id).onblur = () => {
    box = null
    show()
    words()
  }
}
$('ends').onsubmit = (e) => e.preventDefault()
$('ends').onkeydown = (e) => {
  if (e.key === 'Escape') box?.blur()
  if (e.key === 'Enter' && box) {
    e.preventDefault()
    choose(picked)
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  picked = clamp(picked + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1)
  show()
}
addEventListener('keydown', (e) => e.key === 'Escape' && !box && leave())

// ---------- names ----------
const ink = $('over').getContext('2d')
const boxes = []
const free = (x, y, w, h) => {
  if (boxes.some((b) => x < b[0] + b[2] && b[0] < x + w && y < b[1] + b[3] && b[1] < y + h)) return false
  boxes.push([x, y, w, h])
  return true
}
function label(p, text, { back, front = '#fff', px = 15, stem = 0, w = 650, must, halo, more = '' }) {
  if (!p[2] || (!must && (p[0] < 30 || p[0] > innerWidth - 30))) return
  ink.font = `${w} condensed ${px}px "Noto Georgian", sans-serif`
  const own = ink.measureText(text).width
  const wide_ = own + (more ? ink.measureText(more).width + 5 : 0) + (back ? 20 : 0)
  const x = clamp(p[0] - wide_ / 2, 8, innerWidth - wide_ - 8)
  let y = p[1] - stem - px * (back ? 1.7 : 0.5)
  if (!free(x - 3, y - 2, wide_ + 6, px * (back ? 1.7 : 1.1) + 4) && !must) return
  if (stem) {
    ink.strokeStyle = back
    ink.lineWidth = 2
    ink.beginPath()
    ink.moveTo(p[0], p[1])
    ink.lineTo(p[0], y + 4)
    ink.stroke()
    ink.fillStyle = back
    ink.beginPath()
    ink.arc(p[0], p[1], 5, 0, 7)
    ink.fill()
  }
  if (back) {
    ink.fillStyle = back
    ink.fillRect(x, y, wide_, px * 1.7)
  }
  ink.textBaseline = 'middle'
  if (halo) {
    ink.strokeStyle = halo === true ? 'rgba(14,22,70,.82)' : halo
    ink.lineWidth = 4.5
    ink.lineJoin = 'round'
    ink.strokeText(text, x + (back ? 10 : 0), y + px * (back ? 0.88 : 0.55))
    if (more) ink.strokeText(more, x + own + 5, y + px * 0.55)
  }
  ink.fillStyle = front
  ink.fillText(text, x + (back ? 10 : 0), y + px * (back ? 0.88 : 0.55))
  if (more) {
    ink.fillStyle = YELLOW
    ink.fillText(more, x + own + 5, y + px * 0.55)
  }
  return true
}
function noEntry(p) {
  if (!p[2]) return
  for (const [r_, c] of [[10, '#fff'], [8.2, '#c8201e']]) {
    ink.fillStyle = c
    ink.beginPath()
    ink.arc(p[0], p[1], r_, 0, 7)
    ink.fill()
  }
  ink.fillStyle = '#fff'
  ink.fillRect(p[0] - 5, p[1] - 1.6, 10, 3.2)
}
const V2 = new THREE.Vector3()
const NONE = new Set()
let closeUp = false
const whereAt = (w, t, all) => {
  const at = t * (w.legs.at(-1).t1 / all)
  const l = w.legs.find((x) => at <= x.t1) ?? w.legs.at(-1)
  l.run ??= { pts: l.pts, d: measure(l.pts) }
  return along(l.run, l.run.d.at(-1) * clamp((at - l.t0) / (l.t1 - l.t0 || 1), 0, 1))
}
function names() {
  const d = Math.min(devicePixelRatio || 1, 2)
  ink.setTransform(d, 0, 0, d, 0, 0)
  ink.clearRect(0, 0, innerWidth, innerHeight)
  boxes.length = 0
  const px = phone() ? 13.5 : 16
  if (trip) label(above(trip.end.w), say(trip.end), { back: YELLOW, front: INK, px, stem: 34, must: true })
  label(home(), trip ? say(start) : `${T.here}: ${say(start)}`, { back: INK, px, stem: 34, must: true })
  if (trip?.bus && clock.t < clock.max) {
    label(above(whereAt(trip.bus, clock.t, trip.bus.high)), T.slow, { back: YELLOW, front: INK, px: px - 1, stem: 14 })
    if (clock.t < trip.bus.low) label(above(whereAt(trip.bus, clock.t, trip.bus.low)), T.quick, { back: YELLOW, front: INK, px: px - 1, stem: 14 })
  }
  for (const c of closed) {
    const p = above(c.w, 30)
    noEntry(p)
    if (trip && c.cost > 0) label([p[0], p[1] - 8, p[2]], `+${c.cost} ${T.min}`, { back: '#c8201e', px: px + 1, must: true })
  }
  if (time.t > 0.6) {
    // what the rings are worth
    const a = az - Math.PI / 2 + 0.75
    for (const m_ of [15, 30, 45]) {
      const to = (m_ / 60) * reachOf(a)
      const q = [shape.mid[0] + Math.cos(a) * to, shape.mid[1] + Math.sin(a) * to]
      label(onScreen(q[0], 700 + model.uMid.value.z, q[1]), `${m_}`, { px: px + 2, w: 750, halo: true, must: true })
      label(onScreen(q[0], SPLIT + 60, q[1]), `${m_}`, { px: px + 2, w: 750, must: true })
    }
  }
  {
    // the hour in front
    const f = block.dial.mesh.geometry.getAttribute('position')
    const a = Math.atan2(-cam.position.z - shape.mid[1], cam.position.x - shape.mid[0])
    const i = (Math.round(((a + Math.PI) / (2 * Math.PI)) * 720) + 720) % 720
    const p = onScreen(f.getX(2 * i), FLOOR - 110, -f.getZ(2 * i))
    // the window in the dial is as tall as the dial itself
    const tall = onScreen(f.getX(2 * i), FLOOR - 1000, -f.getZ(2 * i))[1] - p[1]
    $('when').style.height = `${clamp(tall - 5, 30, 64).toFixed(1)}px`
    $('when').hidden = tall > 90 || tall < 0
    $('when').style.transform = `translate(-50%, 0) translate(${p[0].toFixed(1)}px, ${(p[1] + 3).toFixed(1)}px)`
  }
  // what the parts of the city are called, and in the time view how far off they are
  if (!trip && hand.distance > 2600 && (time.t < 0.02 || time.t > 0.8)) {
    const minutes = time.t > 0.8 ? mins.bus : null
    for (const a of hand.distance > 24000 ? areas.slice(0, 20) : areas) {
      if (Math.hypot(a.w[0] - start.w[0], a.w[1] - start.w[1]) < 900) continue
      const far = minutes && Math.round(minutes[a.n])
      const plus = far && far - Math.round(mins.free[a.n])
      label(above(a.w, 60), far ? `${say(a)} ${far}` : say(a), { more: plus > 4 ? `+${plus}` : '', px: px - (phone() ? 0.5 : 1), w: 700, halo: true })
    }
  }
  if (hand.distance < 6500 && time.t < 0.01) {
    // down among the houses it is names you need: stations first, then squares, then stops
    const c = hand.getTarget(V2)
    const reach = hand.distance * 0.75
    let n = 0
    for (const s of known) {
      if (Math.abs(s.w[0] - c.x) > reach || Math.abs(s.w[1] + c.z) > reach) continue
      if (s.kind === 'stop' && hand.distance > 1800) continue
      const metro_ = s.kind === 'metro'
      if (label(above(s.w, 26), say(s), { back: metro_ ? '#c8201e' : '#fff', front: metro_ ? '#fff' : INK, px: metro_ ? px : px - 2, stem: 22 }) && ++n > 16) break
    }
  }
  const close = hand.distance < 21000
  if (close !== closeUp) {
    closeUp = close
    document.body.classList.toggle('close', close)
    $('whole').hidden = !close
  }
  if (up.t < 0.5) return
  ink.globalAlpha = clamp((up.t - 0.5) * 3, 0, 1)
  const ends = rides(trip).flatMap((x) => [x[0], x.at(-1)])
  const done = new Set()
  for (const s of city.st) {
    // nothing is written across a hall
    const { ends: [a, b], y } = metro.hallAt(city.st.indexOf(s))
    const [p, q] = [below(a, y), below(b, y)]
    if (!p[2] || !q[2]) continue
    const n = Math.min(12, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 24) + 1)
    for (let i = 0; i < n; i++) boxes.push([p[0] + ((q[0] - p[0]) * i) / Math.max(1, n - 1) - 9, p[1] + ((q[1] - p[1]) * i) / Math.max(1, n - 1) - 8, 18, 16])
  }
  for (const i of [...ends, ...city.st.keys()]) {
    const s = city.st[i]
    const name = say({ ...s, ka: s.ka.replace(/ \d$/, '') })
    if (done.has(name)) continue
    done.add(name)
    const room = metro.hallAt(i)
    const [a, b] = room.ends
    const p = below([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], room.y)
    if (touch(p[0], p[1])?.part !== 'base') continue
    const main = ends.includes(i)
    const far = time.t > 0.8 && !trip && mins.metro ? ` ${Math.round(mins.metro[s.n])}` : ''
    const big = innerHeight / (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.position.distanceTo(V.set(s.w[0], SPLIT, -s.w[1])))) // pixels in a metre there
    const [r, long] = [room.wide * big, 3.3 * room.wide * big]
    const o = { px: (main ? px : px - 2) + clamp((r - 20) / 8, 0, 12), w: main ? 750 : 550, front: main ? '#fff' : 'rgba(224,231,255,.98)', halo: 'rgba(37,56,140,.9)' }
    ink.font = `${o.w} condensed ${o.px}px "Noto Georgian", sans-serif`
    const side = ink.measureText(name + far).width / 2 + 17
    for (const [x, y] of [[0, r + 24], [0, -r - 8], [side + r, 8], [-side - r, 8], [side + long, 8], [-side - long, 8]]) if (label([p[0] + x, p[1] + y, p[2]], name + far, o)) break
  }
  ink.globalAlpha = 1
}

// ---------- every frame ----------
const frustum = new THREE.Frustum()
const ball = new THREE.Sphere()
let last = performance.now()
function frame(ms, blind) {
  const dt = Math.min(0.1, (ms - last) / 1000)
  last = ms
  hand.update(dt)
  az = hand.azimuthAngle
  const lift = up.t * UP()
  model.uMid.value.z = lift
  under.uGap.value = lift
  model.uMid.value.w = under.uMid.value.w = time.t
  model.uRings.value = clamp(time.t * 2 - 1, 0, 1)
  lidAt.uMid.value.z = lift
  if (brimmed !== time.t || stale) edge()
  metro.lift(lift)
  metro.move(dt, hand.distance, metre())
  hand.getTarget(V2)
  traffic.move(dt, hand.distance, jamAt(day.h), closed.length ? shut() : NONE, [V2.x, -V2.z])
  details.update(ms / 1000, hand.distance)
  dim(dusk(day.h), calm.matches ? null : dt)
  cam.updateMatrixWorld()
  follow()
  const toCam = Math.atan2(-cam.position.z - shape.mid[1], cam.position.x - shape.mid[0])
  block.lid.face(toCam, calm.matches ? null : dt)
  block.base.face(toCam, calm.matches ? null : dt)
  block.dial.face(toCam, null)
  for (const c of closed) for (const g of c.lines) g.userData.own.uW.value = Math.max(6, 5 * metre())
  const m = metre()
  for (const g of ghost) g.userData.own.uW.value = Math.max(4, 6 * m)
  for (const g of lines) {
    const { l, w } = g.userData.leg
    const all = w.legs.at(-1).t1
    const part = (max) => clamp(((clock.t / max) * all - l.t0) / (l.t1 - l.t0 || 1), 0, 1) * (g.userData.long + 20)
    g.userData.own.uW.value = Math.max(5, g.userData.wide * m)
    g.userData.own.uFast.value = part(Math.max(1, w.low))
    g.userData.own.uUpto.value = part(w.high)
  }
  if (trip) {
    const legs = trip.sure?.legs ?? []
    const at = (clock.t / (trip.sure?.high ?? 1)) * (legs.at(-1)?.t1 ?? 1)
    metro.ride(rides(trip), (l) => {
      const x = legs.filter((q) => q.how === 'metro' && q.ids.some((i) => city.st[i].l === l))
      return x.length ? (at - x[0].t0) / (x.at(-1).t1 - x[0].t0 || 1) : 0
    })
    if (gsap.isTweening(clock)) words()
  } else metro.ride([], () => 0)
  if (blind) return
  cam.near = Math.max(8, hand.distance * 0.03)
  cam.updateProjectionMatrix()
  world.lod(cam, 26000, hand.distance)
  frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  for (const b of world.blocks.children) {
    ball.copy(b.geometry.boundingSphere)
    ball.center.add(b.position)
    ball.center.y += lift
    b.frustumCulled = false
    b.visible = time.t > 0 || frustum.intersectsSphere(ball)
  }
  renderer.render(world.scene, cam)
  names()
}
setHour(day.h)
speak(lang)
const still = /[?&]step\b/.test(location.search) // for tests: the clock only moves when it is told to
if (still) {
  gsap.ticker.sleep()
  fit(0, 0)
  hand.update(10)
  await world.done
  last = 0
  window.page = {
    hand, go, raise, reshape, areas, mins, city, warp: (q) => warpAt(model.uWarp.value, q, 1), reachOf, shape, traffic, setHour, closeAt, again, leave, known, home, place, above, up, time, touch, clock, opening, day, closed,
    get trip() {
      return trip
    },
    look(u, v, dist, turn = 0, pitch = 24) {
      const p = Math.PI / 2 - (pitch * Math.PI) / 180
      const y = world.height(u, v) + model.uMid.value.z
      hand.smoothTime = 0.01
      hand.setLookAt(u + Math.sin(turn) * Math.sin(p) * dist, y + Math.cos(p) * dist, -v + Math.cos(turn) * Math.sin(p) * dist, u, y, -v, true)
    },
    tick(ms, blind) {
      gsap.updateRoot(ms / 1000)
      frame(ms, blind)
    },
  }
} else {
  let slow = 0
  let n = 0
  const loop = (ms) => {
    requestAnimationFrame(loop)
    if (ms - last < 500 && !document.hidden) {
      slow += ms - last
      if (++n === 45) {
        if (slow / n > 30 && ease_ > 0.5) {
          ease_ -= 0.2
          size()
        }
        slow = n = 0
      }
    }
    frame(ms)
  }
  if (calm.matches) {
    fit(0, 0)
    hand.update(10)
  } else opening()
  requestAnimationFrame(loop)
}
document.body.classList.add('ready')

// It turns to face you while the houses come up out of the ground, then the lid opens far enough to show what is below.
function opening() {
  world.u.uRise.value = 0
  const face = az
  az -= 0.8
  fit(0, 0)
  hand.update(10)
  az = face
  fit(0, 3)
  let touched = false
  let peek = null
  for (const e of ['pointerdown', 'focusin', 'wheel', 'keydown']) addEventListener(e, () => ((touched = true), peek?.kill()), { once: true, capture: true })
  world.done.then(() => {
    gsap.to(world.u.uRise, { value: 1, duration: 2, ease: 'power1.out' })
    if (touched) return
    peek = gsap.timeline({ delay: 1.1 }).to(up, { t: 0.24, duration: 0.9, ease: 'power2.out' }).to(up, { t: 0, duration: 0.8, ease: 'power2.in' }, '+=0.4')
  })
}
