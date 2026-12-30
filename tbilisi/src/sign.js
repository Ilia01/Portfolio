// The big words stand in the land itself, past the first ridge and in front of the mountains.
// Their place and shape come from the page, so they stay ordinary text for reading and for the first moment.
import * as THREE from 'three'

export function openSign(world, renderer) {
  const paper = document.createElement('canvas')
  const pen = paper.getContext('2d')
  const map = new THREE.CanvasTexture(paper)
  map.premultiplyAlpha = true
  map.generateMipmaps = false
  map.minFilter = THREE.LinearFilter
  const own = { uMap: { value: map }, uAt: { value: new THREE.Vector4() }, uZ: { value: 1 }, uBar: { value: new THREE.Vector4() }, uBlink: { value: 0 } }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: own,
      vertexShader: 'uniform vec4 uAt; uniform float uZ; varying vec2 q; void main(){ q = uv; gl_Position = vec4(uAt.xy + uv * uAt.zw, uZ, 1.); }',
      fragmentShader: 'uniform sampler2D uMap; uniform vec4 uBar; uniform float uBlink; varying vec2 q; void main(){ vec2 b = step(uBar.xy, q) * step(q, uBar.zw); gl_FragColor = mix(texture2D(uMap, q), vec4(1., .761, .102, 1.), b.x * b.y * uBlink); }',
      transparent: true, premultipliedAlpha: true, depthWrite: false,
    }),
  )
  mesh.frustumCulled = false
  world.scene.add(mesh)
  let at = null
  let up = 0 // how far the words have risen, from 0 to 1
  const range = document.createRange()

  function draw(el) {
    const box = el?.getBoundingClientRect()
    if (!box?.width) return (at = null)
    const px = parseFloat(getComputedStyle(el).fontSize)
    const pad = px * 0.32
    const d = Math.min(renderer.getPixelRatio(), 2)
    at = { x: box.left - pad, y: box.top - pad, w: box.width + pad * 2, h: box.height + pad * 2 }
    const [w, h] = [Math.ceil(at.w * d), Math.ceil(at.h * d)]
    if (paper.width !== w || paper.height !== h) {
      map.dispose()
      Object.assign(paper, { width: w, height: h })
    }
    pen.setTransform(d, 0, 0, d, -at.x * d, -at.y * d)
    pen.clearRect(at.x, at.y, at.w, at.h)
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const s = getComputedStyle(n.parentElement)
      pen.font = `${s.fontWeight} condensed ${s.fontSize} "Noto Georgian", sans-serif`
      pen.fillStyle = s.getPropertyValue('--sign') || '#131f5c'
      pen.globalAlpha = +s.getPropertyValue('--faint') || 1
      const up = pen.measureText('ა').fontBoundingBoxAscent
      const down = pen.measureText('ა').fontBoundingBoxDescent
      ;[...n.data].forEach((c, i) => {
        if (!c.trim()) return
        range.setStart(n, i)
        range.setEnd(n, i + 1)
        const r = range.getBoundingClientRect()
        pen.fillText(c, r.left, r.top + (r.height - up - down) / 2 + up)
      })
    }
    pen.globalAlpha = 1
    const mark = el.querySelector('.caret')?.getBoundingClientRect()
    if (mark) own.uBar.value.set((mark.left - at.x) / at.w, 1 - (mark.bottom - at.y) / at.h, (mark.right - at.x) / at.w, 1 - (mark.top - at.y) / at.h)
    else own.uBar.value.set(2, 2, 2, 2)
    for (const bar of el.querySelectorAll(':scope > i:not(.caret)')) {
      const r = bar.getBoundingClientRect()
      pen.fillStyle = '#ffc21a'
      pen.fillRect(r.left, r.top, r.width, r.height)
    }
    map.needsUpdate = true
  }
  return {
    draw,
    get up() {
      return up
    },
    set up(v) {
      up = v
    },
    // far: how many metres from the eye the words stand. They rise from behind the ridge and set behind it.
    update(cam, far, goal, dt, blink) {
      up = dt === null ? goal : up + (goal - up) * (1 - Math.exp(-dt * (goal ? 5.5 : 9)))
      if (Math.abs(goal - up) < 0.002) up = goal
      mesh.visible = !!at && up > 0
      if (!mesh.visible) return
      own.uBlink.value = blink
      const lift = -(1 - up) * at.h
      own.uAt.value.set((at.x / innerWidth) * 2 - 1, 1 - ((at.y + at.h - lift) / innerHeight) * 2, (at.w / innerWidth) * 2, (at.h / innerHeight) * 2)
      const [n, f] = [cam.near, cam.far]
      own.uZ.value = (f + n) / (f - n) - (2 * f * n) / ((f - n) * far)
    },
  }
}
