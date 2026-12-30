// How the camera gets from one view to another. It pulls back only as far as the distance asks for,
// then comes in (van Wijk and Nuij, 2003), turning first and settling last.
const soft = (t) => t * t * t * (t * (6 * t - 15) + 10)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export function flight(a, b, { wide, lift = null, rho = 1.25 }) {
  const [du, dv] = [b.u - a.u, b.v - a.v]
  const d = Math.hypot(du, dv)
  const [w0, w1] = [a.dist * wide, b.dist * wide]
  let long
  let where
  if (d < 1) {
    const k = Math.log(w1 / w0)
    long = Math.abs(k) / rho
    where = (t) => [t, w0 * Math.exp(k * t)]
  } else {
    const r2 = rho * rho
    const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d)
    const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d)
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
    long = (r1 - r0) / rho
    where = (t) => {
      const s = t * long
      return [(w0 / r2 / d) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)), (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0)]
    }
  }
  const turn = b.az - a.az
  const up = lift ?? clamp(Math.abs(turn) * 0.09 + long * 2.2, 0, 9)
  return {
    sec: clamp(1.15 + long * 0.55 + Math.abs(turn) * 0.006, 1.3, 3),
    // t runs evenly from 0 to 1; go is how far along, round how far turned
    at(t) {
      const slow = 1 - (1 - t) ** 1.55 // leaves briskly, lands gently
      const [go, w] = where(soft(slow))
      const round = soft(clamp(slow / 0.86, 0, 1))
      const tip = soft(clamp((slow - 0.08) / 0.92, 0, 1))
      return {
        go, round,
        view: {
          u: a.u + du * go, v: a.v + dv * go, dist: w / wide, az: a.az + turn * round,
          pitch: a.pitch + (b.pitch - a.pitch) * tip + up * Math.sin(Math.PI * slow) ** 2,
          high: a.high + (b.high - a.high) * go,
        },
      }
    },
  }
}
