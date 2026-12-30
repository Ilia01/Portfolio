// Streets, stops and metro, and how long it takes to get from one place to another.

const FOOT = 80 // metres a minute
const BUS = 267
const TRAIN = 620
const DOWN = 3 // from the street to the platform
const WAIT_TRAIN = 2.5
const WAIT_BUS = 8
const CHANGE = 5

const raw = (s) => {
  const t = atob(s)
  const a = new Uint8Array(t.length)
  for (let i = 0; i < a.length; i++) a[i] = t.charCodeAt(i)
  return a.buffer
}

export async function openCity() {
  const c = await (await fetch('/tbilisi/city.json')).json()
  const xy = new Int16Array(raw(c.xy))
  const e = new Uint16Array(raw(c.e))
  const kind = new Uint8Array(raw(c.k))
  const metres = new Uint16Array(raw(c.m))
  const street = new Uint16Array(raw(c.en))
  const n = xy.length / 2
  const m = metres.length
  const from = new Uint32Array(n + 1)
  for (const a of e) from[a + 1]++
  for (let i = 0; i < n; i++) from[i + 1] += from[i]
  const fill = from.slice()
  const to = new Uint32Array(2 * m)
  const edge = new Uint32Array(2 * m)
  const onBus = new Uint8Array(n)
  const wide = (i) => kind[i] === 1 || kind[i] === 2
  for (let i = 0; i < m; i++) {
    for (const [a, b] of [[e[2 * i], e[2 * i + 1]], [e[2 * i + 1], e[2 * i]]]) {
      const k = fill[a]++
      to[k] = b
      edge[k] = i
      if (wide(i)) onBus[a] = 1
    }
  }
  const st = c.st
  // the metro runs in curves between stations
  const curve = new Map()
  for (const l of [1, 2]) {
    const ids = st.map((s, i) => i).filter((i) => st[i].l === l)
    ids.slice(1).forEach((b, k) => {
      const a = ids[k]
      const p = [st[ids[k - 1] ?? a].w, st[a].w, st[b].w, st[ids[k + 2] ?? b].w]
      curve.set(a, bend(p))
    })
  }
  const rail = (ids) => {
    const out = []
    for (let i = 1; i < ids.length; i++) {
      const [a, b] = [ids[i - 1], ids[i]]
      if (st[a].l !== st[b].l) continue
      const c = curve.get(Math.min(a, b))
      out.push(...(a < b ? c : [...c].reverse()))
    }
    return out.length ? out : ids.map((i) => st[i].w)
  }
  const door = new Map(st.map((s, i) => [s.n, i]))
  const other = st.map((s, i) => st.findIndex((o, j) => j !== i && o.en.replace(/ \d$/, '') === s.en.replace(/ \d$/, '')))
  const hop = (a, b) => {
    const d = Math.hypot(st[a].w[0] - st[b].w[0], st[a].w[1] - st[b].w[1])
    return (d * 1.08) / TRAIN + 0.6
  }

  // Three layers: on foot, on a bus, in the metro. Gives back the legs of the quickest way.
  function way(start, end, { metro = true, bus = true, shut = new Set(), slow = null, careful = false, jam } = {}) {
    // a bus at its best and at its worst; jam goes from 0 at night to 1 at the worst of the evening
    const [good, bad, late] = jam === undefined ? [0.75, 1.6, 12] : [0.72 + 0.28 * jam, 1.02 + 0.88 * jam, 8 + 6 * jam]
    const size = 2 * n + st.length
    const best = new Float64Array(size).fill(Infinity)
    const prev = new Int32Array(size).fill(-1)
    const heap = new Heap()
    let u = start
    const go = (v, t) => {
      if (t < best[v]) {
        best[v] = t
        prev[v] = u
        heap.push(t, v)
      }
    }
    best[start] = 0
    heap.push(0, start)
    while (heap.size) {
      const [t, x] = heap.pop()
      if (t > best[x]) continue
      if (x === end) break
      u = x
      if (x < n) {
        for (let k = from[x]; k < from[x + 1]; k++) go(to[k], t + metres[edge[k]] / FOOT)
        if (bus && onBus[x]) go(x + n, t + (careful ? late : WAIT_BUS))
        const d = door.get(x)
        if (metro && d !== undefined) go(2 * n + d, t + DOWN + WAIT_TRAIN)
      } else if (x < 2 * n) {
        const a = x - n
        go(a, t)
        for (let k = from[a]; k < from[a + 1]; k++) if (wide(edge[k]) && !shut.has(edge[k])) go(to[k] + n, t + (metres[edge[k]] / BUS) * (careful ? bad : 1) * (slow?.has(edge[k]) ? 2.6 : 1))
      } else {
        const i = x - 2 * n
        go(st[i].n, t + DOWN)
        for (const j of [i - 1, i + 1]) if (st[j]?.l === st[i].l) go(2 * n + j, t + hop(i, j))
        if (other[i] >= 0) go(2 * n + other[i], t + CHANGE)
      }
    }
    if (best[end] === Infinity) return null
    const chain = []
    for (let v = end; v >= 0; v = prev[v]) chain.push(v)
    chain.reverse()
    const legs = []
    for (const v of chain) {
      const how = v < n ? 'foot' : v < 2 * n ? 'bus' : 'metro'
      const id = v < n ? v : v < 2 * n ? v - n : v - 2 * n
      const p = how === 'metro' ? st[id].w : [xy[2 * id], xy[2 * id + 1]]
      let leg = legs[legs.length - 1]
      if (!leg || leg.how !== how) {
        if (leg && how !== 'metro' && leg.how === 'metro') leg.end = id
        leg = { how, ids: [], pts: [], t0: best[v] }
        legs.push(leg)
      }
      leg.ids.push(id)
      leg.pts.push(p)
      leg.t1 = best[v]
    }
    // How far each part can stretch. Walking and the metro hardly move, a bus does.
    let low = 0
    let high = 0
    for (const l of legs) {
      if (l.how === 'metro') l.pts = rail(l.ids)
      const t = careful ? (l.t1 - l.t0) / bad : l.t1 - l.t0
      if (l.how === 'bus') {
        low += 2 + t * good
        high += late + t * bad
      }
    }
    const still = legs.filter((l) => l.how !== 'bus').reduce((s, l) => s + l.t1 - l.t0 + (l.how === 'metro' ? 2 * DOWN + WAIT_TRAIN : 0), 0)
    return { legs, low: Math.max(1, Math.round(low + still)), high: Math.max(1, Math.round(high + still)), metro: legs.some((l) => l.how === 'metro'), bus: legs.some((l) => l.how === 'bus') }
  }

  // minutes from one place to every other, by bus or by metro
  function minutes(start, { metro = false, bus = false, wait = WAIT_BUS, slower = 1, shut = new Set() } = {}) {
    const best = new Float32Array(2 * n + st.length).fill(Infinity)
    const heap = new Heap()
    const go = (v, t) => t < best[v] && ((best[v] = t), heap.push(t, v))
    go(start, 0)
    while (heap.size) {
      const [t, x] = heap.pop()
      if (t > best[x] + 1e-3) continue
      if (x < n) {
        for (let k = from[x]; k < from[x + 1]; k++) go(to[k], t + metres[edge[k]] / FOOT)
        if (bus && onBus[x]) go(x + n, t + wait)
        if (metro && door.has(x)) go(2 * n + door.get(x), t + DOWN + WAIT_TRAIN)
      } else if (x < 2 * n) {
        const a = x - n
        go(a, t)
        for (let k = from[a]; k < from[a + 1]; k++) if (wide(edge[k]) && !shut.has(edge[k])) go(to[k] + n, t + (metres[edge[k]] / BUS) * slower)
      } else {
        const i = x - 2 * n
        go(st[i].n, t + DOWN)
        for (const j of [i - 1, i + 1]) if (st[j]?.l === st[i].l) go(2 * n + j, t + hop(i, j))
        if (other[i] >= 0) go(2 * n + other[i], t + CHANGE)
      }
    }
    return best.subarray(0, n)
  }

  const between = new Map()
  for (let i = 0; i < m; i++) if (wide(i)) between.set(e[2 * i] * 65536 + e[2 * i + 1], i)
  const edgeOf = (a, b) => between.get(a * 65536 + b) ?? between.get(b * 65536 + a)

  function near(x, y, bus) {
    let k = 0
    let d = Infinity
    for (let i = 0; i < n; i++) {
      if (bus && !onBus[i]) continue
      const q = (xy[2 * i] - x) ** 2 + (xy[2 * i + 1] - y) ** 2
      if (q < d) {
        d = q
        k = i
      }
    }
    return k
  }

  // every stretch of wide street within so many metres
  function around(node, far) {
    const seen = new Map([[node, 0]])
    const out = new Set()
    const list = [node]
    while (list.length) {
      const a = list.shift()
      for (let k = from[a]; k < from[a + 1]; k++) {
        if (!wide(edge[k])) continue
        out.add(edge[k])
        const d = seen.get(a) + metres[edge[k]]
        if (d < far && !seen.has(to[k])) {
          seen.set(to[k], d)
          list.push(to[k])
        }
      }
    }
    return out
  }
  const nameAt = (node) => {
    for (let k = from[node]; k < from[node + 1]; k++) if (street[edge[k]] < 65535) return c.names[street[edge[k]]]
    return null
  }
  const at = (i) => [xy[2 * i], xy[2 * i + 1]]
  const ends = (i) => [at(e[2 * i]), at(e[2 * i + 1])]
  const pair = (i) => [e[2 * i], e[2 * i + 1]]
  return { rail, minutes, ends, wide, main: (i) => kind[i] === 2, pair, n, at, onBus, st, stops: c.stops, places: c.places, way, near, around, nameAt, edgeOf, metres }
}

function bend([a, b, c, d]) {
  const out = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    out.push([0, 1].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3)))
  }
  return out
}

class Heap {
  k = []
  v = []
  get size() {
    return this.k.length
  }
  push(key, val) {
    const { k, v } = this
    let i = k.length
    while (i) {
      const p = (i - 1) >> 1
      if (k[p] <= key) break
      k[i] = k[p]
      v[i] = v[p]
      i = p
    }
    k[i] = key
    v[i] = val
  }
  pop() {
    const { k, v } = this
    const top = [k[0], v[0]]
    const key = k.pop()
    const val = v.pop()
    const n = k.length
    if (n) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && k[c + 1] < k[c]) c++
        if (k[c] >= key) break
        k[i] = k[c]
        v[i] = v[c]
        i = c
      }
      k[i] = key
      v[i] = val
    }
    return top
  }
}
