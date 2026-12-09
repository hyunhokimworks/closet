'use strict';
/* 옷장 — 내 옷으로 날씨·상황에 맞는 코디 추천.
   데이터는 전부 이 기기(IndexedDB)에만 저장된다. 서버 없음. */

// ───────── 기본 데이터 ─────────
const CATS = {
  top:    { l: '상의',   subs: ['반팔 티', '긴팔 티', '셔츠', '블라우스', '니트', '맨투맨', '후드', '민소매'] },
  bottom: { l: '하의',   subs: ['청바지', '슬랙스', '면바지', '반바지', '트레이닝', '치마'] },
  outer:  { l: '아우터', subs: ['가디건', '바람막이', '자켓', '블레이저', '트렌치', '가죽자켓', '야상', '조끼', '코트', '패딩'] },
  dress:  { l: '원피스·셋업', subs: ['원피스', '셋업', '점프수트'] },
  shoes:  { l: '신발',   subs: ['운동화', '구두·로퍼', '부츠', '샌들·슬리퍼', '슬립온'] },
  acc:    { l: '소품',   subs: ['목도리', '모자', '가방', '벨트', '시계', '안경'] },
};
// 세부 종류별 기본값: [두께 1~5, 격식 1~3]
const SUB_DEF = {
  '반팔 티': [1, 1], '긴팔 티': [2, 1], '셔츠': [2, 2], '블라우스': [2, 2], '니트': [3, 2], '맨투맨': [3, 1], '후드': [3, 1], '민소매': [1, 1],
  '청바지': [3, 1], '슬랙스': [2, 2], '면바지': [2, 2], '반바지': [1, 1], '트레이닝': [2, 1], '치마': [2, 2],
  '가디건': [2, 2], '바람막이': [2, 1], '자켓': [3, 2], '블레이저': [3, 3], '트렌치': [3, 3], '가죽자켓': [4, 2], '야상': [4, 1], '조끼': [3, 2], '코트': [4, 3], '패딩': [5, 1],
  '원피스': [2, 2], '셋업': [3, 3], '점프수트': [2, 1],
  '운동화': [3, 1], '구두·로퍼': [3, 3], '부츠': [4, 2], '샌들·슬리퍼': [1, 1], '슬립온': [2, 1],
  '목도리': [5, 2], '모자': [3, 1], '가방': [3, 2], '벨트': [3, 2], '시계': [3, 2], '안경': [3, 2],
};
const SPORTY = new Set(['반팔 티', '후드', '트레이닝', '바람막이', '운동화', '반바지', '맨투맨', '민소매']);
const COLORS = [
  ['black', '블랙', '#1c1c1e', 1], ['charcoal', '차콜', '#3d3f44', 1], ['gray', '그레이', '#8e8e93', 1],
  ['white', '화이트', '#f7f7f5', 1], ['ivory', '아이보리', '#ece4cf', 1], ['beige', '베이지', '#d4bf9c', 1],
  ['brown', '브라운', '#6e4b30', 1], ['khaki', '카키', '#6b6a3e', 1], ['navy', '네이비', '#1f2b4a', 1],
  ['denim', '데님', '#3f5f8a', 1], ['lightdenim', '연청', '#9bb5d3', 1],
  ['red', '레드', '#c0392b', 0], ['burgundy', '버건디', '#6d1f2f', 0], ['pink', '핑크', '#eaa1b8', 0],
  ['orange', '오렌지', '#e07b39', 0], ['yellow', '옐로', '#e9c46a', 0], ['green', '그린', '#3c7a4f', 0],
  ['mint', '민트', '#9fd8c6', 0], ['blue', '블루', '#2f62c2', 0], ['sky', '하늘', '#a7c8ea', 0],
  ['purple', '퍼플', '#6b4f9c', 0], ['lavender', '라벤더', '#c6b6e3', 0],
].map(([k, n, hex, neutral]) => ({ k, n, hex, neutral: !!neutral, ...hsl(hex) }));
const COLOR = Object.fromEntries(COLORS.map(c => [c.k, c]));
const col = k => COLOR[k] || COLOR.gray;
const WARM_L = { 1: '아주 얇음', 2: '얇음', 3: '보통', 4: '두꺼움', 5: '아주 두꺼움' };
const FORM_L = { 1: '캐주얼', 2: '단정', 3: '포멀' };
const OCC = {
  daily: { l: '일상', f: 1 }, work: { l: '출근·학교', f: 2 }, date: { l: '데이트', f: 1.7 },
  church: { l: '교회', f: 2.2 }, formal: { l: '격식', f: 3 }, sport: { l: '운동', f: 1 },
};
const SLOT_ORDER = ['outer', 'top', 'dress', 'bottom', 'shoes', 'acc'];
const DENIMS = new Set(['denim', 'lightdenim']);

function hsl(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (mx + mn) / 2;
  let H = 0;
  if (mx !== mn) {
    const d = mx - mn;
    H = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
    H *= 60;
  }
  return { H, L, rgb: [r * 255, g * 255, b * 255] };
}
const hueDiff = (a, b) => { const d = Math.abs(col(a).H - col(b).H) % 360; return d > 180 ? 360 - d : d; };

// ───────── 유틸 ─────────
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function daysSince(k) {
  if (!k) return Infinity;
  const [y, m, d] = k.split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((t - new Date(y, m - 1, d)) / 86400000);
}
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
const ls = {
  get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};

// ───────── 저장소(IndexedDB) ─────────
const DB = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('closet', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('items', { keyPath: 'id' });
      d.createObjectStore('wears', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  async function run(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), os = t.objectStore(store);
      let out; const req = fn(os);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error);
    });
  }
  return {
    all: s => run(s, 'readonly', os => os.getAll()),
    put: (s, v) => run(s, 'readwrite', os => os.put(v)),
    putMany: (s, arr) => run(s, 'readwrite', os => { arr.forEach(v => os.put(v)); }),
    del: (s, k) => run(s, 'readwrite', os => os.delete(k)),
    clear: s => run(s, 'readwrite', os => os.clear()),
  };
})();

// ───────── 상태 ─────────
const S = Object.assign({
  loc: { lat: 37.5665, lon: 126.978, name: '서울' },
  personal: 0,            // 체감 보정(추위 타면 −, 더위 타면 +)
  apiKey: '', model: 'claude-opus-5-5', autoTag: true, localTag: true, showPhoto: false,
  occasion: 'daily',
}, ls.get('closet.settings', {}));
const saveS = () => ls.set('closet.settings', S);

const st = {
  tab: 'today', items: [], wears: [], ver: 0,
  wx: null, wxErr: null, day: 0, adj: 0, seed: 0, pin: null,
  outfits: [], outKey: '', ai: null, aiBusy: false,
  filter: 'all', queue: [], qi: 0,
  dislikes: new Set(ls.get('closet.dislikes', [])),
  chat: null, chatBusy: false,
};
const byId = id => st.items.find(i => i.id === id);
const urls = new Map();
function photoURL(it) {
  if (typeof it.photo === 'string') return it.photo; // 불러오기로 들어온 사진(data URL)
  if (!urls.has(it.id)) urls.set(it.id, URL.createObjectURL(it.photo));
  return urls.get(it.id);
}
function dropURL(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }
const itemName = it => it.name || `${col(it.color).n} ${it.sub}`;

// ───────── 옷 그림 ─────────
// 옷장 사진을 잘라 낸 조각은 옷 모양이 안 보여서, 종류·색·무늬로 옷 그림을 그려 보여 준다(실제 사진은 옷을 누르면 보임).
const G_LONG = 'M35 14L44 11Q50 17 56 11L65 14L84 24L91 63L81 65L74 37V88H26V37L19 65L9 63L16 24Z';
const G_SHORT = 'M35 14L44 11Q50 17 56 11L65 14L87 27L80 42L74 38V88H26V38L20 42L13 27Z';
const G_SLEEVELESS = 'M38 11Q50 22 62 11L69 14Q67 30 74 37V88H26V37Q33 30 31 14Z';
const G_JACKET = 'M34 12L43 9L50 16L57 9L66 12L86 23L93 69L82 71L76 38V90H24V38L18 71L7 69L14 23Z';
const G_COAT = 'M34 8L43 5L50 12L57 5L66 8L86 19L93 67L82 69L77 34V96H23V34L18 69L7 67L14 19Z';
const G_VEST = 'M36 10L44 8L50 16L56 8L64 10Q64 28 74 36V90H26V36Q36 28 36 10Z';
const G_PANTS = 'M28 8H72L77 93H56L50 34L44 93H23Z';
const G_SHORTS = 'M27 22H73L78 70H55L50 46L45 70H22Z';
const G_SKIRT = 'M35 14H65L81 84Q50 90 19 84Z';
const G_DRESS = 'M38 8Q50 18 62 8L67 12L64 38L80 93H20L36 38L33 12Z';
const G_SHOE = 'M10 62V48Q22 48 34 36L50 38Q56 52 84 54Q92 56 92 66H10Z';
const G_BOOT = 'M18 64V20H46V42Q50 50 80 52Q90 54 90 66H18Z';
function garmentSVG(it) {
  const c = col(it.color), light = c.L > 0.62, sub = it.sub || '', name = it.name || '';
  const ln = light ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.38)';
  const out = light ? 'rgba(0,0,0,.32)' : 'rgba(0,0,0,.45)';
  const pid = 'gp' + String(it.id).replace(/\W/g, '');
  let pat = '', fill = c.hex;
  if (/스트라이프|줄무늬|stripe/i.test(name)) {
    pat = `<pattern id="${pid}" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${c.hex}"/><rect width="7" height="2.4" fill="${ln}"/></pattern>`;
  } else if (/체크|check|플란넬/i.test(name)) {
    pat = `<pattern id="${pid}" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${c.hex}"/><rect width="12" height="4" fill="${ln}"/><rect width="4" height="12" fill="${ln}"/></pattern>`;
  } else if (it.pattern) {
    pat = `<pattern id="${pid}" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${c.hex}"/><circle cx="4.5" cy="4.5" r="1.4" fill="${ln}"/></pattern>`;
  }
  if (pat) fill = `url(#${pid})`;
  const L = (d, w = 1.3) => `<path d="${d}" fill="none" stroke="${ln}" stroke-width="${w}" stroke-linecap="round"/>`;
  const body = d => `<path d="${d}" fill="${fill}" stroke="${out}" stroke-width="1.2" stroke-linejoin="round"/>`;
  const dots = (x, ys) => ys.map(y => `<circle cx="${x}" cy="${y}" r="1.3" fill="${ln}"/>`).join('');
  let g;
  switch (sub) {
    case '반팔 티': g = body(G_SHORT) + L('M41 12Q50 21 59 12'); if (it.pattern && !pat) g += `<rect x="40" y="36" width="20" height="16" rx="3" fill="${ln}"/>`; break;
    case '민소매': g = body(G_SLEEVELESS); break;
    case '셔츠': case '블라우스':
      g = body(G_LONG) + `<path d="M44 11L50 22L39 20ZM56 11L50 22L61 20Z" fill="${fill}" stroke="${out}" stroke-width="1"/>` + L('M50 22V88', 1) + dots(53, [30, 42, 54, 66, 78]) + L('M10 58L19 60M81 60L90 58'); break;
    case '니트': g = body(G_LONG) + L('M41 12Q50 21 59 12', 2.4) + L('M27 82H73M27 85H73', 1) + L('M10 58L19 60M10 61L19 63M81 60L90 58M81 63L90 61', 1); break;
    case '맨투맨': g = body(G_LONG) + L('M41 12Q50 21 59 12', 2) + L('M27 82H73', 2) + L('M10 59L19 61M81 61L90 59', 2); break;
    case '후드':
      g = `<path d="M37 15Q36 0 50 0Q64 0 63 15" fill="${fill}" stroke="${out}" stroke-width="1.2"/>` + body(G_LONG) + L('M42 13Q50 24 58 13') + L('M46 20V32M54 20V32', 1) + `<path d="M36 58H64L60 74H40Z" fill="none" stroke="${ln}" stroke-width="1.3"/>` + L('M27 83H73', 2); break;
    case '긴팔 티': g = body(G_LONG) + L('M41 12Q50 21 59 12'); break;
    case '청바지':
      g = body(G_PANTS) + L('M28 15H72', 1) + L('M31 15Q33 24 41 24M69 15Q67 24 59 24', 1.2) + `<path d="M50 15V34" stroke="#d9a441" stroke-width="1" stroke-dasharray="2 2"/><path d="M28 15H72" stroke="#d9a441" stroke-width=".8" stroke-dasharray="2 2"/>`; break;
    case '슬랙스': g = body(G_PANTS) + L('M28 15H72', 1) + L('M36 20L34 92M64 20L66 92', .9); break;
    case '면바지': g = body(G_PANTS) + L('M28 15H72', 1) + L('M31 15L37 26M69 15L63 26', 1.2); break;
    case '트레이닝': g = body(G_PANTS) + L('M28 15H72', 2.2) + L('M24 86H44M56 86H76', 2.2) + L('M26 18L23.5 84M74 18L76.5 84', 1.6) + L('M47 15L46 24M53 15L54 24', .9); break;
    case '반바지': g = body(G_SHORTS) + L('M27 28H73', 1) + L('M31 28L37 38M69 28L63 38', 1.2); break;
    case '치마': g = body(G_SKIRT) + L('M35 20H65', 1) + L('M42 22L36 84M50 22V87M58 22L64 84', .8); break;
    case '패딩':
      g = body(G_JACKET) + `<path d="M40 4H60L58 14H42Z" fill="${fill}" stroke="${out}" stroke-width="1"/>` + L('M50 6V90', 1.4) + L('M25 30H75M25 44H75M25 58H75M25 72H75M16 36L20 36M84 36L80 36M14 50L19 50M86 50L81 50', 1.6); break;
    case '가디건': g = body(G_LONG) + L('M41 12L50 40L59 12', 1.4) + L('M50 40V88', 1) + dots(52, [48, 58, 68, 78]) + L('M27 84H73M10 58L19 60M81 60L90 58', 1.4); break;
    case '바람막이': g = `<path d="M38 13Q37 1 50 1Q63 1 62 13" fill="${fill}" stroke="${out}" stroke-width="1.2"/>` + body(G_JACKET) + L('M50 14V90', 1.6) + L('M28 60L38 58M72 60L62 58', 1.4); break;
    case '조끼': g = body(G_VEST) + L('M50 16V90', 1) + L('M30 60H40M60 60H70', 1.4); break;
    case '야상': g = body(G_JACKET) + `<path d="M42 9L50 18L58 9" fill="none" stroke="${ln}" stroke-width="1.6"/>` + L('M50 18V90', 1.2) + `<rect x="30" y="32" width="13" height="12" rx="1" fill="none" stroke="${ln}" stroke-width="1.2"/><rect x="57" y="32" width="13" height="12" rx="1" fill="none" stroke="${ln}" stroke-width="1.2"/><rect x="29" y="62" width="14" height="14" rx="1" fill="none" stroke="${ln}" stroke-width="1.2"/><rect x="57" y="62" width="14" height="14" rx="1" fill="none" stroke="${ln}" stroke-width="1.2"/>`; break;
    case '가죽자켓': g = body(G_JACKET) + `<path d="M43 9L36 22L44 26L50 16M57 9L64 22L56 26L50 16" fill="none" stroke="${ln}" stroke-width="1.4"/>` + L('M56 26L46 90', 1.6) + L('M30 40L38 38M62 62L70 60', 1.4); break;
    case '코트': g = body(G_COAT) + `<path d="M43 5L37 22L45 26L50 12M57 5L63 22L55 26L50 12" fill="none" stroke="${ln}" stroke-width="1.4"/>` + L('M50 26V96', 1) + dots(46, [40, 54, 68]) + dots(54, [40, 54, 68]) + L('M27 64L37 62M73 64L63 62', 1.2); break;
    case '트렌치': g = body(G_COAT) + `<path d="M43 5L36 22L45 26L50 12M57 5L64 22L55 26L50 12" fill="none" stroke="${ln}" stroke-width="1.4"/>` + L('M50 26V96', 1) + dots(44, [34, 44]) + dots(56, [34, 44]) + `<rect x="23" y="50" width="54" height="5" fill="${ln}"/><rect x="47" y="49" width="6" height="7" fill="none" stroke="${out}" stroke-width="1"/>`; break;
    case '자켓': case '블레이저': case '셋업': default:
      if (it.cat === 'bottom') { g = body(G_PANTS) + L('M28 15H72', 1); break; }
      if (it.cat === 'top') { g = body(G_LONG) + L('M41 12Q50 21 59 12'); break; }
      if (it.cat === 'dress') { g = body(G_DRESS) + L('M36 38H64', 1); break; }
      if (it.cat === 'shoes') {
        if (sub === '부츠') g = body(G_BOOT) + `<rect x="18" y="62" width="72" height="6" rx="2" fill="${out}"/>` + L('M26 26H40M26 32H40M26 38H40', 1);
        else g = body(G_SHOE) + `<rect x="10" y="64" width="82" height="6" rx="2" fill="${light ? '#cfcfcf' : '#f2f2f2'}" stroke="${out}" stroke-width="1"/>` + (sub === '운동화' ? L('M36 42L44 46M40 39L48 43M44 37L52 41', 1.2) : '');
        break;
      }
      if (it.cat === 'acc') {
        g = sub === '목도리' ? body('M20 20H80V36H52V92H38V36H20Z') + L('M40 92V98M45 92V98M50 92V98', 1)
          : sub === '모자' ? body('M24 62Q24 28 50 28Q76 28 76 62Z') + body('M20 62H90Q90 70 76 70H20Z')
          : sub === '가방' ? `<path d="M36 34Q36 16 50 16Q64 16 64 34" fill="none" stroke="${out}" stroke-width="3"/>` + body('M22 34H78L82 88H18Z')
          : `<circle cx="50" cy="50" r="28" fill="${fill}" stroke="${out}" stroke-width="1.2"/>`;
        break;
      }
      // 자켓·블레이저
      g = body(G_JACKET) + `<path d="M43 9L36 24L45 28L50 16M57 9L64 24L55 28L50 16" fill="${fill}" stroke="${ln}" stroke-width="1.4"/>` + L('M50 28V90', 1) + dots(53, [46, 60]) + L('M28 64L38 62M72 64L62 62', 1.2) + L('M58 38L66 37', 1.2);
  }
  return `<svg viewBox="-4 -4 108 108" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${pat ? `<defs>${pat}</defs>` : ''}${g}</svg>`;
}
function thumb(it) {
  if (it.photo && S.showPhoto) return `<img class="thumb" src="${photoURL(it)}" alt="${esc(itemName(it))}" loading="lazy">`;
  return `<div class="thumb garment" role="img" aria-label="${esc(itemName(it))}">${garmentSVG(it)}</div>`;
  return `<div class="thumb swatch" style="--c:${col(it.color).hex}"><span>${esc(it.sub)}</span></div>`;
}

// ───────── 날씨(Open-Meteo, 키 불필요) ─────────
async function loadWeather(force) {
  const { lat, lon } = S.loc;
  const ck = `closet.wx.${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = ls.get(ck, null);
  if (!force && cached && Date.now() - cached.t < 3600e3) { st.wx = cached.d; return; }
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      '&hourly=apparent_temperature,temperature_2m,precipitation_probability,weather_code&timezone=auto&forecast_days=2';
    const r = await fetch(u);
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    st.wx = d.hourly; st.wxErr = null;
    ls.set(ck, { t: Date.now(), d: d.hourly });
  } catch (e) {
    if (cached) st.wx = cached.d;
    st.wxErr = '날씨를 못 불러왔어요. 오프라인이면 마지막 날씨를 씁니다.';
  }
}
function dayWeather(day = st.day) {
  const h = st.wx; if (!h) return null;
  const d = new Date(); d.setDate(d.getDate() + day);
  const key = dateKey(d);
  const idx = h.time.map((t, i) => [t, i]).filter(([t]) => t.startsWith(key) && +t.slice(11, 13) >= 8 && +t.slice(11, 13) <= 21).map(([, i]) => i);
  if (!idx.length) return null;
  const app = idx.map(i => h.apparent_temperature[i]), tmp = idx.map(i => h.temperature_2m[i]);
  const avg = app.reduce((a, b) => a + b, 0) / app.length, mn = Math.min(...app), mx = Math.max(...app);
  const rain = Math.max(...idx.map(i => h.precipitation_probability[i] ?? 0));
  const codes = idx.map(i => h.weather_code[i]);
  const worst = Math.max(...codes);
  return { feels: avg * 0.6 + mn * 0.4, min: Math.min(...tmp), max: Math.max(...tmp), swing: mx - mn, rain, code: worst };
}
function wxIcon(c) {
  if (c >= 95) return '⛈️'; if (c >= 71 && c <= 86 && !(c >= 80 && c <= 82)) return '❄️';
  if (c >= 51) return '🌧️'; if (c >= 45) return '🌫️'; if (c >= 2) return '⛅'; return '☀️';
}
function warmthFor(t) { return t >= 27 ? 1 : t >= 23 ? 1.5 : t >= 20 ? 2 : t >= 17 ? 2.5 : t >= 12 ? 3 : t >= 9 ? 3.5 : t >= 5 ? 4 : 5; }
const BAND = {
  1: '반팔·반바지 날씨', 1.5: '반팔에 얇은 셔츠 정도', 2: '긴팔 한 장이면 충분', 2.5: '가디건·맨투맨 날씨',
  3: '얇은 자켓 챙기세요', 3.5: '자켓·트렌치 + 니트', 4: '코트 꺼낼 날씨', 5: '패딩·목도리 필수',
};

// ───────── 추천 엔진 ─────────
function makeCtx(o = {}) {
  const day = o.day ?? st.day, occ = OCC[o.occ] ? o.occ : S.occasion;
  const w = dayWeather(day);
  const feels = (w ? w.feels : 15) + S.personal + (o.adj ?? st.adj);
  const W = warmthFor(feels);
  return {
    w, feels, W, day, occ, formal: Math.max(1, Math.min(3, OCC[occ].f + (o.fDelta || 0))),
    fW: o.fDelta ? 1.8 : 1, pin: o.pin !== undefined ? o.pin : st.pin, seed: o.seed ?? st.seed, pref: o.pref || null, want: o.want || null,
    rain: w ? (w.rain >= 50 || (w.code >= 51 && w.code < 95 && w.code !== 45 && w.code !== 48)) : false,
    swing: w ? w.swing : 0,
    targets: {
      top: W >= 4 ? 3 : W >= 3 ? 2.5 : W,
      bottom: W <= 1.5 ? 1 : W <= 2.5 ? 2 : W <= 3.5 ? 2.5 : 3,
      outer: W >= 3 ? W - 0.5 : 2,
      dress: W >= 3 ? 2.5 : W,
      shoes: W <= 1.5 ? 1.5 : W >= 4.5 ? 3.5 : 3,
      acc: 5,
    },
    fit: new Map(),
  };
}
const WW = { top: 2, outer: 2.5, bottom: 1.5, dress: 2, shoes: 0.7, acc: 0.5 };

// 옷 한 벌이 오늘 이 상황에 얼마나 맞는지. null = 오늘은 아예 아님.
function itemFit(it, ctx, strict = true) {
  const k = it.id + (strict ? 's' : 'r');
  if (ctx.fit.has(k)) return ctx.fit.get(k);
  const slot = it.cat;
  const wd = Math.abs(it.warmth - ctx.targets[slot]);
  let s = null;
  if (!(strict && wd >= 2 && slot !== 'acc')) {
    s = -wd * WW[slot];
    const fd = Math.abs(it.formality - ctx.formal);
    s -= (slot === 'shoes' ? fd * 0.6 : fd >= 1.8 ? 4 : fd * 1.2) * ctx.fW;
    if (ctx.occ === 'sport') s += SPORTY.has(it.sub) ? 1.5 : it.formality >= 2 ? -2 : slot === 'bottom' ? -1.5 : 0;
    const d = daysSince(it.lastWorn), rw = slot === 'outer' || slot === 'shoes' ? 0.3 : 1;
    if (d <= 1) s -= 3 * rw; else if (d <= 3) s -= 1.5 * rw; else if (d >= 14) s += 0.3;
    if (it.fav) s += 0.5;
    if (ctx.rain && (slot === 'shoes' || slot === 'bottom') && col(it.color).L > 0.8) s -= 1.8;
    const p = ctx.pref;
    if (p) {
      const c = col(it.color);
      if (p.colors?.length && slot !== 'acc' && p.colors.includes(it.color)) s += 1.5;
      if (p.tone === 'dark') s += c.L < 0.35 ? 0.7 : c.L > 0.75 ? -0.5 : 0;
      if (p.tone === 'bright') s += (!c.neutral || c.L > 0.75) ? 0.7 : c.L < 0.3 ? -0.4 : 0;
      if (p.sporty && SPORTY.has(it.sub)) s += 1;
      if (p.avoidSubs?.includes(it.sub) || p.avoidColors?.includes(it.color)) s -= 8;
    }
  }
  ctx.fit.set(k, s);
  return s;
}
const comboKey = sl => ['top', 'bottom', 'dress', 'outer'].map(k => sl[k] || '').join('|');

function harmony(sl, notes) {
  let s = 0;
  const vis = ['outer', 'top', 'bottom', 'dress'].map(k => sl[k] && byId(sl[k])).filter(Boolean);
  const chrom = vis.filter(i => !col(i.color).neutral);
  if (chrom.length === 0) { s += 0.3; notes && notes.push('무채색 위주라 실패 없는 조합'); }
  else if (chrom.length === 1) { s += 0.6; notes && notes.push(`${col(chrom[0].color).n} 하나로 포인트`); }
  else if (chrom.length === 2) {
    if (hueDiff(chrom[0].color, chrom[1].color) < 35) { s += 0.2; notes && notes.push('비슷한 색끼리 톤온톤'); }
    else s -= 2;
  } else s -= 4;
  const t = sl.top && byId(sl.top), b = sl.bottom && byId(sl.bottom);
  if (t && b) {
    const dl = Math.abs(col(t.color).L - col(b.color).L);
    if (DENIMS.has(t.color) && DENIMS.has(b.color)) s -= 0.8;
    else if (dl >= 0.3) { s += 0.8; notes && notes.push('상·하의 명도 대비가 깔끔함'); }
    else if (t.color === b.color && t.color !== 'black') s -= 1;
    else if (t.color === 'black' && b.color === 'black') notes && notes.push('올블랙');
  }
  if (vis.filter(i => i.pattern).length >= 2) s -= 3;
  const sh = sl.shoes && byId(sl.shoes);
  if (sh && !col(sh.color).neutral) {
    if (chrom.some(c => hueDiff(c.color, sh.color) < 35)) { s += 0.4; notes && notes.push('신발 색을 옷과 맞춤'); }
    else if (chrom.length) s -= 1;
  }
  return s;
}

function evalOutfit(sl, ctx, withNotes) {
  const notes = withNotes ? [] : null;
  let s = 0;
  for (const k of SLOT_ORDER) if (sl[k]) { const it = byId(sl[k]); if (it) s += itemFit(it, ctx, false) ?? -5; }
  s += harmony(sl, notes);
  if (ctx.W >= 3 && !sl.outer && st.items.some(i => i.cat === 'outer' && !i.laundry)) s -= 3;
  if (ctx.W < 2 && sl.outer) s -= 3;
  if (ctx.W >= 2 && ctx.W < 3 && sl.outer) {
    const good = ctx.swing >= 8 || ctx.W >= 2.5;
    s += good ? 0.4 : -0.4;
    if (good && notes) notes.push(ctx.swing >= 8 ? '일교차가 커서 겉옷 하나 챙기기' : '살짝 쌀쌀해서 가벼운 겉옷');
  }
  if (st.dislikes.has(comboKey(sl))) s -= 6;
  if (ctx.shown?.has(comboKey(sl))) s -= 4;
  const recent = st.wears.filter(w => daysSince(w.date) <= 7 && w.date !== dateKey());
  if (recent.some(w => comboKey(w.slots || {}) === comboKey(sl))) s -= 2;
  if (notes) {
    const old = SLOT_ORDER.map(k => sl[k] && byId(sl[k])).filter(i => i && daysSince(i.lastWorn) >= 21 && i.lastWorn);
    if (old.length) notes.push(`한동안 안 입은 ${itemName(old[0])} 활용`);
    const never = SLOT_ORDER.map(k => sl[k] && byId(sl[k])).filter(i => i && !i.lastWorn);
    if (!old.length && never.length && st.wears.length) notes.push(`아직 한 번도 안 입은 ${itemName(never[0])}`);
  }
  return { s, notes };
}

function generate(ctx) {
  const avail = st.items.filter(i => !i.laundry);
  const pin = ctx.pin && byId(ctx.pin);
  const want = ctx.want && avail.some(i => i.sub === ctx.want.sub) ? ctx.want : null;
  const fix = pin ? pin.cat : want ? want.cat : null;
  const cand = (cat, n) => {
    if (pin && pin.cat === cat) return [pin];
    const all = avail.filter(i => i.cat === cat);
    let list = all.filter(i => itemFit(i, ctx) !== null);
    if (!list.length) list = all;
    if (want && want.cat === cat) list = all.filter(i => i.sub === want.sub);
    return list.sort((a, b) => (itemFit(b, ctx, false) ?? -9) - (itemFit(a, ctx, false) ?? -9)).slice(0, n);
  };
  const tops = cand('top', 10), bottoms = cand('bottom', 10), dresses = cand('dress', 6);
  let outers = [null];
  if (ctx.W >= 3 || fix === 'outer') { const o = cand('outer', 8); outers = o.length ? o : [null]; }
  else if (ctx.W >= 2) outers = [null, ...cand('outer', 5)];
  const shoesL = cand('shoes', 6), shoes = shoesL.length ? shoesL : [null];
  let acc = null;
  if (pin && pin.cat === 'acc') acc = pin;
  else if (fix === 'acc') acc = cand('acc', 1)[0] || null;
  else if (ctx.W >= 4.5) acc = avail.find(i => i.sub === '목도리') || null;

  const bases = [];
  if (fix !== 'dress') for (const t of tops) for (const b of bottoms) bases.push({ top: t.id, bottom: b.id });
  if (!fix || fix === 'dress' || !['top', 'bottom'].includes(fix)) for (const d of dresses) bases.push({ dress: d.id });

  const rand = rng(hashStr(dateKey() + ctx.day + ctx.occ) + ctx.seed * 7919);
  const noise = ctx.seed ? 1.2 : 0.5;
  const all = [];
  for (const base of bases) for (const o of outers) for (const sh of shoes) {
    const sl = { ...base, outer: o && o.id, shoes: sh && sh.id, acc: acc && acc.id };
    all.push({ sl, s: evalOutfit(sl, ctx).s + rand() * noise });
  }
  all.sort((a, b) => b.s - a.s);
  const picked = [];
  const overlap = (a, b) => SLOT_ORDER.filter(k => a[k] && a[k] === b[k]).length;
  for (const lvl of [1, 2, 3]) {
    for (const c of all) {
      if (picked.length >= 3) break;
      if (picked.includes(c)) continue;
      const baseId = c.sl.top || c.sl.dress;
      if (picked.every(p => (lvl > 1 || (p.sl.top || p.sl.dress) !== baseId) && overlap(p.sl, c.sl) <= lvl)) picked.push(c);
    }
  }
  return picked.map(c => ({ sl: c.sl, ...evalOutfit(c.sl, ctx, true) }));
}

function ensureOutfits() {
  const ctx = makeCtx();
  const key = [st.ver, st.day, S.occasion, st.seed, st.pin, Math.round(ctx.feels * 2), ctx.rain, st.dislikes.size].join('/');
  if (key !== st.outKey) { st.outfits = generate(ctx); st.outKey = key; }
  return ctx;
}

// ───────── 화면: 오늘 ─────────
function todayHTML() {
  if (!st.items.length) return `
    <div class="empty">
      <h2>옷장이 비어 있어요</h2>
      <p class="muted">가진 옷을 등록하면 날씨와 상황에 맞춰 코디를 골라 드려요.<br>상의·하의만 몇 벌 넣어도 바로 시작됩니다.</p>
      <button class="btn primary wide" data-a="goadd">옷 등록하러 가기</button>
    </div>`;
  const ctx = ensureOutfits();
  const w = ctx.w;
  const wearToday = st.wears.find(x => x.date === dateKey());
  const hasCore = st.items.some(i => i.cat === 'dress') || (st.items.some(i => i.cat === 'top') && st.items.some(i => i.cat === 'bottom'));
  return `
  <section class="card">
    <div class="wx-top">
      <div class="seg">${['오늘', '내일'].map((l, i) => `<button class="${st.day === i ? 'on' : ''}" data-a="day" data-v="${i}">${l}</button>`).join('')}</div>
      <button class="link" data-a="loc">📍 ${esc(S.loc.name)}</button>
    </div>
    ${w ? `
    <div class="wx-main">
      <div class="wx-temp">${wxIcon(w.code)} ${Math.round(ctx.feels)}°<small>체감${S.personal || st.adj ? '(보정)' : ''}</small></div>
      <div class="wx-meta">기온 ${Math.round(w.min)}° ~ ${Math.round(w.max)}°<br>강수확률 ${w.rain}%</div>
    </div>` : `<div class="wx-main"><div class="muted">${st.wxErr ? esc(st.wxErr) : '<span class="spinner"></span> 날씨 불러오는 중'}</div></div>`}
    <div class="wx-sum">${BAND[ctx.W]}${ctx.rain ? ' · 비 예보라 어두운 신발 추천' : ''}</div>
    <div class="adj">
      <button class="btn ${st.adj < 0 ? 'on' : ''}" data-a="adj" data-v="-3">더 따뜻하게</button>
      <button class="btn ${st.adj > 0 ? 'on' : ''}" data-a="adj" data-v="3">더 가볍게</button>
    </div>
  </section>

  <div class="chips scroll">${Object.entries(OCC).map(([k, o]) => `<button class="chip ${S.occasion === k ? 'on' : ''}" data-a="occ" data-v="${k}">${o.l}</button>`).join('')}</div>
  <button class="ask-bar" data-a="gochat">💬 어디 가는지, 어떤 느낌인지 말로 물어보기</button>

  ${st.pin && byId(st.pin) ? `<div class="pin"><span>📌 <b>${esc(itemName(byId(st.pin)))}</b> 기준으로 코디 중</span><button class="link" data-a="unpin">해제</button></div>` : ''}

  ${wearToday ? wornCard(wearToday) : ''}

  ${!hasCore ? `<div class="card muted">코디를 만들려면 <b>상의와 하의</b>(또는 원피스·셋업)가 최소 한 벌씩 필요해요.</div>` :
    st.outfits.map((o, i) => outfitCard(o, i, 'rule')).join('')}

  ${hasCore ? `<button class="btn wide" data-a="shuffle">다른 조합 보기</button>` : ''}
  ${hasCore ? aiSection() : ''}
  `;
}
function outfitCard(o, i, src) {
  return `<article class="card outfit">
    <div class="o-head"><b>${src === 'ai' ? esc(o.title || `AI 추천 ${i + 1}`) : `추천 ${i + 1}`}</b>${src === 'ai' ? '<span class="badge ai">AI</span>' : ''}</div>
    <div class="o-items">${SLOT_ORDER.filter(k => o.sl[k] && byId(o.sl[k])).map(k => {
      const it = byId(o.sl[k]);
      return `<button class="o-item" data-a="swap" data-src="${src}" data-o="${i}" data-s="${k}">${thumb(it)}<span>${esc(itemName(it))}</span></button>`;
    }).join('')}</div>
    <ul class="o-notes">${(src === 'ai' ? [o.reason] : o.notes).filter(Boolean).slice(0, 3).map(n => `<li>${esc(n)}</li>`).join('')}</ul>
    <div class="o-act">
      <button class="btn primary" data-a="wear" data-src="${src}" data-o="${i}">이걸로 입기</button>
      <button class="btn ghost" data-a="nope" data-src="${src}" data-o="${i}">별로예요</button>
    </div>
    <div class="muted" style="font-size:12px;margin-top:8px">옷을 누르면 다른 옷으로 바꿀 수 있어요</div>
  </article>`;
}
function wornCard(w) {
  const items = SLOT_ORDER.map(k => w.slots[k] && byId(w.slots[k])).filter(Boolean);
  return `<section class="card">
    <div class="o-head" style="display:flex;justify-content:space-between"><b>오늘 입은 옷</b><span class="badge">${esc(OCC[w.occ]?.l || '')}</span></div>
    <div class="log-thumbs" style="margin-top:10px">${items.map(thumb).join('')}</div>
    ${w.fb ? `<div class="muted" style="margin-top:10px;font-size:14px">피드백: ${{ cold: '추웠어요', ok: '딱 좋았어요', hot: '더웠어요' }[w.fb]} — 다음 추천에 반영됐어요</div>` : `
    <div class="muted" style="margin-top:12px;font-size:14px">입어 보니 어땠어요? (다음 추천 온도에 반영)</div>
    <div class="row" style="margin-top:8px">
      <button class="btn" data-a="fb" data-v="cold">추웠어요</button>
      <button class="btn" data-a="fb" data-v="ok">딱 좋아요</button>
      <button class="btn" data-a="fb" data-v="hot">더웠어요</button>
    </div>`}
  </section>`;
}
function aiSection() {
  if (!S.apiKey) return `<p class="muted" style="font-size:13px;text-align:center;margin-top:14px">설정에서 Claude API 키를 넣으면 AI 스타일리스트도 쓸 수 있어요.</p>`;
  return `<div class="section-title">AI 스타일리스트</div>
    ${st.ai ? st.ai.map((o, i) => outfitCard(o, i, 'ai')).join('') : ''}
    <button class="btn wide" data-a="ai" ${st.aiBusy ? 'disabled' : ''}>${st.aiBusy ? '<span class="spinner"></span> 고르는 중…' : st.ai ? 'AI에게 다시 물어보기' : 'AI에게 코디 물어보기'}</button>`;
}
const outfitOf = (src, i) => (src === 'ai' ? st.ai : src === 'chat' ? st.chat.outs : st.outfits)[i];

function swapSheet(src, i, slot) {
  const o = outfitOf(src, i), ctx = makeCtx(o.opts);
  const cur = o.sl[slot];
  const list = st.items.filter(it => it.cat === slot && !it.laundry)
    .map(it => ({ it, s: evalOutfit({ ...o.sl, [slot]: it.id }, ctx).s }))
    .sort((a, b) => b.s - a.s).slice(0, 30);
  const optional = ['outer', 'shoes', 'acc'].includes(slot);
  openSheet(`<h3>${CATS[slot].l} 바꾸기</h3>
    <p class="muted" style="margin-top:-6px;font-size:14px">왼쪽 위일수록 오늘 코디에 잘 맞아요</p>
    <div class="pick-list">
      ${optional ? `<button data-pick=""><div class="pick-none">없이</div></button>` : ''}
      ${list.map(({ it }) => `<button class="${it.id === cur ? 'cur' : ''}" data-pick="${it.id}">${thumb(it)}${esc(itemName(it))}</button>`).join('')}
    </div>`, body => {
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      o.sl = { ...o.sl, [slot]: b.dataset.pick || null };
      if (src === 'rule' || o.src === 'rule') Object.assign(o, evalOutfit(o.sl, ctx, true));
      closeSheet();
      if (src === 'chat') { saveChat(); render(); outfitPopup(i); } else render();
    });
  });
}

async function wear(src, i) {
  const o = outfitOf(src, i);
  const ahead = o.opts?.day || 0, dd = new Date(); dd.setDate(dd.getDate() + ahead);
  const today = dateKey(dd), dl = ahead ? '내일' : '오늘';
  const old = st.wears.find(w => w.date === today);
  if (old && !confirm(`${dl} 기록이 이미 있어요. 이 코디로 바꿀까요?`)) return false;
  if (old) { await DB.del('wears', old.id); st.wears = st.wears.filter(w => w !== old); }
  const ctx = makeCtx(o.opts);
  const w = { id: uid(), date: today, ts: Date.now(), slots: { ...o.sl }, occ: o.occ || S.occasion, feels: Math.round(ctx.feels), fb: null };
  await DB.put('wears', w); st.wears.push(w);
  await recomputeWearStats();
  toast(`${dl} 코디로 기록했어요`);
  render(); if (src !== 'chat') window.scrollTo({ top: 0, behavior: 'smooth' });
  return true;
}
async function recomputeWearStats() {
  const last = {}, cnt = {};
  for (const w of st.wears) for (const id of Object.values(w.slots)) {
    if (!id) continue;
    cnt[id] = (cnt[id] || 0) + 1;
    if (!last[id] || last[id] < w.date) last[id] = w.date;
  }
  const changed = [];
  for (const it of st.items) {
    const l = last[it.id] || null, c = cnt[it.id] || 0;
    if (it.lastWorn !== l || it.wearCount !== c) { it.lastWorn = l; it.wearCount = c; changed.push(it); }
  }
  if (changed.length) await DB.putMany('items', changed);
  st.ver++;
}

// ───────── 화면: 옷장 ─────────
function closetHTML() {
  const f = st.filter;
  const list = st.items.filter(i => f === 'all' || (f === 'laundry' ? i.laundry : f === 'fav' ? i.fav : i.cat === f))
    .sort((a, b) => SLOT_ORDER.indexOf(a.cat) - SLOT_ORDER.indexOf(b.cat) || b.createdAt - a.createdAt);
  const tabs = [['all', '전체'], ...Object.entries(CATS).map(([k, c]) => [k, c.l]), ['fav', '즐겨찾기'], ['laundry', '세탁중']];
  return `
  <div class="chips scroll" style="margin-top:6px">${tabs.map(([k, l]) => {
    const n = k === 'all' ? st.items.length : k === 'fav' ? st.items.filter(i => i.fav).length : k === 'laundry' ? st.items.filter(i => i.laundry).length : st.items.filter(i => i.cat === k).length;
    return `<button class="chip ${f === k ? 'on' : ''}" data-a="filter" data-v="${k}">${l} ${n}</button>`;
  }).join('')}</div>
  ${list.length ? `<div class="grid">${list.map(it => `
    <button class="g-item ${it.laundry ? 'laundry' : ''}" data-a="item" data-v="${it.id}">
      ${thumb(it)}${it.laundry ? '<span class="tag">세탁중</span>' : ''}${it.fav ? '<span class="fav">★</span>' : ''}
    </button>`).join('')}</div>` : `<div class="empty muted">${st.items.length ? '여기엔 아직 옷이 없어요' : '아직 등록한 옷이 없어요'}</div>`}
  `;
}
function itemSheet(id) {
  const it = byId(id); if (!it) return;
  const d = { ...it };
  const draw = body => {
    body.innerHTML = `
      <div class="item-views"><div class="thumb garment">${garmentSVG(it)}</div>${it.photo ? `<img class="thumb" src="${photoURL(it)}" alt="실제 사진">` : ''}</div>
      ${it.photo ? '<div class="muted" style="font-size:12px;margin-top:4px">왼쪽: 옷 그림 · 오른쪽: 실제 사진</div>' : ''}
      <div class="muted" style="font-size:13px;margin-top:8px">${it.wearCount ? `${it.wearCount}번 입음 · 마지막 ${daysSince(it.lastWorn) === 0 ? '오늘' : daysSince(it.lastWorn) + '일 전'}` : '아직 기록 없음'}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn" data-x="pin">이 옷으로 코디</button>
        <button class="btn" data-x="laundry">${d.laundry ? '세탁 완료' : '세탁중'}</button>
        <button class="btn" data-x="fav">${d.fav ? '★ 해제' : '☆ 즐겨찾기'}</button>
      </div>
      ${formHTML(d)}
      <button class="btn primary wide" data-x="save">저장</button>
      <button class="btn ghost danger wide" data-x="del" style="margin-top:6px">이 옷 삭제</button>`;
  };
  openSheet('', body => {
    draw(body);
    bindForm(body, d, () => draw(body));
    body.addEventListener('click', async e => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      if (x === 'fav') { d.fav = !d.fav; draw(body); return; }
      if (x === 'laundry') { d.laundry = !d.laundry; draw(body); return; }
      if (x === 'pin') { st.pin = it.id; closeSheet(); go('today'); return; }
      if (x === 'del') {
        if (!confirm(`'${itemName(it)}'을(를) 삭제할까요? 되돌릴 수 없어요.`)) return;
        await DB.del('items', it.id); dropURL(it.id);
        st.items = st.items.filter(i => i.id !== it.id); if (st.pin === it.id) st.pin = null;
        st.ver++; closeSheet(); render(); toast('삭제했어요'); return;
      }
      if (x === 'save') {
        Object.assign(it, pickFields(d), { fav: d.fav, laundry: d.laundry });
        await DB.put('items', it); st.ver++; closeSheet(); render(); toast('저장했어요');
      }
    });
  });
}

// ───────── 옷 입력 폼(등록·수정 공용) ─────────
const pickFields = d => ({ cat: d.cat, sub: d.sub, color: d.color, warmth: d.warmth, formality: d.formality, pattern: !!d.pattern, name: (d.name || '').trim() });
function newDraft(color = 'black') { return { cat: 'top', sub: '반팔 티', color, warmth: 1, formality: 1, pattern: false, name: '', touched: false }; }
function chip(f, v, l, on) { return `<button class="${on ? 'on' : ''}" data-f="${f}" data-v="${v}">${l}</button>`; }
function formHTML(d, autoColor) {
  return `
  <div class="field"><label>종류</label><div class="chips">${Object.entries(CATS).map(([k, c]) => `<button class="chip ${d.cat === k ? 'on' : ''}" data-f="cat" data-v="${k}">${c.l}</button>`).join('')}</div></div>
  <div class="field"><label>세부</label><div class="chips">${CATS[d.cat].subs.map(s => `<button class="chip ${d.sub === s ? 'on' : ''}" data-f="sub" data-v="${s}">${s}</button>`).join('')}</div></div>
  <div class="field"><label>색상${autoColor ? ' <small>· 사진에서 자동 추정, 틀리면 눌러서 수정</small>' : ''}</label>
    <div class="swatches">${COLORS.map(c => `<button class="sw ${d.color === c.k ? 'on' : ''}" data-f="color" data-v="${c.k}" style="--c:${c.hex}" aria-label="${c.n}"></button>`).join('')}</div>
    <div class="hint">선택: <b>${col(d.color).n}</b></div></div>
  <div class="field"><label>두께감</label><div class="seg full">${[1, 2, 3, 4, 5].map(n => chip('warmth', n, WARM_L[n], d.warmth === n)).join('')}</div></div>
  <div class="field"><label>격식</label><div class="seg full">${[1, 2, 3].map(n => chip('formality', n, FORM_L[n], d.formality === n)).join('')}</div></div>
  <div class="field"><label class="tog"><input type="checkbox" data-f="pattern" ${d.pattern ? 'checked' : ''}> 무늬 있음 (체크·스트라이프·프린트)</label></div>
  <div class="field"><label>이름 (선택)</label><input class="inp" data-f="name" value="${esc(d.name)}" placeholder="예: 유니클로 네이비 니트"></div>`;
}
function bindForm(root, d, redraw) {
  root.addEventListener('click', e => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    const f = b.dataset.f, v = b.dataset.v;
    d.touched = true;
    if (f === 'cat') { d.cat = v; d.sub = CATS[v].subs[0]; [d.warmth, d.formality] = SUB_DEF[d.sub]; }
    else if (f === 'sub') { d.sub = v; [d.warmth, d.formality] = SUB_DEF[v]; }
    else if (f === 'color') d.color = v;
    else d[f] = +v;
    const y = root.scrollTop; redraw(); root.scrollTop = y;
  });
  root.addEventListener('input', e => {
    const f = e.target.dataset.f;
    if (f === 'name') { d.name = e.target.value; d.touched = true; }
    if (f === 'pattern') { d.pattern = e.target.checked; d.touched = true; }
  });
}

// ───────── 화면: 추가 ─────────
function addHTML() {
  if (st.queue.length) {
    const q = st.queue[st.qi];
    return `
    <div class="card">
      <div class="q-top"><b>${st.qi + 1} / ${st.queue.length}</b>
        <span class="ai-state">${q.ai === 'loading' ? `<span class="spinner"></span> ${q.aiKind === 'local' ? esc(LOCAL.msg || '사진 분석 중') : 'AI가 태그 다는 중'}` : q.ai === 'done' ? (q.aiKind === 'closet' ? (q.partial ? '일부만 보임 · 꼭 확인해 주세요' : '옷장 사진에서 찾음 · 확인만') : q.aiKind === 'local' ? '자동 분류됨 · 맞는지 확인만' : 'AI가 채움 · 확인만 하세요') : q.ai === 'error' ? '자동 분류 실패 · 직접 선택' : ''}</span></div>
      <img class="q-photo small" src="${q.url}" alt="">
      ${q.ai === 'done' && q.alts?.length && !q.d.touched ? `<div class="alts"><span class="muted">혹시</span>${q.alts.map(a => `<button class="chip" data-a="qalt" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}
      <div id="qform">${formHTML(q.d, true)}</div>
      ${S.apiKey && q.ai !== 'loading' ? `<button class="btn wide" data-a="qai" style="margin-bottom:8px">AI로 다시 채우기</button>` : ''}
      <div class="row q-actions">
        <button class="btn ghost" data-a="qskip">건너뛰기</button>
        <button class="btn primary" data-a="qsave">저장${st.queue.length > 1 ? '하고 다음' : ''}</button>
      </div>
    </div>`;
  }
  return `
  <div class="big-add">
    ${st.closetBusy ? `<div class="card ai-state"><span class="spinner"></span> 옷장 사진에서 옷을 찾는 중… (${st.closetBusy}장, 장당 30초~1분)</div>` : ''}
    <button class="btn primary" data-a="closetpick">옷장 사진으로 한꺼번에</button>
    <button class="btn" data-a="pick">옷 한 벌씩 사진으로 등록</button>
    <button class="btn" data-a="quick">사진 없이 빠르게 등록</button>
  </div>
  <div class="card">
    <b>빨리 등록하는 요령</b>
    <ul class="tips">
      <li><b>옷장 사진:</b> 문을 활짝 열고 정면에서, 옷걸이 옷은 조금씩 벌려 두면 더 많이 찾아요. 칸마다 나눠 찍어도 돼요(겹친 옷은 확인 화면에서 건너뛰기)</li>
      <li>옷을 바닥이나 침대에 펼쳐 놓고 위에서 한 장씩 찍으면 가장 정확해요</li>
      <li>사진첩에서 여러 장을 한 번에 골라도 돼요 — 한 장씩 넘기며 확인만 하면 됩니다</li>
      <li>색은 사진에서 자동으로 추정해요. 종류를 고르면 두께·격식은 기본값이 들어가요</li>
      <li>${S.apiKey && S.autoTag ? 'Claude AI가 종류·색·두께까지 알아서 채웁니다' : S.localTag ? '사진을 고르면 폰 안에서 옷 종류를 자동으로 분류해요(무료). 처음 한 번 모델을 내려받아요(약 45MB, 와이파이 권장)' : '설정에서 자동 분류를 켜면 옷 종류를 알아서 골라 줘요'}</li>
      <li>잘 안 입는 옷도 넣어 두면 "오래 안 입은 옷"을 코디에 섞어 줍니다</li>
    </ul>
  </div>`;
}
async function addFiles(files) {
  files = [...files].filter(f => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
  if (!files.length) return;
  go('add');
  let n = 0;
  for (const f of files) {
    toast(`사진 준비 중 ${++n}/${files.length}`, 4000);
    try {
      const { blob, color } = await resizeImage(f);
      const q = { id: uid(), blob, url: URL.createObjectURL(blob), d: newDraft(color), ai: null };
      st.queue.push(q);
      if (S.apiKey && S.autoTag) aiTagQueue(q);
      else if (S.localTag) localTagQueue(q);
      if (st.queue.length === 1) render();
    } catch (e) { console.error(e); toast('읽을 수 없는 사진이 있어 건너뜀'); }
  }
  toast(`${files.length}장 준비 완료`);
  render();
}
async function resizeImage(file, max = 900) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return { blob, color: detectColor(c) };
  } finally { URL.revokeObjectURL(src); }
}
// 사진 가운데 영역에서 가장 많이 나오는 팔레트 색을 고른다(배경은 가장자리에 많다는 가정).
function detectColor(canvas) {
  const N = 40, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  x.drawImage(canvas, w * 0.25, h * 0.2, w * 0.5, h * 0.6, 0, 0, N, N);
  const px = x.getImageData(0, 0, N, N).data, votes = {};
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    let best = null, bd = Infinity;
    for (const cc of COLORS) {
      const [R, G, B] = cc.rgb, rm = (r + R) / 2;
      const dd = (2 + rm / 256) * (r - R) ** 2 + 4 * (g - G) ** 2 + (2 + (255 - rm) / 256) * (b - B) ** 2;
      if (dd < bd) { bd = dd; best = cc.k; }
    }
    votes[best] = (votes[best] || 0) + 1;
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
}
async function saveQueueItem() {
  const q = st.queue[st.qi];
  const it = { id: uid(), ...pickFields(q.d), photo: q.blob, fav: false, laundry: false, createdAt: Date.now(), wearCount: 0, lastWorn: null };
  await DB.put('items', it); st.items.push(it); st.ver++;
  dropQueue();
}
function dropQueue() {
  const q = st.queue[st.qi];
  URL.revokeObjectURL(q.url);
  st.queue.splice(st.qi, 1);
  if (st.qi >= st.queue.length) st.qi = 0;
  if (!st.queue.length) { toast(`등록 완료 · 지금 옷 ${st.items.length}벌`); render(); return; }
  render(); window.scrollTo({ top: 0 });
}
function quickAddSheet() {
  const d = newDraft('black');
  const draw = body => {
    body.innerHTML = `<h3>사진 없이 등록</h3>${formHTML(d)}
      <div class="row"><button class="btn" data-x="more">저장하고 하나 더</button><button class="btn primary" data-x="done">저장</button></div>`;
  };
  openSheet('', body => {
    draw(body); bindForm(body, d, () => draw(body));
    body.addEventListener('click', async e => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      const it = { id: uid(), ...pickFields(d), photo: null, fav: false, laundry: false, createdAt: Date.now(), wearCount: 0, lastWorn: null };
      await DB.put('items', it); st.items.push(it); st.ver++;
      toast(`${itemName(it)} 등록`);
      if (x === 'done') { closeSheet(); go('closet'); }
      else { d.name = ''; d.pattern = false; draw(body); body.scrollTop = 0; }
    });
  });
}

// ───────── 옷장 사진 한 장 → Claude가 옷 여러 벌을 찾아 잘라서 등록 대기열에 넣는다 ─────────
const CLOSET_SCHEMA = () => ({
  type: 'object', additionalProperties: false, required: ['items'],
  properties: {
    items: {
      type: 'array', items: {
        type: 'object', additionalProperties: false,
        required: ['box', 'category', 'sub', 'color', 'pattern', 'warmth', 'formality', 'name', 'partial'],
        properties: {
          box: { type: 'array', items: { type: 'integer' } },
          category: { type: 'string', enum: Object.keys(CATS) },
          sub: { type: 'string', enum: ALL_SUBS },
          color: { type: 'string', enum: COLORS.map(c => c.k) },
          pattern: { type: 'boolean' },
          warmth: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          formality: { type: 'integer', enum: [1, 2, 3] },
          name: { type: 'string' },
          partial: { type: 'boolean' },
        },
      },
    },
  },
});
const CLOSET_SYSTEM = () => `너는 옷장·행거·옷더미 사진 한 장에서 옷을 한 벌씩 찾아 옷장 앱에 넣을 목록을 만든다.
규칙:
- 옷걸이에 걸린 옷, 개어 쌓인 옷, 선반 위 신발·가방·모자 등 사진에서 구분되는 옷·잡화를 빠짐없이 한 벌씩 적는다. 같은 옷을 두 번 적지 않는다.
- 옷인지 알아볼 수 없는 것(그림자, 상자, 이불 등)은 적지 않는다.
- box는 그 옷이 보이는 영역을 [x0, y0, x1, y1]로, 사진 왼쪽 위가 0, 오른쪽 아래가 1000인 비율 좌표로 준다. 그 옷만 들어가게 꼭 맞게.
- 옆면만 보이거나 많이 가려져서 종류·색을 확신하기 어려우면 partial=true로 하고 가장 그럴듯한 값을 적는다.
category와 sub는 반드시 짝이 맞아야 한다: ${Object.entries(CATS).map(([k, c]) => `${k}=[${c.subs.join(', ')}]`).join(' / ')}.
color는 가장 넓은 면적의 색: ${COLORS.map(c => `${c.k}(${c.n})`).join(', ')}. 청바지는 진하면 denim, 밝으면 lightdenim.
warmth 1~5: 1 반팔·린넨, 2 얇은 긴팔·셔츠·가디건, 3 맨투맨·니트·청바지·자켓, 4 코트·가죽·두꺼운 니트, 5 패딩·두꺼운 목도리.
formality 1~3: 1 캐주얼, 2 단정(셔츠·니트·슬랙스), 3 포멀(블레이저·정장·구두).
pattern은 체크·스트라이프·프린트 등 무늬가 뚜렷하면 true.
name은 한국어로 짧게(예: "네이비 꽈배기 니트").`;

function closetGuideSheet() {
  openSheet(`<h3>옷장 사진으로 한꺼번에 등록</h3>
    <ol class="tips">
      <li>사진 앱에서 옷장 사진을 고르고 공유 → <b>파일에 저장</b> → iCloud Drive › 문서 › 옷장 › <b>사진</b> 폴더에 저장. 여러 장 한 번에 돼요.</li>
      <li>맥의 Claude에게 <b>"옷장 사진 처리해"</b>라고 말하기. 옷을 한 벌씩 찾아 잘라서 등록 파일을 만들어 줘요(장당 30초 안팎, 구독으로 처리).</li>
      <li>아래 버튼 → iCloud Drive › 문서 › 옷장 › <b>등록파일</b>에서 새 파일을 고르면 끝. 기존 옷은 그대로 두고 추가돼요.</li>
    </ol>
    <button class="btn primary wide" data-a="import">등록 파일 불러오기</button>
    <p class="muted" style="font-size:12px;margin-top:10px">설정에 Claude API 키를 넣으면 앱 안에서 바로 처리할 수도 있어요(사진당 요금 별도).</p>`,
  body => body.addEventListener('click', e => { if (e.target.closest('[data-a="import"]')) { closeSheet(); $('#importInput').click(); } }));
}
async function addClosetPhotos(files) {
  files = [...files].filter(f => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
  if (!files.length) return;
  if (!S.apiKey) { closetGuideSheet(); return; }
  go('add');
  st.closetBusy = (st.closetBusy || 0) + files.length; render();
  let found = 0, failed = 0;
  await Promise.all(files.map(async f => {
    try { found += await closetOne(f); }
    catch (e) { console.error(e); failed++; toast('옷장 사진 분석 실패: ' + e.message, 4000); }
    finally { st.closetBusy--; if (st.tab === 'add') render(); }
  }));
  if (found) toast(`옷 ${found}벌을 찾았어요 · 한 벌씩 확인만 하세요`, 3500);
  else if (!failed) toast('옷을 찾지 못했어요. 더 밝게, 정면에서 다시 찍어 주세요', 3500);
}
async function closetOne(file) {
  const src = URL.createObjectURL(file);
  let full;
  try {
    const img = new Image(); img.src = src; await img.decode();
    const sc = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    full = document.createElement('canvas');
    full.width = Math.round(img.naturalWidth * sc); full.height = Math.round(img.naturalHeight * sc);
    full.getContext('2d').drawImage(img, 0, 0, full.width, full.height);
  } finally { URL.revokeObjectURL(src); }
  // Claude에는 긴 변 1568px로 보낸다(이보다 크면 서버에서 줄인다)
  const sc = Math.min(1, 1568 / Math.max(full.width, full.height));
  const send = document.createElement('canvas');
  send.width = Math.round(full.width * sc); send.height = Math.round(full.height * sc);
  send.getContext('2d').drawImage(full, 0, 0, send.width, send.height);
  const data = await blobToB64(await new Promise(r => send.toBlob(r, 'image/jpeg', 0.85)));
  const res = await aiSlot(() => callClaude({
    system: CLOSET_SYSTEM(), schema: CLOSET_SCHEMA(), maxTokens: 16000,
    content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: '이 사진에 있는 옷을 전부 한 벌씩 찾아줘.' }],
  }));
  let n = 0;
  for (const t of res.items || []) {
    if (!Array.isArray(t.box) || t.box.length !== 4) continue;
    let [x0, y0, x1, y1] = t.box.map(v => Math.max(0, Math.min(1000, v)));
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    if (x1 - x0 < 15 || y1 - y0 < 15) continue;
    const px = (x1 - x0) * 0.04, py = (y1 - y0) * 0.04;   // 박스가 살짝 빗나가도 옷이 잘리지 않게 여백
    const X = Math.max(0, (x0 - px) / 1000 * full.width), Y = Math.max(0, (y0 - py) / 1000 * full.height);
    const W = Math.min(full.width, (x1 + px) / 1000 * full.width) - X, H = Math.min(full.height, (y1 + py) / 1000 * full.height) - Y;
    const k = Math.min(1, 900 / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    c.getContext('2d').drawImage(full, X, Y, W, H, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    const cat = CATS[t.category] ? t.category : 'top';
    const sub = CATS[cat].subs.includes(t.sub) ? t.sub : CATS[cat].subs[0];
    const d = newDraft(COLOR[t.color] ? t.color : detectColor(c));
    Object.assign(d, { cat, sub, pattern: !!t.pattern, warmth: t.warmth, formality: t.formality, name: t.name || '' });
    st.queue.push({ id: uid(), blob, url: URL.createObjectURL(blob), d, ai: 'done', aiKind: 'closet', partial: !!t.partial });
    n++;
  }
  return n;
}

// ───────── 무료 자동 분류: 폰 안에서 MobileCLIP으로 옷 종류 판별 ─────────
// 글자 쪽 임베딩은 미리 계산해 clip-text.json에 넣어 두고, 폰에서는 이미지 모델(약 45MB)만 돌린다.
const LOCAL = { lib: null, model: null, proc: null, emb: null, loading: null, msg: '' };
const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
function localMsg(m) { LOCAL.msg = m; const el = $('.ai-state'); const q = st.queue[st.qi]; if (el && q && q.ai === 'loading' && q.aiKind === 'local') el.innerHTML = `<span class="spinner"></span> ${esc(m)}`; }
function localModel() {
  if (LOCAL.model) return Promise.resolve(LOCAL);
  if (!LOCAL.loading) LOCAL.loading = (async () => {
    localMsg('분류 모델 준비 중');
    const T = await import(TJS);
    T.env.allowLocalModels = false;
    const emb = await fetch('clip-text.json').then(r => r.json());
    const prog = {};
    const cb = p => {
      if (p.status !== 'progress' || !p.total) return;
      prog[p.file] = [p.loaded, p.total];
      const [l, t] = Object.values(prog).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
      if (t > 1e6) localMsg(`모델 내려받는 중 ${Math.min(99, Math.round(l / t * 100))}% (처음 한 번만)`);
    };
    const [proc, model] = await Promise.all([
      T.AutoProcessor.from_pretrained(emb.model, { progress_callback: cb }),
      T.CLIPVisionModelWithProjection.from_pretrained(emb.model, { dtype: 'fp32', progress_callback: cb }),
    ]);
    Object.assign(LOCAL, { lib: T, proc, model, emb, msg: '사진 분석 중' });
    return LOCAL;
  })().catch(e => { LOCAL.loading = null; throw e; });
  return LOCAL.loading;
}
async function localClassify(blob) {
  const L = await localModel();
  const img = await L.lib.RawImage.fromBlob(blob);
  const { image_embeds } = await L.model(await L.proc(img));
  const e = image_embeds.normalize().tolist()[0];
  const dot = v => v.reduce((s, x, i) => s + x * e[i], 0);
  const sc = Object.entries(L.emb.subs).filter(([k]) => SUB_CAT[k]).map(([k, v]) => [k, dot(v)]).sort((a, b) => b[1] - a[1]);
  return { sub: sc[0][0], alts: sc.slice(1, 4).map(x => x[0]), pattern: dot(L.emb.pattern.pattern) - dot(L.emb.pattern.plain) > 0.01 };
}
let localChain = Promise.resolve();
function localTagQueue(q) {
  q.ai = 'loading'; q.aiKind = 'local';
  localChain = localChain.then(async () => {
    if (!st.queue.includes(q)) return;
    try {
      const r = await localClassify(q.blob);
      if (!st.queue.includes(q)) return;
      q.alts = r.alts;
      if (!q.d.touched) Object.assign(q.d, { cat: SUB_CAT[r.sub], sub: r.sub, warmth: SUB_DEF[r.sub][0], formality: SUB_DEF[r.sub][1], pattern: r.pattern });
      q.ai = 'done';
    } catch (e) {
      console.error(e); q.ai = 'error';
      if (st.queue[st.qi] === q) toast('자동 분류 실패(인터넷 연결 확인): 직접 골라 주세요', 3500);
    }
    if (st.queue[st.qi] === q && st.tab === 'add') render();
  });
}

// ───────── Claude API(선택) ─────────
async function callClaude({ system, content, messages, schema, maxTokens = 4000 }) {
  if (!S.apiKey) throw new Error('API 키가 없습니다');
  const body = {
    model: S.model, max_tokens: maxTokens, system,
    messages: messages || [{ role: 'user', content }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
  };
  const headers = {
    'content-type': 'application/json', 'x-api-key': S.apiKey,
    'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (/opus|sonnet/.test(S.model)) { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `API 오류 ${r.status}`);
  if (data.stop_reason === 'refusal') throw new Error('AI가 이 요청을 처리하지 않았어요');
  if (data.stop_reason === 'max_tokens') throw new Error('응답이 잘렸어요');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return JSON.parse(text);
}
const ALL_SUBS = Object.values(CATS).flatMap(c => c.subs);
const TAG_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['category', 'sub', 'color', 'pattern', 'warmth', 'formality', 'name'],
  properties: {
    category: { type: 'string', enum: Object.keys(CATS) },
    sub: { type: 'string', enum: ALL_SUBS },
    color: { type: 'string', enum: COLORS.map(c => c.k) },
    pattern: { type: 'boolean' },
    warmth: { type: 'integer', enum: [1, 2, 3, 4, 5] },
    formality: { type: 'integer', enum: [1, 2, 3] },
    name: { type: 'string' },
  },
};
const TAG_SYSTEM = `너는 옷 사진을 보고 옷장 앱에 넣을 정보를 정리한다. 사진 속 주인공 옷 한 벌만 본다(배경·바닥·옷걸이는 무시).
category와 sub는 반드시 짝이 맞아야 한다: ${Object.entries(CATS).map(([k, c]) => `${k}=[${c.subs.join(', ')}]`).join(' / ')}.
color는 가장 넓은 면적의 색: ${COLORS.map(c => `${c.k}(${c.n})`).join(', ')}. 청바지는 진하면 denim, 밝으면 lightdenim.
warmth 1~5: 1 반팔·린넨, 2 얇은 긴팔·셔츠·가디건, 3 맨투맨·니트·청바지·자켓, 4 코트·가죽·두꺼운 니트, 5 패딩·두꺼운 목도리.
formality 1~3: 1 캐주얼(후드·트레이닝·반팔), 2 단정(셔츠·니트·슬랙스), 3 포멀(블레이저·정장·구두).
pattern은 체크·스트라이프·프린트 등 무늬가 뚜렷하면 true.
name은 한국어로 짧게, 브랜드 로고가 보이면 넣는다(예: "네이비 꽈배기 니트").`;

const blobToB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
let aiActive = 0; const aiWait = [];
async function aiSlot(fn) {
  if (aiActive >= 2) await new Promise(r => aiWait.push(r));
  aiActive++;
  try { return await fn(); } finally { aiActive--; aiWait.shift()?.(); }
}
async function aiTagQueue(q, force) {
  q.ai = 'loading'; if (st.queue[st.qi] === q && st.tab === 'add') render();
  try {
    const data = await blobToB64(q.blob);
    const t = await aiSlot(() => callClaude({
      system: TAG_SYSTEM, schema: TAG_SCHEMA, maxTokens: 3000,
      content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: '이 옷 정보를 채워줘.' }],
    }));
    if (!st.queue.includes(q)) return;
    if (q.d.touched && !force) {   // 사용자가 이미 고치는 중이면 폼을 덮어쓰지 않는다
      q.ai = 'done';
      const el = $('.ai-state'); if (el && st.queue[st.qi] === q) el.textContent = 'AI 결과는 건너뜀(직접 수정 중)';
      return;
    }
    {
      const cat = CATS[t.category] ? t.category : 'top';
      const sub = CATS[cat].subs.includes(t.sub) ? t.sub : CATS[cat].subs[0];
      Object.assign(q.d, { cat, sub, color: COLOR[t.color] ? t.color : q.d.color, pattern: !!t.pattern, warmth: t.warmth, formality: t.formality, name: t.name || '' });
    }
    q.ai = 'done';
  } catch (e) {
    console.error(e); q.ai = 'error';
    if (st.queue[st.qi] === q) toast('AI 태깅 실패: ' + e.message, 3500);
  }
  if (st.queue[st.qi] === q && st.tab === 'add') render();
}
const closetForAI = () => st.items.filter(i => !i.laundry).map(i => ({
  id: i.id, 종류: CATS[i.cat].l, 세부: i.sub, 색: col(i.color).n, 무늬: i.pattern, 두께: i.warmth, 격식: i.formality,
  이름: i.name || undefined, 마지막착용: i.lastWorn ? `${daysSince(i.lastWorn)}일 전` : '없음', 즐겨찾기: i.fav || undefined,
}));
const recentForAI = () => st.wears.slice(-7).map(w => Object.values(w.slots).filter(Boolean).map(id => byId(id)).filter(Boolean).map(itemName).join(' + '));
const STYLE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['outfits'],
  properties: {
    outfits: {
      type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['item_ids', 'title', 'reason'],
        properties: { item_ids: { type: 'array', items: { type: 'string' } }, title: { type: 'string' }, reason: { type: 'string' } },
      },
    },
  },
};
async function askStylist() {
  const ctx = makeCtx();
  st.aiBusy = true; render();
  try {
    const closet = closetForAI(), recent = recentForAI();
    const res = await callClaude({
      system: '너는 실용적인 개인 스타일리스트다. 사용자의 실제 옷장에 있는 옷(id)만 써서 코디 3개를 고른다. 날씨에 맞는 두께, 상황에 맞는 격식, 색 조화를 지키고, 최근 입은 조합은 피한다. 각 코디는 상의+하의(또는 원피스·셋업), 필요하면 아우터·신발·소품. title은 6자 안팎, reason은 한국어 한두 문장으로 왜 좋은지.',
      schema: STYLE_SCHEMA, maxTokens: 6000,
      content: [{ type: 'text', text: JSON.stringify({
        날씨: ctx.w ? { 체감: Math.round(ctx.feels), 최저: Math.round(ctx.w.min), 최고: Math.round(ctx.w.max), 강수확률: ctx.w.rain, 일교차: Math.round(ctx.swing) } : { 체감: Math.round(ctx.feels) },
        상황: OCC[S.occasion].l, 날짜: st.day ? '내일' : '오늘', 고정할옷: st.pin || undefined,
        최근7일착용: recent, 옷장: closet,
      }) }],
    });
    st.ai = (res.outfits || []).map(o => {
      const sl = {};
      for (const id of o.item_ids) { const it = byId(id); if (it && !sl[it.cat]) sl[it.cat] = id; }
      return { sl, title: o.title, reason: o.reason };
    }).filter(o => o.sl.dress || (o.sl.top && o.sl.bottom));
    if (!st.ai.length) toast('AI가 쓸 만한 조합을 못 만들었어요');
  } catch (e) { console.error(e); toast('AI 오류: ' + e.message, 4000); }
  st.aiBusy = false; render();
}

// ───────── 화면: 채팅 스타일리스트 ─────────
// 키 없으면 문장에서 상황·스타일·색·옷 종류를 뽑아 규칙 엔진으로, 키 있으면 Claude가 대화로 고른다.
function loadChat() {
  const c = ls.get('closet.chat', null);
  return c && c.date === dateKey() ? c : { date: dateKey(), msgs: [], outs: [], req: null };
}
const saveChat = () => ls.set('closet.chat', st.chat);

const SUB_CAT = Object.fromEntries(Object.entries(CATS).flatMap(([k, c]) => c.subs.map(s => [s, k])));
const SUB_WORDS = (() => {
  const w = [];
  for (const s of Object.keys(SUB_CAT)) { w.push([s, s], [s.replace(/\s/g, ''), s]); if (s.includes('·')) s.split('·').forEach(x => w.push([x, s])); }
  Object.entries({
    티셔츠: '반팔 티', 반팔: '반팔 티', 긴팔: '긴팔 티', 데님: '청바지', 스커트: '치마', 롱패딩: '패딩', 숏패딩: '패딩', 스니커즈: '운동화',
    트레이닝복: '트레이닝', 츄리닝: '트레이닝', 머플러: '목도리', 캡: '모자', 비니: '모자', 재킷: '자켓', 블레이져: '블레이저', 후드티: '후드', 정장: '셋업', 반바지: '반바지',
  }).forEach(([a, s]) => w.push([a, s]));
  return w.sort((a, b) => b[0].length - a[0].length);
})();
const COLOR_WORDS = [
  ...COLORS.filter(c => c.k !== 'denim').map(c => [c.n, c.k]),
  ['검정', 'black'], ['검은', 'black'], ['까만', 'black'], ['흰', 'white'], ['하얀', 'white'], ['회색', 'gray'], ['남색', 'navy'],
  ['빨간', 'red'], ['분홍', 'pink'], ['초록', 'green'], ['노란', 'yellow'], ['파란', 'blue'], ['보라', 'purple'], ['갈색', 'brown'],
];
const OCC_RULES = [
  [/결혼식|장례|면접|상견례|격식|시상식|행사|돌잔치|정장/, 'formal'],
  [/교회|예배|성당|미사/, 'church'],
  [/운동|헬스|러닝|런닝|등산|요가|필라테스|자전거|축구|농구|테니스|골프|배드민턴/, 'sport'],
  [/데이트|소개팅|썸|여자\s?친구|남자\s?친구|여친|남친|기념일|공연|전시|레스토랑|파티/, 'date'],
  [/회사|출근|사무실|학교|수업|미팅|회의|알바|근무|일하러|업무|강의|도서관|투썸|매장/, 'work'],
  [/동네|마트|집\s?앞|편의점|카페|친구|놀러|쇼핑|여행|나들이|영화|약속|밥|산책|외출/, 'daily'],
];
function findWord(t, list) { for (const [w, v] of list) { const i = t.indexOf(w); if (i >= 0) return { w, v, i }; } return null; }

function parseAsk(text) {
  let t = text.replace(/\s+/g, ' ');
  const p = { colors: [], avoidSubs: [], avoidColors: [] };
  // "청바지 말고", "검정은 싫어" 같은 제외 표현을 먼저 뽑고 지운다
  t = t.replace(/(\S+?)\s*(?:은|는|이|가|을|를)?\s*(?:말고|빼고|싫|별로|안\s?입)/g, (m, w) => {
    const s = findWord(w, SUB_WORDS), c = findWord(w, COLOR_WORDS);
    if (s) p.avoidSubs.push(s.v); else if (c) p.avoidColors.push(c.v);
    return ' ';
  });
  for (const [re, k] of OCC_RULES) if (re.test(t)) { p.occ = k; break; }
  if (/내일/.test(t)) p.day = 1; else if (/오늘/.test(t)) p.day = 0;
  if (/깔끔|단정|포멀|댄디|차려|갖춰|세미|클래식|오피스|격식\s?있/.test(t)) p.fDelta = 0.6;
  else if (/편하게|편한|캐주얼|꾸안꾸|대충|루즈|편히|막\s?입/.test(t)) p.fDelta = -0.5;
  if (/따뜻하게|춥|추워|추운|두껍게|든든/.test(t)) p.adj = -3;
  else if (/시원하게|덥|더워|더운|얇게|가볍게/.test(t)) p.adj = 3;
  if (/어둡|시크|모노톤|차분|무채색/.test(t)) p.tone = 'dark';
  else if (/밝|화사|산뜻|상큼|포인트|컬러풀|화려/.test(t)) p.tone = 'bright';
  if (/스포티|운동복|애슬레저/.test(t)) p.sporty = true;
  const sub = findWord(t.replace(/청바지/g, ' 청바지 '), SUB_WORDS);
  if (sub) p.want = { sub: sub.v, cat: SUB_CAT[sub.v] };
  for (const [w, k] of COLOR_WORDS) if (t.includes(w) && !(w === '데님' && sub) && !p.colors.includes(k)) p.colors.push(k);
  p.again = /다른|다시|바꿔|별로|또/.test(text);
  p.said = !!(p.occ || p.fDelta || p.adj || p.tone || p.sporty || p.want || p.colors.length || p.avoidSubs.length || p.avoidColors.length || p.again || p.day !== undefined);
  return p;
}
function mergeReq(prev, p) {
  const fresh = !prev || (p.occ && p.occ !== prev.occ);
  const r = fresh ? { day: prev?.day ?? 0, occ: 'daily', fDelta: 0, adj: 0, colors: [], avoidSubs: [], avoidColors: [], seed: 0, occSaid: false }
    : { ...prev, colors: [...prev.colors], avoidSubs: [...prev.avoidSubs], avoidColors: [...prev.avoidColors], seed: prev.seed + 1 };
  if (p.occ) { r.occ = p.occ; r.occSaid = true; }
  if (p.day !== undefined) r.day = p.day;
  if (p.fDelta) r.fDelta = Math.sign(p.fDelta) === Math.sign(r.fDelta) ? Math.max(-1, Math.min(1.2, r.fDelta + p.fDelta)) : p.fDelta;
  if (p.adj) r.adj = Math.max(-6, Math.min(6, r.adj + p.adj));
  if (p.tone) r.tone = p.tone;
  if (p.sporty) r.sporty = true;
  if (p.want) r.want = p.want;
  if (p.colors.length) r.colors = p.colors;
  r.avoidSubs.push(...p.avoidSubs); r.avoidColors.push(...p.avoidColors);
  if (r.want && r.avoidSubs.includes(r.want.sub)) r.want = null;
  return r;
}
const reqOpts = r => ({
  day: r.day, occ: r.occ, adj: r.adj, fDelta: r.fDelta, seed: r.seed, pin: null, want: r.want || null,
  pref: { colors: r.colors, tone: r.tone, sporty: r.sporty, avoidSubs: r.avoidSubs, avoidColors: r.avoidColors },
});
function styleLabel(r) {
  return [r.fDelta > 0 ? '깔끔하게' : r.fDelta < 0 ? '편하게' : '', r.tone === 'dark' ? '차분한 톤' : r.tone === 'bright' ? '밝은 톤' : '',
    r.sporty ? '스포티하게' : '', r.colors.length ? r.colors.map(c => col(c).n).join('·') + ' 위주' : '', r.want ? `${r.want.sub} 넣어서` : '']
    .filter(Boolean).join(', ');
}

function ruleChat(text) {
  const c = st.chat;
  const hasCore = st.items.some(i => i.cat === 'dress') || (st.items.some(i => i.cat === 'top') && st.items.some(i => i.cat === 'bottom'));
  if (!hasCore) return { r: 'a', t: '코디를 고르려면 상의와 하의(또는 원피스)가 최소 한 벌씩 필요해요. 아래 ＋ 버튼으로 옷부터 등록해 주세요.' };
  const p = parseAsk(text);
  const req = mergeReq(c.req, p); c.req = req;
  const opts = reqOpts(req), ctx = makeCtx(opts);
  ctx.shown = new Set(c.outs.map(x => comboKey(x.sl)));   // 이 대화에서 이미 보여준 조합은 뒤로
  const outs = generate(ctx);
  if (!outs.length) return { r: 'a', t: '조건에 맞는 조합을 못 찾았어요. 조건을 조금 풀어서 다시 말씀해 주세요.' };
  const o = outs[0];
  const style = styleLabel(req);
  const idx = c.outs.push({ sl: o.sl, notes: o.notes, src: 'rule', opts, occ: req.occ, title: `${OCC[req.occ].l}${style ? ' · ' + style : ''}` }) - 1;
  const dl = req.day ? '내일' : '오늘';
  let t = `${dl} 체감 ${Math.round(ctx.feels)}°, ${BAND[ctx.W]}${ctx.rain ? '. 비 소식도 있어요' : ''}. `;
  t += p.again && !p.occ ? '다른 조합으로 골라 봤어요.' : `${OCC[req.occ].l}${style ? `, ${style}` : ''} 기준으로 이렇게 입어 보세요.`;
  if (req.want && !st.items.some(i => i.sub === req.want.sub && !i.laundry)) t += ` (옷장에 ${req.want.sub} 종류가 없어서 비슷하게 골랐어요)`;
  if (!req.occSaid && !p.said) t += '\n어디 가시는지, 어떤 느낌을 원하시는지 말씀해 주시면 더 맞춰 드릴게요.';
  return { r: 'a', t, os: [idx] };
}

const CHAT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['reply', 'occasion', 'day', 'outfits'],
  properties: {
    reply: { type: 'string' },
    occasion: { type: 'string', enum: Object.keys(OCC) },
    day: { type: 'integer', enum: [0, 1] },
    outfits: STYLE_SCHEMA.properties.outfits,
  },
};
const CHAT_SYSTEM = `너는 사용자의 옷장 앱 속 개인 스타일리스트다. 사용자가 어디 가는지, 어떤 스타일로 입고 싶은지 말하면 아래 옷장에 실제로 있는 옷(id)만으로 코디를 고른다.
- 보통 코디 1개, 사용자가 여러 개를 원하면 최대 3개. 각 코디는 상의+하의(또는 원피스·셋업), 날씨에 따라 아우터, 그리고 신발. 소품은 꼭 필요할 때만.
- 날씨(체감온도·비)에 맞는 두께, 상황에 맞는 격식, 색 조화(포인트 색은 하나), 최근 7일에 입은 조합은 피한다.
- 이전에 추천한 코디가 대화에 있으면 "다른 거"에는 겹치지 않게 고른다. "더 따뜻하게" 같은 수정 요청은 이전 코디를 고쳐서 준다.
- 정보가 부족해도 웬만하면 바로 하나 골라 주고, reply 끝에 짧게 되묻는다.
- reply는 한국어 존댓말 2~3문장, 친근하고 간결하게, 이모지 없이. 왜 이 조합인지 한 문장 포함.
- 옷과 상관없는 말에는 짧게 답하고 outfits는 빈 배열.
- title은 6자 안팎, reason은 한 문장. occasion은 상황에 가장 가까운 키(daily 일상, work 출근·학교, date 데이트, church 교회, formal 격식, sport 운동). day는 오늘 0, 내일 1.`;
async function aiChat() {
  const c = st.chat;
  const wx = d => { const x = makeCtx({ day: d, adj: 0, pin: null }); return x.w ? { 체감: Math.round(x.feels), 최저: Math.round(x.w.min), 최고: Math.round(x.w.max), 강수확률: x.w.rain, 일교차: Math.round(x.swing) } : { 체감: Math.round(x.feels) }; };
  const messages = [];
  for (const m of c.msgs.slice(-16)) {
    let t = m.t;
    if (m.r === 'a') for (const oi of m.os || []) {
      const o = c.outs[oi]; if (!o) continue;
      t += `\n[추천했던 코디: ${SLOT_ORDER.map(k => o.sl[k] && byId(o.sl[k])).filter(Boolean).map(i => `${itemName(i)}(${i.id})`).join(' + ')}]`;
    }
    const role = m.r === 'u' ? 'user' : 'assistant';
    if (messages.length && messages.at(-1).role === role) messages.at(-1).content += '\n' + t; else messages.push({ role, content: t });
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  const res = await callClaude({
    system: CHAT_SYSTEM + '\n\n' + JSON.stringify({ 날씨: { 오늘: wx(0), 내일: wx(1) }, 최근7일착용: recentForAI(), 옷장: closetForAI() }),
    messages, schema: CHAT_SCHEMA, maxTokens: 6000,
  });
  const occ = OCC[res.occasion] ? res.occasion : 'daily', day = res.day === 1 ? 1 : 0;
  const os = [];
  for (const o of res.outfits || []) {
    const sl = {};
    for (const id of o.item_ids) { const it = byId(id); if (it && !sl[it.cat]) sl[it.cat] = id; }
    if (!(sl.dress || (sl.top && sl.bottom))) continue;
    os.push(c.outs.push({ sl, title: o.title, reason: o.reason, src: 'ai', occ, opts: { day, occ, adj: 0, pin: null } }) - 1);
  }
  c.req = null;
  return { r: 'a', t: res.reply, os, ai: true };
}

async function sendChat(text) {
  text = String(text || '').trim();
  if (!text || st.chatBusy) return;
  const c = st.chat;
  c.msgs.push({ r: 'u', t: text }); st.chatBusy = true; saveChat(); render();
  let msg = null;
  if (S.apiKey) {
    try { msg = await aiChat(); } catch (e) { console.error(e); toast('AI 연결 실패 — 기본 추천으로 답할게요', 3000); }
  }
  if (!msg) msg = ruleChat(text);
  c.msgs.push(msg); st.chatBusy = false; saveChat();
  if (st.tab === 'chat') render();
  if (msg.os?.length) outfitPopup(msg.os[0]);
}

function chatHTML() {
  const c = st.chat;
  const greet = `<div class="msg a"><div class="bubble">어디 가세요? 어떤 느낌으로 입고 싶은지 편하게 말씀해 주세요.<span class="eg">예) 저녁에 데이트, 깔끔하게 · 내일 출근인데 따뜻하게 · 청바지 입고 싶어 · 검정 말고 밝게</span></div></div>`;
  return `${c.msgs.length ? `<div class="chat-top"><span class="muted">${S.apiKey ? 'AI 스타일리스트' : '기본 모드 · AI 키를 넣으면 더 똑똑해져요'}</span><button class="link" data-a="chatnew">새 대화</button></div>` : ''}
  <div class="chat">${greet}${c.msgs.map(chatMsg).join('')}${st.chatBusy ? '<div class="msg a"><div class="bubble typing"><i></i><i></i><i></i></div></div>' : ''}</div>`;
}
function chatMsg(m) {
  if (m.r === 'u') return `<div class="msg u"><div class="bubble">${esc(m.t)}</div></div>`;
  const looks = (m.os || []).map(oi => {
    const o = st.chat.outs[oi]; if (!o) return '';
    const items = SLOT_ORDER.map(k => o.sl[k] && byId(o.sl[k])).filter(Boolean);
    return items.length ? `<button class="mini-look" data-a="look" data-v="${oi}">${items.map(thumb).join('')}<span>크게 보기 ›</span></button>` : '';
  }).join('');
  return `<div class="msg a"><div class="bubble">${esc(m.t)}${looks}</div></div>`;
}
function renderChatChips() {
  const first = !st.chat.msgs.length;
  const qs = first ? ['회사 가요', '데이트, 깔끔하게', '교회 가요', '동네 편하게', '운동하러 가요', '내일 뭐 입지?']
    : ['다른 거', '더 따뜻하게', '더 가볍게', '더 깔끔하게', '더 편하게', '밝은 색으로', '어둡게'];
  $('#chatChips').innerHTML = qs.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('');
}

function outfitPopup(i) {
  const o = st.chat.outs[i]; if (!o) return;
  const slots = SLOT_ORDER.filter(k => o.sl[k] && byId(o.sl[k]));
  if (!slots.length) { toast('삭제된 옷이라 열 수 없어요'); return; }
  const ctx = makeCtx(o.opts);
  const notes = (o.src === 'ai' ? [o.reason] : o.notes || []).filter(Boolean).slice(0, 3);
  openSheet(`
    <div class="look-top">
      <div><div class="muted" style="font-size:13px">${o.opts?.day ? '내일' : '오늘'} · 체감 ${Math.round(ctx.feels)}° · ${esc(OCC[o.occ]?.l || '')}</div>
      <h3>${esc(o.title || '추천 코디')}</h3></div>
      ${o.src === 'ai' ? '<span class="badge ai">AI</span>' : ''}
    </div>
    <div class="look">${slots.map(k => { const it = byId(o.sl[k]); return `<button class="look-item" data-swap="${k}">${thumb(it)}<span><em>${CATS[k].l}</em>${esc(itemName(it))}</span></button>`; }).join('')}</div>
    ${notes.length ? `<ul class="o-notes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="o-act"><button class="btn primary" data-pa="wear">이걸로 입기</button><button class="btn" data-pa="more">다른 거</button></div>
    <div class="muted" style="font-size:12px;margin-top:10px;text-align:center">옷을 누르면 다른 옷으로 바꿀 수 있어요</div>`, body => {
    body.addEventListener('click', async e => {
      const s = e.target.closest('[data-swap]'); if (s) { swapSheet('chat', i, s.dataset.swap); return; }
      const b = e.target.closest('[data-pa]'); if (!b) return;
      if (b.dataset.pa === 'wear') { if (await wear('chat', i)) closeSheet(); }
      if (b.dataset.pa === 'more') { closeSheet(); sendChat('다른 거 보여줘'); }
    });
  });
}

// ───────── 화면: 기록 ─────────
function logHTML() {
  const wears = [...st.wears].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
  const month = dateKey().slice(0, 7);
  const idle = st.items.filter(i => (i.lastWorn ? daysSince(i.lastWorn) : (Date.now() - i.createdAt) / 864e5) >= 30);
  const most = [...st.items].filter(i => i.wearCount).sort((a, b) => b.wearCount - a.wearCount).slice(0, 5);
  const fbN = wears.filter(w => w.fb).length;
  return `
  <section class="card stat">
    <div><b>${st.items.length}</b><span>등록한 옷</span></div>
    <div><b>${wears.filter(w => w.date.startsWith(month)).length}</b><span>이번 달 기록</span></div>
    <div><b>${S.personal > 0 ? '+' : ''}${S.personal}°</b><span>내 체감 보정</span></div>
  </section>
  <div class="muted" style="font-size:13px;padding:0 4px">${Object.entries(CATS).map(([k, c]) => `${c.l} ${st.items.filter(i => i.cat === k).length}`).join(' · ')}${fbN ? ` · 피드백 ${fbN}회 반영` : ''}</div>

  <div class="section-title">최근 입은 옷</div>
  <section class="card">${wears.length ? wears.slice(0, 40).map(w => {
    const [, m, d] = w.date.split('-');
    const items = SLOT_ORDER.map(k => w.slots[k] && byId(w.slots[k])).filter(Boolean);
    return `<div class="log-row"><div class="log-date"><b>${+m}/${+d}</b>${esc(OCC[w.occ]?.l || '')} ${w.feels ?? ''}°</div>
      <div class="log-thumbs">${items.map(thumb).join('') || '<span class="muted">삭제된 옷</span>'}</div>
      <button class="link" data-a="delwear" data-v="${w.id}">삭제</button></div>`;
  }).join('') : '<div class="muted">추천에서 "이걸로 입기"를 누르면 여기에 쌓여요. 같은 옷이 연달아 추천되지 않게 해 줍니다.</div>'}</section>

  ${most.length ? `<div class="section-title">자주 입는 옷</div><section class="card"><div class="mini-grid">${most.map(i => `<button data-a="item" data-v="${i.id}">${thumb(i)}<small class="muted">${i.wearCount}회</small></button>`).join('')}</div></section>` : ''}
  ${idle.length ? `<div class="section-title">30일 넘게 안 입은 옷 ${idle.length}벌</div><section class="card"><div class="muted" style="font-size:14px">추천에 조금씩 섞어 드려요. 계속 손이 안 가면 정리 후보입니다.</div><div class="mini-grid">${idle.slice(0, 20).map(i => `<button data-a="item" data-v="${i.id}">${thumb(i)}</button>`).join('')}</div></section>` : ''}
  `;
}

// ───────── 화면: 설정 ─────────
function settingsHTML() {
  return `
  <div class="section-title">날씨 위치</div>
  <section class="card">
    <div class="row" style="justify-content:space-between"><b>📍 ${esc(S.loc.name)}</b><button class="btn" data-a="loc" style="flex:0">변경</button></div>
  </section>

  <div class="section-title">내 체질</div>
  <section class="card">
    <div class="muted" style="font-size:14px;margin-bottom:10px">추위를 타면 왼쪽, 더위를 타면 오른쪽. "입어 보니 어땠어요?" 피드백으로도 자동 조정돼요.</div>
    <div class="row"><button class="btn" data-a="pers" data-v="-1">추위 탐 −</button><b style="min-width:52px;text-align:center">${S.personal > 0 ? '+' : ''}${S.personal}°</b><button class="btn" data-a="pers" data-v="1">더위 탐 +</button></div>
  </section>

  <div class="section-title">옷 보기</div>
  <section class="card">
    <label class="tog"><input type="checkbox" data-a="showphoto" ${S.showPhoto ? 'checked' : ''}> 옷 그림 대신 실제 사진으로 보기</label>
    <div class="muted" style="font-size:13px;margin-top:8px">기본은 종류·색·무늬로 그린 옷 그림이에요. 실제 사진은 옷을 누르면 언제든 볼 수 있어요.</div>
  </section>

  <div class="section-title">사진 자동 분류 (무료)</div>
  <section class="card">
    <label class="tog"><input type="checkbox" data-a="localtag" ${S.localTag ? 'checked' : ''}> 사진 등록할 때 옷 종류 자동 분류</label>
    <div class="muted" style="font-size:13px;margin-top:8px">폰 안에서 처리돼 사진이 밖으로 나가지 않고 요금도 없어요. 처음 한 번 모델(약 45MB)을 내려받아요. 상의·하의·신발 같은 큰 분류는 잘 맞히고, 니트/맨투맨 같은 세부 종류는 가끔 틀려서 '혹시' 버튼으로 바로 고칠 수 있어요. 아래 Claude API 키가 있으면 그쪽이 더 정확해서 키를 우선 씁니다.</div>
  </section>

  <div class="section-title">AI (선택)</div>
  <section class="card">
    <div class="muted" style="font-size:14px">Claude API 키를 넣으면 ① 사진만 찍으면 종류·색·두께 자동 입력 ② AI 스타일리스트 코디가 켜집니다. 키는 이 폰에만 저장되고 Anthropic 서버로만 전송돼요. 사용량만큼 API 요금이 나와요(Claude Max 구독과 별도).</div>
    <div class="field"><label>API 키</label><input class="inp" id="apiKey" type="password" autocomplete="off" placeholder="sk-ant-…" value="${esc(S.apiKey)}"></div>
    <div class="field"><label>모델</label>
      <select class="inp" id="model">
        ${[['claude-opus-5-5', 'Opus 5.5 — 가장 정확 (기본)'], ['claude-sonnet-5-5', 'Sonnet 5.5 — 빠르고 저렴'], ['claude-haiku-5-5', 'Haiku 5.5 — 가장 저렴']].map(([v, l]) => `<option value="${v}" ${S.model === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></div>
    <label class="tog"><input type="checkbox" id="autoTag" ${S.autoTag ? 'checked' : ''}> 사진 등록할 때 자동으로 AI 태깅</label>
    <button class="btn primary wide" data-a="saveai" style="margin-top:14px">저장</button>
  </section>

  <div class="section-title">백업</div>
  <section class="card">
    <div class="muted" style="font-size:14px;margin-bottom:10px">옷 정보는 이 폰 안에만 있어요. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 "파일" 앱에 저장해 두세요.</div>
    <div class="row"><button class="btn" data-a="export">백업 내보내기</button><button class="btn" data-a="import">백업 불러오기</button></div>
    <div class="muted" style="font-size:12px;margin-top:10px" id="persist"></div>
  </section>

  <div class="section-title">초기화</div>
  <section class="card"><button class="btn ghost danger wide" data-a="wipe">모든 옷과 기록 지우기</button></section>
  <p class="muted" style="text-align:center;font-size:12px">옷장 v8 · 날씨: Open-Meteo</p>`;
}
function locSheet() {
  openSheet(`<h3>날씨 위치</h3>
    <button class="btn wide" data-x="gps">현재 위치 사용</button>
    <div class="field"><input class="inp" id="locq" placeholder="도시 검색 (예: 서울, 멜버른)" enterkeyhint="search"></div>
    <div id="locres"></div>`, body => {
    const search = async () => {
      const q = $('#locq', body).value.trim(); if (!q) return;
      $('#locres', body).innerHTML = '<span class="spinner"></span>';
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=ko`);
        const d = await r.json();
        $('#locres', body).innerHTML = (d.results || []).map(p => `<button class="btn wide" style="margin:4px 0;justify-content:flex-start" data-x="set" data-lat="${p.latitude}" data-lon="${p.longitude}" data-name="${esc(p.name)}">${esc(p.name)} <small class="muted">${esc([p.admin1, p.country].filter(Boolean).join(', '))}</small></button>`).join('') || '<div class="muted">결과 없음</div>';
      } catch { $('#locres', body).innerHTML = '<div class="muted">검색 실패</div>'; }
    };
    $('#locq', body).addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
    $('#locq', body).addEventListener('change', search);
    body.addEventListener('click', async e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'gps') {
        b.innerHTML = '<span class="spinner"></span> 위치 확인 중';
        navigator.geolocation.getCurrentPosition(p => {
          setLoc({ lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), name: '현재 위치' });
        }, () => { b.textContent = '위치 권한이 없어요. 도시로 검색하세요'; }, { timeout: 10000, maximumAge: 600000 });
      }
      if (b.dataset.x === 'set') setLoc({ lat: +b.dataset.lat, lon: +b.dataset.lon, name: b.dataset.name });
    });
  });
}
async function setLoc(loc) { S.loc = loc; saveS(); closeSheet(); st.wx = null; render(); await loadWeather(true); render(); }

async function exportBackup() {
  toast('백업 만드는 중…');
  const items = [];
  for (const it of st.items) items.push({ ...it, photo: !it.photo ? null : typeof it.photo === 'string' ? it.photo : await blobToDataURL(it.photo) });
  const { apiKey, ...settings } = S;
  const json = JSON.stringify({ app: 'closet', v: 1, at: new Date().toISOString(), settings, items, wears: st.wears, dislikes: [...st.dislikes] });
  const name = `옷장백업-${dateKey()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
async function importBackup(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'closet' || !Array.isArray(d.items)) throw new Error('옷장 백업 파일이 아니에요');
    d.wears = d.wears || [];
    if (!confirm(`옷 ${d.items.length}벌, 기록 ${d.wears.length}개를 불러올까요? 같은 옷은 덮어씁니다.`)) return;
    toast('불러오는 중…', 60000);
    // 아이폰 홈 화면 앱은 IndexedDB에 Blob 저장이 실패하는 경우가 있어, 사진은 문자열(data URL) 그대로 한 벌씩 저장한다.
    let ok = 0; const fails = [];
    for (const it of d.items) {
      try { await DB.put('items', { ...it, photo: it.photo || null }); ok++; }
      catch (e) { fails.push(e.name + ': ' + e.message); }
    }
    if (d.wears.length) await DB.putMany('wears', d.wears);
    if (!ok) throw new Error(fails[0] || '저장 실패');
    (d.dislikes || []).forEach(k => st.dislikes.add(k)); ls.set('closet.dislikes', [...st.dislikes]);
    if (d.settings) { const key = S.apiKey; Object.assign(S, d.settings, { apiKey: key }); saveS(); }
    await loadAll(); go('closet'); toast('불러오기 완료');
    alert(`옷 ${ok}벌을 불러왔어요. 지금 옷장에 ${st.items.length}벌이 있어요.` + (fails.length ? `\n${fails.length}벌 실패: ${fails[0]}` : ''));
  } catch (e) { alert('불러오기 실패\n' + (e.name || '') + ': ' + e.message); }
}

// ───────── 시트 ─────────
function openSheet(html, bind) {
  const sh = $('#sheet'), old = $('.sheet-body', sh);
  const body = old.cloneNode(false); old.replaceWith(body); // 이전 리스너 제거
  body.innerHTML = html; sh.hidden = false; document.body.style.overflow = 'hidden';
  bind && bind(body);
}
function closeSheet() { $('#sheet').hidden = true; document.body.style.overflow = ''; }

// ───────── 라우팅·이벤트 ─────────
const TITLES = { today: '오늘 뭐 입지', chat: '스타일리스트', closet: '내 옷장', add: '옷 등록', log: '기록', settings: '설정' };
const VIEWS = { today: todayHTML, chat: chatHTML, closet: closetHTML, add: addHTML, log: logHTML, settings: settingsHTML };
function go(tab) { st.tab = tab; render(); window.scrollTo({ top: 0 }); }
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === st.tab));
  $('#title').textContent = TITLES[st.tab];
  $('#view').innerHTML = VIEWS[st.tab]();
  $('#view').classList.toggle('chat-view', st.tab === 'chat');
  $('#chatbar').hidden = st.tab !== 'chat';
  $('#gear').classList.toggle('active', st.tab === 'settings');
  if (st.tab === 'chat') { renderChatChips(); requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight)); }
  if (st.tab === 'add' && st.queue.length) {
    const q = st.queue[st.qi], f = $('#qform');
    bindForm(f, q.d, () => { f.innerHTML = formHTML(q.d, true); });
  }
  if (st.tab === 'settings' && navigator.storage?.persisted) navigator.storage.persisted().then(p => {
    const el = $('#persist'); if (el) el.textContent = p ? '이 기기 저장공간이 영구 보관으로 설정됨' : '홈 화면에 추가해서 쓰면 사진이 지워질 걱정이 줄어요';
  });
}

$('#gear').addEventListener('click', () => go('settings'));
$('#chatForm').addEventListener('submit', e => { e.preventDefault(); const i = $('#chatInput'); const t = i.value; i.value = ''; sendChat(t); });
$('#chatChips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) sendChat(b.dataset.q); });
if (window.visualViewport) {
  const vv = window.visualViewport;
  const onVV = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.body.classList.toggle('kb', kb > 80);
    document.body.style.setProperty('--kb', kb + 'px');
  };
  vv.addEventListener('resize', onVV); vv.addEventListener('scroll', onVV);
}
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  if (b.dataset.tab === 'add' && st.tab === 'add' && !st.queue.length) { $('#fileInput').click(); return; }
  go(b.dataset.tab);
});
$('#sheet').addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeSheet(); });
$('#fileInput').addEventListener('change', e => { const f = e.target.files; addFiles(f).finally(() => { e.target.value = ''; }); });
$('#closetInput').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; addClosetPhotos(f); });
$('#importInput').addEventListener('change', e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });

$('#view').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, v = b.dataset.v;
  switch (a) {
    case 'goadd': go('add'); break;
    case 'day': st.day = +v; st.adj = 0; st.ai = null; render(); break;
    case 'adj': st.adj = st.adj === +v ? 0 : +v; render(); break;
    case 'occ': S.occasion = v; saveS(); st.ai = null; render(); break;
    case 'loc': locSheet(); break;
    case 'unpin': st.pin = null; render(); break;
    case 'shuffle': st.seed++; render(); break;
    case 'swap': swapSheet(b.dataset.src, +b.dataset.o, b.dataset.s); break;
    case 'wear': wear(b.dataset.src, +b.dataset.o); break;
    case 'nope': {
      const o = outfitOf(b.dataset.src, +b.dataset.o);
      st.dislikes.add(comboKey(o.sl)); ls.set('closet.dislikes', [...st.dislikes]);
      if (b.dataset.src === 'ai') st.ai.splice(+b.dataset.o, 1);
      toast('이 조합은 앞으로 덜 추천할게요'); render(); break;
    }
    case 'fb': {
      const w = st.wears.find(x => x.date === dateKey()); if (!w) break;
      w.fb = v; await DB.put('wears', w);
      if (v === 'cold') S.personal = Math.max(-6, S.personal - 1);
      if (v === 'hot') S.personal = Math.min(6, S.personal + 1);
      saveS(); render(); break;
    }
    case 'ai': askStylist(); break;
    case 'look': outfitPopup(+v); break;
    case 'chatnew': st.chat = { date: dateKey(), msgs: [], outs: [], req: null }; saveChat(); render(); break;
    case 'gochat': go('chat'); break;
    case 'filter': st.filter = v; render(); break;
    case 'item': itemSheet(v); break;
    case 'pick': $('#fileInput').click(); break;
    case 'closetpick': if (!S.apiKey) { closetGuideSheet(); break; } $('#closetInput').click(); break;
    case 'quick': quickAddSheet(); break;
    case 'qsave': await saveQueueItem(); break;
    case 'qskip': dropQueue(); break;
    case 'qai': aiTagQueue(st.queue[st.qi], true); break;
    case 'qalt': {
      const q = st.queue[st.qi]; if (!q || !SUB_CAT[v]) break;
      Object.assign(q.d, { cat: SUB_CAT[v], sub: v, warmth: SUB_DEF[v][0], formality: SUB_DEF[v][1], touched: true });
      render(); break;
    }
    case 'showphoto': S.showPhoto = b.checked; saveS(); toast(S.showPhoto ? '실제 사진으로 보여요' : '옷 그림으로 보여요'); break;
    case 'localtag': S.localTag = b.checked; saveS(); toast(S.localTag ? '자동 분류를 켰어요' : '자동 분류를 껐어요'); break;
    case 'delwear': {
      if (!confirm('이 기록을 지울까요?')) break;
      await DB.del('wears', v); st.wears = st.wears.filter(w => w.id !== v);
      await recomputeWearStats(); render(); break;
    }
    case 'pers': S.personal = Math.max(-6, Math.min(6, S.personal + +v)); saveS(); render(); break;
    case 'saveai':
      S.apiKey = $('#apiKey').value.trim(); S.model = $('#model').value; S.autoTag = $('#autoTag').checked;
      saveS(); toast(S.apiKey ? 'AI 설정 저장' : 'API 키를 지웠어요'); render(); break;
    case 'export': exportBackup(); break;
    case 'import': $('#importInput').click(); break;
    case 'wipe':
      if (!confirm('정말 모든 옷과 기록을 지울까요? 백업이 없으면 되돌릴 수 없어요.')) break;
      await DB.clear('items'); await DB.clear('wears'); [...urls.keys()].forEach(dropURL);
      st.dislikes.clear(); ls.set('closet.dislikes', []);
      await loadAll(); toast('모두 지웠어요'); render(); break;
  }
});

async function loadAll() {
  st.items = await DB.all('items');
  st.wears = await DB.all('wears');
  st.ver++;
}

(async function init() {
  st.chat = loadChat();
  try { await loadAll(); } catch (e) { console.error(e); toast('저장소를 열 수 없어요(사생활 보호 모드?)', 5000); }
  render();
  await loadWeather();
  render();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && st.tab === 'today') { await loadWeather(); render(); }
  });
})();
