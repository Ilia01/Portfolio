// The city as one picture: rendered beforehand from the real outlines, cut into tiles, seen from above Mtatsminda.
// Everything here is measured in metres of the picture; k is how many pixels a metre takes.
const [S, C] = [Math.sin((48 * Math.PI) / 180), Math.cos((48 * Math.PI) / 180)]
const MID = [-200, -2500, 480]
const TILE = 512
const FULL = { x: -8860, y: -6640, w: 17720, h: 12820 }
const SKY = 4600 // how far up you can look past the far side of the city
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export async function openView(canvas, { sets, room }) {
  const relief = new Uint8Array(await (await fetch('/tbilisi/relief.bin')).arrayBuffer())
  const height = (u, v) => {
    const a = clamp((u + 9100) / 40, 0, 444.99)
    const b = clamp((v + 11600) / 40, 0, 454.99)
    const [i, j] = [a | 0, b | 0]
    const at = (x, y) => relief[y * 446 + x] * 4 + 300
    return (at(i, j) * (1 - a + i) + at(i + 1, j) * (a - i)) * (1 - b + j) + (at(i, j + 1) * (1 - a + i) + at(i + 1, j + 1) * (a - i)) * (b - j)
  }
  // from the map to the picture, and back again
  const onto = ([u, v]) => [MID[0] - u, (v - MID[1]) * S - (height(u, v) - MID[2]) * C]
  const from = ([x, y]) => {
    const u = MID[0] - x
    let v = y / S + MID[1]
    for (let i = 0; i < 6; i++) v = (y + (height(u, v) - MID[2]) * C) / S + MID[1]
    return [u, v]
  }

  const pen = canvas.getContext('2d', { alpha: false })
  const see = { x: 0, y: 1500, k: 0.1 } // what is in the middle of the free part of the window
  let [W, H, D] = [0, 0, 1]
  const size = () => {
    D = Math.min(devicePixelRatio || 1, 2)
    W = innerWidth
    H = innerHeight
    canvas.width = Math.round(W * D)
    canvas.height = Math.round(H * D)
  }
  size()
  // the window minus what the panel covers
  const free = () => {
    const r = room()
    return { l: r.l ?? 0, t: r.t ?? 0, w: W - (r.l ?? 0) - (r.r ?? 0), h: H - (r.t ?? 0) - (r.b ?? 0) }
  }
  const least = () => {
    const f = free()
    return Math.max(f.w / FULL.w, f.h / (FULL.h + SKY))
  }
  const most = 1.6
  const hold = (s = see) => {
    const f = free()
    s.k = clamp(s.k, least(), most)
    s.x = clamp(s.x, FULL.x + f.w / 2 / s.k, FULL.x + FULL.w - f.w / 2 / s.k)
    const tall = f.h / s.k
    const over = Math.min(SKY, Math.max(tall * 0.16, tall - FULL.h))
    s.y = clamp(s.y, FULL.y - over + tall / 2, FULL.y + FULL.h - f.h / 2 / s.k)
    return s
  }
  const at = ([x, y]) => {
    const f = free()
    return [(x - see.x) * see.k + f.l + f.w / 2, (y - see.y) * see.k + f.t + f.h / 2]
  }
  const under = (px, py) => {
    const f = free()
    return [(px - f.l - f.w / 2) / see.k + see.x, (py - f.t - f.h / 2) / see.k + see.y]
  }

  // ---------- tiles ----------
  const have = new Map()
  let fresh = true
  const get = (name) => {
    let t = have.get(name)
    if (!t) {
      const im = new Image()
      t = { im, ok: 0 }
      have.set(name, t)
      im.decoding = 'async'
      im.src = `/tbilisi/p/${name}.webp`
      im.decode().then(() => ((t.ok = performance.now()), (fresh = true)), () => {})
      if (have.size > 420) for (const [k] of have) if (have.size > 300) have.delete(k); else break
    }
    return t
  }
  // the coarsest picture lies below, sharper ones come over it as they arrive
  function paint(set, alpha) {
    const want = 1 / (see.k * D)
    if (set.below && want > set.below) return
    const top = set.steps.filter((m) => m <= want * 1.15).sort((a, b) => b - a)[0] ?? Math.min(...set.steps)
    const coarse = Math.max(...set.steps)
    const [a, b] = [under(0, 0), under(W, H)]
    const seen = (m) => {
      const s = TILE * m
      const box = set.box
      const out = []
      const [i1, j1] = [Math.min(Math.ceil(box.w / s) - 1, Math.floor((b[0] - box.x) / s)), Math.min(Math.ceil(box.h / s) - 1, Math.floor((b[1] - box.y) / s))]
      for (let j = Math.max(0, Math.floor((a[1] - box.y) / s)); j <= j1; j++)
        for (let i = Math.max(0, Math.floor((a[0] - box.x) / s)); i <= i1; i++) out.push([get(`${set.name}/${m}/${i}_${j}`), box.x + i * s, box.y + j * s])
      return out
    }
    pen.globalAlpha = alpha
    const sharp = seen(top)
    // with every sharp tile in place there is no need to paint anything under them
    const full = sharp.every(([t]) => t.ok)
    for (const m of full ? [top] : [...new Set([coarse, top])]) {
      for (const [t, x, y] of m === top ? sharp : seen(m)) {
        if (!t.ok) continue
        // tiles meet on whole pixels, or seams show between them
        const [p, q] = [at([x, y]), at([x + t.im.naturalWidth * m, y + t.im.naturalHeight * m])]
        const [l, u, r, d] = [p[0], p[1], q[0], q[1]].map((v) => Math.round(v * D))
        pen.drawImage(t.im, l / D, u / D, (r - l) / D, (d - u) / D)
      }
    }
    pen.globalAlpha = 1
  }

  // the far side of the city goes into haze, with the sky over it
  function sky(night) {
    const [top, low] = [at([0, FULL.y - SKY])[1], at([0, FULL.y + 1500])[1]]
    if (low <= 0) return
    const line = 1 - (low - at([0, FULL.y + 60])[1]) / (low - top)
    for (const [alpha, up, near] of [[1, '143,184,222', '222,230,233'], [night, '9,14,46', '34,43,88']]) {
      if (!alpha) continue
      const g = pen.createLinearGradient(0, top, 0, low)
      g.addColorStop(0, `rgba(${up},1)`)
      g.addColorStop(line, `rgba(${near},1)`)
      g.addColorStop(line + (1 - line) * 0.35, `rgba(${near},.45)`)
      g.addColorStop(1, `rgba(${near},0)`)
      pen.globalAlpha = alpha
      pen.fillStyle = g
      pen.fillRect(0, 0, W, low)
    }
    pen.globalAlpha = 1
  }

  // ---------- hands ----------
  const speed = { x: 0, y: 0 }
  let fly = null
  const downs = new Map()
  let moved = 0
  let lastMove = 0
  const zoom = (px, py, by) => {
    const p = under(px, py)
    see.k = clamp(see.k * by, least(), most)
    const q = under(px, py)
    see.x += p[0] - q[0]
    see.y += p[1] - q[1]
    hold()
    fresh = true
  }
  const taps = []
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    downs.set(e.pointerId, [e.clientX, e.clientY])
    if (downs.size === 1) moved = 0
    fly = null
    speed.x = speed.y = 0
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = downs.get(e.pointerId)
    if (!p) return
    const q = [e.clientX, e.clientY]
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
    moved += Math.hypot(dx, dy)
    if (downs.size === 1) {
      see.x -= dx / see.k
      see.y -= dy / see.k
      const dt = Math.max(8, e.timeStamp - lastMove)
      speed.x = speed.x * 0.6 + (dx / dt) * 0.4
      speed.y = speed.y * 0.6 + (dy / dt) * 0.4
    } else {
      const o = [...downs].find(([id]) => id !== e.pointerId)[1]
      zoom((o[0] + q[0]) / 2, (o[1] + q[1]) / 2, Math.hypot(q[0] - o[0], q[1] - o[1]) / (Math.hypot(p[0] - o[0], p[1] - o[1]) || 1))
      see.x -= dx / 2 / see.k
      see.y -= dy / 2 / see.k
      speed.x = speed.y = 0
    }
    lastMove = e.timeStamp
    downs.set(e.pointerId, q)
    hold()
    fresh = true
  })
  const up = (e) => {
    if (!downs.delete(e.pointerId)) return
    if (e.timeStamp - lastMove > 60) speed.x = speed.y = 0
    if (e.type === 'pointerup' && moved < 8 && !downs.size) for (const f of taps) f(e.clientX, e.clientY)
  }
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    fly = null
    zoom(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.012 : 0.0022)))
  }, { passive: false })
  addEventListener('resize', () => (size(), hold(), (fresh = true)))

  const go = (to, ms = 650) => {
    const b = hold({ ...see, ...to })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !ms) return Object.assign(see, b), (fresh = true)
    fly = { a: { ...see }, b, t: performance.now(), ms }
  }
  return {
    pen, see, onto, from, at, under, go, zoom, free, least, height, onTap: (f) => taps.push(f), stir: () => (fresh = true),
    fit(points, pad = 60, ms) {
      const f = free()
      const xs = points.map((p) => p[0])
      const ys = points.map((p) => p[1])
      const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      go({ x: (a + b) / 2, y: (c + d) / 2, k: Math.min((f.w - 2 * pad) / (b - a || 1), (f.h - 2 * pad) / (d - c || 1), 0.7) }, ms)
    },
    // draws the ground if anything changed; says whether it did
    step(now, dt, night) {
      if (fly) {
        const t = clamp((now - fly.t) / fly.ms, 0, 1)
        const e = 1 - (1 - t) ** 4
        const k = Math.exp(Math.log(fly.a.k) + (Math.log(fly.b.k) - Math.log(fly.a.k)) * e)
        // the zoom and the way there end together
        const w = Math.abs(fly.b.k / fly.a.k - 1) < 0.01 ? e : (1 / fly.a.k - 1 / k) / (1 / fly.a.k - 1 / fly.b.k)
        Object.assign(see, { k, x: fly.a.x + (fly.b.x - fly.a.x) * w, y: fly.a.y + (fly.b.y - fly.a.y) * w })
        if (t === 1) fly = null
        fresh = true
      } else if (!downs.size && Math.hypot(speed.x, speed.y) > 0.01) {
        see.x -= (speed.x * dt) / see.k
        see.y -= (speed.y * dt) / see.k
        const f = Math.exp(-dt / 260)
        speed.x *= f
        speed.y *= f
        hold()
        fresh = true
      }
      if (!fresh) return false
      fresh = false
      pen.setTransform(D, 0, 0, D, 0, 0)
      pen.fillStyle = '#cbb999'
      pen.fillRect(0, 0, W, H)
      pen.imageSmoothingQuality = 'low'
      if (night < 1) for (const s of sets.day) paint(s, 1)
      if (night > 0) for (const s of sets.night) paint(s, night)
      sky(night)
      return true
    },
  }
}
