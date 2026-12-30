// Things that run on the streets: the trip drawn on the ground, and the buses.
import * as THREE from 'three'

export const measure = (pts) => {
  const d = [0]
  for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return d
}
export function along(r, at) {
  const d = Math.min(Math.max(at, 0), r.d[r.d.length - 1])
  let a = 0
  let b = r.d.length - 1
  while (b - a > 1) {
    const m = (a + b) >> 1
    if (r.d[m] > d) b = m
    else a = m
  }
  const t = (d - r.d[a]) / (r.d[b] - r.d[a] || 1)
  return [r.pts[a][0] + (r.pts[b][0] - r.pts[a][0]) * t, r.pts[a][1] + (r.pts[b][1] - r.pts[a][1]) * t]
}

// A line of steady thickness on screen. Where a building stands in front it shows through faintly.
export function trail(world, pts, { color, wide, dots = 0 }) {
  const r = { pts, d: measure(pts) }
  const long = r.d[r.d.length - 1]
  const n = Math.max(2, Math.ceil(long / 18))
  const p = Array.from({ length: n + 1 }, (_, i) => along(r, (i / n) * long))
  const pos = []
  const run = []
  const ix = []
  p.forEach((c, i) => {
    const a = p[Math.max(0, i - 2)]
    const b = p[Math.min(n, i + 2)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    for (const s of [-1, 1]) {
      pos.push(c[0], world.deck(...c) + 1.5, -c[1])
      run.push((-(b[1] - a[1]) / l) * s, ((b[0] - a[0]) / l) * s, (i / n) * long, s)
    }
    if (i) ix.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('run', new THREE.Float32BufferAttribute(run, 4))
  geo.setIndex(ix)
  const own = { uW: { value: 10 }, uDots: { value: dots }, uUpto: { value: 0 }, uFast: { value: 0 }, uCol: { value: new THREE.Color(color) }, uSee: { value: 1 } }
  const make = (see) =>
    world.mat(
      `attribute vec4 run; uniform float uW; varying vec4 R; varying vec3 P;
      void main(){ R = run; P = position + vec3(run.x, 0., -run.y) * uW * .5 + vec3(0., uW * .12, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      `varying vec4 R; varying vec3 P; uniform float uW, uDots, uUpto, uFast, uSee; uniform vec3 uCol;
      void main(){
        if (R.z > uFast || cutAt(P) < 0.) discard;
        // solid as far as the slowest bus has got, faint up to where the quickest one is
        float a = R.z > uUpto ? .42 : 1.;
        if (uDots > 0.) {
          vec2 q = vec2((fract(R.z / (uW * uDots)) - .5) * uDots * 2., R.w);
          a *= 1. - smoothstep(.72, .95, length(q));
        }
        if (a < .02) discard;
        gl_FragColor = vec4(pow(uCol, vec3(1. / 2.2)), a * uSee);
      }`,
      { transparent: true, depthWrite: false, depthTest: see === 1, side: THREE.DoubleSide, extra: { ...own, uSee: { value: see } } },
    )
  const group = new THREE.Group()
  ;[0.5, 1].forEach((see, i) => {
    const m = new THREE.Mesh(geo, make(see))
    m.renderOrder = 5 + i
    m.frustumCulled = false
    group.add(m)
  })
  group.userData = { own, long, wide }
  return group
}

export function fleet(world, most) {
  const geo = new THREE.InstancedBufferGeometry()
  const box = new THREE.BoxGeometry(1, 0.34, 0.32)
  geo.setAttribute('position', box.getAttribute('position'))
  geo.setAttribute('normal', box.getAttribute('normal'))
  geo.setIndex(box.index)
  const at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  const how = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2)
  at.setUsage(THREE.DynamicDrawUsage)
  how.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('at', at)
  geo.setAttribute('how', how)
  geo.instanceCount = 0
  const m = new THREE.Mesh(
    geo,
    world.mat(
      `attribute vec4 at; attribute vec2 how; varying vec3 P, N, L;
      void main(){
        vec2 d = vec2(cos(at.w), sin(at.w)); vec3 p = position * how.x; L = position;
        P = at.xyz + vec3(p.x * d.x - p.z * d.y, p.y + how.x * .2, -(p.x * d.y + p.z * d.x));
        N = vec3(normal.x * d.x - normal.z * d.y, normal.y, -(normal.x * d.y + normal.z * d.x));
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
      }`,
      `varying vec3 P, N, L;
      void main(){
        if (cutAt(P) < 0.) discard;
        float glass = step(-.02, L.y) * step(L.y, .11) * step(abs(N.y), .5);
        vec3 c = mix(vec3(1., .56, .02), vec3(.05, .07, .12), glass);
        gl_FragColor = show(light(c, normalize(N), 1., 1.) * 1.15 + c * .25);
      }`,
      { side: THREE.DoubleSide },
    ),
  )
  m.frustumCulled = false
  m.renderOrder = 8
  let n = 0
  return {
    mesh: m,
    start: () => (n = 0),
    put(p, q, long) {
      if (n >= most) return
      at.setXYZW(n, p[0], world.deck(...p) + 1, -p[1], Math.atan2(q[1] - p[1], q[0] - p[0]))
      how.setXY(n++, long, 0)
    },
    done() {
      geo.instanceCount = n
      at.needsUpdate = how.needsUpdate = true
    },
  }
}
