"use client"

// Particle Field — a Skal-style GPU particle plane in raw WebGL (no three.js, nothing fetched).
// ~16k points ride layered noise; out-of-focus points grow and fade (depth of field).
// `intensity` 0–1 (the CTA hover) pulls the field into a glowing sphere and shifts it toward the warm gold.

import * as React from "react"

export interface ParticleFieldProps {
  intensity?: number
  className?: string
  /** points per side; total = side² */
  side?: number
  color?: string
  warm?: string
}

const VS = `
attribute vec2 aUV;
uniform float uT, uIntro, uScale, uPoint, uFocus, uAperture, uDpr;
uniform mat4 uVP;
varying float vA; varying float vWarm;
float n3(vec3 p){ return sin(p.x*1.7+sin(p.z*1.3+p.y))*cos(p.z*1.1+sin(p.x*0.9))*0.5
                 + sin(p.x*3.1+p.z*2.3+p.y*1.7)*0.25 + sin(p.z*5.3-p.x*4.1)*0.12; }
void main(){
  vec2 uv = aUV * 2.0 - 1.0;
  float t = uT * 0.35;
  vec3 plane = vec3(uv.x * uScale, 0.0, uv.y * uScale);
  vec3 q = plane * 0.6;
  plane.y += n3(vec3(q.x, t, q.z)) * 0.55;
  plane.x += n3(vec3(q.z + 3.0, t * 0.8, q.x)) * 0.35;
  plane.z += n3(vec3(q.x - 2.0, t * 0.9, q.z + 5.0)) * 0.35;
  float th = aUV.x * 6.28318, ph = aUV.y * 3.14159;
  vec3 sph = vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th)) * (1.55 + n3(vec3(th, t, ph)) * 0.12);
  vec3 p = mix(plane, sph, smoothstep(0.0, 1.0, uIntro));
  vec4 c = uVP * vec4(p, 1.0);
  gl_Position = c;
  float coc = abs(c.w - uFocus) * uAperture * 0.35;
  gl_PointSize = clamp(uPoint * (0.35 + coc) * uDpr / max(c.w, 0.1) * 3.0, 1.0, 48.0);
  vA = clamp(0.9 / (1.0 + coc * coc * 6.0), 0.04, 0.9);
  vWarm = clamp(uIntro * 0.8 + p.y * 0.25, 0.0, 1.0);
}`

const FS = `
precision mediump float;
uniform vec3 uCol, uWarm; uniform float uOpacity;
varying float vA; varying float vWarm;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d) * vA * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(uCol, uWarm, vWarm) * a, a);
}`

function hex(h: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}
function persp(fov: number, a: number, n: number, f: number) {
  const t = 1 / Math.tan(fov / 2)
  return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]
}
function look(e: number[], c: number[]) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]
  let l = Math.hypot(zx, zy, zz) || 1
  zx /= l; zy /= l; zz /= l
  let xx = zz, xz = -zx
  l = Math.hypot(xx, xz) || 1
  xx /= l; xz /= l
  const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx
  return [xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]
}
function mul(a: number[], b: number[]) {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]
    o[c * 4 + r] = s
  }
  return o
}

export function ParticleField({ intensity = 0, className, side = 128, color = "#ffffff", warm = "#FFC700" }: ParticleFieldProps) {
  const ref = React.useRef<HTMLCanvasElement | null>(null)
  const target = React.useRef(intensity)
  target.current = intensity

  React.useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const gl = cv.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true })
    if (!gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader")
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const uv = new Float32Array(side * side * 2)
    for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++) {
      uv[i++] = (x + Math.random() * 0.6) / side
      uv[i++] = (y + Math.random() * 0.6) / side
    }
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW)
    const aUV = gl.getAttribLocation(prog, "aUV")
    gl.enableVertexAttribArray(aUV)
    gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0)
    const U: Record<string, WebGLUniformLocation | null> = {}
    ;["uT", "uIntro", "uScale", "uPoint", "uFocus", "uAperture", "uDpr", "uVP", "uCol", "uWarm", "uOpacity"].forEach((k) => (U[k] = gl.getUniformLocation(prog, k)))
    gl.uniform3fv(U.uCol, hex(color))
    gl.uniform3fv(U.uWarm, hex(warm))
    gl.uniform1f(U.uScale, 3.2)
    gl.uniform1f(U.uPoint, 3.0)
    gl.uniform1f(U.uFocus, 4.2)
    gl.uniform1f(U.uAperture, 1.8)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let w = 1, h = 1, dpr = 1, raf = 0, intro = 0, t = 0, last = performance.now(), visible = true
    let mx = 0, my = 0
    const size = () => {
      const r = cv.getBoundingClientRect()
      dpr = Math.min(2, window.devicePixelRatio || 1)
      w = Math.max(1, r.width); h = Math.max(1, r.height)
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      gl.viewport(0, 0, cv.width, cv.height)
      gl.uniform1f(U.uDpr, dpr)
    }
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1
      my = (e.clientY / window.innerHeight) * 2 - 1
    }
    const frame = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!reduced) t += dt
      intro += (target.current - intro) * (1 - Math.exp(-dt * 3))
      const a = 0.6 + t * 0.03 + mx * 0.15
      const eye = [Math.sin(a) * 4.6, 2.3 - my * 0.3 - intro * 0.8, Math.cos(a) * 4.6]
      gl.uniformMatrix4fv(U.uVP, false, mul(persp(0.9, w / h, 0.05, 50), look(eye, [0, 0, 0])))
      gl.uniform1f(U.uT, t)
      gl.uniform1f(U.uIntro, intro)
      gl.uniform1f(U.uOpacity, 0.95 + intro * 0.05)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.POINTS, 0, side * side)
      if (visible && (!reduced || Math.abs(target.current - intro) > 0.001)) raf = requestAnimationFrame(frame)
    }
    const wake = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame) } }
    size()
    frame(performance.now())
    const ro = new ResizeObserver(() => { size(); wake() })
    ro.observe(cv)
    const io = new IntersectionObserver((en) => { visible = en[0]?.isIntersecting ?? true; if (visible) wake() })
    io.observe(cv)
    window.addEventListener("pointermove", onMove, { passive: true })
    const poll = setInterval(wake, 250) // picks up hover changes when the loop is asleep
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(poll)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("pointermove", onMove)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [side, color, warm])

  return <canvas ref={ref} aria-hidden="true" className={className} style={{ display: "block", width: "100%", height: "100%" }} />
}
