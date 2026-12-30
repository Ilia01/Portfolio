// Where things lie on the block, and the light on them. Shared by everything that stands on the ground.
export const COMMON = /* glsl */ `
precision highp float;
uniform sampler2D uShade, uNook, uWater, uGreen;
uniform vec4 uBox;      // u0, v0, width, height of the map
uniform vec3 uSun;
uniform float uDay, uNight;
uniform sampler2D uRim, uWarp;
uniform vec4 uMid;      // middle of the block, how far the lid is up, how far time has pulled it
uniform float uRings;   // how clear the rings of minutes are
vec2 bend(vec2 q){ return q + texture2D(uWarp, (q - uBox.xy) / uBox.zw).rg * uMid.w; }
vec3 put(vec3 p){ vec2 q = bend(vec2(p.x, -p.z)); return vec3(q.x, p.y + uMid.z, -q.y); }
vec2 mapAt(vec3 p){ return (vec2(p.x, -p.z) - uBox.xy) / uBox.zw; }
// how far inside the outline a point is
float cutAt(vec3 p){
  vec2 o = bend(vec2(p.x, -p.z)) - uMid.xy;
  return texture2D(uRim, vec2(atan(o.y, o.x) / 6.2831853 + .5, .5)).r - length(o);
}
// A low warm sun, and shade in the blue of the earth below. Held in the hand it is lit all round, like anything on a table.
const vec3 SUN = vec3(3.75, 2.62, 1.40);
vec3 light(vec3 col, vec3 n, float lit, float nook){
  float d = max(dot(n, uSun), 0.) * lit * uDay;
  vec3 up = mix(vec3(.36, .37, .56), vec3(.40, .47, .80), n.y * .5 + .5) * mix(vec3(1.), vec3(.15, .20, .44), uNight);
  return col * (SUN * d + up * mix(.8, 1.12, uDay) * nook);
}
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
`
export const EARTH = 'vec3(.0065, .0165, .118)'
// what a pixel ends up as; the noise keeps wide, even tones from banding
export const PIXEL = /* glsl */ `
// rings of even minutes around where you stand: the edge is an hour away, every ring a quarter of it
vec3 air(vec3 c, vec3 p){
  if (uRings <= 0.) return c;
  vec2 o = bend(vec2(p.x, -p.z)) - uMid.xy;
  float r = length(o), t = r / (cutAt(p) + r) * 4.;
  float w = max(abs(dFdx(r)), abs(dFdy(r))) / 1900., d = abs(fract(t + .5) - .5);
  return mix(c, vec3(3.2, 3.1, 2.9), smoothstep(w * 1.7, w * .5, d) * uRings * step(.5, t) * step(t, 3.5));
}
vec4 show(vec3 c){
  c = c * (1. + c * .16) / (1. + c * .78) * 1.12;
  c = pow(max(c, 0.), vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5) / 170.;
  return vec4(c, 1.);
}
`
