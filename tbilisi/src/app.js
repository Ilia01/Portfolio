// Where to? One picture of the city, one line to type in, and two bars that answer.
import gsap from 'gsap'
import { openCity } from './city.js'
import { openFinder } from './find.js'
import { clamp, openView } from './view.js'
import { along, measure } from './ways.js'
import { WORDS, latin, tidy } from './words.js'

const $ = (id) => document.getElementById(id)
const [INK, YELLOW, RED] = ['#131f5c', '#ffc21a', '#c8201e']
const FONT = '"Noto Georgian", sans-serif'
const calm = matchMedia('(prefers-reduced-motion: reduce)')
let lang = /[?&]en\b/.test(location.search) || (!navigator.language.startsWith('ka') && localStorage.getItem('lang') === 'en') ? 'en' : 'ka'
let T = WORDS[lang]

const canvas = $('city')
const panel = $('panel')
const [city, more, tiles] = await Promise.all([openCity(), fetch('/tbilisi/details.json').then((r) => r.json()), fetch('/tbilisi/p/tiles.json').then((r) => r.json())])
const wide = () => innerWidth > 760
const cover = { t: 0, b: 0 }
const mind = () => {
  Object.assign(cover, { t: wide() ? 0 : 44, b: panel.offsetHeight })
  document.body.style.setProperty('--panel', `${cover.b}px`)
}
mind()
const view = await openView(canvas, { sets: tiles, room: () => cover })
const { pen, onto, from, at, see } = view

// ---------- places ----------
const plain = (s) => ({ ...s, ka: s.ka.replace(/ \d$/, ''), en: s.en.replace(/ \d$/, '') })
const place = (en) => city.st.map(plain).find((s) => s.en === en)
const say = (p) => (lang === 'en' ? (p.en || latin(tidy(p.ka))) : tidy(p.ka))
const inside = ([u, v]) => u > -9000 && u < 8600 && v > -11000 && v < 6000
const areas = more.areas.map(([ka, en, u, v]) => ({ ka, en, w: [u, v], n: city.near(u, v), kind: 'area' })).filter((a) => inside(a.w))
const known = [...new Map([
  ...city.st.map((s) => ({ ...plain(s), kind: 'metro' })), ...areas, ...city.places,
  ...city.stops.map(([ka, u, v, n]) => ({ ka, w: [u, v], n, kind: 'stop' })),
].map((p) => [tidy(p.ka).replace(/^მეტრო /, ''), p]).reverse()).values()].reverse().filter((p) => /[\u10d0-\u10fa]/.test(p.ka) && inside(p.w))
let finder = null // made when somebody first goes to type
const find = (text, most) => (finder ??= openFinder(known))(text, most)
for (const p of [...city.st, ...areas]) p.at = onto(p.w)

// ---------- the hour ----------
// How full the streets are, from 0 to 1. Made up until there are real bus positions to learn it from.
const jamAt = (h) => {
  const hill = (x, w, tall) => tall * Math.exp(-(((h - x) / w) ** 2))
  return clamp(hill(9.2, 1.3, 0.82) + hill(13.8, 2.6, 0.4) + hill(18.4, 1.8, 0.98) + 0.05, 0, 1)
}
const dusk = (h) => {
  const s = (a, b) => ((x) => x * x * (3 - 2 * x))(clamp((h - a) / (b - a), 0, 1))
  return Math.max(s(17.2, 18.8), 1 - s(7, 8.4))
}
const now = () => {
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Tbilisi', hour: '2-digit', minute: '2-digit' }).split(':').map(Number)
  return h < 6 ? 9 : h + m / 60
}
let hour = +(location.search.match(/[?&]h=([\d.]+)/)?.[1] ?? now())
let night = dusk(hour)
const clockText = (h) => `${String(Math.floor(h + 1e-6) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`

// ---------- the trip ----------
let start = place('Isani')
let trip = null
const shut = [] // closed streets: where, which stretches, what it costs
const gone = () => new Set(shut.flatMap((c) => [...c.edges]))
const onFoot = (w) => w.legs.filter((l) => l.how === 'foot').reduce((s, l) => s + l.t1 - l.t0, 0)
function plan(end, h = hour) {
  const go = (o) => city.way(start.n, end.n, { shut: gone(), jam: jamAt(h), ...o })
  let bus = go({ metro: false })
  if (bus && !bus.bus) bus = null
  const fits = (w) => w?.metro && onFoot(w) <= Math.min(25, w.high * 0.45)
  let metro = [go({ bus: false }), go({ careful: true })].find(fits) ?? null
  let feet = go({ bus: false, metro: false })
  if (!feet || feet.high > 20 || (metro && metro.high <= feet.high)) feet = null
  return { end, bus, metro: feet ?? metro, feet: !!feet }
}
// each leg as it lies on the picture
function lay(w) {
  for (const l of w?.legs ?? []) {
    const d = measure(l.pts)
    const n = Math.max(1, Math.ceil(d.at(-1) / 40))
    const r = { pts: l.pts, d }
    l.see = l.pts.length < 2 ? [onto(l.pts[0])] : Array.from({ length: n + 1 }, (_, i) => onto(along(r, (i / n) * d.at(-1))))
    l.run = { pts: l.see, d: measure(l.see) }
  }
}
const race = { t: 0, max: 1 }
const mid = (w) => (w.low + w.high) / 2
function set(t, fresh) {
  trip = t
  if (t) {
    lay(t.bus)
    lay(t.metro)
    race.max = Math.max(t.bus ? mid(t.bus) : 0, t.metro ? mid(t.metro) : 0, 1)
    if (fresh) t.scale = Math.max(plan(t.end, 18.4).bus?.high ?? 0, t.metro?.high ?? 0, 20) * 1.05
  }
  document.body.classList.toggle('trip', !!t)
  gsap.killTweensOf(race)
  race.t = 0
  if (t && calm.matches) race.t = race.max
  else if (t) gsap.to(race, { t: race.max, duration: clamp(race.max * 0.09, 2, 6), ease: 'none', delay: fresh ? 0.5 : 0.1 })
  words()
  mind()
  view.stir()
}
function go(end) {
  if (!end || end.n === start.n) return
  set(plan(end), true)
  const all = [trip.bus, trip.metro].flatMap((w) => w?.legs.flatMap((l) => l.see) ?? [])
  view.fit(all.length ? all : [onto(start.w), onto(end.w)], wide() ? 150 : 46)
}
const again = () => {
  if (!trip) return
  const { end, scale } = trip
  const t = plan(end)
  t.scale = scale
  set(t)
}
function closeAt(w, reach = 260) {
  const n = city.near(...w, true)
  const p = city.at(n)
  const was = trip?.bus?.high
  const edges = city.around(n, reach)
  shut.push({ w: p, at: onto(p), edges, lines: [...edges].map((i) => city.ends(i).map(onto)), cost: null })
  if (was) {
    again()
    if (trip.bus) shut.at(-1).cost = trip.bus.high - was
  }
}
// what the city itself has closed, and until when
if (Date.now() < Date.parse('2027-01-01T12:00+04:00')) closeAt(city.places.find((p) => p.en === 'Freedom Square').w, 170)

// ---------- words and bars ----------
function words() {
  for (const [id, t] of [['l-from', T.begin], ['about', T.sketch], ['lang', T.other], ['me', T.me], ['more', T.note], ['b-bus', T.bus], ['l-hour', T.hourAt], ['jam', T.jam]]) $(id).textContent = t
  $('to').placeholder = T.ask
  $('away').ariaLabel = T.again
  if (document.activeElement !== $('from')) $('from').value = say(start)
  if (document.activeElement !== $('to')) $('to').value = trip ? say(trip.end) : ''
  // a long name is set smaller, never cut
  {
    const f = $('to')
    f.style.fontSize = ''
    const css = getComputedStyle(f)
    const px = parseFloat(css.fontSize)
    pen.save()
    pen.font = `800 ${px}px ${FONT}`
    pen.fontStretch = 'extra-condensed'
    const w = pen.measureText(f.value).width * 1.02
    pen.restore()
    const room = f.clientWidth - 52
    if (f.value && w > room) f.style.fontSize = `${Math.max(20, (px * room) / w).toFixed(1)}px`
  }
  $('hour').value = hour
  $('hour').ariaValueText = clockText(hour)
  $('clock').textContent = clockText(hour)
  $('clock').style.left = `${((hour - 6) / 18) * 100}%`
  if (!trip) {
    $('verdict').textContent = T.tapCity
    $('reason').textContent = ''
    return
  }
  const { bus: b, metro: m, feet, scale } = trip
  $('b-metro').textContent = feet ? T.foot : T.metro
  const share = (x) => `${clamp((x / scale) * 100, 0, 100)}%`
  $('bus').style.setProperty('--a', share(b?.low ?? 0))
  $('bus').style.setProperty('--b', share(b?.high ?? 0))
  $('metro').style.setProperty('--a', share(m?.high ?? 0))
  $('metro').style.setProperty('--b', share(m?.high ?? 0))
  $('n-bus').textContent = b ? `${b.low}–${b.high} ${T.min}` : T.busNone
  $('n-metro').textContent = m ? `${m.high} ${T.min}` : T.metroNone
  $('verdict').textContent = feet ? T.goFoot : !m ? T.goBus : !b || m.high <= mid(b) ? T.goMetro : T.goBus
  $('reason').textContent = [b && m && !feet && b.low < m.high && b.high > m.high ? T.versus(b.low, b.high, m.high) : '', b && !shut[1] ? T.tapRoad : ''].join(' ')
}
function speak(to) {
  lang = to
  T = WORDS[to]
  localStorage.setItem('lang', to)
  document.documentElement.lang = to
  document.title = `${T.title} ${T.city}`
  canvas.ariaLabel = T.canvas
  words()
  picks()
  mind()
  view.stir()
}
// the day's traffic as a line of hills over the slider
$('hills').innerHTML = `<path d="M0 40 ${Array.from({ length: 91 }, (_, i) => `L${(i / 90) * 1000} ${(38 - jamAt(6 + (i / 90) * 18) * 34).toFixed(1)}`).join(' ')} L1000 40Z"/>`
function picks() {
  $('picks').replaceChildren(...['Vake', 'Station Square', 'Gldani', 'Mtatsminda'].map((en) => {
    const p = known.find((x) => x.en === en) ?? place(en)
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = say(p)
    b.onclick = () => go(p)
    return b
  }))
}

// ---------- typing ----------
let list = []
let picked = 0
let box = null
function show() {
  list = box?.value ? (find(box.value, wide() ? 6 : 4) ?? []) : []
  $('found').hidden = !list.length
  box?.setAttribute('aria-expanded', String(!!list.length))
  $('found').replaceChildren(...list.map((p, i) => {
    const li = document.createElement('li')
    li.role = 'option'
    li.ariaSelected = String(i === picked)
    li.append(say(p))
    if (T.kind[p.kind]) li.append(Object.assign(document.createElement('small'), { textContent: T.kind[p.kind] }))
    li.onpointerdown = (e) => (e.preventDefault(), take(p))
    return li
  }))
}
function take(p) {
  const which = box?.id
  box?.blur()
  if (!p) return
  if (which === 'from') {
    start = p
    if (trip) go(trip.end)
    else {
      words()
      const [x, y] = onto(p.w)
      view.go({ x, y, k: Math.max(see.k, 0.22) })
    }
  } else go(p)
}
for (const id of ['from', 'to']) {
  const f = $(id)
  f.onfocus = () => {
    box = f
    finder ??= openFinder(known)
    f.select()
    picked = 0
  }
  f.oninput = () => {
    picked = 0
    show()
  }
  f.onblur = () => {
    box = null
    show()
    words()
  }
  f.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      picked = clamp(picked + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, list.length - 1))
      show()
    } else if (e.key === 'Enter') take(list[picked])
    else if (e.key === 'Escape') f.blur()
    else return
    e.preventDefault()
  }
}
$('ends').onsubmit = (e) => e.preventDefault()
$('away').onclick = () => {
  set(null)
  $('to').focus()
}
$('hour').oninput = (e) => {
  hour = +e.target.value
  gsap.to({ t: night }, { t: dusk(hour), duration: calm.matches ? 0 : 0.5, overwrite: true, onUpdate() { night = this.targets()[0].t; view.stir() } })
  if (trip) again()
  else words()
}
$('lang').onclick = () => speak(lang === 'ka' ? 'en' : 'ka')
$('about').onclick = () => {
  $('more').hidden = !$('more').hidden
  $('about').ariaExpanded = String(!$('more').hidden)
}
$('in').onclick = () => view.go({ k: see.k * 1.9 }, 350)
$('out').onclick = () => view.go({ k: see.k / 1.9 }, 350)
canvas.onkeydown = (e) => {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (by) view.go({ x: see.x + (by[0] * 160) / see.k, y: see.y + (by[1] * 160) / see.k }, 250)
  else if (e.key === '+' || e.key === '=') $('in').click()
  else if (e.key === '-') $('out').click()
  else return
  e.preventDefault()
}
view.onTap((x, y) => {
  box?.blur()
  const signs = shut.findIndex((c) => (!trip || c.cost !== null) && Math.hypot(at(c.at)[0] - x, at(c.at)[1] - y) < 22)
  if (signs >= 0) {
    shut.splice(signs, 1)
    again()
    return view.stir()
  }
  // on the yellow line a tap closes the street, anywhere else it is where you want to go
  const near = trip?.bus?.legs.filter((l) => l.how === 'bus').flatMap((l) => l.see.map((p) => [p, at(p)])).map(([p, q]) => [p, Math.hypot(q[0] - x, q[1] - y)]).sort((a, b) => a[1] - b[1])[0]
  if (near && near[1] < 16) return closeAt(from(near[0]))
  const m = city.st.find((s) => Math.hypot(at(s.at)[0] - x, at(s.at)[1] - y) < 20)
  if (m) return go(plain(m))
  const w = from(view.under(x, y))
  const n = city.near(...w)
  go({ ka: city.nameAt(n) ?? '', w: city.at(n), n })
})

// ---------- what lies on the picture ----------
const trace = (pts) => {
  pen.beginPath()
  let [x, y] = at(pts[0])
  pen.moveTo(x, y)
  for (let i = 1; i < pts.length; i++) {
    const q = at(pts[i])
    if (i < pts.length - 1 && Math.abs(q[0] - x) + Math.abs(q[1] - y) < 3) continue
    ;[x, y] = q
    pen.lineTo(x, y)
  }
}
function line(pts, color, w, dash = [], edge = INK) {
  pen.lineJoin = pen.lineCap = 'round'
  pen.setLineDash(dash)
  trace(pts)
  pen.strokeStyle = edge
  pen.lineWidth = w + 4
  if (!dash.length) pen.stroke()
  pen.strokeStyle = color
  pen.lineWidth = w
  pen.stroke()
  pen.setLineDash([])
}
const taken = []
const free = (x, y, w, h) => !taken.some((b) => x < b[0] + b[2] && b[0] < x + w && y < b[1] + b[3] && b[1] < y + h) && taken.push([x, y, w, h])
function plate(p, text, back, front, px = 16, down = false) {
  pen.font = `700 condensed ${px}px ${FONT}`
  const w = pen.measureText(text).width + 20
  const h = px * 1.75
  const x = clamp(p[0] - w / 2, 6, innerWidth - w - 6)
  const y = down ? p[1] + 16 : p[1] - h - 16
  taken.push([x, y, w, h])
  pen.fillStyle = back
  pen.fillRect(x, y, w, h)
  pen.beginPath()
  const base = down ? y + 0.5 : y + h - 0.5
  pen.moveTo(p[0] - 6, base)
  pen.lineTo(p[0], p[1] + (down ? 5 : -5))
  pen.lineTo(p[0] + 6, base)
  pen.fill()
  pen.fillStyle = front
  pen.textBaseline = 'middle'
  pen.fillText(text, x + 10, y + h / 2 + 1)
}
// every name is written once and then only moved
const written = new Map()
function name(p, text, px, w = 700) {
  const dark = night > 0.5
  const key = `${text}|${px}|${dark}`
  let c = written.get(key)
  if (!c) {
    const d = Math.min(devicePixelRatio || 1, 2)
    const font = `${w} condensed ${px}px ${FONT}`
    pen.font = font
    const long = pen.measureText(text).width
    c = document.createElement('canvas')
    c.width = Math.ceil((long + 10) * d)
    c.height = Math.ceil(px * 1.7 * d)
    c.w = c.width / d
    c.h = c.height / d
    const q = c.getContext('2d')
    q.scale(d, d)
    q.font = font
    q.textBaseline = 'middle'
    q.lineJoin = 'round'
    q.lineWidth = 5
    q.strokeStyle = dark ? 'rgba(10,16,52,.85)' : 'rgba(255,250,238,.9)'
    q.strokeText(text, 5, c.h / 2)
    q.fillStyle = dark ? '#fff' : INK
    q.fillText(text, 5, c.h / 2)
    written.set(key, c)
  }
  const d = c.width / c.w
  const [x, y] = [Math.round((p[0] - c.w / 2) * d) / d, Math.round((p[1] - c.h / 2) * d) / d]
  if (free(x, y + 3, c.w, c.h - 6)) pen.drawImage(c, x, y, c.w, c.h)
}
// red is kept for closed streets, so stations are white
function stop(p, r = 9) {
  pen.fillStyle = '#fff'
  pen.strokeStyle = INK
  pen.lineWidth = r < 8 ? 2.5 : 3
  pen.beginPath()
  pen.arc(p[0], p[1], r, 0, 7)
  pen.fill()
  pen.stroke()
  if (r < 8) return
  pen.fillStyle = INK
  pen.font = `800 ${r * 1.2}px ${FONT}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText('M', p[0], p[1] + 0.8)
  pen.textAlign = 'left'
}
// a name goes to the side of the point the trip doesn't take
const under = (a, b) => onto(b.w)[1] < onto(a.w)[1]
// where somebody is after so many minutes
const over = $('over')
const top = over.getContext('2d')
const fitOver = () => {
  const d = Math.min(devicePixelRatio || 1, 2)
  over.width = Math.round(innerWidth * d)
  over.height = Math.round(innerHeight * d)
  top.setTransform(d, 0, 0, d, 0, 0)
}
fitOver()
let ran = false
function run() {
  if (ran) top.clearRect(0, 0, innerWidth, innerHeight)
  ran = !!trip
  if (!trip) return
  if (trip.metro) runner(trip.metro, race.t)
  if (trip.bus) runner(trip.bus, race.t)
  panel.style.setProperty('--t', `${clamp((race.t / trip.scale) * 100, 0, 100)}%`)
}
function runner(w, t) {
  const whole = w.legs.at(-1).t1
  const x = clamp(t / mid(w), 0, 1) * whole
  const l = w.legs.find((q) => x <= q.t1 && q.see.length > 1) ?? w.legs.filter((q) => q.see.length > 1).at(-1)
  if (!l) return
  const d = l.run.d.at(-1) * clamp((x - l.t0) / (l.t1 - l.t0 || 1), 0, 1)
  const [p, q, b] = [at(along(l.run, d)), at(along(l.run, Math.min(l.run.d.at(-1), d + 30))), at(along(l.run, Math.max(0, d - 30)))]
  top.save()
  top.translate(p[0], p[1])
  top.lineWidth = 3
  top.strokeStyle = INK
  top.fillStyle = l.how === 'bus' ? YELLOW : '#fff'
  top.beginPath()
  if (l.how === 'foot') top.arc(0, 0, 6, 0, 7)
  else {
    top.rotate(Math.atan2(q[1] - b[1], q[0] - b[0]))
    top.roundRect(l.how === 'bus' ? -18 : -28, -9, l.how === 'bus' ? 36 : 56, 18, 4)
  }
  top.stroke()
  top.fill()
  if (l.how !== 'foot') {
    top.fillStyle = INK
    for (const x of l.how === 'bus' ? [-13, -4, 5] : [-23, -14, -5, 4, 13]) top.fillRect(x, -4.5, 7, 9)
  }
  top.restore()
}
function draw() {
  taken.length = 0
  if (trip) {
    // the rest of the city steps back a little
    pen.fillStyle = `rgba(16,24,70,${0.12 * (1 - night)})`
    pen.fillRect(0, 0, innerWidth, innerHeight)
  }
  // on a trip only what you closed yourself is shown
  const signs = shut.filter((c) => !trip || c.cost !== null)
  if (see.k > 0.2) for (const c of signs) for (const l of c.lines) line(l, RED, clamp(see.k * 14, 3, 12), [], '#fff')
  if (trip) {
    for (const [w, color] of [[trip.metro, '#fff'], [trip.bus, YELLOW]])
      for (const l of w?.legs ?? []) {
        if (l.see.length < 2) continue
        if (l.how === 'foot') line(l.see, color, 4, [0.1, 9])
        else line(l.see, color, 6.5)
      }
  }
  if (trip) {
    plate(at(onto(trip.end.w)), say(trip.end), YELLOW, INK, 18, under(trip.end, start))
  }
  plate(at(onto(start.w)), say(start), INK, '#fff', 18, trip ? under(start, trip.end) : false)
  const ride = new Set(trip?.metro?.legs.filter((l) => l.how === 'metro').flatMap((l) => l.ids) ?? [])
  const said = new Set()
  city.st.forEach((s, i) => {
    if (trip && !ride.has(i)) return
    const p = at(s.at)
    if (p[0] < -50 || p[1] < -50 || p[0] > innerWidth + 50 || p[1] > innerHeight + 50) return
    const big = see.k > 0.13
    stop(p, big ? 9 : 5.5)
    taken.push([p[0] - 9, p[1] - 9, 18, 18])
    if (said.has(plain(s).ka)) return
    said.add(plain(s).ka)
    if ((big || (trip && see.k > 0.062)) && !(trip && (plain(s).ka === trip.end.ka || plain(s).ka === start.ka))) name([p[0], p[1] + 21], say(plain(s)), 15, 650)
  })
  if (!trip) for (const a of areas) {
    const p = at(a.at)
    if (p[0] > 20 && p[1] > 20 && p[0] < innerWidth - 20 && p[1] < innerHeight - cover.b) name(p, say(a), wide() ? 19 : 16, 750)
  }
  for (const c of signs) {
    const p = at(c.at)
    const r = 12
    pen.fillStyle = '#fff'
    pen.beginPath()
    pen.arc(p[0], p[1], r + 2, 0, 7)
    pen.fill()
    pen.fillStyle = RED
    pen.beginPath()
    pen.arc(p[0], p[1], r, 0, 7)
    pen.fill()
    pen.fillStyle = '#fff'
    pen.fillRect(p[0] - r * 0.6, p[1] - r * 0.18, r * 1.2, r * 0.36)
    if (trip && c.cost !== null) plate([p[0], p[1] - 6], c.cost > 0 ? `+${c.cost} ${T.min}` : T.same, RED, '#fff')
  }
}

// ---------- every frame ----------
let last = 0
const frame = (t) => {
  const dt = Math.min(50, t - last)
  last = t
  const fresh = view.step(t, dt, night)
  if (fresh) draw()
  if (fresh || gsap.isTweening(race)) run()
  requestAnimationFrame(frame)
}
addEventListener('resize', () => (mind(), fitOver(), view.stir()))
await document.fonts.load(`700 20px ${FONT}`, 'სად')
speak(lang)
{
  const [x, y] = onto(place('Rustaveli').w)
  view.go({ x: x - 300, y: y - 900, k: wide() ? 0.13 : 0.075 }, 0)
}
document.body.classList.add('ready')
requestAnimationFrame(frame)
if (/[?&]step\b/.test(location.search)) window.page = { view, see, go, place, known, closeAt, race, at, onto, shut, city, trip: () => trip }
