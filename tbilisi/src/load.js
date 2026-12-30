// Reads the packed city and turns it into shapes, a block at a time so the page never freezes.
import * as THREE from 'three'
import earcut from 'earcut'

const TYPES = { '<i2': Int16Array, '<u2': Uint16Array, '|u1': Uint8Array, '|i1': Int8Array }

async function unpack(url) {
  const r = await fetch(url)
  const s = r.body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(s).arrayBuffer()
}

export async function loadCity() {
  const [head, buf, far] = await Promise.all([fetch('/tbilisi/tbilisi.json').then((r) => r.json()), unpack('/tbilisi/tbilisi.bin'), unpack('/tbilisi/far.bin').then((b) => new Int16Array(b))])
  const p = {}
  for (const [k, t, at, n] of head.parts) p[k] = new TYPES[t](buf, at, n)
  const { u0, v0, g, nu, nv } = head
  const z = p.z
  // the hills around the map, a coarser net of the same ground
  const w = head.far
  const beyond = (u, v) => {
    const a = Math.min(w.n - 1.001, Math.max(0, (u - w.u0) / w.g))
    const b = Math.min(w.n - 1.001, Math.max(0, (v - w.v0) / w.g))
    const [i, j] = [a | 0, b | 0]
    const k = j * w.n + i
    return (far[k] * (1 - a + i) + far[k + 1] * (a - i)) * (1 - b + j) + (far[k + w.n] * (1 - a + i) + far[k + w.n + 1] * (a - i)) * (b - j)
  }
  const inside = (u, v) => u >= u0 && v >= v0 && u <= u0 + (nu - 1) * g && v <= v0 + (nv - 1) * g
  const height = (u, v) => {
    if (!inside(u, v)) return beyond(u, v)
    const a = Math.min(nu - 1.001, Math.max(0, (u - u0) / g))
    const b = Math.min(nv - 1.001, Math.max(0, (v - v0) / g))
    const i = a | 0
    const j = b | 0
    const x = a - i
    const y = b - j
    const k = j * nu + i
    return ((z[k] * (1 - x) + z[k + 1] * x) * (1 - y) + (z[k + nu] * (1 - x) + z[k + nu + 1] * x) * y) / 10
  }
  return { head, p, height, far, inside }
}

export function hills({ head, far, inside }) {
  const { u0, v0, g, n } = head.far
  const pos = new Float32Array(n * n * 3)
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 3) {
      const [u, v] = [u0 + i * g, v0 + j * g]
      pos.set([u, far[j * n + i] - (inside(u, v) ? 6 : 0), -v], k)
    }
  const ix = []
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const at = (x, y) => inside(u0 + (i + x) * g, v0 + (j + y) * g)
      if (at(0, 0) && at(1, 0) && at(0, 1) && at(1, 1)) continue // the detailed ground is there
      const a = j * n + i
      ix.push(a, a + 1, a + n + 1, a, a + n + 1, a + n)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return geo
}

export function ground({ head, p }) {
  const { u0, v0, g, nu, nv } = head
  const pos = new Float32Array(nu * nv * 3)
  const nor = new Float32Array(nu * nv * 3)
  const at = (i, j) => p.z[Math.min(nv - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))] / 10
  for (let j = 0, k = 0; j < nv; j++)
    for (let i = 0; i < nu; i++, k += 3) {
      pos[k] = u0 + i * g
      pos[k + 1] = at(i, j)
      pos[k + 2] = -(v0 + j * g)
      const dx = (at(i - 1, j) - at(i + 1, j)) / (2 * g)
      const dv = (at(i, j - 1) - at(i, j + 1)) / (2 * g)
      const l = Math.hypot(dx, 1, dv)
      nor[k] = dx / l
      nor[k + 1] = 1 / l
      nor[k + 2] = -dv / l
    }
  const ix = new Uint32Array((nu - 1) * (nv - 1) * 6)
  for (let j = 0, k = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i
      ix.set([a, a + 1, a + nu + 1, a, a + nu + 1, a + nu], k)
      k += 6
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setIndex(new THREE.BufferAttribute(ix, 1))
  return geo
}

// Every building on its true outline: walls, courtyards, raised parts and the roof on top.
export async function buildings({ head, p }, mat, group, rest) {
  let [b, c, g, x, t] = [0, 0, 0, 0, 0] // building, corner, ring, roof corner, roof triangle
  for (const [cu, cv, count] of head.blocks) {
    let nv = 0
    let ni = 0
    for (let i = b; i < b + count; i++) {
      nv += p.n[i] * 2 + p.xn[i]
      ni += p.n[i] * 6 + (p.tn[i] ? p.tn[i] * 3 : 3 * (p.n[i] + 2 * p.rings[i]))
    }
    const pos = new Int16Array(nv * 4) // u, v and height (0.1 m), height above its own ground
    const tag = new Uint8Array(nv * 4) // which building, wall colour, roof colour, kind
    const ix = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni)
    let o = 0
    let k = 0
    const steps = [0, 0, 0]
    const lim = [1e6, 1e6, -1e6, -1e6, 0]
    for (let i = 0; i < count; i++, b++) {
      const n = p.n[b]
      const [fu, fv, lo, h, base] = [p.fu[b], p.fv[b], p.lo[b], p.h[b], p.b[b]]
      const mark = [(b * 137) & 255, p.wc[b], p.rc[b], p.kind[b]]
      const s = o
      const flat = []
      let [u, v] = [fu, fv]
      for (let j = 0; j < n; j++) {
        if (j) {
          u += p.ru[c + j - 1]
          v += p.rv[c + j - 1]
        }
        flat.push(u, v)
        const y = lo ? lo : -40
        pos.set([u, v, base + y, y], (s + j) * 4)
        pos.set([u, v, base + h, h], (s + n + j) * 4)
        tag.set(mark, (s + j) * 4)
        tag.set(mark, (s + n + j) * 4)
        lim[0] = Math.min(lim[0], u)
        lim[1] = Math.min(lim[1], v)
        lim[2] = Math.max(lim[2], u)
        lim[3] = Math.max(lim[3], v)
      }
      c += n - 1
      o += 2 * n
      const holes = []
      for (let r = 0, from = 0; r < p.rings[b]; r++) {
        const m = r < p.rings[b] - 1 ? p.ring[g++] : n - from
        if (r) holes.push(from)
        for (let j = 0; j < m; j++) {
          const [a, d] = [s + from + j, s + from + ((j + 1) % m)]
          ix[k++] = a
          ix[k++] = a + n
          ix[k++] = d + n
          ix[k++] = a
          ix[k++] = d + n
          ix[k++] = d
        }
        from += m
      }
      let peak = h
      for (let j = 0; j < p.xn[b]; j++, x++, o++) {
        const y = h + p.xh[x]
        pos.set([fu + p.xu[x], fv + p.xv[x], base + y, y], o * 4)
        tag.set(mark, o * 4)
        peak = Math.max(peak, y)
      }
      if (p.tn[b]) for (const end = t + p.tn[b] * 3; t < end; t++) ix[k++] = s + n + p.tri[t]
      else for (const e of earcut(flat, holes)) ix[k++] = s + n + e
      lim[4] = Math.max(lim[4], base + peak)
      if (i === count >> 3) steps[0] = k
      if (i === count >> 2) steps[1] = k
      if (i === count >> 1) steps[2] = k
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('spot', new THREE.BufferAttribute(pos, 4))
    geo.setAttribute('tag', new THREE.BufferAttribute(tag, 4))
    geo.setIndex(new THREE.BufferAttribute(ix.subarray(0, k), 1))
    const [u0, v0, u1, v1, top] = lim.map((n) => n / 10)
    geo.boundingBox = new THREE.Box3(tmp.set(u0, 0, -v1).clone(), new THREE.Vector3(u1, top, -v0))
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere())
    const m = new THREE.Mesh(geo, mat)
    m.position.set(cu, 0, -cv)
    m.matrixAutoUpdate = false
    m.updateMatrix()
    m.userData = { all: k, steps, at: new THREE.Vector3(cu, 450, -cv) }
    group.add(m)
    if (rest) await rest()
  }
}
const tmp = new THREE.Vector3()

// a flat band laid over the ground along a line of points, lifted where it is a bridge
export function bands(lines, height, lift = 1) {
  const pos = []
  const dir = []
  const ix = []
  for (const { pts, w, up } of lines) {
    let s = 0
    const m = pts.length
    let last = -1
    for (let i = 0; i < m; i++) {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(m - 1, i + 1)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const nu = -(b[1] - a[1]) / l
      const nv = (b[0] - a[0]) / l
      if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      const h = up?.[i] ?? 0
      const mid = height(pts[i][0], pts[i][1])
      const o = pos.length / 3
      const deck = h > 1.2
      for (const side of [-1, 1]) {
        const u = pts[i][0] + (nu * side * w) / 2
        const v = pts[i][1] + (nv * side * w) / 2
        const y = (h > 0.3 ? mid + h : Math.max(height(u, v), mid)) + lift
        pos.push(u, y, -v)
        dir.push(side, s, w, h)
        if (up) {
          pos.push(u, y - (deck ? 1.7 : 0), -v)
          dir.push(side * 2, s, w, h)
        }
      }
      if (i) {
        if (up) {
          // top 0 2, underside 1 3
          const [p, q] = [last, o]
          ix.push(p, q, p + 2, p + 2, q, q + 2)
          if (deck || up[i - 1] > 1.2) ix.push(p, p + 1, q, q, p + 1, q + 1, p + 2, q + 2, p + 3, p + 3, q + 2, q + 3)
        } else ix.push(o - 2, o, o - 1, o - 1, o, o + 1)
      }
      last = o
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('run', new THREE.Float32BufferAttribute(dir, 4))
  geo.setIndex(ix)
  return geo
}

export function streets(city) {
  const { head, p, height } = city
  const { uc, vc, q } = head
  const high = new Map()
  const out = []
  for (let i = 0, k = 0; i < p.ln.length; k += p.ln[i++]) {
    const pts = []
    const up = []
    for (let j = 0; j < p.ln[i]; j++) {
      pts.push([p.lu[k + j] * q + uc, p.lv[k + j] * q + vc])
      up.push(p.lz[k + j] / 10)
      if (p.lz[k + j] > 10) {
        const [a, b] = pts[j].map((n) => Math.round(n / 14))
        for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) high.set(`${a + x},${b + y}`, Math.max(high.get(`${a + x},${b + y}`) ?? 0, p.lz[k + j] / 10))
      }
    }
    out.push({ pts, up, w: p.lw[i] / 10 })
  }
  // height of whatever you drive on, bridges included
  city.deck = (u, v) => height(u, v) + (high.get(`${Math.round(u / 14)},${Math.round(v / 14)}`) ?? 0)
  return bands(out, height, 0.7)
}

export function trees({ head, p, height }, many) {
  const { uc, vc, q } = head
  const n = Math.min(many, p.tu.length)
  const at = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const u = p.tu[i] * q + uc
    const v = p.tv[i] * q + vc
    at.set([u, height(u, v), -v, (i * 0.6180339) % 1], i * 4)
  }
  const where = new THREE.InstancedBufferAttribute(at, 4)
  return [new THREE.IcosahedronGeometry(1, 0), new THREE.OctahedronGeometry(1, 0)].map((s) => {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', s.getAttribute('position'))
    geo.setAttribute('normal', s.getAttribute('normal'))
    geo.setAttribute('at', where)
    geo.instanceCount = n
    return geo
  })
}
