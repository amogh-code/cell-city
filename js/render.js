// Flat stain colours, one hard shadow, and an ink line around everything.
import * as T from '../vendor/three.js';

/** Colours are named after the dyes they come from. */
export const DYE = {
  ink: 0x2b1747, table: 0xe9e4f1, glass: 0xd5e9e4, glassEdge: 0x7fb8a8, paper: 0xfffdf6,
  sea: 0xfbdfe4, eosin: 0xf39ab0, eosinPale: 0xfac6d1, eosinDeep: 0xd9507a, carmine: 0xb3123f,
  haematoxylin: 0x5b3b9c, violetPale: 0xb9a2e0, violetDeep: 0x3b2275,
  methylene: 0x2a6fc9, methylenePale: 0x9cc6f0, malachite: 0x1f9a7e, malachitePale: 0xa9e0cd,
  picric: 0xffd84a, congo: 0xcf2f3c, white: 0xffffff, saffron: 0xf7b1a0,
};

export const shared = {
  uTime: { value: 0 }, uLight: { value: new T.Vector3(-0.45, 0.8, 0.42).normalize() },
  uShadow: { value: null }, uShadowMat: { value: new T.Matrix4() }, uScope: { value: 0 }, uShadowOn: { value: 1 },
};
const full = { value: 1 };

const VERT = /* glsl */`
  out vec3 vN; out vec3 vW; out vec3 vC; out vec2 vUv; out float vHash; out float vZ;
  uniform vec3 uColor; uniform float uJelly; uniform float uTime;
  void main() {
    vec4 p = vec4(position, 1.0); vec3 n = normal; vec3 o = vec3(modelMatrix[3]);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n; o = vec3(modelMatrix * vec4(instanceMatrix[3].xyz, 1.0));
    #endif
    vec4 w = modelMatrix * p;
    if (uJelly > 0.0) w.xyz += uJelly * sin(uTime * 1.3 + w.zxy * 0.9) * smoothstep(0.0, 1.5, w.y);
    vC = uColor;
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #endif
    vN = normalize(mat3(modelMatrix) * n); vW = w.xyz; vUv = uv;
    vHash = fract(sin(dot(o, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v;
  }`;
const FRAG = /* glsl */`
  precision highp float;
  layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oInfo;
  in vec3 vN; in vec3 vW; in vec3 vC; in vec2 vUv; in float vHash; in float vZ;
  uniform vec3 uLight; uniform float uPower; uniform float uWindow; uniform float uId; uniform float uScope;
  uniform vec3 uFluor; uniform float uGhost; uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowOn;
  uniform float uFlat; uniform float uTime; uniform float uPick; uniform float uInk;
  #ifdef MAP
    uniform sampler2D uMap;
  #endif
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    vec3 c = vC;
    #ifdef MAP
      vec4 m = texture(uMap, vUv); if (m.a < 0.4) discard; c = m.rgb;
    #endif
    if (uScope > 0.5) { oColor = vec4(uFluor * (0.35 + 0.65 * uPower), 1.0); oInfo = vec4(0.5, 0.5, 0.5, 0.0); return; }
    // Buildings lose their lights one by one, not all together.
    float on = smoothstep(vHash * 0.86, vHash * 0.86 + 0.08, uPower);
    float d = dot(n, uLight);
    float s = 1.0;
    if (uShadowOn > 0.5) {
      vec4 q = uShadowMat * vec4(vW + n * 0.05, 1.0); vec3 k = q.xyz / q.w * 0.5 + 0.5;
      if (k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0) {
        vec2 t = 0.6 / vec2(textureSize(uShadow, 0)); float a = 0.0;
        for (int i = 0; i < 4; i++) { vec2 e = vec2(i & 1, i >> 1) * 2.0 - 1.0; a += step(k.z - 0.0022, texture(uShadow, k.xy + e * t).r); }
        s = a * 0.25;
      }
    }
    float lit = min(smoothstep(0.02, 0.06, d), s);
    vec3 shade = c * vec3(0.70, 0.60, 0.80);
    vec3 col = mix(mix(shade, c, lit), c, uFlat);
    col = mix(col, min(col * 1.10 + 0.03, 1.0), smoothstep(0.80, 0.84, d) * lit * (1.0 - uFlat));
    vec3 night = mix(vec3(dot(col, vec3(0.33))), col, 0.45) * vec3(0.34, 0.27, 0.52) + vec3(0.03, 0.01, 0.06);
    col = mix(night, col, mix(uPower, 1.0, 0.0));
    if (uWindow > 0.5) col = mix(vec3(0.17, 0.09, 0.28), c, on);
    col = mix(col, vec3(1.0), uPick * (0.22 + 0.12 * sin(uTime * 5.0)));
    oColor = vec4(col, uGhost);
    oInfo = vec4(n.xy * 0.5 + 0.5, uId, uInk);
  }`;

let ids = 1;
/** A material. `power` is a shared {value}; `glow` is its colour under the microscope. */
export function stain(color, { power = full, glow = 0x000000, window = false, jelly = 0, flat = 0, map = null, side = T.FrontSide, id, ink = 1 } = {}) {
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side,
    defines: map ? { MAP: 1 } : {},
    uniforms: {
      ...shared, uColor: { value: new T.Color(color).convertLinearToSRGB() }, uPower: power, uWindow: { value: window ? 1 : 0 },
      uId: { value: ((id ?? ids++) * 37 % 251) / 255 }, uFluor: { value: new T.Color(glow).convertLinearToSRGB() },
      uGhost: { value: 1 }, uJelly: { value: jelly }, uFlat: { value: flat }, uPick: { value: 0 }, uMap: { value: map }, uInk: { value: ink },
    },
  });
  m.userData.stain = true;
  return m;
}
/** Instance colours, in the same space as the materials. */
export const dye = c => new T.Color(c).convertLinearToSRGB();

const QUAD = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv;
  uniform sampler2D uC, uI, uD; uniform vec2 uPx; uniform float uNear, uFar, uInkW, uScope; uniform vec3 uInk;
  uniform sampler2D uB; uniform float uSeed; uniform vec3 uTable;
  float z(vec2 u){ float d = texture(uD, u).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23)) + uSeed) * 43758.5); }
  void main(){
    if (uScope > 0.5) {
      vec3 b = texture(uB, vUv).rgb; b = 1.0 - exp(-b * 2.1);
      b += (h(floor(vUv / uPx / 2.0)) - 0.5) * (0.035 + 0.10 * sqrt(b));
      o = vec4(max(b, 0.0), 1.0); return;
    }
    float raw = texture(uD, vUv).r; vec3 c = raw > 0.99999 ? uTable : texture(uC, vUv).rgb; vec4 i = texture(uI, vUv); float d = z(vUv);
    float e = 0.0; vec2 w = uPx * uInkW;
    if (raw > 0.99999) i.a = 0.0;
    vec2 k[4] = vec2[4](vec2(1, 0), vec2(0, 1), vec2(0.7, 0.7), vec2(0.7, -0.7));
    for (int j = 0; j < 4; j++) {
      vec2 a = vUv + k[j] * w * 0.5, b = vUv - k[j] * w * 0.5;
      float za = z(a), zb = z(b); vec4 ia = texture(uI, a), ib = texture(uI, b);
      float on = min(ia.a, ib.a);
      e = max(e, step(0.018, abs(za + zb - 2.0 * d) / d) * max(ia.a, ib.a));
      e = max(e, step(0.004, abs(ia.b - ib.b)) * on);
      e = max(e, smoothstep(0.55, 0.8, distance(ia.rg, ib.rg)) * on);
    }
    // Far things get a finer, paler line, as an illustrator would draw them.
    o = vec4(mix(c, uInk, e * 0.92), 1.0);
  }`;
// A last pass that softens stair-steps along lines (FXAA, the short version).
const SOFT = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D uC; uniform vec2 uDir;
  float l(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
  void main(){
    vec2 p = uDir; vec3 m = texture(uC, vUv).rgb;
    float a = l(texture(uC, vUv + vec2(-1, -1) * p).rgb), b = l(texture(uC, vUv + vec2(1, -1) * p).rgb), c = l(texture(uC, vUv + vec2(-1, 1) * p).rgb), d = l(texture(uC, vUv + p).rgb), e = l(m);
    float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
    vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
    float r = max((a + b + c + d) * 0.03125, 0.0078); g = clamp(g / (min(abs(g.x), abs(g.y)) + r), -8.0, 8.0) * p;
    vec3 A = 0.5 * (texture(uC, vUv + g * (1.0 / 3.0 - 0.5)).rgb + texture(uC, vUv + g * (2.0 / 3.0 - 0.5)).rgb);
    vec3 B = A * 0.5 + 0.25 * (texture(uC, vUv - g * 0.5).rgb + texture(uC, vUv + g * 0.5).rgb);
    float lb = l(B); o = vec4(lb < lo || lb > hi ? A : B, 1.0);
  }`;
const BLUR = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D uC; uniform vec2 uDir;
  void main(){ vec3 s = vec3(0.0); float t = 0.0; for (int i = -6; i <= 6; i++){ float w = exp(-float(i * i) / 14.0); s += texture(uC, vUv + uDir * float(i)).rgb * w; t += w; } o = vec4(s / t, 1.0); }`;

export class Press {
  constructor(canvas, { dpr = Math.min(devicePixelRatio || 1, 2), shadow = 2048 } = {}) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]still/.test(location.search) });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.autoClear = true; r.setPixelRatio(1);
    this.dpr = dpr; this.scope = false;
    const opt = { minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.g = new T.WebGLRenderTarget(4, 4, { count: 2, ...opt, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType), samples: 0 });
    this.g.textures[1].minFilter = this.g.textures[1].magFilter = T.NearestFilter;
    this.b1 = new T.WebGLRenderTarget(4, 4, opt); this.b2 = new T.WebGLRenderTarget(4, 4, opt);
    this.s = new T.WebGLRenderTarget(shadow, shadow, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(shadow, shadow, T.UnsignedIntType) });
    shared.uShadow.value = this.s.depthTexture;
    this.sun = new T.OrthographicCamera(-20, 20, 20, -20, 1, 90);
    this.depthOnly = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
    this.scene = new T.Scene(); this.cam2 = new T.Camera();
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mk = (f, u) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.post = mk(POST, { uC: { value: this.g.textures[0] }, uI: { value: this.g.textures[1] }, uD: { value: this.g.depthTexture }, uB: { value: this.b1.texture },
      uPx: { value: new T.Vector2() }, uNear: { value: 1 }, uFar: { value: 100 }, uInkW: { value: 2 }, uScope: { value: 0 }, uSeed: { value: 0 }, uInk: { value: dye(DYE.ink) }, uTable: { value: dye(DYE.table) } });
    this.f = new T.WebGLRenderTarget(4, 4, opt);
    this.soft = mk(SOFT, { uC: { value: this.f.texture }, uDir: { value: new T.Vector2() } });
    this.blur = mk(BLUR, { uC: { value: null }, uDir: { value: new T.Vector2() } });
  }
  size(w, h, scale = this.dpr) {
    const W = Math.max(2, Math.round(w * scale)), H = Math.max(2, Math.round(h * scale));
    this.r.setSize(W, H, false); this.g.setSize(W, H); this.f.setSize(W, H); this.soft.uniforms.uDir.value.set(1 / W, 1 / H);
    this.b1.setSize(W >> 1, H >> 1); this.b2.setSize(W >> 1, H >> 1);
    this.post.uniforms.uPx.value.set(1 / W, 1 / H); this.W = W; this.H = H;
    this.post.uniforms.uInkW.value = Math.max(1.15, Math.min(W, H) / 720);
  }
  aim(center, radius) {
    this.sun.position.copy(center).addScaledVector(shared.uLight.value, 45); this.sun.lookAt(center);
    Object.assign(this.sun, { left: -radius, right: radius, top: radius, bottom: -radius }); this.sun.updateProjectionMatrix(); this.sun.updateMatrixWorld();
    shared.uShadowMat.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam2); }
  setScope(on, scene) {
    this.scope = on; shared.uScope.value = on ? 1 : 0;
    scene.traverse(o => { const m = o.material; if (!m?.userData?.stain) return;
      m.blending = on ? T.AdditiveBlending : T.NoBlending; m.depthTest = !on; m.depthWrite = !on; m.transparent = on; m.needsUpdate = true; });
  }
  render(scene, camera) {
    const r = this.r, u = this.post.uniforms;
    // The shadow is redrawn every other frame; nobody can tell.
    if (!this.scope && (this.n = (this.n ?? 0) + 1) % 2) {
      const bg = scene.overrideMaterial; scene.overrideMaterial = this.depthOnly;
      r.setRenderTarget(this.s); r.clear(); r.render(scene, this.sun); scene.overrideMaterial = bg;
    }
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.g); r.clear(); r.render(scene, camera);
    if (this.scope) {
      // The blur of a real light microscope: about a quarter of a micrometre.
      const px = this.H / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.userData.dist), s = Math.max(0.35, 0.10 * px / 3.5 / 2);
      const { uC, uDir } = this.blur.uniforms;
      uC.value = this.g.textures[0]; uDir.value.set(s * 2 / this.W, 0); this.pass(this.blur, this.b2);
      uC.value = this.b2.texture; uDir.value.set(0, s * 2 / this.H); this.pass(this.blur, this.b1);
    }
    u.uScope.value = this.scope ? 1 : 0; u.uNear.value = camera.near; u.uFar.value = camera.far; u.uSeed.value = (shared.uTime.value * 12 | 0) % 97;
    this.pass(this.post, this.f); this.pass(this.soft, null);
  }
}
