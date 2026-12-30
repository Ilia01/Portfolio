import * as THREE from 'three'
import CameraControls from 'camera-controls'
import gsap from 'gsap'
import { openCity } from './city.js'
import { openWorld } from './world.js'
import { openCut } from './cut.js'
import { openSign } from './sign.js'
import { openUnder } from './under.js'
import { flight as plot } from './flight.js'
import { trail, fleet, measure, along } from './ways.js'
import { openFinder } from './find.js'
import { WORDS, latin as spell, tidy } from './words.js'

CameraControls.install({ THREE })
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const phone = () => innerWidth <= 760
const low = () => innerHeight <= 520 && innerWidth > innerHeight // a phone on its side
const panel = () => (low() ? 292 : 0) // then the words stand in a column on the left
// on a trip the metro's time hangs from the cut on the left, so the ride itself moves over
const aside = () => (low() ? 292 : trip && !pull && !visit && !phone() ? clamp(Math.min(innerWidth * 0.15, innerHeight * 0.25), 72, 290) * 1.65 - innerWidth * 0.02 : 0)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

let lang = 'ka'
let T = WORDS[lang]
const latin = (s) => spell(tidy(s))
const say = (p) => (lang === 'ka' ? tidy(p.ka) : p.en ?? latin(p.ka))
const plainName = (s) => ({ ...s, ka: s.ka.replace(/ \d$/, ''), en: s.en.replace(/ \d$/, '') })

const canvas = $('city')
let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
} catch (e) {
  document.body.append(Object.assign(document.createElement('p'), { id: 'sorry', textContent: T.sorry }))
  throw e
}
renderer.outputColorSpace = THREE.LinearSRGBColorSpace
renderer.setClearColor(0, 0)
const cam = new THREE.PerspectiveCamera(26, 1, 50, 90000)
const hand = new CameraControls(cam, canvas)
// let the page breathe between blocks of the city, at most every 10 ms of work
const byHand = location.search === '?step' // tests move the clock themselves
const resting = location.search === '?test'
const testing = byHand || location.search === '?test'
let since = performance.now()
const rest = () => {
  if (testing || performance.now() - since < 10) return
  return new Promise((ok) => setTimeout(ok, 0)).then(() => (since = performance.now()))
}

const [city, world] = await Promise.all([openCity(), openWorld(renderer, { phone: phone(), rest })])
const cut = openCut(world)
const below = openUnder(world, cut, city)
// the square has one name, above and below
city.st.find((s) => s.en === 'Liberty Square').en = 'Freedom Square'
const place = (en) => city.places.find((p) => p.en === en)

// ---------- closures the City Hall has announced ----------
const CLOSED = [
  { ...place('Freedom Square'), stops: true, until: { ka: '1 იანვრის 12:00-მდე, საახალწლო კონცერტი', en: 'Until noon on 1 January, New Year concert' } },
  { ...place('First Republic Square'), stops: false, until: { ka: '20 იანვრის 14:00-მდე, საახალწლო სოფელი', en: 'Until 14:00 on 20 January, New Year village' } },
]
const announced = new Set()
for (const c of CLOSED) {
  c.node = city.near(...c.w, true)
  c.w = city.at(c.node)
  if (c.stops) for (const e of city.around(c.node, 170)) announced.add(e)
}

// ---------- the view ----------
const view = { u: 0, v: 0, dist: 9000, az: 0, pitch: 16, high: 420 }
let frameNow = null // the view this moment belongs to
let flight = null
let still = 0 // seconds without a move
let lean = 0
const wide = () => 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect
const metre = () => (2 * hand.distance * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight // metres in a pixel
function look() {
  const a = (view.az * Math.PI) / 180
  const p = (view.pitch * Math.PI) / 180
  const flat = Math.cos(p) * view.dist
  hand.setLookAt(view.u - Math.sin(a) * flat, view.high + Math.sin(p) * view.dist, -(view.v - Math.cos(a) * flat), view.u, view.high, -view.v, false)
}
function readView() {
  const t = hand.getTarget(new THREE.Vector3())
  Object.assign(view, { u: t.x, v: -t.z, high: t.y, dist: hand.distance, az: -(hand.azimuthAngle * 180) / Math.PI, pitch: 90 - (hand.polarAngle * 180) / Math.PI })
}
// Every move follows a planned path. If the cut belongs somewhere else there, it swings round with the camera.
let swing = null
function fly(to, { sec, lift, rho, ease = 'none', knife } = {}) {
  readView()
  flight?.kill()
  still = 0
  while (to.az - view.az > 180) view.az += 360
  while (to.az - view.az < -180) view.az -= 360
  const a = { ...view }
  const was = cut.now
  if (calm.matches) {
    swing?.kill()
    if (knife) cut.put(knife)
    Object.assign(view, to)
    return look()
  }
  const way = plot(a, to, { wide: wide(), lift, rho })
  sec ??= way.sec
  const step = { t: 0 }
  flight = gsap.to(step, {
    t: 1, duration: sec, ease,
    onUpdate() {
      Object.assign(view, way.at(step.t).view)
      look()
    },
    onComplete: () => (flight = null),
  })
  flight.wide = to.dist >= frameNow.view.dist * 0.42
  if (!knife) return
  swing?.kill()
  const turn = { t: 0 }
  // closed ground has nothing to swing
  if (cut.open < 0.02) cut.put(knife)
  else swing = gsap.to(turn, {
    t: 1, duration: sec, ease,
    onUpdate() {
      const { go, round } = way.at(turn.t)
      cut.put(was, knife, go, round)
    },
    onComplete: () => cut.put(knife),
  })
}
const homeView = () => ({ u: phone() ? -1900 : -1250, v: -500, dist: phone() ? 5600 : 8900, az: 0, pitch: phone() ? 17 : 15, high: 430 })
const homeFrame = () => {
  const v = homeView()
  return { view: v, knife: cut.shape([v.u, -500], 0, () => 0) }
}
function size() {
  const [w, h] = [innerWidth, innerHeight]
  cam.aspect = w / h
  cam.fov = phone() ? 44 : 26
  renderer.setPixelRatio(sharp)
  renderer.setSize(w, h, false)
  const d = Math.min(devicePixelRatio || 1, 2)
  $('earth').width = w * d
  $('earth').height = h * d
  cam.updateProjectionMatrix()
}
let sharp = Math.min(devicePixelRatio || 1, 2)

Object.assign(hand, { minDistance: 260, maxDistance: 46000, minPolarAngle: 0.35, maxPolarAngle: 1.42, dollyToCursor: true, smoothTime: 0.16, draggingSmoothTime: 0.06 })
hand.mouseButtons.left = CameraControls.ACTION.TRUCK
hand.mouseButtons.right = CameraControls.ACTION.ROTATE
hand.touches.one = CameraControls.ACTION.TOUCH_TRUCK
hand.touches.two = CameraControls.ACTION.TOUCH_DOLLY_ROTATE
hand.setBoundary(new THREE.Box3(new THREE.Vector3(-8600, 0, -6200), new THREE.Vector3(8300, 1300, 11200)))
hand.addEventListener('controlstart', () => {
  flight?.kill()
  flight = null
  still = -4
})

// ---------- the trip ----------
const station = (en) => plainName(city.st.find((x) => x.en === en))
let start = station('Isani')
let trip = null
let pull = null // a trip being pulled out of its starting point
let crash = null
let picking = 'end'
let lines = [] // what is drawn on the ground
const shutNow = () => (crash?.edges ? new Set([...announced, ...crash.edges]) : announced)
const onFoot = (w) => Math.round(w.legs.filter((l) => l.how === 'foot').reduce((s, l) => s + l.t1 - l.t0, 0))

// the closed square a place stands on, if it does
const closedAt = (p) => CLOSED.find((c) => c.stops && (p.n === c.node || Math.hypot(c.w[0] - p.w[0], c.w[1] - p.w[1]) < 150))
function plan(end, begin = start) {
  const opts = { shut: shutNow(), slow: crash?.slow }
  const go = (o) => city.way(begin.n, end.n, { ...opts, ...o })
  let busWay = go({ metro: false })
  if (busWay && !busWay.bus) busWay = null
  // the way to take when you can't be late: mostly metro, never a long march
  const fits = (w) => w?.metro && onFoot(w) <= Math.min(25, w.high * 0.45)
  const sure = [go({ careful: true }), go({ bus: false })].find(fits) ?? null
  let feet = go({ bus: false, metro: false })
  if (!feet || feet.high > 20 || (sure && sure.high <= feet.high)) feet = null
  return { start: begin, end, busWay, sure: feet ?? sure, feet: !!feet, shut: closedAt(end) }
}

const ptsOf = (t) => [...(t.busWay?.legs ?? []), ...(t.sure?.legs ?? [])].flatMap((l) => l.pts)
function tripFrame(t) {
  const [a, b] = [t.start.w, t.end.w]
  const far = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]))
  let ax = [(b[0] - a[0]) / far, (b[1] - a[1]) / far]
  // look at Mtatsminda, not away from it
  if (ax[0] < 0) ax = ax.map((x) => -x)
  const pp = [-ax[1], ax[0]]
  const pts = ptsOf(t)
  const s = pts.map((p) => p[0] * ax[0] + p[1] * ax[1])
  const c = pts.map((p) => p[0] * pp[0] + p[1] * pp[1])
  const [s0, s1] = [Math.min(...s), Math.max(...s)]
  // the cut keeps just in front of the streets you'd ride along
  const room = clamp(far * 0.045, 90, 260)
  const n = 60
  const cell = (s1 - s0) / n || 1
  let front = new Array(n + 1).fill(Infinity)
  s.forEach((x, i) => {
    const k = Math.round((x - s0) / cell)
    front[k] = Math.min(front[k], c[i])
  })
  for (let i = 1; i <= n; i++) if (front[i] === Infinity) front[i] = front[i - 1]
  front = front.map((_, i) => Math.min(...front.slice(Math.max(0, i - 5), i + 6)))
  const least = Math.min(...front)
  front = front.map((x) => x * 0.55 + least * 0.45)
  for (let k = 0; k < 14; k++) front = front.map((_, i) => (front[Math.max(0, i - 1)] + front[i] + front[Math.min(n, i + 1)]) / 3)
  const line = (x) => {
    const f = clamp((x - s0) / cell, 0, n - 0.001)
    const i = f | 0
    return front[i] + (front[i + 1] - front[i]) * (f - i) - room
  }
  const mid = (s0 + s1) / 2
  const back = line(mid)
  const deep = Math.max(...c) - back
  const across = ((s1 - s0) * (phone() ? 1.16 : 1.22) * innerWidth) / (innerWidth - aside())
  const dist = clamp(Math.max(across / wide(), deep * 1.9), 1500, 44000)
  const turn = Math.atan2(ax[1], ax[0])
  const knife = cut.shape([ax[0] * mid + pp[0] * back, ax[1] * mid + pp[1] * back], turn, (x) => line(x + mid) - back)
  return { knife, view: { u: ax[0] * mid + pp[0] * back, v: ax[1] * mid + pp[1] * back, dist, az: (Math.atan2(pp[0], pp[1]) * 180) / Math.PI, pitch: phone() ? 30 : 21, high: world.height(ax[0] * mid + pp[0] * back, ax[1] * mid + pp[1] * back) } }
}

const YELLOW = '#ffc21a'
const INK = '#14205a'
function drawTrip() {
  for (const l of lines) {
    world.scene.remove(l)
    l.children[0].geometry.dispose()
    l.children.forEach((m) => m.material.dispose())
  }
  lines = []
  if (!trip) return
  for (const [w, bus] of [[trip.busWay, true], [trip.sure, false]])
    for (const l of w?.legs ?? []) {
      if (l.pts.length < 2 || l.how === 'metro') continue
      const g = l.how === 'bus' ? trail(world, l.pts, { color: YELLOW, wide: 6 }) : trail(world, l.pts, { color: INK, wide: 8, dots: 1.9 })
      g.userData.legs = { from: l.t0, to: l.t1, total: w.legs.at(-1).t1, low: w.low, high: w.high }
      if (!bus && l.how === 'bus') g.userData.wide = 4
      world.scene.add(g)
      lines.push(g)
    }
}

let sweep = null // the ground opening for the first time
// which stretch of each line you ride
const rides = (t) => {
  const ids = t.sure?.legs.filter((l) => l.how === 'metro').flatMap((l) => l.ids) ?? []
  return [1, 2].map((l) => ids.filter((i) => city.st[i].l === l)).filter((x) => x.length > 1).map((x) => [x[0], x.at(-1)])
}
// One clock for everything a trip shows: the numbers count, the bus draws its way at its best and at its
// worst, the metro lights its tunnel, and each stops when it gets there.
const clock_ = { t: 0, max: 1 }
function race() {
  const all = Math.max(trip.busWay?.high ?? 0, trip.sure?.high ?? 0, 1)
  clock_.max = all
  gsap.killTweensOf(clock_)
  if (calm.matches) return (clock_.t = all)
  clock_.t = 0
  gsap.to(clock_, { t: all, duration: 2.1, delay: 0.35, ease: 'power1.inOut' })
}
function raceNow() {
  const { t } = clock_
  for (const l of lines) {
    const { own, long, legs } = l.userData
    if (!legs) continue
    const at = (all) => long * clamp((t * (legs.total / all) - legs.from) / (legs.to - legs.from || 1), 0, 1)
    own.uUpto.value = t >= clock_.max ? 1e9 : at(legs.high)
    own.uFast.value = t >= clock_.max ? 1e9 : at(legs.low)
  }
  if (!trip?.sure) return
  const legs = trip.sure.legs.filter((l) => l.how === 'metro')
  const scale = trip.sure.legs.at(-1).t1 / trip.sure.high
  for (const l of below.lines) {
    if (!l.ride) continue
    const leg = legs.find((x) => x.ids.includes(l.ride[0]))
    const [i, j] = [leg.ids.indexOf(l.ride[0]), leg.ids.indexOf(l.ride[1])]
    const n = leg.ids.length - 1 || 1
    const time = (k) => leg.t0 + ((leg.t1 - leg.t0) * k) / n
    l.lit = t >= clock_.max ? 1 : clamp((t * scale - time(i)) / (time(j) - time(i) || 1), 0, 1)
  }
}

function go(end) {
  if (crash) endCrash(true)
  const t = plan(end)
  if (!t.busWay && !t.sure) t.sure = city.way(start.n, end.n, { shut: announced })
  if (!t.sure && !t.busWay) return
  trip = t
  was = null
  picking = 'end'
  T = WORDS[lang]
  drawTrip()
  frameNow = tripFrame(t)
  visit = null
  below.ride(rides(t))
  race()
  document.body.classList.add('trip')
  document.body.classList.remove('from')
  $('stop').hidden = true
  words()
  times(true)
  settle()
  fly(frameNow.view, { knife: frameNow.knife })
  mark_(`#trip-${start.n}-${end.n}`)
  $('ends').focus({ preventScroll: true })
}
// the address keeps the trip, so Back works and a trip can be sent to someone
let hashNow = location.hash
function mark_(h) {
  if (location.hash !== h && (h || location.hash)) location.hash = h
  hashNow = location.hash
}
const byNode = (n) => {
  const w = city.at(n)
  return known.find((p) => p.n === n) ?? { ka: placeName(n), w, n }
}
function readHash() {
  const m = location.hash.match(/^#trip-(\d+)-(\d+)$/)
  if (m && +m[1] < city.n && +m[2] < city.n && m[1] !== m[2]) {
    start = byNode(+m[1])
    go(byNode(+m[2]))
    return true
  }
  if (trip) leave('end')
}
let hush = false
let was = null // the trip to go back to when a change is called off
function leave(which, keep) {
  if (crash) endCrash(true)
  if (keep && trip) was = trip
  picking = which
  trip = null
  drawTrip()
  document.body.classList.remove('trip')
  document.body.classList.toggle('from', which === 'start')
  T = { ...WORDS[lang], ask: which === 'start' ? WORDS[lang].from : WORDS[lang].ask }
  $('to').value = ''
  $('say').textContent = ''
  words()
  goHome()
  hush = which === 'end' // the list of places waits until it is asked for
  $('to').focus({ preventScroll: true })
  hush = false
}
function callOff() {
  if (was) {
    start = was.start
    go(was.end)
  } else if (picking === 'start') leave('end')
}
function goHome() {
  frameNow = homeFrame()
  visit = null
  below.ride(null)
  settle()
  fly(frameNow.view, { knife: frameNow.knife })
}
// down to one station: the ground stays open, and the hall under the street is what you look at
let visit = null
function goTo(id) {
  const s = city.st[id]
  const back = visit?.back ?? frameNow
  // turned along the line itself, so the next stations hang to the left and right at their true distance
  const [a, b] = [city.st[id - 1], city.st[id + 1]].map((n) => (n?.l === s.l ? n : s))
  let turn = Math.atan2(b.w[1] - a.w[1], b.w[0] - a.w[0])
  if (Math.cos(turn) < 0) turn -= Math.sign(turn) * Math.PI
  const ax = [Math.cos(turn), Math.sin(turn)]
  const pp = [-ax[1], ax[0]]
  const dist = phone() ? 1750 : 2150
  const run = dist * wide() * (phone() ? 0.3 : 0.17)
  const p = [s.w[0] - pp[0] * 26, s.w[1] - pp[1] * 26]
  const c = [p[0] + ax[0] * run, p[1] + ax[1] * run]
  visit = { id, back }
  frameNow = { knife: cut.shape(p, turn, () => 0), view: { u: c[0], v: c[1], high: world.height(...p), dist, az: (-turn * 180) / Math.PI - 13, pitch: phone() ? 24 : 17 } }
  fly(frameNow.view, { knife: frameNow.knife, lift: 5 })
  document.body.classList.add('visit')
}
function comeBack() {
  if (visit) {
    frameNow = visit.back
    visit = null
  }
  document.body.classList.remove('visit')
  fly(frameNow.view, { knife: frameNow.knife })
}
function choose(p, as = picking) {
  if (as === 'end') {
    if (p.n !== start.n) go(p)
    return
  }
  const end = trip?.end ?? was?.end
  start = p
  if (end && end.n !== p.n) go(end)
  else leave('end')
}

// ---------- the two times ----------
let counting = null
const shown = { a: 0, b: 0, m0: 0, m1: 0 }
function times(fresh) {
  const b = trip.busWay
  const s = trip.sure
  const stuck = !!(crash?.stage === 'stuck' || (crash && !b))
  if (!fresh && !calm.matches && !low() && $('busTime').classList.contains('stuck') !== stuck && !swapping) {
    swapping = true
    gsap.delayedCall(0.4, () => {
      swapping = false
      if (!trip) return
      $('busTime').classList.toggle('stuck', !!(crash?.stage === 'stuck' || (crash && !trip.busWay)))
      times()
      stand()
    })
    return
  }
  if (swapping && !fresh) return
  $('busTime').classList.toggle('stuck', stuck)
  if (fresh === true) Object.assign(shown, { a: 0, b: 0, m0: 0, m1: 0 })
  const goal = { a: b?.low ?? 0, b: b?.high ?? 0, m0: s?.low ?? 0, m1: s?.high ?? 0 }
  const put = () => {
    const [a, z] = [Math.round(shown.a), Math.round(shown.b)]
    if (stuck) $('busTime').replaceChildren(big(T.stuck))
    else if (!b) $('busTime').replaceChildren()
    else if (z - a < 1) $('busTime').replaceChildren(big(a), small(T.min)) // one number, until the quick bus is there and the slow one isn't
    else {
      const bar = document.createElement('i')
      bar.style.width = `${clamp((z - a) * 0.0165, 0.14, 1.15)}em`
      $('busTime').replaceChildren(big(a), bar, big(z), small(T.min))
    }
    redraw()
    const [m, n] = [Math.round(shown.m0), Math.round(shown.m1)]
    $('metroTime').classList.toggle('two', !!s && s.high - s.low > 1)
    if (!s) $('metroTime').replaceChildren()
    else if (n - m < 2) $('metroTime').replaceChildren(big(m), small(T.min))
    else {
      const bar = document.createElement('i')
      bar.style.width = `${clamp((n - m) * 0.0165, 0.14, 0.6)}em`
      $('metroTime').replaceChildren(big(m), bar, big(n), small(T.min))
    }
  }
  gsap.killTweensOf(shown)
  if (fresh === true) {
    counting = () => {
      const { t } = clock_
      Object.assign(shown, { a: Math.min(t, goal.a), b: Math.min(t, goal.b), m0: Math.min(t, goal.m0), m1: Math.min(t, goal.m1) })
      put()
      if (t >= clock_.max) counting = null
    }
    counting()
  } else if ((counting = null), calm.matches || fresh === 'now') {
    Object.assign(shown, goal)
    put()
  } else gsap.to(shown, { ...goal, duration: 0.9, ease: 'power3.out', onUpdate: put })
}
const big = (t) => {
  const b = document.createElement('b')
  if (typeof t !== 'number') b.textContent = t
  else b.append(...String(t).split('').map((c) => Object.assign(document.createElement('i'), { textContent: c }))) // every digit as wide as the next
  return b
}
const small = (t) => Object.assign(document.createElement('small'), { textContent: t })
const span = (w) => (w.high - w.low < 2 ? `${w.low}` : `${w.low}–${w.high}`)

// ---------- a crash, and how it is noticed ----------
function makeCrash() {
  const leg = trip.busWay.legs.filter((l) => l.how === 'bus').sort((a, b) => b.ids.length - a.ids.length)[0]
  // somewhere in the middle of the ride, well away from the closed squares
  let i = Math.floor(leg.ids.length / 2)
  let room = -Infinity
  for (let k = Math.floor(leg.ids.length * 0.2); k < leg.ids.length * 0.8; k++) {
    if (!city.nameAt(leg.ids[k])) continue
    const p = city.at(leg.ids[k])
    const d = Math.min(...CLOSED.map((c) => Math.hypot(c.w[0] - p[0], c.w[1] - p[1])), 900) - Math.abs(k / leg.ids.length - 0.45) * 300
    if (d > room) {
      room = d
      i = k
    }
  }
  const node = leg.ids[i]
  const pts = leg.ids.map((n) => city.at(n))
  const r = { pts, d: measure(pts) }
  crash = { began: Date.now(), node, w: city.at(node), name: city.nameAt(node) ?? '', t: 0, stage: 'new', edges: null, near: city.around(node, 40), lines: 0, road: r, end: r.d[i] }
  for (const b of buses) mark(b)
  document.body.classList.add('busy')
  $('log').replaceChildren()
  $('log').focus({ preventScroll: true })
  const { view: v } = frameNow
  const [ax, pp] = [cut.ax, cut.pp]
  const s = cut.along(crash.w)
  const c = cut.back(s)
  // down over the shoulder of the queue, with the metro still running underneath and the time still in the sky
  const to = { ...v, u: ax[0] * s + pp[0] * c, v: ax[1] * s + pp[1] * c, dist: Math.max(1400, v.dist * (innerHeight < 700 ? 0.74 : 0.5)), az: v.az + (crash.w[0] * ax[0] + crash.w[1] * ax[1] > v.u * ax[0] + v.v * ax[1] ? 11 : -11) }
  settle(to)
  fly(to, { sec: 1.7, lift: 0 })
}
const clock = (m) => new Date(crash.began + m * 6e4).toTimeString().slice(0, 5)
function tellCrash(dt) {
  crash.t += dt
  const at = (k, sec, run) => {
    if (crash.lines === k && crash.t > sec) {
      crash.lines++
      run()
    }
  }
  const add = (k, m) => {
    const p = document.createElement('p')
    p.append(Object.assign(document.createElement('time'), { textContent: clock(m) }), T.log[k](lang === 'ka' ? crash.name : latin(crash.name)))
    $('log').append(p)
  }
  at(0, 2.6, () => {
    add(0, 0)
    crash.stage = 'stuck'
    times()
    words()
  })
  at(1, 5.2, () => {
    add(1, 1)
    crash.edges = city.around(crash.node, 60)
    crash.slow = city.around(crash.node, 1400)
    trip = plan(trip.end)
    crash.stage = 'round'
    drawTrip()
    times()
    words()
    frameNow = tripFrame(trip)
    below.ride(rides(trip), true)
    settle()
    race()
    clock_.t = Math.min(clock_.t, clock_.max * 0.3)
    fly(frameNow.view, { sec: 2.2, knife: frameNow.knife })
  })
  at(2, 8.4, () => {
    add(2, 3)
    const b = Object.assign(document.createElement('button'), { type: 'button', id: 'open', textContent: T.clear, onclick: () => endCrash() })
    $('log').append(b)
    if (document.activeElement === $('log')) b.focus({ preventScroll: true })
  })
}
function endCrash(silent) {
  crash = null
  for (const b of buses) b.stop = Infinity
  document.body.classList.remove('busy')
  const here = $('log').contains(document.activeElement)
  $('log').replaceChildren()
  if (silent) return
  trip = plan(trip.end)
  drawTrip()
  frameNow = tripFrame(trip)
  below.ride(rides(trip), true)
  settle()
  race()
  fly(frameNow.view, { sec: 1.9, knife: frameNow.knife })
  times()
  words()
  if (here) $('crash').focus({ preventScroll: true })
}

// ---------- buses ----------
const buses = []
{
  let s = 77
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647
  const hubs = city.st.map((x) => city.near(...x.w, true)).concat(city.places.map((p) => city.near(...p.w, true)))
  for (let i = 0; i < (phone() ? 18 : 30); i++) {
    const a = hubs[(i * 7) % hubs.length]
    const b = hubs[(i * 7 + 5 + Math.floor(r() * (hubs.length - 8))) % hubs.length]
    const leg = city.way(a, b, { metro: false, shut: announced })?.legs.filter((l) => l.how === 'bus').sort((p, q) => q.ids.length - p.ids.length)[0]
    if (!leg || leg.ids.length < 25) continue
    const l = { ids: leg.ids, pts: leg.pts, d: measure(leg.pts) }
    const long = l.d[l.d.length - 1]
    const n = Math.round(clamp(long / 1100, 3, 9))
    for (let k = 0; k < n; k++) buses.push({ l, at: (long * (k + r() * 0.7)) / n, v: 34 + r() * 26, dir: k % 2 ? 1 : -1, phase: r() * 9, stop: Infinity })
    if (i % 6 === 5) await rest()
  }
}
function mark(b) {
  b.stop = Infinity
  for (let i = 1; i < b.l.ids.length; i++) {
    if (!crash.near.has(city.edgeOf(b.l.ids[i - 1], b.l.ids[i]))) continue
    const d = b.l.d[i]
    if ((d - b.at) * b.dir > 0) b.stop = d
    return
  }
}
const yellow = fleet(world, 420)
world.scene.add(yellow.mesh)
function drive(now, dt) {
  const m = metre()
  const long = Math.max(11.5, 8.5 * m)
  yellow.start()
  const queue = new Map()
  const lane = 2.4 + long * 0.12
  const put = (r, d, dir, size = long) => {
    const p = along(r, d - 6 * dir)
    const q = along(r, d + 6 * dir)
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [x, y] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]
    const c = along(r, d)
    yellow.put([c[0] + x * lane, c[1] + y * lane], [c[0] + x * lane + q[0] - p[0], c[1] + y * lane + q[1] - p[1]], size)
  }
  for (const b of buses) {
    const end = b.l.d[b.l.d.length - 1]
    let v = b.v * (0.35 + 0.65 * Math.max(0, Math.sin(now * 0.7 + b.phase) + 0.55))
    if (b.stop < Infinity) {
      const left = (b.stop - b.at) * b.dir
      const q = (queue.get(b.l) ?? 0) + 1
      const room = q * long * 1.25
      if (left < room + 300) {
        queue.set(b.l, q)
        v = left > room ? Math.min(v * 3, (left - room) * 2) : 0
      } else if (left < 1500) v *= 4
    }
    if (!calm.matches) b.at += b.dir * v * dt
    if (b.at > end || b.at < 0) {
      b.dir *= -1
      b.at = clamp(b.at, 0, end)
      if (crash) mark(b)
    }
    put(b.l, b.at, b.dir)
  }
  // the buses on your own way run up to the crash and wait there
  if (crash)
    for (let i = 0; i < 4; i++) {
      const goal = crash.end - (1 + i * 1.3) * long * 1.2
      const d = calm.matches ? goal : goal - Math.max(0, 1 - crash.t / (1.5 + i * 0.5)) * (500 + i * 200)
      if (d > 0) put(crash.road, d, 1, long * 1.2)
    }
  yellow.done()
}

// ---------- the earth: tunnel, stations, trains, and the marks over the city ----------
const ink = $('earth').getContext('2d')
const V = new THREE.Vector3()
let shift = 0
let slide = panel()
const spot = (u, y, v) => {
  V.set(u, y, -v).project(cam)
  return [((V.x + 1) / 2) * innerWidth, ((1 - V.y) / 2) * innerHeight, V.z < 1]
}
const ground = ([u, v], up = 0) => spot(u, world.deck(u, v) + up, v)
const boxes = []
let halls = [] // where the stations are on the screen
function free(x, y, w, h) {
  if (boxes.some((b) => x < b[0] + b[2] && b[0] < x + w && y < b[1] + b[3] && b[1] < y + h)) return false
  boxes.push([x, y, w, h])
  return true
}
function pen(px, weight) {
  ink.font = `${weight} ${px}px "Noto Georgian", sans-serif`
  ink.fontStretch = weight > 600 ? 'semi-condensed' : 'normal'
}
// how deep the two lines run, in pixels, and how large they are built: a line from afar, a station close by
const dips = () => {
  if (visit) return city.st[visit.id].l === below.lines[1].l ? [innerHeight * 0.13, innerHeight * 0.27] : [innerHeight * 0.27, innerHeight * 0.27 + 130]
  const a = clamp(innerHeight * 0.118, 56, phone() ? 74 : 112)
  return [a, a + clamp(innerHeight * 0.082, phone() ? 44 : 50, 78)]
}
const scale = () => clamp(0.0175 * (1000 / metre()) ** 0.777, phone() ? 0.68 : 0.95, 4)
const deepest = () => (below.lines[1].want ? dips()[1] : dips()[0])
function under() {
  boxes.length = 0
  for (const id of trip && !visit && !low() ? ['side', 'metro'] : []) {
    const b = $(id).getBoundingClientRect()
    if (b.height) boxes.push([b.left - 6, b.top - 4, b.width + 12, b.height + 8])
  }
  halls = []
  const k = scale()
  for (const line of below.lines) {
    if (line.here < 0.6 || !line.st) continue
    const mine = !!line.ride
    const ends = new Set(mine ? [line.a, line.b] : [])
    for (const s of line.st) {
      if (mine && !line.on.includes(s)) continue
      const e = cut.at(s.c)
      const p = spot(e.u, s.y - 7 * below.k, e.v)
      s.x = p[0]
      s.py = p[1]
      s.main = ends.has(s)
      if (p[0] > panel() - 60 && p[0] < innerWidth + 60) {
        halls.push({ id: s.id, x: p[0], y: p[1] - 9 * k, half: Math.max(16, s.half / metre()), tall: 13 * k, main: s.main, way: 1 })
        boxes.push([p[0] - s.half / metre(), p[1] - 24 * k, (2 * s.half) / metre(), 24 * k])
      }
    }
  }
  ink.textAlign = 'center'
  ink.textBaseline = 'top'
  const named = new Set()
  const all = below.lines.flatMap((l) => (l.here < 0.6 || !l.st ? [] : l.ride ? l.on : l.st))
  const first = below.lines.find((l) => l.ride)?.a
  const weight = (s) => (s.id === visit?.id ? -1 : s === first ? 0 : s.main ? 1 : 2)
  for (const s of all.sort((a, b) => weight(a) - weight(b))) {
    if (s.x < panel() - 30 || s.x > innerWidth + 30) continue
    const text = say(plainName(city.st[s.id]))
    if (named.has(text)) continue
    const main = visit ? s.id === visit.id : s.main
    const px = (main ? (phone() ? 14 : 17) : phone() ? 11.5 : 13) * (visit ? (main ? 1.7 : 1.2) : 1)
    pen(px, main ? 700 : 500)
    const w = ink.measureText(text).width
    // where a passage leaves the hall downwards, the name keeps to its left
    const down_ = below.lines[1].here > 0.6 && below.lines[0].st?.includes(s) && below.lines[1].st?.some((q) => q.twin === s.id && (!below.lines[1].ride || below.lines[1].on.includes(q)))
    const x = clamp(s.x - (down_ ? Math.max(0, w / 2 + 8 - (s.half * 0.45) / metre()) : 0), panel() + w / 2 + 10, innerWidth - w / 2 - 10)
    let y = s.py + 7 + 3 * k
    let ok = free(x - w / 2 - 5, y - 2, w + 10, px + 6)
    if (!ok && main) ok = free(x - w / 2 - 5, (y += px + 8) - 2, w + 10, px + 6)
    if (!ok && main) ok = free(x - w / 2 - 5, (y = s.py - 26 * k - px - 8) - 2, w + 10, px + 6)
    if (!ok) continue
    named.add(text)
    ink.fillStyle = main || s.id === over ? '#fff' : 'rgba(222,229,255,.86)'
    ink.fillText(text, x, y)
    if (s.id === over) ink.fillRect(x - w / 2, y + px + 3, w, 2)
  }
}
let over = null // the station under the pointer
const stopsOut = () => !visit && hand.distance < (trip ? Math.min(2600, frameNow.view.dist * 0.6) : 2600)
const flags = []
let head = { right: 0, bottom: 0 } // the words at the top, kept clear
const covered = (x, y, w = 0) => (y < head.bottom && x < head.right) || (y < (phone() || low() ? 52 : 80) && x + w > innerWidth - (phone() || low() ? 66 : 330)) || y < 0 || x < panel()
function flag(w, text, back, front, tall, square) {
  if (cut.open > 0.5 && cut.gone(w)) return null
  const p = ground(w)
  if (!p[2] || p[0] < panel() - 20 || p[0] > innerWidth + 20 || p[1] < -40 || p[1] > innerHeight + 60) return null
  pen(phone() ? 14 : 15.5, 700)
  const wide_ = ink.measureText(text).width + (square ? 40 : 22)
  const x = clamp(p[0] - 11, panel() + 14, innerWidth - wide_ - 14)
  // up the stem past other plates; where the words are in the way, a shorter stem
  let y = 0
  for (const t of [tall, 30, 14]) {
    y = p[1] - t
    for (let i = 0; i < 4 && boxes.some((b) => x < b[0] + b[2] && b[0] < x + wide_ && y - 30 < b[1] + b[3] && b[1] < y + 4); i++) y -= 36
    if (!covered(x, y - 32, wide_)) break
    y = 0
  }
  if (!y || covered(p[0], p[1])) return null
  boxes.push([x, y - 30, wide_, 34])
  ink.lineCap = 'butt'
  ink.lineWidth = 2
  ink.strokeStyle = back
  ink.beginPath()
  ink.moveTo(p[0], p[1])
  ink.lineTo(p[0], y)
  ink.stroke()
  ink.fillStyle = back
  ink.beginPath()
  ink.arc(p[0], p[1], 4, 0, 7)
  ink.fill()
  const it = [x, y, wide_, text, back, front, square]
  flags.push(it)
  return it
}
function plate([x, y, wide_, text, back, front, square]) {
  pen(phone() ? 14 : 15.5, 700)
  ink.fillStyle = back
  ink.fillRect(x, y - 28, wide_, 28)
  ink.fillStyle = front
  ink.textAlign = 'left'
  ink.textBaseline = 'middle'
  let tx = x + 11
  if (square) {
    // the no entry sign
    ink.fillStyle = '#fff'
    ink.beginPath()
    ink.arc(x + 17, y - 14, 9, 0, 7)
    ink.fill()
    ink.fillStyle = back
    ink.fillRect(x + 11.5, y - 15.8, 11, 3.8)
    ink.fillStyle = front
    tx = x + 32
  }
  ink.fillText(text, tx, y - 13)
}
const RED = '#c8201e'
// with a trip on the map only the sign, its name is a tap away
function noEntry(w) {
  const p = ground(w, 6)
  if (!p[2] || (cut.open > 0.5 && cut.gone(w))) return
  for (const [r, c] of [[9, '#fff'], [7.5, RED]]) {
    ink.fillStyle = c
    ink.beginPath()
    ink.arc(p[0], p[1] - 4, r, 0, 7)
    ink.fill()
  }
  ink.fillStyle = '#fff'
  ink.fillRect(p[0] - 4.5, p[1] - 5.5, 9, 3)
}
const plates = {} // where the two ends of the trip have their names
let tags = [] // matches of what is being typed, where they stand on the screen
// where the bus and the train are at this minute: the quickest bus, the slowest, and you in the tunnel
function whereAt(w, t, all) {
  const at = t * (w.legs.at(-1).t1 / all)
  const l = w.legs.find((x) => at <= x.t1) ?? w.legs.at(-1)
  l.run ??= { pts: l.pts, d: measure(l.pts) }
  return along(l.run, l.run.d.at(-1) * clamp((at - l.t0) / (l.t1 - l.t0 || 1), 0, 1))
}
function riders() {
  if (!trip || crash || visit || clock_.t >= clock_.max || clock_.t <= 0) return
  const { t } = clock_
  const b = trip.busWay
  if (b) {
    if (b.high - b.low > 3 && t < b.high) flag(whereAt(b, t, b.high), T.slow, YELLOW, INK, 22)
    if (t < b.low) flag(whereAt(b, t, b.low), b.high - b.low > 3 ? T.quick : T.bus, YELLOW, INK, 22)
  }
  const l = below.lines.find((x) => x.ride && x.lit > 0 && x.lit < 1)
  if (!l?.a) return
  const e = cut.at(l.a.c + (l.b.c - l.a.c) * l.lit)
  const p = spot(e.u, l.a.y, e.v)
  const text = `${Math.round(t)} ${T.min}`
  pen(phone() ? 14 : 15.5, 700)
  const w = ink.measureText(text).width + 22
  flags.push([clamp(p[0] - w / 2, panel() + 14, innerWidth - w - 14), p[1] - 22 * scale(), w, text, '#fff', INK, false])
}
// once, after the opening: a line is pulled out of the starting point and let go, so you know it can be done
const hintAt = { k: 0 }
function tug() {
  if (!hintAt.k) return
  const p = ground(start.w)
  const edge = plates.start && (p[0] < 0 || p[0] > innerWidth) ? plates.start : null
  if (edge) p.splice(0, 2, edge[0] + (edge[0] ? 0 : edge[2]), edge[1] - 14)
  const [x, y] = [p[0] + hintAt.k * (phone() ? 90 : 170), p[1] - hintAt.k * 26]
  ink.strokeStyle = YELLOW
  ink.lineWidth = 5
  ink.lineCap = 'round'
  ink.beginPath()
  ink.moveTo(p[0], p[1])
  ink.lineTo(x, y)
  ink.stroke()
  ink.fillStyle = INK
  ink.beginPath()
  ink.arc(x, y, 7, 0, 7)
  ink.fill()
}
function drawInk() {
  const d = $('earth').width / innerWidth
  ink.setTransform(d, 0, 0, d, 0, 0)
  ink.clearRect(0, 0, innerWidth, innerHeight)
  ink.globalAlpha = clamp((cut.open - 0.55) / 0.4, 0, 1)
  boxes.length = 0
  halls = []
  if (ink.globalAlpha > 0.01) under()
  ink.globalAlpha = 1
  head = low() ? { right: 0, bottom: 0 } : trip ? $('above').getBoundingClientRect() : { right: $('hint').getBoundingClientRect().right, bottom: 92 }
  if (stopsOut()) {
    ink.fillStyle = INK
    for (const s of city.stops) {
      if (cut.open > 0.5 && cut.gone([s[1], s[2]])) continue
      const p = ground([s[1], s[2]], 2)
      if (!p[2] || p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight || covered(p[0] - 20, p[1] - 40)) continue
      ink.fillStyle = INK
      const h = thumb ? 8 : 6
      ink.fillRect(p[0] - h, p[1] - h, 2 * h, 2 * h)
      ink.fillStyle = YELLOW
      ink.fillRect(p[0] - h + 2, p[1] - h + 2, 2 * h - 4, 2 * h - 4)
    }
  }
  if (crash) {
    const p = ground(crash.w)
    const r = 6 + 5 * (calm.matches ? 0 : Math.exp(-crash.t * 1.4) * 8)
    ink.lineWidth = 3
    ink.strokeStyle = RED
    ink.beginPath()
    ink.arc(p[0], p[1], r, 0, 7)
    ink.stroke()
    flag(crash.w, lang === 'ka' ? crash.name : latin(crash.name), RED, '#fff', 62, true)
  }
  ink.globalAlpha = clamp((world.u.uRise.value - 0.8) / 0.2, 0, 1)
  const near = phone() ? (trip ? 4 : 34) : 54
  if (trip) {
    plates.end = flag(trip.end.w, say(trip.end), trip.shut ? RED : INK, '#fff', near + 18, !!trip.shut)
    plates.start = flag(start.w, say(start), INK, '#fff', near + 18)
  } else if (opened() && !low() && !phone()) {
    tags = []
    ;[...list.keys()].sort((a, b) => (b === picked) - (a === picked)).forEach((i) => {
      const n = flags.length
      flag(list[i].w, say(list[i]), i === picked ? YELLOW : INK, i === picked ? INK : '#fff', near)
      if (flags.length > n) tags.push([...flags.at(-1).slice(0, 3), i])
    })
  } else {
    const name = `${T.here}: ${say(start)}`
    plates.start = flag(start.w, name, INK, '#fff', near + 18)
    // out of sight: a plate at the edge, on the side where it is
    const p = ground(start.w)
    if (cut.open > 0.9 && p[2] && p[1] > 150 && p[1] < innerHeight && (p[0] < panel() || p[0] > innerWidth)) {
      pen(phone() ? 14 : 15.5, 700)
      const left = p[0] < panel()
      const text = left ? `← ${name}` : `${name} →`
      const w = ink.measureText(text).width + 22
      flags.push((plates.start = [left ? panel() : innerWidth - w, p[1], w, text, INK, '#fff', false]))
    }
  }
  if (!trip) tug()
  riders()
  for (const c of opened() && !low() ? [] : CLOSED) {
    if (trip?.shut === c || c.en === trip?.end.en) continue
    if (trip) noEntry(c.w)
    else flag(c.w, say(c), RED, '#fff', near, true)
  }
  flags.splice(0).forEach(plate)
}

// ---------- words ----------
let words = function () {
  document.documentElement.lang = lang
  document.title = T.title
  $('lang').textContent = phone() || low() ? T.brief : T.other
  $('lang').ariaLabel = T.other
  $('lang').lang = lang === 'ka' ? 'en' : 'ka'
  $('ask').lastChild.data = T.ask
  $('to').placeholder = T.hint
  $('hint').textContent = T.type
  $('rideSay').textContent = T.ride
  $('begin').replaceChildren(`${picking === 'start' ? T.now : T.begin}: `, big(say(start)))
  $('begin').disabled = picking === 'start'
  $('cancel').textContent = T.cancel
  $('cancel').hidden = !was && picking !== 'start'
  $('nowName').textContent = T.shut
  $('crash').textContent = T.crash
  $('sketch').textContent = T.sketch
  $('note').textContent = T.note
  $('whole').textContent = T.whole
  $('in').ariaLabel = T.nearer
  $('out').ariaLabel = T.further
}
function tripWords() {
  $('shut').replaceChildren(
    ...CLOSED.map((c) => {
      const li = document.createElement('li')
      const b = Object.assign(document.createElement('button'), { type: 'button', onclick: () => fly({ u: c.w[0], v: c.w[1], high: world.height(...c.w), dist: 1100, az: view.az + 14, pitch: 34 }) })
      b.append(say(c), small(c.until[lang]))
      li.append(b)
      return li
    }),
  )
  if (!trip) return
  const ends = [['start', start], ['end', trip.end]].map(([w, p]) => Object.assign(document.createElement('button'), { type: 'button', textContent: say(p), onclick: () => leave(w, true) }))
  const away = Object.assign(document.createElement('button'), { type: 'button', className: 'away', textContent: '×', ariaLabel: T.again, title: T.again, onclick: () => (testing ? leave('end') : (location.hash = '')) })
  $('ends').replaceChildren(ends[0], small(' – '), ends[1], away)
  const b = trip.busWay
  const s = trip.sure
  const legs = s?.legs.filter((l) => l.how === 'metro') ?? []
  const stuck = crash?.stage === 'stuck' || (crash && !b)
  const feet = b ? onFoot(b) : 0
  const last = b?.legs.at(-1)
  $('busSay').textContent = stuck
    ? T.busStuck
    : !b
      ? T.busNone
      : crash?.stage === 'round'
        ? T.busRound
        : trip.shut
          ? T.busShut(Math.max(1, last.how === 'foot' ? Math.round(last.t1 - last.t0) : 1))
          : [legs.length && !s.bus ? T.busLine(b.low, b.high, s.high) : T.busLine(0, 0, null), feet > 4 ? T.busFoot(feet) : ''].join(' ').trim()
  $('busName').textContent = T.bus
  $('metroName').textContent = !s ? T.metroNone : legs.length ? (s.bus ? T.metroBus : T.metro) : T.foot
  if (legs.length) {
    const swap = legs.some((l) => new Set(l.ids.map((i) => city.st[i].l)).size > 1)
    const w = onFoot(s)
    const line = [T.change[+swap], ...(w ? [T.metroFoot(w)] : [])].join(', ')
    $('metroSay').textContent = crash ? T.same : (lang === 'en' ? line[0].toUpperCase() + line.slice(1) : line) + '.'
  } else $('metroSay').textContent = !s ? '' : trip.feet && s.high <= 12 ? T.footLine : ''
  $('metro').classList.toggle('same', stuck)
  $('busTime').ariaHidden = 'true'
  const min = (w) => `${span(w)} ${T.min}`
  $('minute').max = clock_.max
  $('minute').value = clock_.max
  $('brief').replaceChildren(T.bus, ' ', big(stuck ? T.stuck : b ? min(b) : '–'), ...(s ? [document.createElement('br'), legs.length ? (s.bus ? T.metroBus : T.metro) : T.foot, ' ', big(min(s))] : []))
  $('crash').hidden = !b
  $('say').textContent = `${say(start)} – ${say(trip.end)}. ${b || stuck ? `${T.bus} ${stuck ? T.stuck : min(b)}. ` : ''}${$('busSay').textContent} ${s ? `${$('metroName').textContent} ${min(s)}. ${$('metroSay').textContent}` : T.metroNone}`
}
{
  const plainWords = words
  words = () => {
    plainWords()
    tripWords()
  }
}
$('lang').onclick = () => {
  lang = lang === 'ka' ? 'en' : 'ka'
  T = { ...WORDS[lang], ask: picking === 'start' && !trip ? WORDS[lang].from : WORDS[lang].ask }
  if (crash?.lines) {
    $('log').querySelectorAll('p').forEach((x, i) => (x.lastChild.textContent = T.log[i](lang === 'ka' ? crash.name : latin(crash.name))))
    if ($('open')) $('open').textContent = T.clear
  }
  $('stop').hidden = true
  words()
  if (trip) times()
  stand()
}

// ---------- finding a place ----------
const known = []
{
  const box = world.u.uBox.value
  const seen = new Set()
  const add = (p) => {
    const name = tidy(p.ka).replace(/^მეტრო /, '')
    const [u, v] = [p.w[0] - box.x, p.w[1] - box.y]
    // coaches to other countries, and stops past the edge of the map, are left out
    if (seen.has(name) || /^(Bus |Georgian Bus|Metro Bus|Vanilla)/.test(p.ka) || Math.min(u, v, box.z - u, box.w - v) < 900) return
    seen.add(name)
    known.push(p)
  }
  ;['Rustaveli', 'State University', 'Didube', 'Station Square 1', 'Varketili'].forEach((n) => add({ ...station(n), kind: 'metro' }))
  city.places.forEach((p) => !['Station Square', 'Isani', 'Didube', 'Varketili', 'State University'].includes(p.en) && add(p))
  city.st.forEach((s) => add({ ...plainName(s), kind: 'metro' }))
  city.stops.forEach(([ka, x, y, n]) => add({ ka, w: [x, y], n, kind: 'stop' }))
}
const seek = openFinder(known)
let list = []
let picked = 0
function search() {
  const other = picking === 'start' ? was?.end.n : start.n
  list = (seek($('to').value, 8) ?? known.slice(0, 8)).filter((p) => p.n !== other && (picking !== 'start' || p.n !== start.n)).slice(0, low() ? 4 : 6)
  picked = 0
  arrowed = false
  $('found').hidden = false
  $('to').setAttribute('aria-expanded', 'true')
  paint()
  if ($('to').value) peek()
}
function paint() {
  $('found').replaceChildren(
    ...(list.length
      ? list.map((p, i) => {
          const li = Object.assign(document.createElement('li'), { role: 'option', id: `f${i}`, ariaSelected: String(i === picked) })
          li.append(say(p), ...(p.kind ? [small(T.kind[p.kind])] : []))
          li.onpointerdown = (e) => {
            e.preventDefault()
            pick(i)
          }
          return li
        })
      : [Object.assign(document.createElement('li'), { role: 'option', ariaDisabled: 'true', className: 'none', textContent: T.noFind })]),
  )
  $('to').setAttribute('aria-activedescendant', list.length ? `f${picked}` : '')
  inscribe()
  redraw()
}
// what is typed is written into the land, with the rest of the first match in a lighter tone
function inscribe() {
  const q = $('to').value
  if ((!q && !arrowed) || low()) return
  const el = $('typed')
  const name = list[picked] ? say(list[picked]) : ''
  const rest = name.toLowerCase().startsWith(q.toLowerCase()) ? name.slice(q.length) : ''
  const el2 = document.createElement('span')
  el2.className = 'rest'
  el2.textContent = arrowed ? '' : rest
  el.replaceChildren(arrowed && name ? name : q, Object.assign(document.createElement('i'), { className: 'caret' }), el2)
  const full = parseFloat(getComputedStyle($('ask')).fontSize)
  const box = $('ask').getBoundingClientRect()
  el.style.fontSize = `${full}px`
  const px = Math.max(26, full * Math.min(1, (innerWidth - 2 * box.left - full * 0.1) / el.scrollWidth))
  el.style.fontSize = `${px}px`
  el.style.setProperty('--stand', `${box.bottom - px * 1.02}px`)
}
let arrowed = false // chosen with the arrow keys, the name stands there in full
const opened = () => !$('found').hidden
let peeked = false
// a match you can't see from here: the ground slides until it is in view
function peek() {
  const p = list[picked]
  if (!p || trip || visit || phone() || low() || !frameNow || flight?.wide === false) return
  const q = ground(p.w)
  if (!cut.gone(p.w) && q[2] && q[0] > innerWidth * 0.06 && q[0] < innerWidth * 0.94) return
  peeked = true
  const v = { ...frameNow.view, u: clamp(p.w[0], -6800, 6400), v: Math.min(frameNow.view.v, p.w[1] - 420) }
  fly(v, { sec: 1.1, lift: 0, knife: cut.shape([v.u, v.v], 0, () => 0) })
  stand(v)
}
const shutList = () => {
  if (peeked && !trip) {
    fly(frameNow.view, { sec: 1.1, lift: 0, knife: frameNow.knife })
    stand()
  }
  peeked = arrowed = false
  $('found').hidden = true
  $('to').setAttribute('aria-expanded', 'false')
}
function pick(i) {
  if (!list[i]) return
  const p = list[i]
  peeked = false
  shutList()
  $('to').blur()
  choose(p)
}
$('to').oninput = $('to').onclick = search
$('to').onfocus = () => hush || search()
$('to').onblur = shutList
$('to').onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    picked = clamp(picked + (e.key === 'ArrowDown' ? 1 : -1), 0, list.length - 1)
    arrowed = true
    paint()
    peek()
  } else if (e.key === 'Escape') {
    if ($('found').hidden) callOff()
    shutList()
  }
}
$('find').onsubmit = (e) => {
  e.preventDefault()
  pick(picked)
}
$('begin').onclick = () => leave('start')
$('cancel').onclick = callOff
$('crash').onclick = makeCrash
$('whole').onclick = comeBack
const zoom = (k) => {
  readView()
  // on a trip, closer means closer to the crash, or to where you're going
  const aim = crash?.w ?? trip?.end.w
  if (aim && k < 1) {
    view.u += (aim[0] - view.u) * 0.6
    view.v += (aim[1] - view.v) * 0.6
  }
  const to = { ...view, dist: clamp(view.dist * k, 300, 44000) }
  readView()
  fly(to, { sec: 0.75, lift: 0 })
}
$('in').onclick = () => zoom(0.55)
$('out').onclick = () => zoom(1.8)

const placeName = (n) => {
  const p = city.at(n)
  return city.nameAt(n) ?? city.stops.map((s) => ({ s, d: Math.hypot(s[1] - p[0], s[2] - p[1]) })).sort((a, b) => a.d - b.d)[0].s[0]
}
// one plate for whatever you tap: its name, how long it takes, and two buttons
let before = null
function openPlate(p, aside) {
  const el = $('stop')
  const shut = closedAt(p)
  const t = p.n === start.n ? null : plan(p)
  const times = document.createElement('dl')
  for (const [name, w] of [[T.bus, t?.busWay], [t?.feet ? T.foot : t?.sure?.bus ? T.metroBus : T.metro, t?.sure]])
    if (w) times.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: `${span(w)} ${T.min}` }))
  const button = (className, textContent, as) => Object.assign(document.createElement('button'), { type: 'button', className, textContent, onclick: () => ((el.hidden = true), choose(p, as)) })
  el.replaceChildren(
    Object.assign(big(say(p)), { id: 'stopName' }),
    ...(shut ? [Object.assign(document.createElement('p'), { className: 'shut', textContent: T.noStop })] : []),
    ...(t ? [Object.assign(document.createElement('p'), { textContent: `${T.begin}: ${say(start)}` }), times] : []),
    ...(t && picking === 'end' && p.n !== trip?.end.n ? [button('go', T.go, 'end')] : []),
    ...(t && (picking === 'start' || p.n !== trip?.end.n) ? [button(picking === 'start' ? 'go' : 'off', T.off, 'start')] : []),
    Object.assign(document.createElement('button'), { type: 'button', className: 'shutit', textContent: '×', ariaLabel: T.close, onclick: shutPlate }),
  )
  before = document.activeElement
  el.hidden = false
  // beside the hall it belongs to, or next to the place you tapped
  if (aside) {
    el.style.left = `${phone() ? innerWidth - 290 : panel() + ($('home').offsetParent ? $('home') : $('above')).offsetLeft}px`
    el.style.top = `${phone() ? 118 : low() ? 56 : 190}px`
    return el.querySelector('button').focus({ preventScroll: true })
  }
  const q = ground(p.w)
  el.style.left = `${clamp(q[0] - 140, panel() + 10, innerWidth - 290)}px`
  el.style.top = `${clamp(q[1] + 18, 10, innerHeight - el.offsetHeight - 12)}px`
  el.querySelector('button').focus({ preventScroll: true })
}
function shutPlate() {
  if ($('stop').hidden) return
  $('stop').hidden = true
  before?.focus?.({ preventScroll: true })
}
addEventListener('keydown', (e) => e.key === 'Escape' && shutPlate())
function hit(x, y) {
  const from = cam.position
  V.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam).sub(from).normalize()
  const step = Math.max(6, hand.distance / 260)
  for (let d = hand.distance * 0.2; d < 40000; d += step) {
    const [u, h, v] = [from.x + V.x * d, from.y + V.y * d, -(from.z + V.z * d)]
    if (h > world.height(u, v)) continue
    return cut.open > 0.5 && cut.gone([u, v]) ? null : [u, v]
  }
  return null
}
// ---------- pulling a trip out of the city, and running through it ----------
const lip = () => innerHeight / 2 + shift + 12
const calmNear = () => document.body.classList.contains('near')
function pinAt(x, y) {
  if (visit || crash || calmNear() || low()) return null
  const reach_ = thumb ? 32 : 22
  const on = (w) => {
    const p = ground(w)
    return p[2] && Math.hypot(p[0] - x, p[1] - y) < reach_
  }
  // by the plate as well, and by the one at the edge when the place itself is out of sight
  const by = (t) => t && x > t[0] - 6 && x < t[0] + t[2] + 6 && y > t[1] - 36 && y < t[1] + 8
  if (trip) return on(trip.end.w) || by(plates.end) ? 'end' : on(start.w) || by(plates.start) ? 'start' : null
  return on(start.w) || by(plates.start) ? 'start' : null
}
const tagAt = (x, y) => (opened() && !trip ? tags.find(([a, b, w]) => x > a - 4 && x < a + w + 4 && y > b - 34 && y < b + 8) : null)
function pullTo(x, y) {
  const w = hit(x, y)
  if (!w) return
  const n = city.near(...w)
  if (n === pull.n) return
  const at = city.at(n)
  if (Math.hypot(at[0] - w[0], at[1] - w[1]) > Math.max(300, 30 * metre())) return
  pull.n = n
  const p = { ka: placeName(n), w: at, n }
  const [a, b] = pull.which === 'start' && pull.was ? [p, pull.was.end] : [start, p]
  if (a.n === b.n) return
  const t = plan(b, a)
  if (!t.busWay && !t.sure) return
  pull.trip = t
  trip = t
  if (pull.which === 'start' && pull.was) start = a
  gsap.killTweensOf(clock_)
  clock_.max = clock_.t = Math.max(t.busWay?.high ?? 0, t.sure?.high ?? 0, 1)
  counting = null
  document.body.classList.add('trip', 'pull')
  drawTrip()
  below.ride(rides(t), true)
  words()
  gsap.killTweensOf(shown)
  times('now')
  if (!pull.stood) stand()
  pull.stood = true
}
function pullEnd(keep) {
  const p = pull
  pull = null
  hand.enabled = true
  canvas.classList.remove('held')
  document.body.classList.remove('pull')
  if (!p.trip) return
  const { start: a, end: b } = p.trip
  trip = null
  if (keep) {
    start = a
    return go(b)
  }
  start = p.begin
  if (p.was) go(p.was.end)
  else leave('end')
}
function run(t) {
  gsap.killTweensOf(clock_)
  counting = null
  clock_.t = clamp(t, 0, clock_.max)
}
const runOn = () => gsap.to(clock_, { t: clock_.max, duration: calm.matches ? 0 : 0.5 + 0.9 * (1 - clock_.t / clock_.max), ease: 'power2.inOut' })
function scrubTo(x) {
  const on = below.lines.filter((l) => l.ride && l.a).flatMap((l) => [l.a, l.b]).map((q) => {
    const e = cut.at(q.c)
    return spot(e.u, q.y, e.v)[0]
  })
  const [a, b] = on.length ? [Math.min(...on), Math.max(...on)] : [innerWidth * 0.25, innerWidth * 0.9]
  const flip = trip.start.w[0] * cut.ax[0] + trip.start.w[1] * cut.ax[1] > trip.end.w[0] * cut.ax[0] + trip.end.w[1] * cut.ax[1]
  const k = clamp((x - a) / (b - a || 1), 0, 1)
  run((flip ? 1 - k : k) * (trip.sure?.high ?? clock_.max))
}
$('minute').oninput = (e) => run(+e.target.value)
$('minute').onblur = () => trip && runOn()
let scrub = null
addEventListener('pointerdown', (e) => {
  if (e.target !== canvas || e.button || pull || scrub) return
  const [x, y] = [e.clientX, e.clientY]
  const tag = tagAt(x, y)
  const pin = !tag && pinAt(x, y)
  const under_ = !tag && !pin && trip && !visit && !crash && !calmNear() && !low() && y > lip()
  if (!tag && !pin && !under_) return
  e.preventDefault()
  e.stopPropagation()
  if (tag) return pick(tag[3])
  $('stop').hidden = true
  hand.enabled = false
  try {
    canvas.setPointerCapture(e.pointerId)
  } catch {
    // a pointer made by a test has nothing to hold
  }
  if (pin) pull = { which: pin, x, y, id: e.pointerId, was: trip, begin: start, shift, n: -1 }
  else scrub = { x, y, id: e.pointerId, on: false }
  canvas.classList.add('held')
}, true)
addEventListener('pointermove', (e) => {
  const it = pull ?? scrub
  if (!it || e.pointerId !== it.id) return
  it.on ||= Math.hypot(e.clientX - it.x, e.clientY - it.y) > 7
  if (!it.on) return
  it.to = [e.clientX, e.clientY]
}, true)
const letGo = (e, keep) => {
  const it = pull ?? scrub
  if (!it || e.pointerId !== it.id) return
  e.stopPropagation()
  if (pull) {
    if (it.to && keep) pullTo(...it.to)
    pullEnd(keep && it.on)
  } else {
    scrub = null
    hand.enabled = true
    canvas.classList.remove('held')
    if (it.on) runOn()
  }
  if (!it.on && keep) tap(e.clientX, e.clientY)
}
addEventListener('pointerup', (e) => letGo(e, true), true)
addEventListener('pointercancel', (e) => letGo(e, false), true)
addEventListener('keydown', (e) => e.key === 'Escape' && pull && pullEnd(false), true)
// once a frame, however often the finger reports
function follow(dt) {
  if (pull?.to) {
    pullTo(...pull.to)
    // held at the edge of the window, the city slides along
    const side = pull.to[0] < 44 ? -1 : pull.to[0] > innerWidth - 44 ? 1 : 0
    if (side && !flight && Math.abs(view.u + side * 60) < 6800) {
      view.u += side * hand.distance * 0.3 * dt * cut.ax[0]
      view.v += side * hand.distance * 0.3 * dt * cut.ax[1]
      look()
    }
  }
  if (scrub?.to) {
    scrubTo(scrub.to[0])
    scrub.to = null
  }
}

let down = null
canvas.addEventListener('pointerdown', (e) => {
  down = [e.clientX, e.clientY, e.pointerId]
  canvas.classList.add('held')
})
addEventListener('pointerup', (e) => {
  canvas.classList.remove('held')
  if (!down || e.pointerId !== down[2] || e.target !== canvas) return (down = null)
  const still = Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7
  down = null
  if (still) tap(e.clientX, e.clientY)
})
// a hall, or the name under it
function hallAt(x, y) {
  const st = halls.map((h) => ({ h, d: Math.hypot(Math.max(0, Math.abs(h.x - x) - h.half), Math.max(0, Math.abs(h.y + 10 - y) - h.tall - 10)), c: Math.abs(h.x - x) })).filter((q) => q.d < (thumb ? 14 : 6)).sort((a, b) => a.d - b.d || a.c - b.c)[0]
  return st ? st.h.id : null
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.buttons) return
  const tag = tagAt(e.clientX, e.clientY)
  if (tag && tag[3] !== picked) {
    picked = tag[3]
    paint()
  }
  over = hallAt(e.clientX, e.clientY)
  canvas.style.cursor = tag || over !== null ? 'pointer' : pinAt(e.clientX, e.clientY) ? 'grab' : trip && !visit && !crash && !calmNear() && e.clientY > lip() ? 'ew-resize' : ''
})
const thumb = matchMedia('(pointer: coarse)').matches
function tap(x, y) {
  if (!$('stop').hidden) return shutPlate()
  const close = (arr, w) => arr.map((s) => ({ s, p: ground(w(s)) })).map(({ s, p }) => ({ s, d: Math.hypot(p[0] - x, p[1] - y) })).sort((a, b) => a.d - b.d)[0]
  if (stopsOut()) {
    const { s, d } = close(city.stops, (s) => [s[1], s[2]])
    if (d < (thumb ? 28 : 20)) return openPlate({ ka: s[0], w: [s[1], s[2]], n: s[3] })
  }
  const hall = hallAt(x, y)
  if (hall !== null) {
    openPlate(plainName(city.st[hall]), true)
    return goTo(hall)
  }
  const w = hit(x, y)
  if (!w) return
  const n = city.near(...w)
  const p = city.at(n)
  if (Math.hypot(p[0] - w[0], p[1] - w[1]) > Math.max(120, 45 * metre())) return
  openPlate({ ka: placeName(n), w: p, n })
}
canvas.addEventListener('wheel', () => ($('stop').hidden = true), { passive: true })
canvas.onkeydown = (e) => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
  if (m) {
    e.preventDefault()
    hand.truck(m[0] * hand.distance * 0.08, 0, !calm.matches)
    hand.forward(m[1] * hand.distance * 0.08, !calm.matches)
  } else if (e.key === '+' || e.key === '=') zoom(0.7)
  else if (e.key === '-') zoom(1.4)
  else if (e.key === 'Escape') $('stop').hidden = true
}
addEventListener('resize', () => {
  size()
  words()
  if (!frameNow) return
  visit = null
  document.body.classList.remove('visit')
  frameNow = trip ? tripFrame(trip) : homeFrame()
  settle()
  swing?.kill()
  cut.put(frameNow.knife)
  if (!flight) {
    Object.assign(view, frameNow.view)
    look()
  }
})

// how far below the middle of the window the ground is cut
const lowest = () => Math.min(...['now', 'metro', 'side'].map((id) => $(id).getBoundingClientRect()).filter((r) => r.height).map((r) => r.top))
function target() {
  if (visit) return -innerHeight * 0.02
  if (pull) return pull.shift
  const foot = low() ? innerHeight - 12 : phone() || !trip ? lowest() - (phone() ? 0 : 6) : innerHeight - 122
  const roomy = foot - deepest() - (phone() ? 40 : 46) - innerHeight / 2
  return Math.min((phone() ? 0.05 : trip ? 0.14 : 0.1) * innerHeight, Math.max(roomy, -innerHeight * 0.14))
}
// The big words stand behind the ridge: high enough to read, low enough that the hills cut off their feet.
const signs = { ask: openSign(world, renderer), time: openSign(world, renderer) }
signs.ask.up = 1
const words_ = () => (low() ? null : trip ? $('busTime') : $('ask'))
const redraw = () => {
  if (low()) return
  if (trip) signs.time.draw($('busTime'))
  else signs.ask.draw(($('to').value || arrowed) && !visit ? $('typed') : $('ask'))
}
const BEHIND = 6900 // metres past the middle of the view
let swapping = false // one word sets before the next one rises
const eye = new THREE.PerspectiveCamera()
// how high the first ridge reaches on the screen, seen from v, across the width of the words
function skyline(v, left, wide_, step = 1) {
  const [a, p] = [(v.az * Math.PI) / 180, (v.pitch * Math.PI) / 180]
  const flat = Math.cos(p) * v.dist
  eye.copy(cam)
  eye.position.set(v.u - Math.sin(a) * flat, v.high + Math.sin(p) * v.dist, -(v.v - Math.cos(a) * flat))
  eye.lookAt(v.u, v.high, -v.v)
  eye.setViewOffset(innerWidth, innerHeight, -aside() / 2, -target(), innerWidth, innerHeight)
  eye.updateMatrixWorld()
  const { u0, v0, g, n } = world.wide
  const tops = new Float32Array(24).fill(innerHeight)
  const ahead = [Math.sin(a), Math.cos(a)]
  for (let i = 0; i < n; i += step)
    for (let j = 0; j < n; j += step) {
      const [u, q] = [u0 + g * i, v0 + g * j]
      const deep = (u - v.u) * ahead[0] + (q - v.v) * ahead[1]
      if (deep > BEHIND || deep < 0) continue
      V.set(u, world.height(u, q), -q).project(eye)
      const k = Math.floor(((((V.x + 1) / 2) * innerWidth - left) / wide_) * 24)
      if (V.z < 1 && k >= 0 && k < 24) tops[k] = Math.min(tops[k], ((1 - V.y) / 2) * innerHeight)
    }
  return [...tops].sort((x, y) => x - y)[4]
}
const place_ = () => {
  const el = words_()
  const box = el?.getBoundingClientRect()
  if (!box?.width) return null
  const px = parseFloat(getComputedStyle(el).fontSize)
  return { el, px, left: box.left, wide: trip ? px * 3.8 : box.width, tall: box.height, top: trip ? $('above').getBoundingClientRect().bottom + px * 0.12 : phone() ? 112 : 104 }
}
function stand(v = frameNow.view) {
  const w = place_()
  if (!w) return
  const y = skyline(v, w.left, w.wide) - w.tall + w.px * (trip ? 0.12 : 0.16)
  w.el.style.setProperty('--stand', `${Math.round(Math.max(w.top, y))}px`)
  if (!trip) {
    const box = w.el.getBoundingClientRect()
    $('home').style.setProperty('--stand', `${box.top}px`)
    $('home').style.setProperty('--tall', `${box.height}px`)
    inscribe()
  }
  redraw()
}
// In a low window the camera stoops until the words have sky to stand in.
function settle(v = frameNow.view) {
  const w = place_()
  const free = () => skyline(v, w.left, w.wide, 3) >= w.top + w.tall * 0.84
  if (w) {
    while (v.pitch > 9 && !free()) v.pitch--
    for (let i = 0; i < 9 && !free(); i++) v.dist *= 1.06
  }
  stand(v)
}

// ---------- every frame ----------
let last = performance.now()
let slow = 0
let reach = phone() ? 16000 : 26000 // how far every single house is drawn
const steady = { n: 0, t: 0 }
function frame(ms, blind) {
  const real = Math.min(0.25, (ms - last) / 1000)
  const dt = Math.min(0.05, real)
  last = ms
  const now = ms / 1000
  // left alone, the camera leans slowly from side to side, so you see how deep it all goes
  if (flight || down || !frameNow || cut.open < 0.99) lean = still = 0
  else if (!calm.matches && !resting && (still += dt) > 0) {
    const now_ = 0.045 * Math.sin(still * 0.2) * Math.min(1, still / 6)
    hand.rotate(now_ - lean, 0, false)
    lean = now_
  }
  hand.update(dt)
  if (!flight) readView()
  // close by, the ground closes again
  const want = flight ? +flight.wide : hand.distance < frameNow.view.dist * 0.42 ? 0 : 1
  if (!sweep?.isActive() && cut.open !== want) {
    const step = calm.matches ? 1 : dt * 1.5
    cut.open = want > cut.open ? Math.min(1, cut.open + step) : Math.max(0, cut.open - step)
  }
  document.body.classList.toggle('near', want === 0 && !flight)
  document.body.classList.toggle('closed', cut.open < 0.8)
  $('below').inert = !low() && (cut.open < 0.8 || (want === 0 && !flight))
  // the ground line sits where the tunnel still clears the words below it
  const goal = target() * clamp(cut.open, 0, 1)
  shift += (goal - shift) * Math.min(1, calm.matches ? 1 : dt * 4)
  document.body.style.setProperty('--cut', `${Math.round(innerHeight / 2 + shift)}px`)
  cam.near = Math.max(20, hand.distance * 0.04)
  cam.far = Math.max(48000, hand.distance * 5)
  slide += ((hand.distance < frameNow.view.dist * 0.42 && !flight ? panel() : aside()) - slide) * Math.min(1, calm.matches ? 1 : dt * 4)
  cam.setViewOffset(innerWidth, innerHeight, -slide / 2, -shift, innerWidth, innerHeight)
  cam.updateMatrixWorld()
  if (crash) tellCrash(dt)
  const m = metre()
  cut.draw()
  const mid = cut.along([view.u, view.v])
  below.update({ m, up: m / Math.cos((view.pitch * Math.PI) / 180), mid, half: (hand.distance * wide()) / 2, now, dt, still: calm.matches, dips: dips(), size: scale(), gap: phone() ? 15 : 30 })
  world.u.uFar.value = Math.max(hand.distance, 5200)
  world.u.uTime.value = now
  const flat = clamp(0.52 / Math.sin((Math.max(view.pitch, 5) * Math.PI) / 180), 1, 2.1) // seen from low down a line on the ground looks thinner
  for (const l of lines) l.userData.own.uW.value = Math.max(4, l.userData.wide * m * flat)
  follow(dt)
  if (trip) raceNow()
  counting?.()
  drive(now, dt)
  const far = hand.distance + BEHIND * Math.cos((view.pitch * Math.PI) / 180)
  const sky = !low() && !visit && (want === 1 || flight)
  const typing = document.activeElement === $('to')
  signs.ask.update(cam, far, +(sky && !trip), calm.matches ? null : dt, calm.matches || (now * (typing ? 1 : 0.62)) % 1 < 0.55 ? 1 : 0)
  signs.time.update(cam, far, +(sky && !!trip && !swapping), calm.matches ? null : dt, 0)
  world.lod(cam, reach, hand.distance)
  if (!blind) renderer.render(world.scene, cam)
  drawInk()
  // step the sharpness down where frames come late, and leave it there
  steady.n++
  steady.t += real
  if (steady.n === 50) {
    slow = steady.t / 50 > 0.029 ? slow + 1 : 0
    if (slow > 1) {
      slow = 0
      if (sharp > 1) {
        sharp = Math.max(1, sharp * 0.8)
        renderer.setPixelRatio(sharp)
        renderer.setSize(innerWidth, innerHeight, false)
      } else reach = Math.max(3500, reach * 0.7)
    }
    steady.n = steady.t = 0
  }
  if (!byHand) requestAnimationFrame(frame)
}
if (byHand) {
  gsap.ticker.remove(gsap.updateRoot)
  gsap.updateRoot(0)
  last = 0
}
size()
frameNow = homeFrame()
cut.put(frameNow.knife)
Object.assign(view, frameNow.view)
look()
words()
settle()
Object.assign(view, frameNow.view)
look()
document.fonts.load('780 condensed 100px "Noto Georgian"', 'სად 37').then(() => stand())
if (calm.matches) cut.open = 1
else {
  // It starts as the bare line of a section. The camera rises over it, and the city comes up out of the ground.
  world.u.uDay.value = 0.35
  world.u.uRise.value = 0
  cut.open = 1
  for (const l of below.lines) l.here = 0
  gsap.to(world.u.uDay, { value: 1, duration: 2.8, ease: 'power1.out' })
  gsap.to(world.u.uRise, { value: 1, duration: 2.6, ease: 'none', delay: 0.1 })
  const v = frameNow.view
  hand.maxPolarAngle = 1.56
  Object.assign(view, { ...v, pitch: 2.5, az: -9, dist: v.dist * 0.82, high: v.high + 40 })
  look()
  fly(v, { sec: 3.1, lift: 0 })
  flight.then(() => (hand.maxPolarAngle = 1.42))
  gsap.timeline({ delay: 4 }).to(hintAt, { k: 1, duration: 0.9, ease: 'power2.inOut' }).to(hintAt, { k: 0, duration: 0.8, ease: 'back.in(1.6)', delay: 0.25 })
}
addEventListener('hashchange', () => location.hash !== hashNow && ((hashNow = location.hash), readHash()))
readHash()
requestAnimationFrame((t) => {
  document.body.classList.add('ready')
  if (byHand) return
  last = t
  frame(t)
})
if (testing) Object.assign(window, { page: { hand, cut, view, fly, city, world, renderer, below, goTo, comeBack, state: () => ({ trip, crash, frameNow, flight: !!flight, halls, clock: { t: clock_.t, max: clock_.max } }), choose, known, say, closedAt, pin: () => ground(start.w), tick(ms, blind) {
      gsap.updateRoot(ms / 1000)
      frame(ms, blind)
    } } })
