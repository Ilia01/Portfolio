// The TV tower and the cross on Sameba. Sizes and places come from the map: mast 10 m wide,
// cabin from 137 to 155 m, antenna up to 274.5 m, two legs that meet at 70 m.
import * as THREE from 'three'

export function marks(height) {
  const pos = []
  const col = []
  const white = [0.78, 0.77, 0.75]
  const red = [0.62, 0.13, 0.1]
  const gold = [0.86, 0.6, 0.18]
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  const D = new THREE.Vector3()
  const E = new THREE.Vector3()
  const face = (a, b, c, d, k) => {
    for (const p of [a, b, c, a, c, d]) {
      pos.push(...p)
      col.push(...k)
    }
  }
  // a square bar between two points
  const bar = (p, q, w, k) => {
    A.set(...p)
    B.set(...q)
    C.subVectors(B, A).normalize()
    D.set(Math.abs(C.y) > 0.9 ? 1 : 0, Math.abs(C.y) > 0.9 ? 0 : 1, 0).cross(C).normalize().multiplyScalar(w / 2)
    E.crossVectors(C, D).normalize().multiplyScalar(w / 2)
    const at = (o, s, t) => [o.x + D.x * s + E.x * t, o.y + D.y * s + E.y * t, o.z + D.z * s + E.z * t]
    const r = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    for (let i = 0; i < 4; i++) {
      const [m, n] = [r[i], r[(i + 1) % 4]]
      face(at(A, ...m), at(A, ...n), at(B, ...n), at(B, ...m), k)
    }
  }
  // a lattice of four posts with rings and crosses, from one square to another
  const truss = (p, wp, q, wq, n, t, tone) => {
    const ring = (f) => {
      const w = (wp + (wq - wp) * f) / 2
      const c = p.map((v, i) => v + (q[i] - v) * f)
      return [[-w, -w], [w, -w], [w, w], [-w, w]].map(([x, z]) => [c[0] + x, c[1], c[2] + z])
    }
    let a = ring(0)
    for (let i = 1; i <= n; i++) {
      const b = ring(i / n)
      const k = tone(i / n)
      for (let j = 0; j < 4; j++) {
        const m = (j + 1) % 4
        bar(a[j], b[j], t * 1.5, k)
        bar(b[j], b[m], t, k)
        bar(a[j], b[m], t * 0.8, k)
        bar(a[m], b[j], t * 0.8, k)
      }
      a = b
    }
  }
  const drum = (c, y0, y1, r0, r1, k, n = 28) => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832]
      const P = (r, t, y) => [c[0] + Math.cos(t) * r, y, c[1] + Math.sin(t) * r]
      face(P(r0, a, y0), P(r0, b, y0), P(r1, b, y1), P(r1, a, y1), k)
    }
  }
  const m = [134, -1992]
  const g = height(m[0], -m[1])
  const plain = () => white
  truss([m[0], g - 2, m[1]], 10.4, [m[0], g + 154, m[1]], 8.6, 22, 0.55, plain)
  drum(m, g - 2, g + 154, 1.6, 1.6, white, 10)
  drum(m, g + 134.5, g + 137, 5, 9.5, white)
  drum(m, g + 137, g + 142.5, 9.5, 9.5, white)
  drum(m, g + 142.5, g + 144, 9.7, 9.7, [0.1, 0.13, 0.18])
  drum(m, g + 144, g + 149, 9.5, 9.5, white)
  drum(m, g + 149, g + 150.5, 9.7, 9.7, [0.1, 0.13, 0.18])
  drum(m, g + 150.5, g + 154.5, 9.5, 9.5, white)
  drum(m, g + 154.5, g + 156, 9.5, 0, white)
  truss([m[0], g + 155, m[1]], 4.2, [m[0], g + 259.5, m[1]], 1.8, 20, 0.34, (f) => (Math.floor(f * 6.99) % 2 ? red : white))
  bar([m[0], g + 259, m[1]], [m[0], g + 274.5, m[1]], 0.8, red)
  const knee = [160, g + 70, -2003]
  truss(knee, 7.5, [138, g + 150, -1994], 5.5, 12, 0.5, plain)
  truss([168, height(168, 2041) - 2, -2041], 9, knee, 7.5, 11, 0.5, plain)
  truss([197, height(197, 1992) - 2, -1992], 9, knee, 7.5, 11, 0.5, plain)

  // Sameba: 86.1 m to the top of the cross, the cross itself 7.5 m
  const s = [-1915, -369]
  const y = height(s[0], -s[1]) + 80
  bar([s[0], y - 3, s[1]], [s[0], y + 7.5, s[1]], 0.7, gold)
  bar([s[0] - 2, y + 4.6, s[1]], [s[0] + 2, y + 4.6, s[1]], 0.6, gold)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return geo
}
