/* Three.js pack renderer. Lazy-loaded on pack detail only; never imported by other routes. */
import * as THREE from 'three'

const DEG = Math.PI / 180
const cache = new Map()
const CACHE_VER = 'pouch7'

// Rip deformation lives in the vertex shader. The pouch is drawn twice from one geometry: the body keeps everything below
// the tear line, the strip everything above it (see FRAG). Every rip term is exactly zero at rest (uTension = uProg = 0),
// so idle renders the pouch unchanged.
const VERT = /* glsl */ `
attribute float aKind;
uniform float uTearV;
uniform float uTension;
uniform float uProg;
uniform float uDir;
uniform float uStrip;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vKind;
varying float vTear;
varying float vShade;
void main() {
  vUv = uv;
  vKind = aKind;
  vTear = 0.0;
  vShade = 1.0;
  vec3 p = position;
  float yT = uTearV * 3.0 - 1.5;
  // How torn the seam is at this column: 0 ahead of the tear front, 1 well behind it.
  float s = uDir > 0.0 ? uv.x : 1.0 - uv.x;
  float t = clamp((uProg * 1.18 - s) / 0.18, 0.0, 1.0);
  if (uTension > 0.0) {
    // Foil under grip: crossing crinkles and a stretch away from the seam, strongest at the seam, relaxing behind the tear.
    float band = exp(-pow((p.y - yT) / 0.42, 2.0));
    float k = uTension * band * (1.0 - t);
    float w = sin(p.x * 23.0 + p.y * 7.0) * sin(p.x * 9.0 - p.y * 15.0 + 1.7);
    p.z += sign(p.z) * k * (0.012 + 0.02 * w);
    p.y += k * 0.012 * sign(p.y - yT);
    p.x *= 1.0 - k * 0.014;
    vShade = 1.0 + k * w * 0.09;
  }
  if (t > 0.0) {
    vTear = t;
    if (uStrip > 0.5) {
      // The strip lifts free of the seam and bends back a little, curling slightly more away from the seam, so its
      // printed face stays in view.
      float dy = p.y - yT;
      float th = t * (0.32 + 1.1 * max(dy, 0.0));
      float c = cos(th);
      float sn = sin(th);
      float y2 = yT + dy * c + p.z * sn + t * 0.055;
      float z2 = p.z * c - dy * sn + t * 0.02;
      p.x += uDir * t * t * 0.05;
      p.y = y2;
      p.z = z2;
    }
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uLight;
uniform vec3 uFill;
uniform vec3 uRim;
uniform vec3 uCam;
uniform vec3 uSideTint;
uniform float uSide;
uniform float uFade;
uniform float uCut;
uniform float uStrip;
uniform float uTearV;
uniform float uTearAmp;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vKind;
varying float vTear;
varying float vShade;

// The tear line across the seam, in UV: slow wander, faster ripple and a fine stepped jitter for torn fibres.
// Mirrors tearCurve() in JS.
float tearCurve(float u) {
  float n = sin(u * 31.0 + 1.3) * 0.5 + sin(u * 73.0 + 0.4) * 0.3 + sin(u * 151.0 + 2.1) * 0.12;
  float h = fract(sin(floor(u * 240.0) * 12.9898) * 43758.5453) - 0.5;
  return uTearV + uTearAmp * (n + h * 0.35);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (uFade < 0.02) discard;
  // Rip: body and strip keep complementary sides of the same line, so the pack is seamless until it tears.
  float torn = 0.0;
  vec3 core = vec3(0.0);
  if (uCut > 0.5) {
    float d = vUv.y - tearCurve(vUv.x);
    if (uStrip > 0.5) { if (d <= 0.0) discard; }
    else if (d > 0.0) discard;
    // Exposed foil core along a torn edge: a pale, fibrous rim of uneven width.
    float fib = hash(floor(vUv * vec2(700.0, 1100.0)));
    float e = 0.002 + 0.003 * fib;
    torn = step(0.015, vTear) * (1.0 - smoothstep(0.0, e, abs(d))) * 0.9;
    core = vec3(0.84, 0.83, 0.8) * (0.7 + 0.3 * fib);
  }
  vec3 n = normalize(vN);
  vec3 view = normalize(uCam - vW);
  vec3 L = normalize(uLight);
  vec3 F = normalize(uFill);
  float fade = uFade;

  if (vKind < 0.5) {
    // Printed face: approved artwork is drawn with its exact pixels. No lighting,
    // limb darkening, fresnel or specular may change the art. (vShade and torn are exactly 1 and 0 at rest; they
    // only crinkle the foil under tension and mark a torn edge during a rip.)
    if (tex.a < 0.08) discard;
    vec3 rgb = mix(tex.rgb * vShade, core, torn);
    gl_FragColor = vec4(rgb * tex.a * fade, tex.a * fade);
    return;
  }

  if (vKind < 1.5) {
    float ndl = 0.28 + 0.5 * max(dot(n, L), 0.0) + 0.18 * max(dot(n, F), 0.0);
    float spec = pow(max(dot(n, normalize(L + view)), 0.0), 48.0);
    vec3 base = mix(uSideTint, tex.rgb, 0.7);
    vec3 col = mix(base * ndl + vec3(0.95, 0.9, 0.8) * spec * 0.18, core, torn);
    float a = max(tex.a, 0.94) * fade;
    gl_FragColor = vec4(col * a, a);
    return;
  }

  if (tex.a < 0.08) discard;
  float ndl = 0.16 + 0.5 * max(dot(n, L), 0.0);
  vec3 col = mix(mix(uSideTint * 0.18, tex.rgb * 0.12, 0.35) * ndl, core * 0.8, torn);
  gl_FragColor = vec4(col * tex.a * fade, tex.a * fade);
}
`

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function addQuad(buf, p0, p1, p2, p3, uv0, uv1, uv2, uv3, kind) {
  const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2]
  const bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2]
  let nx = ay * bz - az * by
  let ny = az * bx - ax * bz
  let nz = ax * by - ay * bx
  const len = Math.hypot(nx, ny, nz) || 1
  nx /= len; ny /= len; nz /= len
  const base = buf.pos.length / 3
  buf.pos.push(...p0, ...p1, ...p2, ...p3)
  buf.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz)
  buf.uv.push(...uv0, ...uv1, ...uv2, ...uv3)
  buf.kind.push(kind, kind, kind, kind)
  buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

function distanceTransform(mask, w, h) {
  const d = new Float32Array(w * h)
  const INF = 1e5
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? INF : 0
  const tryMin = (i, j, c) => {
    if (j < 0 || j >= d.length) return
    d[i] = Math.min(d[i], d[j] + c)
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!mask[i]) continue
      if (x > 0) tryMin(i, i - 1, 1)
      if (y > 0) tryMin(i, i - w, 1)
      if (x > 0 && y > 0) tryMin(i, i - w - 1, 1.414)
      if (x + 1 < w && y > 0) tryMin(i, i - w + 1, 1.414)
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (!mask[i]) continue
      if (x + 1 < w) tryMin(i, i + 1, 1)
      if (y + 1 < h) tryMin(i, i + w, 1)
      if (x + 1 < w && y + 1 < h) tryMin(i, i + w + 1, 1.414)
      if (x > 0 && y + 1 < h) tryMin(i, i + w - 1, 1.414)
    }
  }
  return d
}

function buildGeometry(img) {
  const col = 96
  const row = 144
  const c = document.createElement('canvas')
  c.width = col
  c.height = row
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, col, row)
  const { data } = ctx.getImageData(0, 0, col, row)
  const T = 18
  const mask = new Uint8Array(col * row)
  let er = 0, eg = 0, eb = 0, en = 0
  let minY = row, maxY = 0, minX = col, maxX = 0
  for (let y = 0; y < row; y++) {
    for (let x = 0; x < col; x++) {
      const p = (y * col + x) * 4
      if (data[p + 3] > T) {
        mask[y * col + x] = 1
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        er += data[p]; eg += data[p + 1]; eb += data[p + 2]; en++
      }
    }
  }
  const dist = distanceTransform(mask, col, row)
  const spanY = Math.max(1, maxY - minY)
  const zGrid = new Float32Array(col * row)

  const X = (x) => (x / (col - 1)) * 2 - 1
  const Y = (y) => (1 - y / (row - 1)) * 3 - 1.5
  const U = (x) => x / (col - 1)
  const V = (y) => 1 - y / (row - 1)

  for (let y = 0; y < row; y++) {
    for (let x = 0; x < col; x++) {
      const i = y * col + x
      if (!mask[i]) continue
      const vn = (y - minY) / spanY
      const u = x / (col - 1)
      const crimp = vn < 0.1 || vn > 0.9
      const s = Math.min(1, dist[i] / (crimp ? 2.4 : 6.2))
      const sm = s * s * (3 - 2 * s)
      const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, Math.max(0, (vn - 0.08) / 0.84)))
      if (crimp) {
        const rib = Math.abs(Math.sin(u * Math.PI * 22))
        zGrid[i] = 0.02 + 0.024 * sm + 0.012 * rib
      } else {
        zGrid[i] = 0.034 + 0.11 * sm + 0.075 * belly * sm
      }
    }
  }

  const buf = { pos: [], n: [], uv: [], kind: [], idx: [] }
  const frontOf = new Int32Array(col * row).fill(-1)
  const backOf = new Int32Array(col * row).fill(-1)

  const pushVert = (x, y, z, nx, ny, nz, kind) => {
    const idx = buf.pos.length / 3
    buf.pos.push(X(x), Y(y), z)
    buf.n.push(nx, ny, nz)
    buf.uv.push(U(x), V(y))
    buf.kind.push(kind)
    return idx
  }

  const normalAt = (x, y, sign) => {
    const i = y * col + x
    const zl = x > 0 && mask[i - 1] ? zGrid[i - 1] : zGrid[i]
    const zr = x + 1 < col && mask[i + 1] ? zGrid[i + 1] : zGrid[i]
    const zu = y > 0 && mask[i - col] ? zGrid[i - col] : zGrid[i]
    const zd = y + 1 < row && mask[i + col] ? zGrid[i + col] : zGrid[i]
    const dx = 2 / (col - 1)
    const dy = 3 / (row - 1)
    let nx = -(zr - zl) / (2 * dx)
    let ny = (zd - zu) / (2 * dy)
    let nz = 1 * sign
    if (sign < 0) { nx = -nx; ny = -ny }
    const len = Math.hypot(nx, ny, nz) || 1
    return [nx / len, ny / len, nz / len]
  }

  for (let y = 0; y < row; y++) {
    for (let x = 0; x < col; x++) {
      const i = y * col + x
      if (!mask[i]) continue
      const nf = normalAt(x, y, 1)
      const nb = normalAt(x, y, -1)
      frontOf[i] = pushVert(x, y, zGrid[i], nf[0], nf[1], nf[2], 0)
      backOf[i] = pushVert(x, y, -zGrid[i], nb[0], nb[1], nb[2], 2)
    }
  }

  const tri = (a, b, c) => { buf.idx.push(a, b, c) }
  for (let y = 0; y < row - 1; y++) {
    for (let x = 0; x < col - 1; x++) {
      const a = y * col + x
      const b = a + 1
      const c = a + col
      const d = c + 1
      const fa = frontOf[a], fb = frontOf[b], fc = frontOf[c], fd = frontOf[d]
      if (fa >= 0 && fb >= 0 && fc >= 0 && fd >= 0) {
        tri(fa, fc, fd); tri(fa, fd, fb)
        tri(backOf[a], backOf[b], backOf[d]); tri(backOf[a], backOf[d], backOf[c])
      } else if (fa >= 0 && fb >= 0 && fc >= 0) {
        tri(fa, fc, fb); tri(backOf[a], backOf[b], backOf[c])
      } else if (fa >= 0 && fb >= 0 && fd >= 0) {
        tri(fa, fd, fb); tri(backOf[a], backOf[b], backOf[d])
      } else if (fa >= 0 && fc >= 0 && fd >= 0) {
        tri(fa, fc, fd); tri(backOf[a], backOf[d], backOf[c])
      } else if (fb >= 0 && fc >= 0 && fd >= 0) {
        tri(fb, fc, fd); tri(backOf[b], backOf[d], backOf[c])
      }
    }
  }

  const rimBetween = (x0, y0, x1, y1) => {
    const i0 = y0 * col + x0
    const i1 = y1 * col + x1
    if (frontOf[i0] < 0 || frontOf[i1] < 0) return
    const u0 = [U(x0), V(y0)]
    const u1 = [U(x1), V(y1)]
    addQuad(
      buf,
      [X(x0), Y(y0), zGrid[i0]],
      [X(x1), Y(y1), zGrid[i1]],
      [X(x1), Y(y1), -zGrid[i1]],
      [X(x0), Y(y0), -zGrid[i0]],
      u0, u1, u1, u0,
      1,
    )
  }

  for (let y = 0; y < row - 1; y++) {
    for (let x = 0; x < col; x++) {
      const i = y * col + x
      if (!mask[i] || !mask[i + col]) continue
      const leftOut = x === 0 || !mask[i - 1] || !mask[i + col - 1]
      const rightOut = x === col - 1 || !mask[i + 1] || !mask[i + col + 1]
      if (leftOut) rimBetween(x, y + 1, x, y)
      if (rightOut) rimBetween(x, y, x, y + 1)
    }
  }
  for (let y = 0; y < row; y++) {
    for (let x = 0; x < col - 1; x++) {
      const i = y * col + x
      if (!mask[i] || !mask[i + 1]) continue
      const topOut = y === 0 || !mask[i - col] || !mask[i + 1 - col]
      const botOut = y === row - 1 || !mask[i + col] || !mask[i + 1 + col]
      if (topOut) rimBetween(x, y, x + 1, y)
      if (botOut) rimBetween(x + 1, y, x, y)
    }
  }

  const geo = {
    pos: buf.pos,
    n: buf.n,
    uv: buf.uv,
    kind: buf.kind,
    idx: buf.idx,
  }
  const edge = en ? [er / en / 255, eg / en / 255, eb / en / 255] : [0.45, 0.25, 0.8]
  // The tear runs through the plain foil band just under the top seal: 7.5% down this wrapper's own silhouette. Every
  // approved wrapper keeps its seal within the top ~6% and its printing below ~11%, so one rule serves all of them.
  const tearV = V(minY + TEAR_AT * spanY)
  return { geo, edge, tearV }
}

const TEAR_AT = 0.075
const TEAR_AMP = 0.0042

/** The tear line in UV (mirrors tearCurve in FRAG). Exported for tests and tools. */
export function tearCurve(u, tearV, amp = TEAR_AMP) {
  const n = Math.sin(u * 31 + 1.3) * 0.5 + Math.sin(u * 73 + 0.4) * 0.3 + Math.sin(u * 151 + 2.1) * 0.12
  const s = Math.sin(Math.floor(u * 240) * 12.9898) * 43758.5453
  const h = s - Math.floor(s) - 0.5
  return tearV + amp * (n + h * 0.35)
}

function makeGeometry(data) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.n, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2))
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(data.kind, 1))
  geo.setIndex(data.idx)
  return geo
}

async function getAssets(src) {
  const key = `${CACHE_VER}:${src}`
  if (cache.has(key)) return cache.get(key)
  const pending = (async () => {
    const img = await loadImage(src)
    const { geo, edge, tearV } = buildGeometry(img)
    return { img, geo, edge, tearV }
  })()
  cache.set(key, pending)
  return pending
}

function makeTexture(img, renderer) {
  const tex = new THREE.Texture(img)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  tex.premultiplyAlpha = true
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  return tex
}

function pose(over = {}) {
  return {
    bx: 0, by: 0, bz: 0, brx: 0.04, bry: 0.14, brz: 0,
    sx: 1, sy: 1, scale: 1, fade: 1, cam: 1, look: 0,
    slx: 0, sly: 0.02, slz: 0.12, slrx: 0.08, slry: 0.12, slsc: 0.72, slop: 0,
    ...over,
  }
}

// The slab waits inside the pouch, square to it, until the tear opens the top; then it slides out through the opening
// and the pack drops away beneath it. While it is inside, its pose matches the body's so it never pokes through the foil.
const INSIDE = { slx: 0, sly: -0.12, slz: 0, slrx: 0.04, slry: 0.14, slsc: 1.25 }
const RIP_POSE = {
  enter: pose({ ...INSIDE }),
  // Grip: the foil is pulled taut across the seal, the top tips back a touch, the camera finds the seam.
  // `cam` is relative to the idle float's camera distance: 1 is exactly the floating framing, 1.21 the rip's wide one.
  wind: pose({ ...INSIDE, sx: 1.02, sy: 0.985, brx: 0.08, slrx: 0.08, cam: 0.97, look: 0.06 }),
  // The nick at the notch.
  hit: pose({ ...INSIDE, sx: 1.012, sy: 0.99, brx: 0.09, slrx: 0.09, brz: -0.012, cam: 0.955, look: 0.08 }),
  tear: pose({ ...INSIDE, brx: 0.1, slrx: 0.1, by: -0.04, cam: 0.97, look: 0.1, slop: 1 }),
  // The slab slides up out of the opened top; the camera widens with it.
  bloom: pose({ ...INSIDE, brx: 0.06, slrx: 0.06, by: -0.08, cam: 1.14, look: 0.38, sly: 0.92, slop: 1 }),
  // The pack drops away and fades; the slab comes forward to centre.
  hold: pose({
    by: -1.9, bz: -0.3, brx: 0.12, fade: 0, scale: 0.94, cam: 1.21, look: 0.06,
    slx: 0, sly: 0.08, slz: 0.42, slrx: -0.03, slry: 0.1, slsc: 1.42, slop: 1,
  }),
  reveal: pose({
    by: -1.9, bz: -0.3, brx: 0.12, fade: 0, scale: 0.94, cam: 1.21, look: 0.04,
    slx: 0, sly: 0.06, slz: 0.46, slrx: -0.02, slry: 0.03, slsc: 1.46, slop: 1,
  }),
}

const RIP_K = { enter: 6, wind: 5, hit: 12, tear: 3.2, bloom: 2.2, hold: 3.4, reveal: 4 }
// Per-key rate multipliers: in `hold` the slab moves forward more slowly than the pack drops, so the pack has cleared
// the slab before the slab passes the foil's plane.
const RIP_RATE = { slz: 0.45 }

/**
 * The rip, as a timeline on the beats the original rip driver used (RipScene: enter 0, wind 700, hit 1500, tear 1720,
 * bloom 3200, hold 4600, reveal 6400 ms). Its sound cues (rip noise from `tear` for 0.75 s, slide from `bloom`) stay
 * in sync: the tear runs across the seam inside the rip noise.
 */
export const RIP_BEATS = [['enter', 0], ['wind', 700], ['hit', 1500], ['tear', 1720], ['bloom', 3200], ['hold', 4600], ['reveal', 6400]]
export const RIP_END = 6400
const TEAR = { nick: [1500, 1600], run: [1720, 2440], fly: [2360, 3000] }

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c) }
const span = (t, [a, b]) => clamp01((t - a) / (b - a))

export function ripBeatAt(T) {
  let beat = RIP_BEATS[0][0]
  for (const [name, at] of RIP_BEATS) if (T >= at) beat = name
  return beat
}

/** Tension, tear progress and strip throw at time T (ms). Pure, so a rip can be scrubbed and replayed exactly. */
export function ripCurves(T) {
  // Tension builds through the grip with a faint tremor, and holds while the tear runs (the shader relaxes it behind
  // the tear front).
  const grip = smooth(span(T, [700, 1500]))
  const tremor = T > 700 && T < 1720 ? 0.06 * Math.sin(T * 0.045) * grip : 0
  const tension = T >= TEAR.run[1] ? 0 : clamp01(grip + tremor)
  // A nick at the notch, a held breath, then the tear runs across the seam in stick-slip bursts. Monotonic: the slip
  // term never outruns the run.
  const nick = 0.05 * smooth(span(T, TEAR.nick))
  const x = span(T, TEAR.run)
  const slip = x - (Math.sin(x * Math.PI * 8) / (Math.PI * 8)) * 0.55
  const prog = T < TEAR.run[0] ? nick : 0.05 + 0.95 * smooth(slip)
  return { tension, prog, fly: span(T, TEAR.fly) }
}

function buildSlab() {
  const group = new THREE.Group()
  const w = 0.9
  const h = 1.26
  const d = 0.074
  const plastic = new THREE.MeshBasicMaterial({ color: 0x17171f })
  const front = new THREE.MeshBasicMaterial({ color: 0x1b1b24, transparent: true, opacity: 1 })
  const back = new THREE.MeshBasicMaterial({ color: 0x0b0b0f })
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [plastic, plastic, plastic, plastic, front, back])
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.97, h * 0.97),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 }),
  )
  // Slim enough to ride inside the pouch's thinnest part (the seal band) without touching the foil.
  box.scale.z = 0.45
  glass.position.z = (d * 0.45) / 2 + 0.003
  group.add(box)
  group.add(glass)
  group.visible = false
  return { group, front, box }
}

function lerp(a, b, t) { return a + (b - a) * t }

export function createPackEngine(canvas, opts) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40)
  const root = new THREE.Group()
  scene.add(root)
  const leftG = new THREE.Group()
  const rightG = new THREE.Group()
  root.add(leftG)
  root.add(rightG)

  const state = {
    ready: false,
    // Idle float. Sway repeats every ~7s (2π × period), bob every ~4s (2π × bob); bobAmp × 0.006 is the lift in scene
    // units (0.072 ≈ 3% of the pack's height). Readable as floating without competing with the page. `amp` scales it.
    pose: opts.pose || { yaw: 0, pitch: 6, yawAmp: 9 * (opts.amp ?? 1), pitchAmp: 3.2 * (opts.amp ?? 1), period: 1.1, bob: 0.65, bobAmp: 12 * (opts.amp ?? 1), phase: opts.phase || 0 },
    ptr: { x: 0, y: 0, z: 0 },
    beat: opts.ripBeat || null,
    mode: opts.mode || 'idle',
    reduce: false,
    cur: { ...RIP_POSE.enter },
    last: performance.now(),
    disposed: false,
    mats: [],
  }

  const fit = () => {
    const wrap = canvas.parentElement
    if (!wrap) return
    const r = wrap.getBoundingClientRect()
    const w = Math.max(1, r.width)
    const h = Math.max(1, r.height)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const packH = state.packH || 2.4
    // Idle leaves headroom for the float and pointer tilt, scaled with its strength (1.22 at full, 1.15 at half).
    const pad = state.mode === 'rip' ? 1.48 : 1.08 + 0.14 * (opts.amp ?? 1)
    const dist = (packH * pad / 2) / Math.tan((camera.fov * Math.PI) / 360)
    // A running rip eases the camera to its framing (applyRip); everything else places it directly.
    if (!state.rip) {
      camera.position.set(0, 0.04, dist)
      camera.lookAt(0, 0, 0)
    }
    camera.updateProjectionMatrix()
    // The rip's camera beats are relative to the idle framing, so the rip starts exactly where the float left the camera.
    state.baseZ = (packH * (1.08 + 0.14 * (opts.amp ?? 1)) / 2) / Math.tan((camera.fov * Math.PI) / 360)
  }

  const makeMat = () => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null },
        uLight: { value: new THREE.Vector3(-0.45, 0.7, 0.85) },
        uFill: { value: new THREE.Vector3(0.55, 0.15, 0.35) },
        uRim: { value: new THREE.Color(opts.tier === 'master' ? '#ffe9a8' : '#efe7ff') },
        uCam: { value: camera.position },
        uSideTint: { value: new THREE.Color(opts.tier === 'master' ? '#c9a227' : '#7c3aed') },
        uSide: { value: 0 },
        uFade: { value: 1 },
        // Rip state. All zero at rest: the pouch renders exactly as before.
        uCut: { value: 0 },
        uStrip: { value: 0 },
        uTension: { value: 0 },
        uProg: { value: 0 },
        uDir: { value: opts.tearDir ?? 1 },
        uTearV: { value: 0.93 },
        uTearAmp: { value: TEAR_AMP },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    })
    state.mats.push(mat)
    return mat
  }

  const boot = async () => {
    const { geo: data, img, edge, tearV } = await getAssets(opts.src)
    if (state.disposed) return
    const geo = makeGeometry(data)
    geo.computeBoundingBox()
    const size = new THREE.Vector3()
    geo.boundingBox.getSize(size)
    state.packH = Math.max(size.y, size.x * 1.15)
    const tex = makeTexture(img, renderer)
    state.geo = geo
    state.tex = tex
    const leftMat = makeMat()
    leftMat.uniforms.uMap.value = tex
    leftMat.uniforms.uSideTint.value.setRGB(edge[0], edge[1], edge[2])
    leftMat.uniforms.uTearV.value = tearV
    const leftMesh = new THREE.Mesh(geo, leftMat)
    leftG.add(leftMesh)
    // The tear strip: the same geometry, texture and artwork, keeping only what lies above the tear line. It rides with
    // the body (inside leftG) and is thrown from a pivot at its own centre once it tears free.
    const stripMat = makeMat()
    stripMat.uniforms.uMap.value = tex
    stripMat.uniforms.uSideTint.value.setRGB(edge[0], edge[1], edge[2])
    stripMat.uniforms.uTearV.value = tearV
    stripMat.uniforms.uStrip.value = 1
    stripMat.uniforms.uCut.value = 1
    const stripMesh = new THREE.Mesh(geo, stripMat)
    const yStrip = tearV * 3 - 1.5 + 0.1
    rightG.position.set(0, yStrip, 0)
    stripMesh.position.set(0, -yStrip, 0)
    rightG.add(stripMesh)
    root.remove(rightG)
    leftG.add(rightG)
    rightG.visible = false
    state.bodyMat = leftMat
    state.stripMat = stripMat
    state.stripPivot = yStrip
    if (state.mode === 'rip') {
      ensureSlab()
      if (opts.slabSrc) loadSlab(opts.slabSrc)
      startRip({ at: state.beat ? beatTime(state.beat) : 0, external: true })
    }
    state.ready = true
    fit()
  }

  const ensureSlab = () => {
    if (state.slab) return
    const slab = buildSlab()
    root.add(slab.group)
    state.slab = slab.group
    state.slabFront = slab.front
    state.slabBox = slab.box
  }

  const booted = boot()
  booted.catch(() => {})

  const loadSlab = (url) => {
    if (!url || url === state.slabUrl || !state.slabFront) return
    state.slabUrl = url
    // A card image the page already showed as a plain <img> sits in the HTTP cache without its CORS header, which WebGL
    // cannot use. Ask for it under a distinct URL so the browser fetches a CORS copy; fall back to the plain URL.
    const own = url.startsWith('data:') || url.startsWith('blob:') ? null : `${url}${url.includes('?') ? '&' : '?'}gl=1`
    ;(own ? loadImage(own).catch(() => loadImage(url)) : loadImage(url)).then((img) => {
      if (state.disposed) return
      const tex = makeTexture(img, renderer)
      state.slabTex = tex
      state.slabFront.map = tex
      state.slabFront.color.set(0xffffff)
      state.slabFront.needsUpdate = true
    }).catch(() => {})
  }

  const ro = new ResizeObserver(fit)
  if (canvas.parentElement) ro.observe(canvas.parentElement)
  window.addEventListener('resize', fit)
  requestAnimationFrame(fit)
  setTimeout(fit, 80)

  const applyIdle = (t) => {
    const o = state.pose
    const p = state.ptr
    const s = t * 0.001
    if (state.reduce) {
      root.rotation.y = o.yaw * DEG
      root.rotation.x = o.pitch * DEG
      root.position.y = 0
      return
    }
    const yaw = o.yaw + Math.sin(s / o.period + o.phase) * o.yawAmp + p.x * 8
    const pitch = o.pitch + Math.cos(s / (o.period * 1.18) + o.phase) * o.pitchAmp + p.y * -6
    const lift = Math.sin(s / o.bob + o.phase) * o.bobAmp * 0.006 + p.z * 0.004
    root.rotation.y = yaw * DEG
    root.rotation.x = pitch * DEG
    root.position.y = lift
    const L = state.mats[0]?.uniforms.uLight.value
    if (L) L.set(-0.32 + p.x * 0.08, 0.56 - p.y * 0.06, 0.92)
  }

  // The idle float's angles at time t, without applying them (mirrors applyIdle). The rip hands off from these, so the
  // pack never snaps from its float into the rip.
  const idleAngles = (t) => {
    const o = state.pose
    const p = state.ptr
    const s = t * 0.001
    if (state.reduce) return { yaw: o.yaw * DEG, pitch: o.pitch * DEG, lift: 0 }
    return {
      yaw: (o.yaw + Math.sin(s / o.period + o.phase) * o.yawAmp + p.x * 8) * DEG,
      pitch: (o.pitch + Math.cos(s / (o.period * 1.18) + o.phase) * o.pitchAmp + p.y * -6) * DEG,
      lift: Math.sin(s / o.bob + o.phase) * o.bobAmp * 0.006 + p.z * 0.004,
    }
  }

  const beatTime = (beat) => (RIP_BEATS.find(([b]) => b === beat) || RIP_BEATS[0])[1]

  // Advance the rip clock (ms, scaled by speed) and fire beats as they are crossed.
  const ripStep = (dtMs) => {
    const r = state.rip
    if (!r) return
    if (!r.paused) r.T = Math.min(RIP_END + 2000, r.T + dtMs * r.speed)
    const beat = ripBeatAt(r.T)
    if (beat !== state.beat) {
      state.beat = beat
      r.onBeat?.(beat, r.T)
    }
  }

  const applyRip = (dt, now) => {
    const r = state.rip
    const target = RIP_POSE[state.beat] || RIP_POSE.enter
    const k = RIP_K[state.beat] || 6
    const t = 1 - Math.exp(-k * dt)
    const c = state.cur
    Object.keys(target).forEach((key) => {
      const rate = RIP_RATE[key]
      c[key] = lerp(c[key], target[key], rate ? 1 - Math.exp(-k * rate * dt) : t)
    })
    leftG.position.set(c.bx, c.by, c.bz)
    leftG.rotation.set(c.brx, c.bry, c.brz)
    // The pouch's exit fade is exponential; remap it so its long tail ends at zero instead of a faint ghost behind the slab.
    const packFade = Math.max(0, (c.fade - 0.12) / 0.88)
    leftG.visible = packFade > 0.02
    // Hand-off: the float keeps running and fades out over the first half-second, so the pack settles into the rip.
    const w = r ? Math.exp(-r.T / 420) : 0
    const idle = idleAngles(now)
    root.rotation.set(lerp(0.03, idle.pitch, w), lerp(0.1, idle.yaw, w), 0)
    root.position.y = idle.lift * w
    root.scale.set(c.sx * c.scale, c.sy * c.scale, c.scale)

    const cv = ripCurves(r ? r.T : RIP_END)
    const body = state.bodyMat
    const strip = state.stripMat
    if (body && strip) {
      for (const m of [body, strip]) {
        m.uniforms.uTension.value = cv.tension
        m.uniforms.uProg.value = cv.prog
      }
      body.uniforms.uCut.value = 1
      body.uniforms.uFade.value = packFade
      strip.uniforms.uLight.value.copy(body.uniforms.uLight.value)
      // The torn strip is thrown up and away from the tear, tumbling, and fades as it leaves.
      const f = cv.fly
      const dir = body.uniforms.uDir.value
      const ease = 1 - (1 - f) * (1 - f)
      rightG.position.set(dir * 0.85 * ease, state.stripPivot + 0.55 * f - 0.25 * f * f, 0.35 * f)
      // Tipped toward the viewer as it goes, so the wrapper's printed seal stays readable until it fades.
      rightG.rotation.set(0.45 * f, dir * 0.3 * f, -dir * 0.85 * f)
      strip.uniforms.uFade.value = packFade * (1 - smooth((f - 0.45) / 0.55))
      rightG.visible = f < 1
    }

    if (state.baseZ) camera.position.z = lerp(camera.position.z, state.baseZ * c.cam, 1 - Math.exp(-2.6 * dt))
    camera.position.y = lerp(camera.position.y, 0.04, t)
    camera.lookAt(0, c.look, 0)
    if (state.slab) {
      state.slab.position.set(c.slx, c.sly, c.slz)
      state.slab.rotation.set(c.slrx, c.slry, 0)
      state.slab.scale.setScalar(c.slsc)
      state.slab.visible = c.slop > 0.04
      if (state.slabFront) {
        state.slabFront.opacity = Math.min(1, c.slop)
        state.slabFront.transparent = c.slop < 0.98
      }
    }
  }

  const startRip = ({ at = 0, speed = 1, onBeat, external = false } = {}) => {
    ensureSlab()
    state.rip = { T: at, speed, onBeat, paused: false, external }
    state.mode = 'rip'
    state.beat = null
    state.cur = { ...RIP_POSE.enter }
    rightG.visible = !!state.stripMat
    fit()
  }

  // Back to the sealed, floating pack. Only used after a rip (for replays); the idle float itself is untouched.
  const resetRip = () => {
    state.rip = null
    state.mode = 'idle'
    state.beat = null
    state.cur = { ...RIP_POSE.enter }
    leftG.position.set(0, 0, 0)
    leftG.rotation.set(0, 0, 0)
    leftG.visible = true
    root.scale.set(1, 1, 1)
    rightG.visible = false
    for (const m of [state.bodyMat, state.stripMat]) {
      if (!m) continue
      m.uniforms.uTension.value = 0
      m.uniforms.uProg.value = 0
    }
    if (state.bodyMat) {
      state.bodyMat.uniforms.uCut.value = 0
      state.bodyMat.uniforms.uFade.value = 0
    }
    state.fadeIn = 0
    if (state.slab) state.slab.visible = false
    fit()
  }

  return {
    setPointer(p) { if (p) state.ptr = p },
    // Kept for beat-driven callers (the original RipScene): a beat jumps the rip clock to that beat's time.
    setBeat(beat) {
      if (!beat) return
      if (!state.rip) startRip({ at: beatTime(beat), external: true })
      else state.rip.T = Math.max(state.rip.T, beatTime(beat))
    },
    setPose(pose) { if (pose) state.pose = pose },
    setSlab(url) { ensureSlab(); loadSlab(url) },
    setReduce(v) { state.reduce = v },
    /** Rip the pack open from wherever it is floating. Reduced motion goes straight to the revealed slab. */
    rip({ slabSrc, speed = 1, onBeat } = {}) {
      startRip({ speed, onBeat })
      if (slabSrc) loadSlab(slabSrc)
      if (state.reduce) this.seek(RIP_END)
    },
    /** Jump the rip to time T (ms), replaying it deterministically from the start so the pose is exactly as it plays. */
    seek(T) {
      const r = state.rip
      startRip({ speed: r?.speed ?? 1, onBeat: r?.onBeat })
      state.rip.paused = r?.paused ?? false
      const step = 1000 / 60
      const now = performance.now()
      let sim = 0
      while (sim < T) {
        const d = Math.min(step, T - sim)
        state.rip.T = sim + d
        sim += d
        const beat = ripBeatAt(state.rip.T)
        if (beat !== state.beat) state.beat = beat
        applyRip(d / 1000, now)
      }
    },
    setSpeed(v) { if (state.rip) state.rip.speed = v },
    setPaused(v) { if (state.rip) state.rip.paused = v },
    ripTime() { return state.rip ? state.rip.T : null },
    reset: resetRip,
    /** Resolves once the pouch is built and drawable; rejects if its artwork fails to load. */
    ready() { return booted },
    frame(now) {
      if (state.disposed) return
      const dt = Math.min(0.05, (now - state.last) / 1000)
      state.last = now
      if (state.mode === 'rip') {
        const r = state.rip
        ripStep(dt * 1000)
        applyRip(r && !r.paused ? dt * r.speed : 0, now)
      } else {
        applyIdle(now)
        if (state.fadeIn !== undefined && state.fadeIn < 1 && state.bodyMat) {
          state.fadeIn = Math.min(1, state.fadeIn + dt * 3)
          state.bodyMat.uniforms.uFade.value = state.fadeIn
        }
      }
      state.mats.forEach((m) => { m.uniforms.uCam.value.copy(camera.position) })
      renderer.render(scene, camera)
    },
    resize: fit,
    dispose() {
      state.disposed = true
      ro.disconnect()
      window.removeEventListener('resize', fit)
      state.mats.forEach((m) => m.dispose())
      state.geo?.dispose()
      state.tex?.dispose()
      state.slabTex?.dispose()
      state.slabBox?.geometry.dispose()
      state.slabFront?.dispose()
      renderer.dispose()
    },
  }
}
