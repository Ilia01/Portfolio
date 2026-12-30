// Light, haze and the cut, shared by everything that stands on the ground.
export const COMMON = /* glsl */ `
precision highp float;
uniform sampler2D uShade, uNook, uWater, uGreen, uCut;
uniform vec4 uBox;      // u0, v0, width, height of the map
uniform vec4 uAxis;     // along the trip, across it
uniform vec4 uSpan;     // start and length of the cut line, how open, softness
uniform vec3 uSun;
uniform float uDay, uFar;
vec2 mapAt(vec3 p){ return (vec2(p.x, -p.z) - uBox.xy) / uBox.zw; }
float cutAt(vec3 p){
  vec2 q = vec2(p.x, -p.z);
  float s = (dot(q, uAxis.xy) - uSpan.x) / uSpan.y;
  float i = clamp(s, 0., 1.) * 512. - .5, a = floor(i);
  float c = mix(texture2D(uCut, vec2((a + .5) / 512., .5)).r, texture2D(uCut, vec2((a + 1.5) / 512., .5)).r, i - a);
  return dot(q, uAxis.zw) - c;
}
// Two lights only: a low warm sun, and shade in the blue of the earth below.
const vec3 SUN = vec3(3.75, 2.62, 1.40);
const vec3 SKY = vec3(.17, .255, .70);
const vec3 HAZE = vec3(.80, .93, 1.24);
float solid = 1.; // the last hills let the sky through
vec3 light(vec3 col, vec3 n, float lit, float nook){
  float d = max(dot(n, uSun), 0.) * lit * uDay;
  vec3 up = mix(vec3(.20, .23, .50), SKY, n.y * .5 + .5);
  return col * (SUN * d + up * mix(.8, 1.12, uDay) * nook);
}
vec3 air(vec3 c, vec3 p){
  float far = length(p - cameraPosition);
  float f = 1. - exp(-pow(max(far - uFar * 1.04, 0.) / uFar, 1.25) * 1.5);
  // it lies in the valley, the ridges stand clear of it
  f *= mix(.42, 1., exp(-max(p.y - 440., 0.) / 260.));
  f = min(f, .86);
  solid = 1. - smoothstep(15000., 27000., length(vec2(p.x, -p.z) - uBox.xy - uBox.zw * .5));
  float toSun = max(dot(normalize(p - cameraPosition), uSun), 0.);
  return mix(c, mix(HAZE, vec3(1.32, 1.12, .92), toSun * toSun * .45) * mix(.3, 1., uDay), clamp(f, 0., 1.));
}
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
`
export const EARTH = 'vec3(.0065, .0165, .118)'
// what a pixel ends up as; the noise keeps wide, even tones from banding
export const PIXEL = /* glsl */ `
vec4 show(vec3 c){
  c = c * (1. + c * .16) / (1. + c * .78) * 1.12;
  c = pow(max(c, 0.), vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5) / 170.;
  return vec4(c * solid, solid);
}
`
