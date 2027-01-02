// Облака над неоткрытой землей. Вид и формулы — из мода Diorama (Dara Adedeji, лицензия MIT), переписано для браузера.
const N = 256, NOISE = 256;
const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p; gl_Position = vec4(p.x*2.-1., 1.-p.y*2., 0., 1.); }`;
// размытая граница открытой земли: считается один раз на кадр, а не для каждой точки
const SOFT = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D mask; uniform float unit;
void main(){ vec2 q = vec2(uv.x, 1.-uv.y); float s = texture(mask, q).r * 2., w = 2.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 d = vec2(cos(a), sin(a)); s += texture(mask, q + d * 7. / unit).r + texture(mask, q + d * 15. / unit).r * .7; w += 1.7; }
  o = vec4(s / w); }`;
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D mask, soft, noise; uniform float unit, scale, time; uniform vec2 from, size, maskFrom; uniform int layers; uniform vec3 lit, shade; uniform float px;
const float H = 10., COS = .643;
vec2 at(vec2 m){ return (m - maskFrom) / unit; }
float noiseLayer(vec2 n){ return texture(noise, n + vec2(5., 2.) * time / 1200.).r * .55 + texture(noise, n + vec2(-8., 3.) * time / 1200.).g * .3 + texture(noise, n + vec2(13., -9.) * time / 1200.).b * .15; }
float noiseAt(vec2 m){ float k = log2(scale), f = floor(k), t = k - f; float a = noiseLayer(m / (512. * exp2(f))); return t < .01 ? a : mix(a, noiseLayer(m / (1024. * exp2(f))), t); }
float thick(vec2 m, float known){ if (known >= .95) return 0.; float n = noiseAt(m), u = 1. - known, edge = smoothstep(0., .35, u); return H * smoothstep(.12, .75, u + (n - .5) * 1.5 * edge) * (.45 + .75 * n); }
float softAt(vec2 m){ return texture(soft, at(m)).r; }
float hash(vec2 p){ return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 m = from + uv * size; float here = texture(mask, at(m)).r, s = softAt(m), jitter = hash(floor(m / px)) - .5;
  if (s > .995 && here > .995) { o = vec4(0.); return; }
  vec2 sun = vec2(-1., -.4) * 9. * scale; vec3 color = vec3(0.); float alpha = 0., L = float(layers), one = layers > 4 ? .45 : .7;
  for (int i = 0; i < layers; i++) {
    float h = H * (1. - (float(i) + .5 + jitter * .6) / L); vec2 g = m + vec2(0., h * COS); float th = thick(g, softAt(g)), a = smoothstep(h - 1.4, h + 1.4, th); if (a <= .002) continue;
    vec2 q = g + sun; float occ = clamp((thick(q, texture(mask, at(q)).r) - th) / H * 4., 0., 1.), light = clamp(.5 + .7 * h / H - occ * .7, 0., 1.);
    color += (1. - alpha) * a * one * mix(shade, lit, light); alpha += (1. - alpha) * a * one; if (alpha > .985) break; }
  float fl = smoothstep(.5, 2.5, thick(m, s)); color += (1. - alpha) * fl * shade; alpha += (1. - alpha) * fl;
  alpha *= 1. - .85 * smoothstep(.45, .95, s); color *= 1. - .85 * smoothstep(.45, .95, s);
  float empty = 1. - smoothstep(.3, .85, here); vec3 cover = alpha > .02 ? color / alpha : mix(shade, lit, .7);
  color += (1. - alpha) * empty * cover; alpha += (1. - alpha) * empty; o = vec4(color + jitter / 255. * alpha, alpha); }`;

/** Бесшовный шум: в каждом канале свой узор. */
function noiseData() {
  const out = new Uint8Array(NOISE * NOISE * 4); let seed = 71; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sm = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let ch = 0; ch < 3; ch++) {
    const v = new Float32Array(NOISE * NOISE); 
    for (let o = 0; o < 2; o++) { const c = [6, 12, 24][ch] * (1 << o), amp = o ? .3 : .7; const g = Float32Array.from({ length: c * c }, rnd);
      for (let y = 0; y < NOISE; y++) { const fy = y / NOISE * c, y0 = Math.floor(fy), ty = sm(fy - y0), a = y0 % c * c, b = (y0 + 1) % c * c; for (let x = 0; x < NOISE; x++) { const fx = x / NOISE * c, x0 = Math.floor(fx), tx = sm(fx - x0), l = x0 % c, r = (x0 + 1) % c; v[y * NOISE + x] += amp * ((g[a + l] * (1 - tx) + g[a + r] * tx) * (1 - ty) + (g[b + l] * (1 - tx) + g[b + r] * tx) * ty); } } }
    for (let i = 0; i < v.length; i++) out[i * 4 + ch] = v[i] * 255;
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255; return out;
}

export class Fog {
  constructor(canvas) {
    const g = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!g) throw new Error('нет WebGL2');
    this.c = canvas; this.g = g; this.layers = 8; this.slow = 0;
    this.mask = document.createElement('canvas'); this.mask.width = this.mask.height = N; this.m = this.mask.getContext('2d', { willReadFrequently: false });
    const make = fs => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); return new Proxy({ p }, { get: (o, k) => k in o ? o[k] : (o[k] = g.getUniformLocation(p, k)) }); };
    this.blur = make(SOFT); this.draw = make(FS);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const tex = (i, wrap, w, data) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, w, 0, g.RGBA, g.UNSIGNED_BYTE, data); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, wrap); return t; };
    tex(0, g.CLAMP_TO_EDGE, N, null); const soft = tex(1, g.CLAMP_TO_EDGE, N, null); tex(2, g.REPEAT, NOISE, noiseData());
    this.fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, soft, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
  }
  /** view — где стоит карта, tiles — [u, v, сторона в блоках, маска] от крупных к мелким. */
  known(view, w, h, tiles) {
    const span = Math.max(w, h) / view.s + 80, cell = 2 ** Math.ceil(Math.log2(span / (N - 4))), unit = this.unit = cell * N;
    const x = this.x = Math.floor((view.u - unit / 2) / cell) * cell, y = this.y = Math.floor((view.v - unit / 2) / cell) * cell, m = this.m;
    m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; m.fillRect(0, 0, N, N); m.imageSmoothingEnabled = true;
    for (const [u, v, q, k] of tiles) { m.fillStyle = '#000'; m.fillRect((u - x) / cell, (v - y) / cell, q / cell, q / cell); m.drawImage(k, (u - x) / cell, (v - y) / cell, q / cell, q / cell); }
    const g = this.g; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.mask);
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, N, N); g.useProgram(this.blur.p); g.uniform1i(this.blur.mask, 0); g.uniform1f(this.blur.unit, unit); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.bindFramebuffer(g.FRAMEBUFFER, null);
  }
  render(view, w, h, time, dark) {
    const g = this.g, c = this.c, u = this.draw, k = .5 * Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.viewport(0, 0, W, H); g.useProgram(u.p); g.uniform1i(u.mask, 0); g.uniform1i(u.soft, 1); g.uniform1i(u.noise, 2); g.uniform1i(u.layers, this.layers);
    g.uniform1f(u.unit, this.unit); g.uniform2f(u.maskFrom, this.x, this.y); g.uniform1f(u.time, time); g.uniform1f(u.scale, Math.max(1, 1.1 / view.s)); g.uniform1f(u.px, 1 / view.s / k);
    g.uniform2f(u.size, w / view.s, h / view.s); g.uniform2f(u.from, view.u - w / 2 / view.s, view.v - h / 2 / view.s);
    g.uniform3f(u.lit, ...(dark ? [.26, .22, .21] : [.97, .97, .99])); g.uniform3f(u.shade, ...(dark ? [.07, .055, .055] : [.48, .55, .67])); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}
/** Где на кусочке карты есть земля: пустые места Diorama закрашивает ровным цветом фона. */
export function landOf(img, bg, z) {
  const M = 64, c = document.createElement('canvas'); c.width = c.height = M; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, M, M);
  const d = x.getImageData(0, 0, M, M), p = d.data, b = parseInt(bg.slice(1), 16), R = b >> 16, G = b >> 8 & 255, B = b & 255;
  let no = new Uint8Array(M * M); for (let i = 0; i < no.length; i++) no[i] = Math.abs(p[i * 4] - R) + Math.abs(p[i * 4 + 1] - G) + Math.abs(p[i * 4 + 2] - B) > 9 ? 0 : 1;
  // темное озеро или яма похожи на пустоту, но пустота не бывает меньше чанка: мелкие пятна считаем землей
  const r = [2, 1][z] || 0, near = (a, want) => { const o = new Uint8Array(M * M); for (let y = 0; y < M; y++) for (let q = 0; q < M; q++) { let f = !want; for (let j = -r; j <= r && f !== !!want; j++) for (let k = -r; k <= r; k++) { const Y = y + j, X = q + k; if (Y >= 0 && X >= 0 && Y < M && X < M && !!a[Y * M + X] === !!want) { f = !!want; break; } } o[y * M + q] = f ? 1 : 0; } return o; };
  if (r) { no = near(no, 0); no = near(no, 1); }
  for (let i = 0; i < no.length; i++) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = no[i] ? 0 : 255; p[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}
