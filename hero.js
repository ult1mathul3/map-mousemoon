// Персонаж в 3D: скин, косметика из мода Wardrobe со своими анимациями и питомцы Animights.
// Система координат как в игре: Y вверх, лицом к -Z, единица = блок.
import * as T from './lib/three.js';

const PX = 1 / 16, RAD = Math.PI / 180;

function texture(img) {
  const t = new T.Texture(img);
  t.magFilter = t.minFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = T.SRGBColorSpace;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
const image = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });

class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  add(v, uv, n) {
    const k = this.p.length / 3;
    for (let q = 0; q < 4; q++) { this.p.push(...v[q]); this.u.push(...uv[q]); this.n.push(...n); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Коробка с обычной игровой разверткой. */
  box(o, s, inf, u, v, W, H, mirror, X = p => p) {
    const [w, h, d] = s.map(Math.floor), a = o.map(k => k - inf), b = o.map((k, i) => k + s[i] + inf);
    const [x0, y0, z0] = a, [x1, y1, z1] = b;
    const L = mirror ? x1 : x0, R = mirror ? x0 : x1; // R = правая рука персонажа
    const f = (pts, u0, v0, u1, v1, n) => this.add(pts.map(p => X(p)), [[u0 / W, v0 / H], [u0 / W, v1 / H], [u1 / W, v1 / H], [u1 / W, v0 / H]], X(n, true));
    f([[R, y1, z0], [R, y0, z0], [L, y0, z0], [L, y1, z0]], u + d, v + d, u + d + w, v + d + h, [0, 0, -1]);
    f([[L, y1, z1], [L, y0, z1], [R, y0, z1], [R, y1, z1]], u + d * 2 + w, v + d, u + d * 2 + w * 2, v + d + h, [0, 0, 1]);
    f([[R, y1, z1], [R, y0, z1], [R, y0, z0], [R, y1, z0]], u, v + d, u + d, v + d + h, [mirror ? -1 : 1, 0, 0]);
    f([[L, y1, z0], [L, y0, z0], [L, y0, z1], [L, y1, z1]], u + d + w, v + d, u + d * 2 + w, v + d + h, [mirror ? 1 : -1, 0, 0]);
    f([[R, y1, z1], [R, y1, z0], [L, y1, z0], [L, y1, z1]], u + d, v, u + d + w, v + d, [0, 1, 0]);
    f([[R, y0, z1], [R, y0, z0], [L, y0, z0], [L, y0, z1]], u + d + w, v, u + d + w * 2, v + d, [0, -1, 0]);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    return new T.Mesh(g, mat);
  }
}

// ---- скин

/** Старые скины 64x32 приводим к 64x64. */
function fixSkin(img) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), k = img.width / 64; g.imageSmoothingEnabled = false;
  const old = img.height < img.width;
  g.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, old ? 32 : 64);
  if (old) for (const [sx, sy, dx, dy] of [[0, 16, 16, 48], [40, 16, 32, 48]]) g.drawImage(img, sx * k, sy * k, 16 * k, 16 * k, dx, dy, 16, 16);
  return c;
}

/** Запасной скин для тех, у кого своего нет: цвета зависят от ника. */
export function ownSkin(name) {
  let h = 7; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = (a, s) => a[(h >>> s) % a.length];
  const skin = pick(['#e8b894', '#d49b73', '#a86f4c', '#f0c8a8', '#7a4c34'], 0), hair = pick(['#3b2417', '#8a5a2b', '#d8b866', '#1d1b22', '#a33b24', '#c9c4ba'], 3);
  const top = pick(['#6a3b52', '#2f5b57', '#7b5a26', '#35466f', '#5c2f2a', '#46603a'], 6), leg = pick(['#2b2a33', '#3b2f26', '#29353b'], 9), eye = pick(['#3f7f58', '#4a78b8', '#7a4fa0', '#6b4a2a'], 11);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = (x, y, w, q, f) => { g.fillStyle = f; g.fillRect(x, y, w, q); };
  const shade = (f, k) => { const n = parseInt(f.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.max(0, Math.min(255, Math.round((n >> s & 255) * k))).toString(16).padStart(2, '0')).join(''); };
  r(0, 0, 32, 16, skin); r(8, 0, 8, 8, hair); r(16, 0, 8, 8, shade(skin, .8)); r(0, 8, 32, 3, hair); r(24, 8, 8, 7, hair); r(0, 11, 5, 2, hair); r(19, 11, 5, 2, hair); r(8, 10, 2, 2, hair); r(14, 10, 2, 1, hair);
  r(9, 12, 2, 1, '#fff'); r(13, 12, 2, 1, '#fff'); r(10, 12, 1, 1, eye); r(13, 12, 1, 1, eye); r(11, 14, 2, 1, shade(skin, .72));
  r(16, 16, 24, 16, top); r(20, 20, 8, 1, shade(top, 1.35)); r(23, 21, 2, 11, shade(top, .7)); r(16, 29, 24, 1, '#2a1d12'); r(23, 29, 2, 1, '#d8b866'); r(20, 31, 8, 1, shade(top, .75));
  for (const [x, y] of [[40, 16], [32, 48]]) { r(x, y, 16, 16, top); r(x, y + 11, 16, 5, skin); r(x, y + 10, 16, 1, shade(top, .65)); r(x + 8, y, 4, 4, shade(skin, .85)); }
  for (const [x, y] of [[0, 16], [16, 48]]) { r(x, y, 16, 16, leg); r(x, y + 12, 16, 4, '#241a12'); r(x + 4, y + 4, 1, 8, shade(leg, 1.25)); }
  return c;
}

function playerModel(skin, slim) {
  const mat = new T.MeshLambertMaterial({ map: texture(skin), alphaTest: .1, side: T.DoubleSide });
  const root = new T.Group(), arm = slim ? 3 : 4;
  const part = (px, py, o, s, u, v, u2, v2) => {
    const g = new T.Group(); g.position.set(px * PX, py * PX, 0);
    const at = [o[0] - px, o[1] - py, o[2]], q = new Quads(), q2 = new Quads(), X = (p, dir) => dir ? p : p.map(k => k * PX);
    q.box(at, s, 0, u, v, 64, 64, false, X); q2.box(at, s, s[0] === 8 && s[1] === 8 ? .5 : .25, u2, v2, 64, 64, false, X);
    g.add(q.mesh(mat), q2.mesh(mat)); root.add(g); return g;
  };
  return {
    root, mat,
    head: part(0, 24, [-4, 24, -4], [8, 8, 8], 0, 0, 32, 0),
    body: part(0, 24, [-4, 12, -2], [8, 12, 4], 16, 16, 16, 32),
    armR: part(5, 22, [4, 12, -2], [arm, 12, 4], 40, 16, 40, 32),
    armL: part(-5, 22, [-4 - arm, 12, -2], [arm, 12, 4], 32, 48, 48, 48),
    legR: part(2, 12, [0, 0, -2], [4, 12, 4], 0, 16, 0, 32),
    legL: part(-2, 12, [-4, 0, -2], [4, 12, 4], 16, 48, 0, 48),
  };
}

// ---- косметика

const FACES = ['down', 'up', 'north', 'south', 'west', 'east'];
const FV = [[[0,0,1],[0,0,0],[1,0,0],[1,0,1]],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],[[1,1,0],[1,0,0],[0,0,0],[0,1,0]],[[0,1,1],[0,0,1],[1,0,1],[1,1,1]],[[0,1,0],[0,0,0],[0,0,1],[0,1,1]],[[1,1,1],[1,0,1],[1,0,0],[1,1,0]]];
const FN = [[0,-1,0],[0,1,0],[0,0,-1],[0,0,1],[-1,0,0],[1,0,0]];

function turns(r) {
  if (!r) return [];
  if (Array.isArray(r)) return r.flatMap(turns).slice(0, 24);
  const o = r.origin || [8, 8, 8], t = (ax, a) => ({ ax, c: Math.cos(a * RAD), s: Math.sin(a * RAD), o });
  if (r.axis) return [t(r.axis, r.angle || 0)];
  return ['x', 'y', 'z'].filter(k => r[k]).map(k => t(k, r[k]));
}
function spin(p, t) {
  const [x, y, z] = p, { c, s } = t;
  return t.ax === 'x' ? [x, y * c - z * s, y * s + z * c] : t.ax === 'y' ? [x * c + z * s, y, -x * s + z * c] : [x * c - y * s, x * s + y * c, z];
}
function autoUV(f, a, b) {
  const [x1, y1, z1] = a, [x2, y2, z2] = b;
  return [[x1, 16 - z2, x2, 16 - z1], [x1, z1, x2, z2], [16 - x2, 16 - y2, 16 - x1, 16 - y1], [x1, 16 - y2, x2, 16 - y1], [z1, 16 - y2, z2, 16 - y1], [16 - z2, 16 - y2, 16 - z1, 16 - y1]][f];
}
const hit = (target, name) => target === '*' || (target.endsWith('*') ? name.startsWith(target.slice(0, -1)) : target === name);

function wave(t, time) {
  const x = time / (t.period || 2) + (t.phase || 0), f = x - Math.floor(x);
  if (t.curve === 'flap') return f < .38 ? Math.cos(Math.PI * f / .38) : -Math.cos(Math.PI * (f - .38) / .62);
  if (t.curve === 'twitch') return f < .82 ? -1 : -Math.cos(4 * Math.PI * (f - .82) / .18);
  if (t.curve === 'hop') return Math.abs(Math.sin(Math.PI * x)) * 2 - 1;
  return Math.sin(2 * Math.PI * x);
}
const AX = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) };
const M = new T.Matrix4(), M2 = new T.Matrix4();

const PARTICLE = { end_rod: '#fff3d6', witch: '#c76bff', flame: '#ff9a3d', snowflake: '#ffffff', electric_spark: '#ffe9a0', composter: '#7be36b', wax_on: '#ffc14d', enchant: '#d9c7ff', glow: '#7ff5d8', note: '#7fd0ff', soul_fire_flame: '#5fe6ff', heart: '#ff5f7a', portal: '#b04dff', happy_villager: '#7be36b', crit: '#ffe2b0', firework: '#ffffff', cloud: '#f4f7ff', cherry_leaves: '#f7a8cf', bubble_pop: '#bfeaff', dragon_breath: '#d76bff', smoke: '#7b7580', soul: '#8fe3e0', ash: '#8a8580', white_ash: '#e4e0da', enchanted_hit: '#6fd6ff', sculk_soul: '#3fd8d8', reverse_portal: '#a65cff', totem_of_undying: '#c9e85a', spore_blossom_air: '#8fd968', scrape: '#6fd0b0' };
const DULL = new Set(['smoke', 'ash', 'white_ash', 'cloud', 'cherry_leaves']);

async function cosmetic(item, pack) {
  const model = pack.models[item.model], tex = texture(await image('data:image/png;base64,' + pack.images[item.texture]));
  const off = item.offset || [-8, 0, -8], sc = item.scale || 1, fx = item.effects || {}, groups = new Map();
  let top = 0, side = 0;
  (model.elements || []).forEach((e, k) => {
    const name = e.name || 'part' + k, tr = (item.animations || []).filter(a => hit(a.target, name));
    const lit = fx.glow === true || Array.isArray(fx.glow) && fx.glow.some(g => hit(g, name));
    const key = lit + '|' + tr.map(a => item.animations.indexOf(a)).join();
    if (!groups.has(key)) groups.set(key, { q: new Quads(), tr, lit });
    const q = groups.get(key).q, rot = turns(e.rotation);
    FACES.forEach((n, f) => {
      const face = e.faces && e.faces[n]; if (!face) return;
      const uv = face.uv || autoUV(f, e.from, e.to), r = ((face.rotation || 0) / 90 % 4 + 4) % 4;
      const v = FV[f].map(c => { let p = c.map((b, i) => b ? e.to[i] : e.from[i]); for (const t of rot) p = spin(p.map((k, i) => k - t.o[i]), t).map((k, i) => k + t.o[i]); p = p.map((k, i) => (k + off[i]) * sc * PX); top = Math.max(top, p[1]); side = Math.max(side, Math.hypot(p[0], p[2])); return p; });
      q.add(v, [0, 1, 2, 3].map(i => { const s = (i + r) % 4; return [(s < 2 ? uv[0] : uv[2]) / 16, (s === 0 || s === 3 ? uv[1] : uv[3]) / 16]; }), rot.reduce((a, t) => spin(a, t), FN[f]));
    });
  });
  const root = new T.Group(), live = [];
  for (const g of groups.values()) {
    const m = g.q.mesh(new (g.lit ? T.MeshBasicMaterial : T.MeshLambertMaterial)({ map: tex, alphaTest: .05, transparent: true, side: T.DoubleSide }));
    m.matrixAutoUpdate = false; root.add(m); live.push([m, g.tr]);
  }
  // свет: круги, руны, лучи и блики, как в моде поверх модели
  for (const l of fx.lights || []) {
    const tr = (item.animations || []).filter(a => a.target === '*' || l.part && hit(a.target, l.part)), g = new T.Group(), m = await lamp(l, off, sc);
    g.matrixAutoUpdate = false; g.add(m); root.add(g); live.push([g, tr]);
  }
  return { root, top, side, dust: [fx.particles || []].flat().map(particles).filter(Boolean), tick(time) {
    let k = 1;
    const t = fx.tint;
    if (t && t.type === 'pulse') k = t.min + (t.max - t.min) * (.5 + .5 * Math.sin(2 * Math.PI * time / (t.period || 2)));
    if (t && t.type === 'flicker') { const s = time * (t.speed || 1); k = t.min + (t.max - t.min) * Math.max(0, Math.min(1, .5 + .25 * Math.sin(s * 7.3) + .15 * Math.sin(s * 13.1 + 1.7) + .1 * Math.sin(s * 23.7 + 4.1))); }
    for (const [m, tr] of live) {
      if (!m.material) ; else if (t && t.type === 'rainbow') m.material.color.setHSL(time * (t.speed || .1) % 1, 1, .72); else m.material.color.setScalar(k);
      m.matrix.identity();
      for (const a of tr) {
        const [px, py, pz] = (a.pivot || [8, 8, 8]).map((q, i) => (q + off[i]) * sc * PX);
        if (a.type === 'rotate' || a.type === 'spin') {
          const deg = a.type === 'spin' ? (a.speed || 0) * time + (a.phase || 0) * 360 : (a.from + a.to) / 2 + (a.to - a.from) / 2 * wave(a, time);
          m.matrix.multiply(M.makeTranslation(px, py, pz)).multiply(M2.makeRotationAxis(AX[a.axis || 'y'], deg * RAD)).multiply(M.makeTranslation(-px, -py, -pz));
        } else if (a.type === 'bob') {
          const d = (a.amplitude || 0) * wave(a, time) * sc * PX, ax = a.axis || 'y';
          m.matrix.multiply(M.makeTranslation(ax === 'x' ? d : 0, ax === 'y' ? d : 0, ax === 'z' ? d : 0));
        } else if (a.type === 'pulse') {
          const s = a.min + (a.max - a.min) * (.5 + .5 * wave(a, time));
          m.matrix.multiply(M.makeTranslation(px, py, pz)).multiply(M2.makeScale(s, s, s)).multiply(M.makeTranslation(-px, -py, -pz));
        }
      }
      m.matrixWorldNeedsUpdate = true;
    }
    root.traverse(o => o.userData.tick && o.userData.tick(time));
  } };
}

const flat = new T.PlaneGeometry(1, 1), fxTex = new Map(), Z = new T.Vector3(), P0 = new T.Vector3(), Q0 = new T.Quaternion(), Q1 = new T.Quaternion(), S0 = new T.Vector3();
const lampTex = kind => { if (!fxTex.has(kind)) fxTex.set(kind, image('img/fx/' + kind + '.png').then(i => { const t = texture(i); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; return t; })); return fxTex.get(kind); };
/** Одно свечение. Без оси всегда повернуто к зрителю, с осью лежит в своей плоскости. */
async function lamp(l, off, sc) {
  const color = new T.Color(l.color || '#ffffff'), size = (l.size ?? 6) * sc * PX, at = (l.at || [8, 8, 8]).map((k, i) => (k + off[i]) * sc * PX), lo = l.min ?? .6, hi = l.max ?? 1;
  const mat = new T.MeshBasicMaterial({ map: (await lampTex(l.kind || 'glow')).clone(), side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
  const m = new T.Mesh(flat.clone(), mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 2;
  const base = new T.Matrix4(), v = (x, y, z) => new T.Vector3(x, y, z);
  if (l.axis === 'x') base.makeBasis(v(0, 1, 0), v(0, 0, 1), v(1, 0, 0)); else if (l.axis === 'y') base.makeBasis(v(0, 0, 1), v(1, 0, 0), v(0, 1, 0));
  let ang = 0;
  m.userData.tick = t => {
    mat.color.copy(color).multiplyScalar(lo + (hi - lo) * (.5 + .5 * Math.sin((t / (l.period || 2) + (l.phase || 0)) * Math.PI * 2)));
    ang = (t * (l.spin || 0) % 360) * RAD;
    m.matrix.makeTranslation(...at); if (l.axis) m.matrix.multiply(base).multiply(M.makeRotationZ(ang));
    m.matrix.multiply(M.makeScale(size, size, size)); m.matrixWorldNeedsUpdate = true;
  };
  if (!l.axis) m.onBeforeRender = (r, s, cam) => {
    P0.setFromMatrixPosition(m.matrixWorld); const k = Z.setFromMatrixColumn(m.matrixWorld, 1).length();
    P0.addScaledVector(Z.setFromMatrixColumn(cam.matrixWorld, 2).normalize(), k * .18);
    m.matrixWorld.compose(P0, Q0.setFromRotationMatrix(cam.matrixWorld).multiply(Q1.setFromAxisAngle(AX.z, ang)), S0.set(k, k, k));
  };
  return m;
}

/** Частицы предмета. Летят по тем же правилам, что в моде: кольцо, спираль, снегопад, вспышка. */
function particles(p) {
  if (!p || p.shape === 'trail') return null; // след виден только на бегу
  const rate = p.rate ?? .1, n = Math.round(p.shape ? Math.min(44, 10 + rate * 60) : Math.min(26, 6 + rate * 220)), life = p.shape === 'orbit' || p.shape === 'spiral' ? 1.1 : p.shape ? 1.5 : 2.4;
  const a = new T.Color(p.type === 'dust' ? p.color || '#ffffff' : PARTICLE[p.type.replace('minecraft:', '')] || '#f3e3b0'), b = p.type === 'dust' && p.color2 ? new T.Color(p.color2) : a, c = new T.Color();
  const spread = p.spread ?? .3, R = p.radius ?? .5, speed = p.speed ?? .5, arms = p.arms || 1, dull = DULL.has(p.type);
  const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 4), rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 4));
  const o = new T.Points(g, new T.PointsMaterial({ size: p.type === 'dust' ? .03 + .045 * (p.size ?? .7) : .042, vertexColors: true, transparent: true, depthWrite: false, blending: dull ? T.NormalBlending : T.AdditiveBlending }));
  o.frustumCulled = false; o.renderOrder = 3;
  o.userData.tick = t => {
    for (let i = 0; i < n; i++) {
      const q = t / life + i / n, born = Math.floor(q), k = q - born, s = i + born * 57 % 8191, at = t - k * life;
      let x = (rnd(s, 1) - .5) * 2 * spread, y = (rnd(s, 2) - .5) * spread, z = (rnd(s, 3) - .5) * 2 * spread; const w = rnd(s, 4) * Math.PI * 2;
      if (p.shape === 'orbit' || p.shape === 'spiral') {
        const h = p.shape === 'spiral' ? at * Math.abs(speed) * .5 % 1 : 0, d = (at * speed + i % arms / arms) * Math.PI * 2, r = R * (1 - h * .55);
        x += Math.cos(d) * r; z += Math.sin(d) * r; y += h * R * 1.8 + k * .08;
      } else if (p.shape === 'fall') { const r = Math.sqrt(rnd(s, 5)) * R; x += Math.cos(w) * r; z += Math.sin(w) * r; y -= k * (.9 + rnd(s, 6) * .5); }
      else if (p.shape === 'burst') { const e = (1 - (1 - k) * (1 - k)) * .75 * speed; x += Math.cos(w) * e; z += Math.sin(w) * e; y += (rnd(s, 6) - .2) * e * 1.2; }
      else y += k * (.25 + rnd(s, 6) * .4);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      c.copy(a).lerp(b, k); col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = Math.min(1, k * 8) * Math.min(1, (1 - k) * 2.5) * (dull ? .75 : .9);
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  };
  return o;
}

/** Медленно всплывающие пиксельные искры. */
function dust(color, n, spread, y) {
  n = Math.round(n);
  const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), seed = Array.from({ length: n }, () => [Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1, .25 + Math.random() * .5]);
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  const p = new T.Points(g, new T.PointsMaterial({ color, size: .035, transparent: true, opacity: .85, depthWrite: false, blending: T.AdditiveBlending }));
  p.frustumCulled = false;
  p.userData.tick = t => { seed.forEach((s, i) => { const k = (s[1] + t * s[3] * .5) % 1; pos[i * 3] = s[0] * spread * 1.4 + Math.sin(t + i) * .03; pos[i * 3 + 1] = y + (k - .35) * spread * 3; pos[i * 3 + 2] = s[2] * spread * 1.4; }); g.attributes.position.needsUpdate = true; };
  return p;
}

// ---- питомцы Animights

let petPack;
const pets = () => petPack ||= fetch('pets.json').then(r => r.json());
export const petSay = { catwain: 'Катвейн', canito: 'Канито', mouselot: 'Мышелот', crocival: 'Крокиваль', macahad: 'Макахад' };

async function petModel(p) {
  const all = await pets(), id = p.v ? p.t + '_' + p.v : p.t, geo = all.geo[id] || all.geo[p.t];
  if (!geo) return null;
  const mat = new T.MeshLambertMaterial({ map: texture(await image('data:image/png;base64,' + (all.tex[id] || all.tex[p.t]))), alphaTest: .1, side: T.DoubleSide });
  const bones = {}, root = new T.Group(), euler = r => new T.Euler(-(r[0] || 0) * RAD, -(r[1] || 0) * RAD, (r[2] || 0) * RAD, 'ZYX');
  for (const b of geo.b) {
    const g = new T.Group(), P = b.parent && bones[b.parent], piv = [-b.pivot[0], b.pivot[1], b.pivot[2]];
    g.userData.piv = piv; g.rotation.copy(euler(b.rotation || [])); g.userData.rest = g.rotation.clone();
    g.position.set(...piv.map((k, i) => (k - (P ? P.userData.piv[i] : 0)) * PX)); g.userData.pos = g.position.clone();
    const q = new Quads();
    for (const c of b.cubes || []) {
      const o = [-(c.origin[0] + c.size[0]), c.origin[1], c.origin[2]], cp = c.pivot ? [-c.pivot[0], c.pivot[1], c.pivot[2]] : null, m = c.rotation ? new T.Matrix4().makeRotationFromEuler(euler(c.rotation)) : null, v3 = new T.Vector3();
      const X = (v, dir) => { let r = v; if (m) { v3.set(...(dir ? v : v.map((k, i) => k - cp[i]))).applyMatrix4(m); r = [v3.x, v3.y, v3.z]; if (!dir) r = r.map((k, i) => k + cp[i]); } return dir ? r : r.map((k, i) => (k - piv[i]) * PX); };
      q.box(o, c.size, c.inflate || 0, c.uv[0], c.uv[1], geo.w, geo.h, !!c.mirror, X);
    }
    if (q.p.length) g.add(q.mesh(mat));
    bones[b.name] = g; (P || root).add(g);
  }
  const rot = (n, x, y, z) => { const g = bones[n]; if (!g) return; const r = g.userData.rest; g.rotation.set(r.x - x * RAD, r.y - y * RAD, r.z + z * RAD, 'ZYX'); };
  const cos = d => Math.cos(d * RAD), sit = p.m === 0, seed = Math.random() * 9;
  return { root, tick(time, look) {
    const t = time + seed;
    rot('bipedArmLeft', 0, 0, 40 - cos(-40 + t * 180) * 3); rot('bipedArmRight', 0, 0, -42.5 + cos(-40 + t * 180) * 3);
    rot('bipedHeadBaseRotator', (sit ? 10 : 0) - cos(-40 + t * 180) * 1.5, look * 30, 0);
    for (const n of ['tail', 'tail2', 'tail3']) rot(n, -cos(-80 + t * 45 + 90) * 5 + (sit && n === 'tail' ? 27.5 : 0), -2.5 - cos(-90 + t * 90) * 30, 0);
    if (sit) { rot('bipedLegLeft', -85, -35, 0); rot('bipedLegRight', -85, 35, 0); if (bones.root) bones.root.position.y = -PX; }
    const k = cos(t * 180) * .0125; if (bones.bipedBody) bones.bipedBody.scale.set(1 - k, 1 + k, 1 - k);
  } };
}

/** Портрет питомца для карточки. */
let shot;
export async function petPicture(p, canvas) {
  const m = await petModel(p); if (!m) return;
  shot ||= new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); shot.setSize(144, 144, false);
  const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20); lights(s);
  m.tick(.4, 0); m.root.rotation.y = Math.PI - .5; s.add(m.root); c.position.set(0, .75, 3.1); c.lookAt(0, .52, 0);
  shot.render(s, c); canvas.width = canvas.height = 144; canvas.getContext('2d').drawImage(shot.domElement, 0, 0); free(s);
}
function lights(s) {
  s.add(new T.HemisphereLight('#fff6e6', '#6b5b52', 2.1));
  const a = new T.DirectionalLight('#fff1d6', 1.7); a.position.set(1.5, 3, 4); s.add(a);
  const b = new T.DirectionalLight('#9db4ff', .8); b.position.set(-3, 2, -3); s.add(b);
}
function free(o) { o.traverse(x => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } }); }

function pedestal(color) {
  const root = new T.Group(), flat = (r, col, y, o = 1) => { const m = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({ color: col, transparent: o < 1, opacity: o, depthWrite: o === 1 })); m.rotation.x = -Math.PI / 2; m.position.y = y; root.add(m); return m; };
  const side = new T.Mesh(new T.CylinderGeometry(.9, .9, .1, 48, 1, true), new T.MeshBasicMaterial({ color: '#14100a' })); side.position.y = -.06; root.add(side);
  const low = new T.Mesh(new T.CylinderGeometry(.905, .905, .014, 48, 1, true), new T.MeshBasicMaterial({ color: '#8a7340' })); low.position.y = -.108; root.add(low);
  flat(.9, '#c9a55a', -.01); flat(.875, '#241c10', -.008); flat(.65, '#8a7340', -.006); flat(.63, '#2e2515', -.004);
  const g = [flat(.5, color, -.002, .3), flat(.29, '#ffe9a8', 0, .25)];
  const c = document.createElement('canvas'); c.width = 1; c.height = 64; const x = c.getContext('2d'), l = x.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, '#fff0'); l.addColorStop(1, '#ffff'); x.fillStyle = l; x.fillRect(0, 0, 1, 64);
  const map = new T.CanvasTexture(c), beams = [.62, .42, .22].map((r, i) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 2.1, 32, 1, true), new T.MeshBasicMaterial({ color, map, transparent: true, opacity: .05 + i * .035, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending })); m.position.y = 1.05; root.add(m); return m; });
  const sparks = dust('#ffe9a8', 14, .42, .5); root.add(sparks);
  return { root, tick(t) { const k = .75 + .25 * (.5 + .5 * Math.sin(t * 1.43)); g[0].material.opacity = .34 * k; g[1].material.opacity = .3 * k; beams.forEach((m, i) => { m.material.opacity = (.05 + i * .035) * k; }); sparks.userData.tick(t); } };
}

// ---- сцена

export class Hero {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.cam = new T.PerspectiveCamera(28, 1, .1, 50);
    this.turn = 0; this.want = .35; this.look = [0, 0]; this.job = 0; this.still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let from = null;
    canvas.onpointerdown = e => { from = [e.clientX, this.want]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => { if (from) this.want = from[1] + (e.clientX - from[0]) * .011; };
    canvas.onpointerup = canvas.onpointercancel = () => { from = null; };
    addEventListener('pointermove', e => { this.look = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; });
  }

  async show({ skin, slim, eq = {}, opt = {}, pack, pets: list = [], color, held, hands = [], keep }) {
    const job = ++this.job, scene = new T.Scene(), all = [];
    lights(scene);
    const who = playerModel(fixSkin(skin), slim), turn = new T.Group(), items = pack ? Object.fromEntries(pack.manifest.items.map(i => [i.id, i])) : {};
    turn.add(who.root); scene.add(turn);
    const at = (parent, x, y, z, o) => { const g = new T.Group(); g.position.set(x, y, z); g.add(o); parent.add(g); return g; };
    const got = await Promise.all(Object.values(eq).map(async id => { const i = items[id]; try { return i && i.model && pack.models[i.model] ? [i, await cosmetic(i, pack)] : null; } catch { return null; } }));
    const hat = Math.max(0, ...got.filter(g => g && g[0].category === 'hats').map(g => g[1].top));
    let friend = null, high = 2, wide = .95, wand = null;
    for (const g of got) {
      if (!g) continue;
      const [i, c] = g, left = (opt.petSide || opt.pet_side) === 'left', kind = pack.manifest.categories.find(k => k.id === i.category)?.anchor;
      if (kind === 'head') { at(who.head, 0, .5, 0, c.root); high = Math.max(high, 2 + c.top); }
      else if (kind === 'overhead') { const y = .6875 + Math.max(0, hat - .125); at(who.root, 0, 1.5 + y, 0, c.root); high = Math.max(high, 1.5 + y + c.top); }
      else if (kind === 'pet') friend = at(who.body, left ? -.45 : .45, .2, 0, c.root);
      else if (kind === 'hand') {
        // свободная рука, а если заняты обе, то за спиной, когда там нет рюкзака и крыльев
        const tilt = -(i.tilt || 0) * RAD, h = slim ? .5 * PX : PX; wand = hands[0] ? hands[1] ? null : 'L' : 'R';
        if (wand) { at(wand === 'R' ? who.armR : who.armL, wand === 'R' ? h : -h, -.5625, 0, c.root).rotation.x = tilt; wide = Math.max(wide, 1.05); }
        else if (got.some(o => o && pack.manifest.categories.find(k => k.id === o[0].category)?.anchor === 'body')) continue;
        else { const b = at(who.body, 0, -.375, .2, c.root); b.rotation.z = 38 * RAD; c.root.position.y = (i.tilt || 0) >= 45 ? -.1 : -.25; }
      } else { at(who.body, 0, -.375, 0, c.root); high = Math.max(high, 1.125 + c.top); }
      if (kind === 'overhead' || kind === 'body') wide = Math.max(wide, Math.min(1.7, c.side + .1));
      // точки, откуда летят частицы, те же, что в моде
      const [px, py, pz] = { head: [0, 1.9, 0], overhead: [0, 2.25, 0], body: [0, 1.08, .3], pet: [left ? -.4 : .4, 1.96, 0], hand: [wand === 'R' ? .4 : wand ? -.4 : 0, 1.44, wand ? -.45 : .25] }[kind] || [0, 1.08, .3];
      const ps = [i.effects?.particles || []].flat().filter(p => p.shape !== 'trail');
      c.dust.forEach((o, k) => at(who.root, px / .9375, (py + (ps[k].up || 0)) / .9375, pz / .9375, o));
      all.push(c, ...c.dust.map(o => ({ tick: o.userData.tick })));
    }
    if (held) {
      const t = texture(held); t.magFilter = T.NearestFilter;
      const m = new T.Mesh(new T.PlaneGeometry(.78, .78), new T.MeshBasicMaterial({ map: t, alphaTest: .2, side: T.DoubleSide }));
      m.scale.y = -1; m.rotation.set(0, Math.PI / 2, 0); m.position.set(PX, -.66, -.34); who.armR.add(m);
    }
    const beasts = (await Promise.all(list.slice(0, 2).map(p => petModel(p).catch(() => null)))).filter(Boolean);
    beasts.forEach((b, i) => { b.root.position.set(i ? 1 : -1, 0, .28); b.root.rotation.y = Math.PI + (i ? -.35 : .35); scene.add(b.root); });
    // постамент из Custom Inventory GUI, свет от него цвета расы
    const base = pedestal(color); scene.add(base.root);
    if (job !== this.job) { free(scene); return; }
    if (this.scene) free(this.scene);
    Object.assign(this, { scene, who, all, beasts, friend, spin: turn, base, high, wide: Math.max(wide, beasts.length ? 1.55 : 0), held: !!held });
    if (!keep) this.turn = this.want - 2.6;
    this.play();
  }
  play() { if (!this.on) { this.on = true; requestAnimationFrame(t => this.frame(t)); } }
  stop() { this.on = false; this.job++; }

  frame(ms) {
    if (!this.on) return;
    requestAnimationFrame(t => this.frame(t));
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight, s = this.who;
    if (!w || !h || document.hidden) return;
    const pr = Math.min(devicePixelRatio, 2);
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); }
    const t = this.still ? 1 : ms / 1000;
    // подпись внизу занимает место: персонаж стоит над ней
    const plate = (this.pad || 150) / h, half = Math.tan(14 * RAD), tall = this.high + .12, asp = w / h;
    const dist = Math.max(tall / (2 * half * (1 - plate - .03)), this.wide / (half * asp)) + .6, view = dist * half * 2;
    this.cam.aspect = asp; this.cam.position.set(0, view * (.5 - plate) + .25, dist); this.cam.lookAt(0, view * (.5 - plate), 0); this.cam.updateProjectionMatrix();
    this.turn += (this.want - this.turn) * .09;
    this.spin.rotation.y = Math.PI + this.turn;
    const b = Math.sin(t * 1.7), face = Math.cos(this.turn);
    s.armR.rotation.set(this.held ? .32 + b * .02 : b * .04, 0, .06 + b * .02); s.armL.rotation.set(-b * .04, 0, -.06 - b * .02);
    s.head.rotation.y += ((face > .2 ? -this.look[0] * .55 : 0) - s.head.rotation.y) * .1; s.head.rotation.x += ((face > .2 ? -this.look[1] * .3 : 0) - s.head.rotation.x) * .1;
    for (const x of this.all) x.tick(t);
    for (const x of this.beasts) x.tick(t, this.look[0]);
    if (this.friend) this.friend.position.y = .2 + .04 * Math.sin(t * 2.2);
    this.base.tick(t);
    this.r.render(this.scene, this.cam);
  }
}
