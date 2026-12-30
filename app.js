// MouseMoon: карта Diorama и профили игроков.
// Все данные сайт берет из папки data, которую сам кладет сюда серверный мод Season Site.
// Пока ее нет, показывается пример из папки demo.
const $ = id => document.getElementById(id), MY = 'mm-me';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const get = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const hex = n => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { } } };
const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);

const svg = d => `<svg viewBox="0 0 9 9" aria-hidden="true"><path d="${d}"/></svg>`;
for (const [id, d] of Object.entries({ fold: 'M4 2h1v1h1v1h1v1h1v1H7v1H6V6H5V5H4v1H3v1H2V6H1V5h1V4h1V3h1z', zin: 'M4 1h1v3h3v1H5v3H4V5H1V4h3z', zout: 'M1 4h7v1H1z', home: 'M4 0h1v1h1v1h1v1h1v1h1v1H8v4H5V6H4v3H1V5H0V4h1V3h1V2h1V1h1z', prev: 'M5 1h1v2H5v1H4v1h1v1h1v2H5V7H4V6H3V5H2V4h1V3h1V2h1z', next: 'M3 1h1v1h1v1h1v1h1v1H6v1H5v1H4v1H3V6h1V5h1V4H4V3H3z' })) $(id).innerHTML = svg(d);

// ================= данные =================
let base = 'data/', demo = false, roster = {}, live = {}, liveAt = 0, db = '', ru = {}, items = null, pack = null;
const isOn = id => !!live[id];
const word = s => !s ? '' : s[0] === '#' ? ru[s.slice(1)] || s.slice(s.lastIndexOf('.') + 1) : s;

async function boot() {
  let r;
  try { r = await get('data/roster.json', { cache: 'no-cache' }); } catch { base = 'demo/'; demo = true; r = await get('demo/roster.json'); }
  ru = await get('ru.json').catch(() => ({}));
  take(r);
  db = (r.db || '').replace(/\/+$/, '');
  if (db) { stream(); const pull = () => document.hidden || get(db + '/roster.json').then(x => { if (x) { roster = x; paint(); } }).catch(() => { }); pull(); setInterval(pull, 30000); }
  else if (!demo) setInterval(() => document.hidden || get('data/roster.json', { cache: 'no-cache' }).then(take).catch(() => { }), 60000);
  loadMap(true); setInterval(() => document.hidden || loadMap(false), 60000);
  addEventListener('hashchange', route); route();
}
function take(r) {
  roster = r.players || {}; live = clean(r.live); liveAt = r.t || 0;
  // сервер молчит слишком долго: значит, выключен
  if (!demo && Date.now() / 1000 - liveAt > (r.every || 600) * 2.5 + 300) live = {};
  paint();
}
function clean(o) { const x = { ...(o || {}) }; delete x._t; return x; }

/** Живые точки: Firebase сам присылает изменения. */
let es, raw = {}, heard = 0, seen = 0, skew = 0;
function stream() {
  if (es || document.hidden) return;
  seen = 0; es = new EventSource(db + '/live.json');
  const put = (ev, merge) => {
    const m = JSON.parse(ev.data), path = m.path.split('/').filter(Boolean);
    if (!path.length) raw = merge ? { ...raw, ...m.data } : m.data || {};
    else { let o = raw; for (const k of path.slice(0, -1)) o = o[k] ||= {}; const k = path.at(-1); if (m.data === null) delete o[k]; else o[k] = merge ? { ...o[k], ...m.data } : m.data; }
    fresh();
  };
  es.addEventListener('put', e => put(e, false)); es.addEventListener('patch', e => put(e, true));
}
function fresh() {
  // часы сервера могут отставать или спешить: смотрим не на его время, а на то, приходят ли новые данные
  const now = Date.now() / 1000, t = raw._t || 0;
  if (t && t !== seen) {
    if (seen) { heard = now; skew = now - t; } else if (Math.abs(now - t) < 900) heard = now;
    seen = t;
  }
  const ok = t && now - heard < 120;
  live = ok ? clean(raw) : {}; paint();
}
document.addEventListener('visibilitychange', () => { if (!db) return; if (document.hidden) { es?.close(); es = null; } else stream(); });
setInterval(() => { if (db && !document.hidden) fresh(); }, 20000);

const loadItems = () => items ||= get('items.json');
const loadPack = () => pack ||= get(base + 'wardrobe.json').catch(() => null);

// ================= скины =================
const skins = new Map(), faces = new Map();
let hero3d;
const three = () => hero3d ||= import('./hero.js');
const img = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** Скин из профиля, потом по нику, потом свой запасной. */
function skinOf(p) {
  const key = p.n + '|' + (p.skin || '');
  if (!skins.has(key)) skins.set(key, (async () => {
    for (const u of [p.skin, !demo && /^\w{2,16}$/.test(p.n) && 'https://mc-heads.net/skin/' + p.n]) if (u) try { return await img(u); } catch { }
    return (await three()).ownSkin(p.n);
  })());
  return skins.get(key);
}
function face(p, e) {
  const key = p.n + '|' + (p.skin || ''), set = u => { e.style.backgroundImage = `url(${u})`; };
  if (faces.has(key)) return set(faces.get(key));
  skinOf(p).then(s => {
    const c = el('canvas'), g = c.getContext('2d'), k = s.width / 64; c.width = c.height = 32; g.imageSmoothingEnabled = false;
    g.drawImage(s, 8 * k, 8 * k, 8 * k, 8 * k, 0, 0, 32, 32); g.drawImage(s, 40 * k, 8 * k, 8 * k, 8 * k, 0, 0, 32, 32);
    faces.set(key, c.toDataURL()); set(faces.get(key));
  });
}

// ================= раса и медали =================
const RACE = { 'vampirism:vampire': '#e0455f', 'vampirism:hunter': '#6d9cff', 'werewolves:werewolf': '#ffb03b', 'sylvanelves:elf': '#8fd968', 'simiancurse:simian': '#f2c230' };
const raceColor = f => f ? RACE[f.id] || hex(f.color) : '#d8b866';
const raceName = f => f ? word(f.name) : 'Человек';
function medalOf(id) { return pack && pack.then ? pack.then(p => p && p.manifest.items.find(i => i.id === id)) : Promise.resolve(null); }

// ================= список игроков =================
const DIM = { 'minecraft:overworld': 'Верхний мир', 'minecraft:the_nether': 'Нижний мир', 'minecraft:the_end': 'Край', 'twilightforest:twilight_forest': 'Сумеречный лес', 'valoria:the_valoria': 'Валория', 'the_bumblezone:the_bumblezone': 'Жужжилище', 'mythicbotany:alfheim': 'Альвхейм', 'bloodmagic:dungeon': 'Подземелье Blood Magic', 'einsargen:liminal_bridges': 'Лиминальные мосты', 'einsargen:necro_world': 'Мир некромантов', 'irons_spellbooks:pocket_dimension': 'Карманное измерение', 'embersquesting:scene': 'Сцена' };
const dimName = id => DIM[id] || (s => s[0].toUpperCase() + s.slice(1))(id.split(':').pop().replace(/_/g, ' '));
function ago(t) {
  const m = Math.max(0, Date.now() / 1000 - t - skew) / 60;
  return m < 2 ? 'только что' : m < 60 ? plural(Math.round(m), 'минуту', 'минуты', 'минут') + ' назад' : m < 1440 ? plural(Math.round(m / 60), 'час', 'часа', 'часов') + ' назад' : m < 43200 ? plural(Math.round(m / 1440), 'день', 'дня', 'дней') + ' назад' : 'давно';
}
function order() {
  const me = keep.get(MY), q = $('find').value.trim().toLowerCase();
  return Object.entries(roster).filter(([, p]) => p && p.n && p.n.toLowerCase().includes(q)).sort(([a, x], [b, y]) => (b === me) - (a === me) || isOn(b) - isOn(a) || (isOn(a) ? 0 : (y.t || 0) - (x.t || 0)) || x.n.localeCompare(y.n));
}
let listKey = '';
function paint() {
  const on = Object.keys(live).length, list = order(), st = $('state'); st.replaceChildren();
  if (demo) st.append('Это пример. Сервер ещё не подключён.');
  else if (on) st.append(el('b', '', plural(on, 'игрок', 'игрока', 'игроков')), ' на сервере');
  else st.append('Сейчас никого нет на сервере');
  const key = JSON.stringify(list.map(([id, p]) => [id, p.n, isOn(id), live[id]?.d, p.fac?.lvl, p.medal, p.t && !isOn(id) ? ago(p.t) : 0])) + keep.get(MY);
  if (key !== listKey) {
    listKey = key;
    const box = $('list'), top = box.scrollTop, focus = document.activeElement?.dataset?.id, me = keep.get(MY); box.replaceChildren();
    const part = (name, a) => { if (!a.length) return; box.append(el('h3', '', name)); a.forEach(([id, p]) => box.append(row(id, p))); };
    part('Мой профиль', list.filter(([id]) => id === me)); const rest = list.filter(([id]) => id !== me);
    part('В игре', rest.filter(([id]) => isOn(id))); part('Не в игре', rest.filter(([id]) => !isOn(id)));
    if (!list.length) box.append(el('p', 'none', $('find').value ? 'Такого игрока нет' : 'Игроки появятся здесь после первого входа на сервер'));
    box.scrollTop = top; if (focus) box.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  }
  pins(); if (open) place();
}
function row(id, p) {
  const b = el('button', 'row' + (isOn(id) ? '' : ' off')), f = el('span', 'face'), n = el('b', '', p.n), md = el('em'), s = el('small');
  b.dataset.id = id; face(p, f); b.onclick = () => { location.hash = '#/' + encodeURIComponent(p.n); };
  const r = el('span', '', raceName(p.fac)); r.style.color = raceColor(p.fac);
  if (isOn(id)) s.append(r, p.fac ? ' ' + p.fac.lvl : ''); else s.append('был ' + ago(p.t)); b.title = isOn(id) && live[id].d ? dimName(live[id].d) : '';
  if (p.medal) loadPack().then(k => { const m = k?.manifest.items.find(i => i.id === p.medal); if (m) { md.textContent = m.glyph; md.style.color = m.colors[0]; md.title = m.name; } });
  b.append(f, n, md, s); return b;
}
$('find').oninput = paint;
$('fold').onclick = () => { const c = $('side').classList.toggle('closed'); $('fold').setAttribute('aria-expanded', !c); $('fold').setAttribute('aria-label', c ? 'Показать список игроков' : 'Свернуть список игроков'); };
if (innerWidth <= 940) $('fold').click();

// ================= карта =================
const cv = $('map'), cx = cv.getContext('2d');
let map = null, dim = null, present = [], marks = [], borders = [], view = { u: 0, v: 0, s: 1 }, dirty = false;
const tiles = new Map(), TILES = 420;
const spot = (x, y, z) => [x, z * map.sin - y * map.cos];
const units = z => map.tileUnits * (1 << z);
const redraw = () => { if (!dirty) { dirty = true; requestAnimationFrame(draw); } };

async function loadMap(first) {
  let m; try { m = await get(base + 'map/map.json', { cache: 'no-cache' }); } catch { if (!map) $('nomap').hidden = false; return; }
  if (!m.dimensions?.some(d => d.tiles?.[0]?.length)) { $('nomap').hidden = false; return; }
  $('nomap').hidden = true; m.dimensions = m.dimensions.filter(d => d.tiles?.[0]?.length); map = m; $('world').style.background = m.background || '#15171c';
  const was = dim?.id; setDim(m.dimensions.find(d => d.id === was) || m.dimensions.find(d => d.id === 'minecraft:overworld') || m.dimensions[0], first);
  get(base + 'map/markers.json', { cache: 'no-cache' }).then(j => { marks = (j.markers || []).filter(k => k.name && isFinite(k.x)); pins(); }).catch(() => { });
  get(base + 'map/border.json', { cache: 'no-cache' }).then(j => { borders = j.lines || []; redraw(); }).catch(() => { });
}
function setDim(d, fit) {
  dim = d; present = d.tiles.map(t => { const m = new Map(); for (let i = 0; i + 2 < t.length; i += 3) m.set(t[i] + ',' + t[i + 1], t[i + 2]); return m; });
  const nav = $('dims'); nav.replaceChildren(); nav.hidden = map.dimensions.length < 2;
  for (const x of map.dimensions) { const b = el('button', '', dimName(x.id)); b.setAttribute('aria-pressed', x === d); b.onclick = () => setDim(x, true); nav.append(b); }
  if (fit) home();
  pins(); redraw();
}
function home() {
  // к центру самого большого куска карты, а не к пустому месту между кусками
  let best = null, n = -1;
  for (const k of present[0].keys()) { const [u, v] = k.split(',').map(Number); let c = 0; for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) if (present[0].has((u + a) + ',' + (v + b))) c++; c -= (Math.abs(u) + Math.abs(v)) * .01; if (c > n) { n = c; best = [u, v]; } }
  if (best) { view.u = (best[0] + .5) * map.tileUnits; view.v = (best[1] + .5) * map.tileUnits; }
  view.s = Math.max(.8, Math.min(2, innerWidth / 900)); redraw(); pins();
}
function tile(z, k, ver) {
  const id = dim.folder + '/' + z + '/' + k; let t = tiles.get(id);
  if (t && t.ver === ver) { tiles.delete(id); tiles.set(id, t); return t; }
  if (t && t.next === ver) return t;
  const i = new Image(), mine = t || { ver: 0, img: null }; mine.next = ver; tiles.set(id, mine);
  i.onload = () => { mine.img = i; mine.ver = ver; mine.land = null; redraw(); }; i.onerror = () => setTimeout(() => { mine.next = 0; }, 15000);
  i.src = base + 'map/' + dim.folder + '/' + z + '/' + k.replace(',', '_') + '.jpg?v=' + ver;
  if (tiles.size > TILES) for (const q of tiles.keys()) { if (tiles.size <= TILES * .8) break; tiles.delete(q); }
  return mine;
}
function draw() {
  dirty = false; if (!map || !dim) return;
  const pr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * pr) || cv.height !== Math.round(h * pr)) { cv.width = Math.round(w * pr); cv.height = Math.round(h * pr); }
  cx.setTransform(pr, 0, 0, pr, 0, 0); cx.fillStyle = map.background || '#15171c'; cx.fillRect(0, 0, w, h);
  const per = map.tilePixels / map.tileUnits, Z = Math.max(0, Math.min(dim.zoomLevels - 1, Math.floor(Math.log2(per / (view.s * pr)) + .25)));
  const part = z => {
    const q = units(z), a = Math.floor((view.u - w / 2 / view.s) / q), b = Math.floor((view.u + w / 2 / view.s) / q), c = Math.floor((view.v - h / 2 / view.s) / q), d = Math.floor((view.v + h / 2 / view.s) / q), out = [];
    for (let v = c; v <= d; v++) for (let u = a; u <= b; u++) { const ver = present[z].get(u + ',' + v); if (ver !== undefined) out.push([u, v, ver]); } return out;
  };
  const put = (z, u, v, im) => { const q = units(z) * view.s, x = (u * units(z) - view.u) * view.s + w / 2, y = (v * units(z) - view.v) * view.s + h / 2, X = Math.round(x * pr) / pr, Y = Math.round(y * pr) / pr; cx.imageSmoothingEnabled = q * pr < map.tilePixels * 1.6; cx.drawImage(im, X, Y, Math.round((x + q) * pr) / pr - X, Math.round((y + q) * pr) / pr - Y); };
  const need = part(Z).map(([u, v, ver]) => [u, v, tile(Z, u + ',' + v, ver)]);
  // пока четкие кусочки грузятся, под ними видны крупные
  if (need.some(t => !t[2].img)) for (let z = dim.zoomLevels - 1; z > Z; z--) for (const [u, v, ver] of part(z)) { const t = z === dim.zoomLevels - 1 || z === Z + 1 ? tile(z, u + ',' + v, ver) : tiles.get(dim.folder + '/' + z + '/' + u + ',' + v); if (t?.img) put(z, u, v, t.img); }
  for (const [u, v, t] of need) if (t.img) put(Z, u, v, t.img);
  for (const l of borders) if (l.dimension === dim.id) { cx.strokeStyle = l.color; cx.lineWidth = 3; cx.beginPath(); for (let i = 0; i < l.points.length; i += 2) cx.lineTo((l.points[i] - view.u) * view.s + w / 2, (l.points[i + 1] - view.v) * view.s + h / 2); cx.stroke(); }
  clouds(w, h, Z, part, need); where(); movePins();
}
// ---- облака над неоткрытой землей, как на карте в игре
let fog = null, landOf = null, fogFor = 0;
import('./fog.js').then(m => { fog = new m.Fog($('fog')); landOf = m.landOf; redraw(); requestAnimationFrame(blow); }).catch(e => { console.warn('облака не показаны:', e.message); $('fog').hidden = true; });
function clouds(w, h, Z, part, need) {
  if (!fog) return; const list = [], add = (z, u, v, t) => { if (t?.img) list.push([u * units(z), v * units(z), units(z), t.land ||= landOf(t.img, map.background || '#15171c', z)]); };
  if (need.some(t => !t[2].img)) for (let z = dim.zoomLevels - 1; z > Z; z--) for (const [u, v] of part(z)) add(z, u, v, tiles.get(dim.folder + '/' + z + '/' + u + ',' + v));
  for (const [u, v, t] of need) add(Z, u, v, t);
  fog.known(view, w, h, list); puff();
}
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const puff = () => fog.render(view, cv.clientWidth, cv.clientHeight, calm ? 40 : performance.now() / 1000, dim.id === 'minecraft:the_nether');
let puffAt = 0, lag = 0;
function blow(ms) {
  requestAnimationFrame(blow); const d = ms - puffAt; if (calm || open || document.hidden || !fog.unit || d < 45) return;
  // слабая видеокарта: меньше слоев, облака проще
  if (puffAt && d < 1000) { lag = lag * .9 + d * .1; if (lag > 90 && fog.layers > 3) { fog.layers = 3; lag = 0; } } puffAt = ms; puff();
}
function where(e) {
  if (!map) return; const w = cv.clientWidth, h = cv.clientHeight, x = e ? e.clientX : w / 2, y = e ? e.clientY : h / 2;
  $('where').textContent = 'X ' + Math.round(view.u + (x - w / 2) / view.s) + '  Z ' + Math.round((view.v + (y - h / 2) / view.s + 64 * map.cos) / map.sin);
}
function zoom(k, x = cv.clientWidth / 2, y = cv.clientHeight / 2) {
  if (!map) return; const s = Math.max(.02, Math.min(8, view.s * k)), dx = x - cv.clientWidth / 2, dy = y - cv.clientHeight / 2;
  view.u += dx / view.s - dx / s; view.v += dy / view.s - dy / s; view.s = s; redraw();
}
const touch = new Map(); let pinch = 0;
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); cv.classList.add('drag'); };
cv.onpointermove = e => {
  if (!touch.size) return where(e);
  const p = touch.get(e.pointerId); if (!p) return;
  if (touch.size === 1) { view.u -= (e.clientX - p[0]) / view.s; view.v -= (e.clientY - p[1]) / view.s; redraw(); }
  touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
};
cv.onpointerup = cv.onpointercancel = e => { touch.delete(e.pointerId); pinch = 0; if (!touch.size) cv.classList.remove('drag'); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-Math.max(-160, Math.min(160, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * .0022), e.clientX, e.clientY); }, { passive: false });
cv.onkeydown = e => { const d = 90 / view.s, k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (k) { view.u += k[0]; view.v += k[1]; redraw(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(1.5); else if (e.key === '-') zoom(1 / 1.5); };
$('zin').onclick = () => zoom(1.6); $('zout').onclick = () => zoom(1 / 1.6); $('home').onclick = home; addEventListener('resize', redraw);

// ---- игроки на карте
const pinOf = new Map();
function pins() {
  if (!map || !dim) return; const seen = new Set();
  for (const [id, l] of Object.entries(live)) {
    if (l.d !== dim.id || !isFinite(l.x)) continue; seen.add(id);
    const [u, v] = spot(l.x, l.y, l.z); let p = pinOf.get(id);
    if (!p) {
      const e = el('div', 'pin'), a = el('i'), b = el('button'); b.setAttribute('aria-label', 'Открыть профиль ' + l.n); b.onclick = () => { location.hash = '#/' + encodeURIComponent(l.n); };
      e.append(a, b, el('span', '', l.n)); $('pins').append(e); face(roster[id] || l, b); p = { e, a, u, v }; pinOf.set(id, p);
    }
    p.e.style.setProperty('--c', raceColor(roster[id]?.fac)); p.a.style.transform = `rotate(${l.r + 180}deg)`;
    // далекий прыжок — телепорт, иначе точка плавно идет к новому месту
    if (Math.hypot(u - p.u, v - p.v) > 300) { p.u = u; p.v = v; } p.fu = p.u; p.fv = p.v; p.tu = u; p.tv = v; p.at = performance.now();
  }
  for (const [id, p] of pinOf) if (!seen.has(id)) { p.e.remove(); pinOf.delete(id); }
  for (const e of [...$('pins').querySelectorAll('.mark')]) e.remove();
  for (const m of marks) if (m.dimension === dim.id) { const e = el('div', 'mark'); [e.u, e.v] = spot(m.x, m.y, m.z); e.append(el('span', '', m.name)); $('pins').prepend(e); }
  movePins();
}
let gliding = false;
function movePins() {
  const w = cv.clientWidth, h = cv.clientHeight, now = performance.now(); let go = false;
  const put = (e, u, v) => { e.style.transform = `translate(${((u - view.u) * view.s + w / 2).toFixed(1)}px,${((v - view.v) * view.s + h / 2).toFixed(1)}px)`; };
  for (const p of pinOf.values()) { const k = Math.min(1, (now - p.at) / 4500); if (k < 1 && (p.fu !== p.tu || p.fv !== p.tv)) go = true; p.u = p.fu + (p.tu - p.fu) * k; p.v = p.fv + (p.tv - p.fv) * k; put(p.e, p.u, p.v); }
  for (const e of $('pins').querySelectorAll('.mark')) put(e, e.u, e.v);
  if (go && !gliding && !open) { gliding = true; requestAnimationFrame(() => { gliding = false; movePins(); }); }
}

// ================= предметы =================
const RAR = { common: '#b0b0b0', uncommon: '#5ce65c', rare: '#64a6f0', epic: '#bd78f0', legendary: '#ffaf2e', mythic: '#ff6fcf', ancient: '#ff7a4d' };
const RAR_RU = { common: 'Обычный', uncommon: 'Необычный', rare: 'Редкий', epic: 'Эпический', legendary: 'Легендарный', mythic: 'Мифический', ancient: 'Древний' };
const roman = n => n > 20 ? '' + n : ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'][n];
let DB = null;
function info(i) { const [ns, path] = i.split(':'), n = DB?.n[ns], v = n && n[1][path]; return { name: v ? v[0] : path.replace(/_/g, ' '), sheet: n && v && v.length > 1 ? n[0] : -1, at: v ? v[1] : 0 }; }
function icon(x) {
  const n = info(x.i); if (n.sheet < 0) return el('span', 'ph', n.name[0].toUpperCase());
  const e = el('span', 'ico' + (x.e ? ' ench' : '')), c = n.at % 32, r = n.at / 32 | 0, R = DB.rows[n.sheet];
  e.style.setProperty('--im', `url("${new URL('icons/' + n.sheet + '.webp', location.href.split('#')[0])}")`);
  e.style.setProperty('--bs', `3200% ${R * 100}%`); e.style.setProperty('--bp', `${c / 31 * 100}% ${R > 1 ? r / (R - 1) * 100 : 0}%`); return e;
}
function slot(x, cls = '', what = '') {
  if (!x) { const e = el('span', 'slot ' + cls); if (what) e.title = what; return e; }
  const b = el('button', 'slot ' + cls); b.type = 'button'; b.append(icon(x));
  if (x.r && x.r !== 'common') { b.classList.add('r'); b.style.setProperty('--rc', RAR[x.r] || '#d8b866'); }
  if (x.c) b.append(el('span', 'cnt', x.c));
  if (x.d !== undefined) { const d = el('span', 'dur'), i = el('i'); i.style.cssText = `width:${x.d}%;background:hsl(${x.d * 1.2} 90% 50%)`; d.append(i); b.append(d); }
  b.setAttribute('aria-label', (x.n || info(x.i).name) + (x.c ? ', ' + x.c + ' шт.' : ''));
  b.onpointerenter = b.onfocus = () => tip(b, x, what); b.onpointerleave = b.onblur = () => { $('tip').hidden = true; }; b.onclick = () => tip(b, x, what); return b;
}
function tip(at, x, what) {
  const t = $('tip'), col = x.r ? RAR[x.r] : x.e ? '#8fe3f0' : ''; t.replaceChildren(); col ? t.style.setProperty('--rc', col) : t.style.removeProperty('--rc');
  const n = info(x.i).name; t.append(el('b', '', x.n || n)); if (x.n && x.n !== n) t.append(el('small', '', n)); if (x.r) t.append(el('small', '', RAR_RU[x.r] || x.r));
  for (const e of x.e || []) { const [k, l] = e.split('|'); t.append(el('div', 'en', (ru[k] || k.split('.').pop().replace(/_/g, ' ')) + (l > 1 ? ' ' + roman(+l) : ''))); }
  if (x.d !== undefined) t.append(el('small', '', 'Прочность ' + x.d + '%')); if (what) t.append(el('small', '', what));
  t.hidden = false; const a = at.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = Math.max(6, Math.min(innerWidth - w - 6, a.left + a.width / 2 - w / 2)) + 'px'; t.style.top = (a.top - h - 8 > 4 ? a.top - h - 8 : a.bottom + 8) + 'px';
}
addEventListener('scroll', () => { $('tip').hidden = true; }, true);

// ================= профиль =================
const CUR = { necklace: 'Ожерелье', ring: 'Кольцо', belt: 'Пояс', back: 'Спина', head: 'Голова', body: 'Тело', hands: 'Руки', charm: 'Талисман', bracelet: 'Браслет', curio: 'Безделушка', spellbook: 'Книга заклинаний', quiver: 'Колчан', rune: 'Руна', brooch: 'Брошь', feet: 'Ноги', bundle: 'Мешочек', amulet: 'Амулет', medal: 'Медаль', pet: 'Питомец', magic_book: 'Книга магии' };
const MODE = ['Сидит', 'Ходит за хозяином', 'Охраняет место'];
const num = n => (n || 0).toLocaleString('ru-RU');
let open = null, data = null, tab = 'inv', hero = null, timer = 0, sceneKey = '', before = null;
const findId = n => Object.keys(roster).find(id => roster[id].n.toLowerCase() === n.toLowerCase());
const load = id => get(db ? db + '/players/' + id + '.json' : base + 'players/' + id + '.json', { cache: 'no-cache' });

async function route() {
  const n = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  if (!n) return shut();
  const id = findId(n); if (!id) { history.replaceState(null, '', location.pathname); return shut(); }
  const first = !open; if (first) before = document.activeElement; open = id; clearInterval(timer);
  const box = $('profile'); if (first) { box.hidden = false; box.classList.add('in'); setTimeout(() => box.classList.remove('in'), 600); $('back').focus({ preventScroll: true }); }
  $('pname').textContent = roster[id].n; document.title = roster[id].n + ' в MouseMoon'; place();
  try { [DB, pack, data] = await Promise.all([loadItems(), loadPack().then(p => (pack = Promise.resolve(p), pack)), load(id)]).then(([d, , p]) => [d, pack, p]); } catch { data = null; }
  if (open !== id) return;
  if (!data) { $('prank').textContent = 'Профиль ещё не пришёл с сервера. Загляни через минуту.'; $('gear').replaceChildren(); $('tab').replaceChildren(); return; }
  sceneKey = ''; await fill(true);
  timer = setInterval(async () => { if (document.hidden || demo) return; const p = await load(open).catch(() => null); if (p && open === id && JSON.stringify(p) !== JSON.stringify(data)) { data = p; fill(false); } }, db ? 15000 : 60000);
}
function shut() {
  if (!open) return; open = null; clearInterval(timer); hero?.stop(); air(null); $('profile').hidden = true; $('tip').hidden = true; document.title = 'MouseMoon: карта и игроки'; redraw(); before?.focus?.({ preventScroll: true });
}
$('back').onclick = () => { location.hash = ''; };
const step = d => { const l = order().map(([id]) => id), i = l.indexOf(open); if (l.length > 1) location.hash = '#/' + encodeURIComponent(roster[l[(i + d + l.length) % l.length]].n); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
addEventListener('keydown', e => { if (!open) return; if (e.key === 'Escape') location.hash = ''; else if (e.target.role !== 'tab' && e.key === 'ArrowLeft') step(-1); else if (e.target.role !== 'tab' && e.key === 'ArrowRight') step(1);
  else if (e.key === 'Tab') { const f = [...$('profile').querySelectorAll('button,[tabindex="0"]')].filter(x => x.offsetParent && x.tabIndex >= 0), a = f[0], b = f.at(-1); if (e.shiftKey && document.activeElement === a) { b.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === b) { a.focus(); e.preventDefault(); } } });
$('mine').onclick = () => { keep.set(MY, keep.get(MY) === open ? '' : open); paint(); };
$('onmap').onclick = () => { const l = live[open], d = map?.dimensions.find(x => x.id === l?.d); location.hash = ''; if (!d) return; if (d !== dim) setDim(d, false); [view.u, view.v] = spot(l.x, l.y, l.z); view.s = Math.max(view.s, 2); redraw(); };

/** То, что меняется вместе с живыми данными. */
function place() {
  const l = live[open], m = $('mine'), me = keep.get(MY) === open, b = $('onmap');
  m.textContent = me ? 'Это мой профиль' : 'Сделать моим'; m.setAttribute('aria-pressed', me);
  b.hidden = !(l && l.d && map?.dimensions.some(x => x.id === l.d)); if (l?.d) b.textContent = 'Показать на карте: ' + dimName(l.d);
  if (data) bars();
}
function bars() {
  const l = live[open] || data; $('plevel').textContent = 'Уровень опыта ' + data.lvl;
  const box = document.querySelector('.tiles'), hp = l.mhp || 20;
  if (box) box.replaceChildren(...[['health', l.hp + ' / ' + hp, 'Здоровье', l.hp / hp, '#c8402f'], ['food', data.food + ' / 20', 'Сытость', data.food / 20, '#b9762f'], ['armor', data.arm, 'Защита', data.arm / 30, '#8f9aa8'], ['time', hours(data.st?.time), 'В игре']].map(([k, v, n, f, c]) => {
    const d = el('div'), i = el('img'), b = el('i'); i.src = 'img/ui/stat_' + k + '.png'; i.alt = ''; d.append(i, el('b', '', v), el('small', '', n)); if (f !== undefined) { b.style.cssText = `--w:${Math.min(100, f * 100)}%;--b:${c}`; d.append(b); } return d; }));
  compass(live[open]);
}
const hours = t => { t = t || 0; const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return h >= 100 ? h + 'ч' : h ? h + 'ч ' + m + 'м' : m + 'м'; };
/** Компас из мода: куда сейчас смотрит игрок. */
function compass(l) {
  const c = $('compass'); c.hidden = !l || !isFinite(l.r) || !l.d; if (c.hidden) return;
  const g = c.getContext('2d'), D = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'], head = ((l.r + 180) % 360 + 360) % 360; g.clearRect(0, 0, 296, 36); g.fillStyle = '#c9a55a3c'; g.fillRect(0, 26, 296, 2); g.textAlign = 'center'; g.font = '18px MM';
  for (let d = 0; d < 360; d += 15) { const px = (((d - head + 540) % 360) - 180) * 3.2; if (Math.abs(px) > 140) continue; const card = d % 90 === 0, inter = d % 45 === 0, th = card ? 10 : inter ? 8 : 4, x = Math.round(148 + px); g.globalAlpha = 1 - Math.abs(px) / 148; g.fillStyle = card ? '#e9c46a' : '#a89a78'; g.fillRect(x - 1, 26 - th, 2, th); if (inter) { g.fillStyle = card ? '#f3e3b0' : '#a89a78'; g.fillText(D[d / 45], x, 15); } }
  g.globalAlpha = 1; g.fillStyle = '#d8b866'; g.fillRect(146, 32, 4, 2); g.fillRect(144, 34, 8, 2);
}
async function fill(fresh) {
  const id = open, P = await pack, W = data.ward || {}, eq = W.eq || {}, by = Object.fromEntries((P?.manifest.items || []).map(i => [i.id, i])), f = data.fac, col = raceColor(f);
  $('profile').style.setProperty('--race', col);
  const nm = $('pname'), md = by[eq.medals]; nm.replaceChildren(); if (md) { const g = el('span', 'md', md.glyph); g.style.color = md.colors[0]; g.title = md.name; nm.append(g); } nm.append(data.n);
  const rk = $('prank'); rk.replaceChildren(el('b', '', raceName(f))); if (f) { if (f.title) rk.append(', ' + word(f.title)); rk.append(`, уровень ${f.lvl} из ${f.max}`); } if (!isOn(id)) rk.append(`. Был ${ago(data.t)}`);
  gear($('gear')); arc(); tabsUp(by, P); bars();
  // сцена и модель перестраиваются, только если изменился внешний вид
  const inv = data.inv || {}, hand = inv.s && inv.s['s' + inv.sel], key = JSON.stringify([id, data.skin, eq, W.opt, hand?.i, inv.a?.off?.i, (data.pets || []).filter(p => !p.far).map(p => [p.t, p.v, p.m]), col]);
  if (key === sceneKey) return; const same = sceneKey && !fresh; sceneKey = key;
  const th = by[eq.themes], sc = $('scene'); sc.style.backgroundImage = th ? `url("${base + th.background}")` : ''; air(th?.ambient || 'dust');
  try {
    const lib = await three(); hero ||= new lib.Hero($('hero'));
    const [skin, held] = await Promise.all([skinOf(data), hand ? sprite(hand.i) : null]); if (open !== id) return;
    hero.pad = document.querySelector('.plate').offsetHeight + 46;
    await hero.show({ skin, slim: data.slim, eq, opt: W.opt, pack: P, pets: (data.pets || []).filter(p => !p.far), color: col, held, hands: [!!hand, !!inv.a?.off], keep: same });
    if (open !== id) hero.stop();
  } catch (e) { console.warn('3D недоступно', e); }
}
async function sprite(i) {
  const n = info(i); if (n.sheet < 0) return null;
  try { const s = await img('icons/' + n.sheet + '.webp'), c = el('canvas'); c.width = c.height = 64; c.getContext('2d').drawImage(s, n.at % 32 * 64, (n.at / 32 | 0) * 64, 64, 64, 0, 0, 64, 64); return c; } catch { return null; }
}
const shutInv = () => el('p', 'closed-inv', 'Игрок скрыл свой инвентарь');
function gear(box, acc) {
  box.replaceChildren(); const v = data.inv; if (!v) return box.append(shutInv());
  const w = el('div', 'wear'), a = v.a || {}, hand = v.s && v.s['s' + v.sel];
  [[a.head, 'Шлем', 'I'], [a.chest, 'Нагрудник', 'II'], [a.legs, 'Поножи', 'III'], [a.feet, 'Ботинки', 'IV'], [a.off, 'Вторая рука', 'V'], [hand, 'В руке', 'VI']].forEach(([x, n, num]) => {
    const r = el('div'), t = el('div'); if (x) { const p = el('p', '', x.n || info(x.i).name); p.title = p.textContent; if (x.r) p.style.color = RAR[x.r]; t.append(p, el('small', x.d <= 25 ? 'bad' : x.d <= 50 ? 'low' : '', n + (x.d !== undefined ? ' · ' + x.d + '%' : x.c ? ' · ' + x.c : ''))); } else t.append(el('small', 'no', n)); r.append(el('i', '', num), slot(x), t); w.append(r); });
  box.append(w); if (acc && v.cur?.length) { box.append(el('p', 'cap', 'АКСЕССУАРЫ')); box.lastChild.style.marginTop = '20px'; const c = el('div', 'grid'); v.cur.forEach(x => c.append(slot(x, '', CUR[x.s] || x.s))); box.append(c); }
}
/** Аксессуары дугой вокруг персонажа, как в игре. */
function arc() {
  const box = $('arc'); box.replaceChildren(); const l = (data.inv && data.inv.cur || []).slice(0, 28), n = l.length; if (!n || innerWidth <= 1230) return;
  const inner = n <= 12 ? n : Math.min(Math.ceil(n / 2), 16), put = (from, count, rx, ry, st) => { for (let k = 0; k < count; k++) { const a = (k - (count - 1) / 2) * st * Math.PI / 180, e = slot(l[from + k], '', CUR[l[from + k].s] || l[from + k].s); e.style.left = `calc(50% + ${(rx * Math.sin(a)).toFixed(1)}*var(--u))`; e.style.top = `calc(43% - ${(ry * Math.cos(a)).toFixed(1)}*var(--u))`; box.append(e); } }, st = n > 1 ? Math.min(30, 205 / (inner - 1)) : 0;
  put(0, inner, 106, 112, st); put(inner, n - inner, 126, 134, st);
}
function tabsUp(by, P) {
  const all = { gear: 'ВЕЩИ', inv: 'СУМКА', pets: 'ПИТОМЦЫ', look: 'ГАРДЕРОБ', stat: 'ИГРОК' }, t = $('tabs'), had = t.contains(document.activeElement);
  if (tab === 'gear' && innerWidth > 1230) tab = 'inv'; t.replaceChildren();
  for (const [k, n] of Object.entries(all)) { const b = el('button', k === 'gear' ? 'only-m' : '', n); b.role = 'tab'; b.setAttribute('aria-selected', k === tab); b.tabIndex = k === tab ? 0 : -1; b.onclick = () => { tab = k; tabsUp(by, P); t.querySelector('[aria-selected=true]').focus({ preventScroll: true }); };
    b.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); const l = [...t.children].filter(x => x.offsetParent), i = l.indexOf(b); l[(i + d + l.length) % l.length].click(); } }; t.append(b); if (had && k === tab) b.focus({ preventScroll: true }); }
  const box = $('tab'); box.className = 'panel'; box.replaceChildren(); ({ gear: () => gear(box, true), inv: () => bag(box), pets: () => petsTab(box), look: () => look(box, by, P), stat: () => stat(box) })[tab](); bars();
}
function bag(box) {
  box.className = 'panel bag';
  box.append(el('div', 'tiles')); const v = data.inv; if (!v) return box.append(shutInv());
  const c = el('p', 'cap', 'СУМКА'); c.append(el('span', '', Object.keys(v.s).length + ' / 36')); box.append(c);
  const m = el('div', 'grid'), h = el('div', 'grid hot'), k = el('div', 'keys'); for (let i = 9; i < 36; i++) m.append(slot(v.s['s' + i])); for (let i = 0; i < 9; i++) { h.append(slot(v.s['s' + i], i === v.sel ? 'sel' : '')); k.append(el('span', i === v.sel ? 'on' : '', i + 1)); } box.append(m, h, k);
}
function petsTab(box) {
  const l = data.pets || []; if (!l.length) return box.append(el('p', 'closed-inv', 'Питомцев пока нет')); const c = el('div', 'cards'); box.append(c);
  three().then(lib => { for (const p of l) { const e = el('div', 'card'), pic = el('div', 'pic'), k = el('canvas'), t = el('div'); pic.append(k); lib.petPicture(p, k).catch(() => { });
    t.append(el('b', '', p.n || lib.petSay[p.t] || p.t), el('small', '', (p.n ? (lib.petSay[p.t] || p.t) + '. ' : '') + (p.far ? 'Сейчас не рядом' : MODE[p.m] || '')));
    const b = el('div', 'bar'), i = el('i'); i.style.width = p.hp / p.mhp * 100 + '%'; b.append(i, el('span', '', `${p.hp} из ${p.mhp}`)); t.append(b, el('small', '', `Урон ${String(p.dmg).replace('.', ',')}, броня ${p.arm}`));
    if (p.g?.length) { const g = el('div', 'slotline'); p.g.forEach(x => g.append(slot(x))); t.append(g); } e.append(pic, t); c.append(e); } });
}
function look(box, by, P) {
  const W = data.ward; if (!W || !P) return box.append(el('p', 'closed-inv', 'Гардероб ещё не открывали'));
  const pic = p => 'data:image/png;base64,' + P.images[p], w = el('div', 'wallet');
  const coin = el('div'), ci = el('img'); ci.src = pic(P.manifest.currency.icon); ci.alt = ''; coin.append(ci, el('b', '', num(W.coins)), P.manifest.currency.name); const sh = el('div'); sh.append(el('b', '', num(W.shards)), 'осколков'); w.append(coin, sh); box.append(w);
  const c = el('div', 'cards'); for (const k of P.manifest.categories) { const i = by[(W.eq || {})[k.id]]; if (!i) continue; const e = el('div', 'card r'), p = el('div', 'pic'), t = el('div'), n = el('b', '', i.name); e.style.setProperty('--rc', RAR[i.rarity]); n.style.color = RAR[i.rarity];
    if (i.category === 'medals') { const g = el('span', 'gl', i.glyph); g.style.color = i.colors[0]; p.append(g); } else { const m = el('img'); m.alt = ''; m.src = i.icon ? pic(i.icon) : base + i.background; if (!i.icon) m.style.cssText = 'width:72px;height:72px;object-fit:cover;image-rendering:pixelated'; p.append(m); }
    t.append(n, el('small', '', RAR_RU[i.rarity] || ''), el('small', '', i.description)); e.append(p, t); c.append(e); }
  box.append(c.children.length ? c : el('p', 'closed-inv', 'Сейчас ничего не надето')); box.append(el('p', 'none', 'В коллекции ' + plural(W.owned || 0, 'предмет', 'предмета', 'предметов') + ' из ' + P.manifest.items.length));
}
function stat(box) {
  const f = data.fac, s = data.st || {}; if (f) { const r = el('div', 'race'), l = el('div', 'lv'); r.append(el('b', '', raceName(f) + (f.title ? ', ' + word(f.title) : ''))); for (let i = 0; i < f.max; i++) l.append(el('i', i < f.lvl ? 'on' : '')); r.append(l, el('small', '', `Уровень ${f.lvl} из ${f.max}` + (f.lord ? `, титул ${f.lord} ступени` : ''))); box.append(r); }
  const d = el('dl', 'kv'), h = Math.floor((s.time || 0) / 3600), add = (a, b) => d.append(el('dt', '', a), el('dd', '', b));
  add('Время в игре', h ? plural(h, 'час', 'часа', 'часов') : plural(Math.floor((s.time || 0) / 60), 'минута', 'минуты', 'минут')); add('Пройдено', String(s.km || 0).replace('.', ',') + ' км'); add('Добыто блоков', num(s.mined)); add('Убито мобов', num(s.mobs)); add('Побеждено игроков', num(s.pvp)); add('Смертей', num(s.deaths)); add('Уровень опыта', num(data.lvl)); add('Броня', num(data.arm)); box.append(d);
}

// ---- погода сцены, как в темах Wardrobe
const AIR = { dust: ['#ffe9b8', 34, 0, -8, 2], fireflies: ['#ffd84d', 30, 8, -6, 3], leaves: ['#a7c957', 26, 26, 34, 5], meteors: ['#dfe8ff', 14, -260, 190, 2], snow: ['#ffffff', 90, 8, 38, 4], bubbles: ['#bfeaff', 30, 0, -34, 5], rain: ['#9fd4ff', 110, -40, 620, 2], sparks: ['#d79bff', 40, 0, -20, 3], petals: [['#ffc0d0', '#ff9ac0', '#ffe3ee', '#ffb3cf'], 46, 30, 36, 5], confetti: [['#ff576a', '#ffd23f', '#5bd0ff', '#7be07a', '#c06bff', '#ff8ac8'], 70, 0, 74, 5], embers: [['#ff6e1f', '#ffb43a', '#ffe46a'], 60, 10, -70, 3], bats: ['#170c24', 13, 60, 0, 9] };
let airRun = 0;
/** Летучая мышь: два крыла машут, половина стаи летит влево. */
function bat(g, q, n, t, dt, w, h) {
  const dir = n % 2 ? -1 : 1; q[0] = (q[0] + dir * 55 * q[2] * dt / w + 1) % 1;
  const x = q[0] * (w + 80) - 40, y = h * (.06 + .5 * q[1]) + Math.sin(t * 1.3 + q[3]) * 22, s = 15 * q[2], f = Math.sin(t * 13 + q[3]); g.globalAlpha = .9;
  g.beginPath(); for (const k of [-1, 1]) { g.moveTo(x, y - s * .12); g.lineTo(x + k * s * .55, y - s * (.5 * f + .12)); g.lineTo(x + k * s * 1.25, y - s * .1 * f); g.lineTo(x + k * s * .95, y + s * .22); g.lineTo(x + k * s * .5, y + s * (.28 - .3 * f)); g.lineTo(x, y + s * .25); g.moveTo(x, y - s * .2); g.lineTo(x + k * s * .1, y - s * .5); g.lineTo(x + k * s * .22, y - s * .15); } g.fill();
}
function air(kind) {
  const run = ++airRun, c = $('ambient'), g = c.getContext('2d'); if (!kind || matchMedia('(prefers-reduced-motion:reduce)').matches) { g.clearRect(0, 0, c.width, c.height); return; }
  const [col, n, vx, vy, sz] = AIR[kind] || AIR.dust, p = Array.from({ length: n }, () => [Math.random(), Math.random(), .5 + Math.random(), Math.random() * 7]); let last = 0;
  requestAnimationFrame(function f(ms) {
    if (run !== airRun) return; requestAnimationFrame(f); if (ms - last < 30) return; const dt = Math.min(.1, (ms - last) / 1000), many = Array.isArray(col), w = c.clientWidth, h = c.clientHeight; last = ms; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.clearRect(0, 0, w, h); g.fillStyle = many ? col[0] : col;
    for (const [n, q] of p.entries()) { if (many) g.fillStyle = col[n % col.length]; if (kind === 'bats') { bat(g, q, n, ms / 1000, dt, w, h); continue; } q[0] = (q[0] + (vx + Math.sin(ms / 900 + q[3]) * 9) * q[2] * dt / w + 1) % 1; q[1] = (q[1] + vy * q[2] * dt / h + 1) % 1; const s = Math.max(2, Math.round(sz * q[2])); g.globalAlpha = kind === 'fireflies' || kind === 'sparks' || kind === 'dust' || kind === 'embers' ? .15 + .55 * Math.abs(Math.sin(ms / 700 * q[2] + q[3])) : .55; if (kind === 'rain') g.fillRect(q[0] * w, q[1] * h, 2, 16 * q[2]); else if (kind === 'meteors') { for (let k = 0; k < 7; k++) { g.globalAlpha = .6 - k * .08; g.fillRect(q[0] * w + k * 5, q[1] * h - k * 4, s, s); } } else g.fillRect(Math.round(q[0] * w), Math.round(q[1] * h), s, s); }
  });
}
document.fonts?.load('18px MM').then(() => { if (open && data) bars(); });
boot().catch(e => { console.error(e); $('state').textContent = 'Не получилось загрузить данные. Обнови страницу.'; });
