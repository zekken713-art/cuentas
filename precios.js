// Categoría "Precios" de Compras: proveedores, productos de cada tienda y la lista que pasa a "Registrar compra".
import { Ic, money, tip } from './iconos.js';
import { norm, plata, need, missing as lacking, holdDrag } from './compras.js';
import { openOffers, offerCard, perKg, kindOf } from './ofertas.js';
import { openLista, pack, unpack } from './listas.js';
import { alike } from './tickets.js';
import { openDictado, fmtSize } from './dictado.js';

const RAW = 'https://raw.githubusercontent.com/zekken713-art/cuentas/precios/';
// daily: su web no acepta consultas del puente (Cloudflare); se usa solo la lista del día.
// Tiendas conocidas, con sus datos oficiales. Sin "file" = no publica precios online: se cargan a mano.
const KNOWN = [
  { id: 'changomas', name: 'Changomas', logo: 'https://www.masonline.com.ar/pwa/icons/Logo_MasOnline-180x180.png', crop: [100, 50, 50, 'none'], wa: '5491127228644', site: 'https://www.masonline.com.ar/', file: 'changomas.json', like: /chan?go ?mas|masonline/, item: k => `https://www.masonline.com.ar/${k}?_q=${k}&map=ft` },
  { id: 'coope', name: 'Cooperativa Obrera', logo: 'https://www.lacoopeencasa.coop/assets/img/compartido/cooperativaobrera/logo_col_en_defensa.png', crop: [350, 10.4, 34, 'inset(0 79% 36% 0)'], wa: '542914062914', site: 'https://www.lacoopeencasa.coop/', file: 'coope.json', like: /cooperativa|coope\b/, item: (k, n) => `https://www.lacoopeencasa.coop/producto/${norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/${k.slice(1)}` },
  { id: 'makro', name: 'Makro', logo: 'https://makro-com-ar.b-cdn.net/wp-content/uploads/2024/02/Makro-Logo-Heade.png', crop: [128, 57.4, 68.5, 'inset(45% 0 16% 0)'], wa: 'https://www.whatsapp.com/channel/0029VaMG9ot11ulS6EusU60K', site: 'https://makro.com.ar/ofertas/', like: /makro/ },
  { id: 'carrefour', name: 'Carrefour', logo: 'https://www.carrefour.com.ar/pwa/icons/crf123-180x180.png', crop: [125, 50, 33, 'inset(0 0 44% 0)'], site: 'https://www.carrefour.com.ar/', addr: 'Brown 51, Bahía Blanca', file: 'carrefour.json', daily: true, like: /carrefour/, item: k => `https://www.carrefour.com.ar/${k}?_q=${k}&map=ft` },
  { id: 'regionales', name: 'Regionales San Juan', logo: 'https://regionalessanjuan.com.ar/images/LOGO-REGIONALES-ORO.webp', wa: '5492915069211', site: 'https://regionalessanjuan.com.ar/', addr: 'Zelarrayán 861, Bahía Blanca', file: 'regionales.json', like: /regionales/, item: k => `https://regionalessanjuan.com.ar/productos/${k.slice(1)}` }
];
// Catálogo para elegir supermercados. Los de KNOWN publican su lista; de estos no hay lista: sirven para guardar lo que se paga. Para sumar uno: [id, nombre, página, grupo, otras palabras]
const MORE = [
  ['coto', 'Coto', 'https://www.coto.com.ar/', 'n'], ['dia', 'Día', 'https://diaonline.supermercadosdia.com.ar/', 'n'], ['jumbo', 'Jumbo', 'https://www.jumbo.com.ar/', 'n', 'cencosud'], ['disco', 'Disco', 'https://www.disco.com.ar/', 'n', 'cencosud'], ['vea', 'Vea', 'https://www.vea.com.ar/', 'n', 'cencosud plaza'], ['laanonima', 'La Anónima', 'https://www.laanonima.com.ar/', 'n', 'quijote'], ['libertad', 'Libertad', 'https://www.hiperlibertad.com.ar/', 'n', 'hiper'],
  ['diarco', 'Diarco', '', 'm'], ['vital', 'Vital', '', 'm'], ['maxiconsumo', 'Maxiconsumo', '', 'm'], ['yaguar', 'Yaguar', '', 'm'], ['nini', 'Nini', '', 'm'],
  ['actual', 'Actual', '', 'r', 'bolivar las flores buenos aires'], ['ampampa', 'Almacenes Pampa', '', 'r', 'berazategui'], ['atomo', 'Átomo', 'https://www.atomoconviene.com/', 'r', 'mendoza san juan san luis cordoba'], ['buenosdias', 'Super Buenos Días', '', 'r'], ['camar', 'Camar', '', 'r', 'chaco'], ['comodin', 'Comodín', 'https://www.supermercadoscomodin.com/', 'r'], ['amistad', 'Cooperativa La Amistad', '', 'r', 'la plata'], ['cordiez', 'Cordiez', 'https://www.cordiez.com.ar/', 'r', 'cordoba'], ['dar', 'DAR', '', 'r', 'santa fe entre rios'], ['deleon', 'De León', '', 'r', 'la pampa general pico'], ['elnene', 'El Nene', '', 'r', 'la plata'], ['porvenir', 'El Porvenir', '', 'r', 'tornquist'], ['ilusion', 'La Ilusión', '', 'r', 'bahia blanca'], ['gallegos', 'Los Gallegos', '', 'r', 'mar del plata'], ['milenio', 'Milenio', '', 'r', 'san nicolas'], ['modelo', 'Modelo', '', 'r', 'concordia entre rios'], ['mucoop', 'Mucoop', '', 'r', 'san pedro salto ramallo'], ['supertodo', 'Super Todo', 'https://www.supertodo.com.ar/', 'r'], ['supermax', 'Supermax', '', 'r', 'corrientes'], ['supertop', 'Supertop', 'https://www.supertop.com.ar/', 'r'], ['toledo', 'Toledo', 'https://www.toledodigital.com.ar/', 'r', 'mar del plata'], ['zorzon', 'Zorzón', '', 'r', 'chaco'],
  ['b-almacen', 'Almacén', '', 'b'], ['b-carni', 'Carnicería', '', 'b'], ['b-dietetica', 'Dietética', '', 'b'], ['b-farmacia', 'Farmacia', '', 'b'], ['b-feria', 'Feria', '', 'b'], ['b-pana', 'Panadería', '', 'b'], ['b-pollo', 'Pollería', '', 'b'], ['b-chino', 'Súper del barrio', '', 'b', 'chino autoservicio'], ['b-verdu', 'Verdulería', '', 'b']
];
const GROUPS = [['p', 'Con lista de precios', 'Se buscan y se comparan solos.'], ['n', 'Supermercados', 'No tenemos su lista de precios: se guarda lo que pagás.'], ['m', 'Mayoristas', 'Sin lista: se guarda lo que pagás.'], ['r', 'Regionales', 'Sin lista: se guarda lo que pagás.'], ['b', 'Del barrio', 'Sin lista: se guarda lo que pagás.']];
// Cómo se agrupan los comercios: [id, nombre, dibujo, color]
const RUBROS = [['super', 'Supermercados', Ic.cart, 'var(--accent)'], ['b-carni', 'Carnicerías', Ic.meat, 'var(--t2,var(--accent))'], ['b-pollo', 'Pollerías', Ic.chicken, 'var(--accent)'], ['b-verdu', 'Verdulerías', Ic.leaf, 'var(--t2,var(--accent))'], ['b-pana', 'Panaderías', Ic.bread, 'var(--accent)'], ['b-dietetica', 'Dietéticas', Ic.nut, 'var(--t2,var(--accent))'], ['b-almacen', 'Almacenes', Ic.store, 'var(--accent)'], ['b-chino', 'Súper del barrio', Ic.basket, 'var(--t2,var(--accent))'], ['b-feria', 'Ferias', Ic.tent, 'var(--accent)'], ['b-farmacia', 'Farmacias', Ic.pill, 'var(--t2,var(--accent))'], ['otro', 'Otros', Ic.building, 'var(--accent)']];
// Lo que vende cada rubro: en su lista no entra lo que falta de otra cosa
const SELLS = { 'b-carni': /carn|pollo/, 'b-pollo': /carn|pollo/, 'b-verdu': /frut|verdu/, 'b-pana': /panad/, 'b-farmacia': /farmacia|perfum|salud/ };
const FRESH = 432e5, STEP = 40;
const r3 = n => Math.round(n * 1000) / 1000;
const EMO = [[/almac/, Ic.can], [/bebida/, Ic.bottle], [/fresco/, Ic.cheese], [/fruta|verdura/, Ic.leaf], [/carn|pesc/, Ic.meat], [/congel/, Ic.snow], [/pan/, Ic.bread], [/desayun|merienda/, Ic.coffee], [/limpieza/, Ic.spray], [/perfum/, Ic.soap], [/farmacia/, Ic.pill], [/beb/, Ic.baby], [/mascota/, Ic.paw], [/hogar|casa/, Ic.home], [/festiv/, Ic.tree]];
const emo = t => (EMO.find(e => e[0].test(norm(t))) || [0, Ic.cart])[1];
const EVERY = [['0', 'Puntual'], ['3', '2 por semana'], ['7', 'Cada semana'], ['14', 'Semana por medio'], ['30', 'Cada mes']];
export const waLink = t => { t = String(t || '').trim(); if (/^https:\/\//.test(t)) return t; let d = t.replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10) d = '549' + d; return d.length >= 10 ? 'https://wa.me/' + d : ''; };

export const safeUrl = t => { t = t.trim(); if (!t) return ''; try { const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch (e) { return null; } };
/* ---------- buscar y comparar ---------- */
const UN = { kg: ['g', 1000], kgs: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], g: ['g', 1], gr: ['g', 1], grs: ['g', 1], gramos: ['g', 1], l: ['ml', 1000], lt: ['ml', 1000], lts: ['ml', 1000], litro: ['ml', 1000], litros: ['ml', 1000], ml: ['ml', 1], cc: ['ml', 1], cm3: ['ml', 1], un: ['u', 1], u: ['u', 1], uni: ['u', 1], unidades: ['u', 1] };
const SKIP = new Set('a al con de del el en la las lo los para por x y sachet tetra uat larga vida botella paquete pack bolsa pote caja lata frasco brik doypack'.split(' '));
const EXTRA = /^(gaseosa|seleccion|fresca?|mate|galletitas?|instantaneo|tradicional|envasad[oa]|refrescante|tipo|estilo|nuev[oa]|bebida|producto|liquid[oa])$/;   // palabras que no cambian el producto
// "Leche La Serenísima 1 L" → { w: ['leche','serenisima'], z: '1000ml', c: otros números }
export function parts(text) {
  let z = ''; const c = []; const t = norm(text).replace(/(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gramos|grs?|g|lts?|litros?|l|ml|cc|cm3|unidades|uni|un|u)\b/g, (m, n, u) => { const [k, f] = UN[u], v = Math.round(parseFloat(n.replace(',', '.')) * f); if (k !== 'u' || !z) z = v + k; if (k === 'u' && v > 1) c.push(v + 'u'); return ' '; });
  (t.match(/\d+ x (?=\s|$)|\b(?:xs|s|m|l|xl|xxl)\b|\d+/g) || []).forEach(x => { c.push(/ x/.test(x) ? parseInt(x) + 'u' : /^\d/.test(x) ? x : 'talle ' + x); });
  return { w: [...new Set(t.split(/[^a-z0-9ñ]+/).filter(x => x.length > 1 && !SKIP.has(x) && !/^\d+$/.test(x)))], z, c: [...new Set(c)].sort().join(' ') };
}
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return Math.max(a.length, b.length) - i - j <= 1; };
const stem = x => x.length > 5 ? x.replace(/(as|os|es|a|o|e|s)$/, '') : x;
// Misma palabra aunque cambie el final (proteína / protein) o tenga una letra mal (Serenísina)
const same = (a, b) => a === b || stem(a) === stem(b) || (a.length > 6 && b.length > 6 && near(a, b));
export const index = (rows, brands = []) => { const o = rows.map(r => ({ r, n: norm(r[1] + (brands[r[7]] ? ' ' + brands[r[7]] : '')), ...parts(r[1]) })), z = new Map(); o.forEach(x => { const k = x.r[4] ? 'kg' : x.z; if (k) (z.get(k) || z.set(k, []).get(k)).push(x); }); return { all: o, z }; };
// Suma productos o cambia el precio de algunos sin volver a leer toda la lista
export function patch(ix, set, add) {
  const m = new Map(), all = ix.all.map(x => { const r = set.get(x.r[0]); if (!r) return x; const y = { ...x, r }; m.set(x, y); return y; }), b = index(add), z = new Map(ix.z);
  if (m.size) z.forEach((L, k) => { if (L.some(x => m.has(x))) z.set(k, L.map(x => m.get(x) || x)); }); b.z.forEach((L, k) => z.set(k, [...(z.get(k) || []), ...L]));
  return { all: [...all, ...b.all], z };
}
// full: tienen todas las palabras. part: les falta una (o dos si se escribieron cinco o más), porque cada tienda y cada producto se nombra distinto; pesan más las palabras raras
export function rank(ix, text, only) {
  const base = only ? ix.all.filter(x => only(x.r)) : ix.all, { w, z } = parts(text), raw = norm(text), nums = z ? [] : (raw.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.')), R = L => ({ full: L.map(x => x.r), part: [] });
  if (!raw) return R(base); if (/^\d{8,14}$/.test(raw)) return R(base.filter(x => x.r[0] === raw));
  if (!w.length && !z) return R(base.filter(x => x.n.includes(raw)));
  const hit = (x, a) => x.w.some(b => same(a, b)) ? 2 : (a.length < 4 ? x.w.some(b => b.startsWith(a)) : x.n.includes(stem(a))) ? 1 : 0;
  const slack = w.length >= 5 ? 2 : w.length >= 3 ? 1 : 0, out = [], some = [], df = w.map(() => 0);
  for (const x of base) {
    let s = 0, miss = 0; const h = w.map((a, i) => { if (miss > slack) return 0; const k = hit(x, a); if (k) df[i]++; else miss++; s += k; return k; }); if (miss > slack) continue;
    const e = nums.filter(n => x.n.replace(/,/g, '.').includes(n)).length * 6 + (w[0] && x.w[0] && x.w[0].startsWith(stem(w[0])) ? 3 : 0) - x.w.length * .1; if (miss) some.push([h, e, x]); else out.push([s * 2 + e, x]);
  }
  const top = L => L.sort((a, b) => b[0] - a[0]), exact = z ? out.filter(([, x]) => x.z === z) : [], idf = df.map(d => Math.log((base.length + 1) / (d + 1)));
  return { full: top(exact.length ? exact : out).map(([, x]) => x.r), part: top(some.filter(([, , x]) => !z || x.z === z).map(([h, e, x]) => [h.reduce((t, k, i) => t + (k ? idf[i] : 0), 0) * 10 + e, x.r])).slice(0, 60) };
}
export const find = (ix, text, only, loose) => { const { full, part } = rank(ix, text, only); return loose ? [...full, ...part.map(x => x[1])] : full; };
// El mismo producto en otra lista: por código de barras o, si no hay, mismo tamaño y mismas palabras (a lo sumo una genérica de más)
export function match(r, ix) {
  const eq = /^\d{8,14}$/.test(r[0]) && ix.all.find(x => x.r[0] === r[0]); if (eq) return eq.r;
  const a = parts(r[1]), k = r[4] ? 'kg' : a.z; if (!k || a.w.length < 2) return null; let best = null, bd = 9;
  for (const x of ix.z.get(k) || []) {
    if (a.c !== x.c && ((a.c && x.c) || /\du|talle/.test(a.c + x.c))) continue;   // otra cantidad, talle o número
    const oa = a.w.filter(p => !x.w.some(q => same(p, q))), ob = x.w.filter(q => !a.w.some(p => same(p, q))), d = oa.length + ob.length;
    if (d > 1 || (d && (a.w.length - oa.length < 2 || !EXTRA.test([...oa, ...ob][0])))) continue; if (d < bd || (d === bd && x.r[2] < best[2])) { bd = d; best = x.r; }
  }
  return best;
}

export function initPrecios(ctx) {
  const { store, ui, setUI, render, softRender, toast, openModal, uid, esc, fmt, fld, inp, chips, gv, gc, buy, wa: WA } = ctx;
  const S = () => store.settings, st = () => ui.prc || (ui.prc = {});
  const keep = o => { ui.prc = { ...st(), ...o }; setUI(); }, setSt = o => { keep(o); render(); };
  const canAdd = () => ctx.can('c'), canBuy = () => ctx.can('c') && ctx.can('e');

  /* ---------- proveedores: las tiendas conocidas más los lugares que cargue cada hogar ---------- */
  const places = () => S().places || [];
  const isOf = (k, p) => p.src ? p.src === k.id : k.like.test(norm(p.name));
  const EDIT = ['name', 'logo', 'wa', 'tel', 'mail', 'site', 'addr', 'cat'];
  function provs(all) {
    const O = S().provOrd || [], at = m => { const i = O.indexOf(m.id); return i < 0 ? 999 : i; }; return provs0(all).map((m, i) => [at(m), i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }
  /* Cada usuario elige qué tiendas ve: settings.mystores[usuario] = { on, off }, con copia en el celular. Quitar solo oculta: el lugar y su historial quedan.
     Un hogar nuevo arranca sin tiendas (settings.provBase = las conocidas que se fueron eligiendo); los que ya usaban la app siguen viendo las de siempre */
  let user = () => ''; const me = () => String(user() || 'yo').replace(/[^\w@-]/g, '_');
  const mine = () => (S().mystores || {})[me()] || ui.mystores || {};
  const base = () => S().provBase || (places().length || S().provOrd || S().provOff || (store.prods || []).length || (store.buys || []).length ? KNOWN.map(k => k.id) : []);
  // Se llama antes de guardar lo primero de un hogar nuevo: deja asentado que no arranca con las tiendas conocidas
  const seal = () => { if (canBuy() && !S().provBase && !base().length) { S().provBase = []; return true; } };
  function choose(id, on) {
    seal();
    const o = mine(), set = (L, y) => [...new Set([...(L || []).filter(x => x !== id), ...(y ? [id] : [])])], v = { on: set(o.on, on), off: set(o.off, !on) }; ui.mystores = v; setUI(); if (!on && st().m === id) keep({ m: '', v: '' });
    if (canBuy()) { const b = base(); if (KNOWN.some(k => k.id === id)) S().provBase = on ? [...new Set([...b, id])] : b; S().mystores = { ...(S().mystores || {}), [me()]: v }; ctx.backend().saveSettings(); }
  }
  function provs0(all) {
    const used = new Set(), old = S().provOff || [], B = base(), { on = [], off = [] } = mine(), sees = id => all || !off.includes(id);
    const known = KNOWN.map(k => { const p = places().find(x => !used.has(x.id) && isOf(k, x)); if (p) used.add(p.id); const o = { ...k, pid: p ? p.id : '', every: p ? p.every || 0 : 0 }; if (p) EDIT.forEach(f => { if (p[f]) o[f] = p[f]; }); return o; }).filter(k => sees(k.id) && (all || k.pid || on.includes(k.id) || (B.includes(k.id) && !old.includes(k.id))));
    return [...known, ...places().filter(p => !used.has(p.id)).map(p => ({ ...p, pid: p.id })), ...(S().mkts || []).filter(m => !places().some(p => norm(p.name) === norm(m.name))).map(m => ({ ...m, pid: '' }))].filter(m => sees(m.id));
  }
  // Lugares que este usuario ve (los quitados no se ofrecen, pero conservan su nombre en lo ya comprado)
  const myPlaces = () => { const V = new Set(provs().map(m => m.pid).filter(Boolean)); return places().filter(p => V.has(p.id)); };
  // Catálogos para buscar productos: las tiendas elegidas o, si ninguna tiene lista, el de Changomas solo por los nombres
  const refs = () => { const v = provs().filter(m => m.file); return v.length ? v : provs(true).filter(m => m.id === 'changomas').map(m => ({ ...m, blind: 1 })); };
  const mk = () => provs().find(m => m.id === st().m);
  const short = m => ({ coope: 'Coope', regionales: 'Regionales' })[m.id] || m.name;
  // Todos los logos van en un círculo del mismo tamaño. crop (en KNOWN) muestra solo el símbolo: [ancho %, centro x %, centro y %, recorte]
  const ini = n => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const BARRIO = { 'b-almacen': Ic.store, 'b-carni': Ic.meat, 'b-dietetica': Ic.nut, 'b-farmacia': Ic.pill, 'b-feria': Ic.basket, 'b-pana': Ic.bread, 'b-pollo': Ic.chicken, 'b-chino': Ic.cart, 'b-verdu': Ic.leaf };
  const rubro = m => { const c = m.cat || ''; if (RUBROS.some(r => r[0] === c)) return c; if (m.id === 'regionales') return 'otro'; if (m.like || MORE.some(x => x[0] === c || norm(x[1]) === norm(m.name))) return 'super'; return kindOf(m.name) || (/super|mercado|mayorista|hiper/.test(norm(m.name)) ? 'super' : 'otro'); };
  const byRubro = L => RUBROS.map(r => [r, L.filter(m => rubro(m) === r[0])]).filter(x => x[1].length);
  const logo = m => { const k = m.logo && KNOWN.find(x => x.logo === m.logo), c = k && k.crop; return `<span class="mklogo" title="${esc(m.name)}">${m.logo ? `<img class="${c ? 'cut' : ''}" src="${esc(m.logo)}" alt="${esc(m.name)}" referrerpolicy="no-referrer" data-mkerr${c ? ` style="width:${c[0]}%;transform:translate(-${c[1]}%,-${c[2]}%);clip-path:${c[3]}"` : ''}>` : `<b>${BARRIO[rubro(m)] || esc(ini(m.name))}</b>`}</span>`; };
  // Contacto: solo adentro de cada comercio
  const phone = t => { const d = String(t || '').replace(/\D/g, '').replace(/^549?(?=\d{10}$)/, ''); return /^https/.test(t) ? 'Canal' : d.length === 10 ? (d.startsWith('11') ? `11 ${d.slice(2, 6)}-${d.slice(6)}` : `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`) : String(t); };
  // Íconos de línea, del color del texto
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { re: svg('<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.4"/><path d="M20.5 3.5v4.9h-4.9"/>'), tel: svg('<path d="M21 16.5v2.8a1.8 1.8 0 0 1-2 1.8A17.6 17.6 0 0 1 3 5a1.8 1.8 0 0 1 1.8-2h2.8a1.5 1.5 0 0 1 1.5 1.3l.6 2.6a1.5 1.5 0 0 1-.4 1.5L8 9.7a14 14 0 0 0 6.3 6.3l1.3-1.3a1.5 1.5 0 0 1 1.5-.4l2.6.6a1.5 1.5 0 0 1 1.3 1.6z"/>'), web: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.7 4 5.7 4 9s-1.3 6.3-4 9c-2.7-2.7-4-5.7-4-9s1.3-6.3 4-9z"/>'), mail: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.5 8 5.5 8-5.5"/>'), pin: svg('<path d="M12 21s7-6.1 7-11.3A7 7 0 0 0 5 9.7C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.5"/>'), list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'), grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>') };
  /* Vista de los productos: 0 = lista; 1 a 5 = cuadrados por fila. Cada pantalla recuerda la suya en este celular.
     p: productos de una tienda, l: mi lista, s: stock, f: para comprar, a: agregar al stock, m: comercios, k: agregar comercio, d: platos, h: compras hechas. Otras pantallas pueden usar su propia clave: arranca en lista */
  const VW = { p: 2, l: 2, s: 0, f: 0, a: 0, k: 2 }, vwOf = k => { const v = (ui.vw || {})[k]; return [0, 1, 2, 3, 4, 5].includes(v) ? v : VW[k] || 0; }, vwAt = k => `data-vwg="${k}"`, vwCls = k => `vw v${vwOf(k)}`;
  let vwOpen = '';   // pantalla con el desplegable abierto: sigue abierto aunque se redibuje
  const vwIn = k => { const v = vwOf(k), o = vwOpen === k; return `<span class="vwt"><button type="button" data-vw="0" class="${v ? '' : 'on'}" aria-pressed="${!v}" aria-label="Ver en lista">${IC.list}</button><button type="button" data-vw="g" class="${v ? 'on' : ''}" aria-pressed="${!!v}" aria-haspopup="true" aria-expanded="${o}" aria-label="Ver en cuadrados${v ? `, ${v} por fila` : ''}">${IC.grid}${v ? `<b>${v}</b>` : ''}</button></span>${o ? `<div class="vwm" role="group" aria-label="Cuadrados por fila"><small>Por fila</small>${[1, 2, 3, 4, 5].map(n => `<button type="button" data-vw="${n}" class="${v === n ? 'on' : ''}" aria-pressed="${v === n}" aria-label="${n} por fila">${n}</button>`).join('')}</div>` : ''}`; };
  const vwBar = (n, k, extra = '', w = ['producto', 'productos'], ic = '') => `<div class="mkbar">${ic ? `<i class="cjbi">${ic}</i>` : ''}<span>${n.toLocaleString('es-AR')} ${n === 1 ? w[0] : w[1]}</span><div class="vws" data-vws="${k}">${vwIn(k)}</div>${extra}</div>`;
  const vwPaint = k => { document.querySelectorAll(`[data-vws="${k}"]`).forEach(x => { x.innerHTML = vwIn(k); }); document.querySelectorAll(`[data-vwg="${k}"]`).forEach(g => { g.className = g.className.replace(/\bv[0-5]\b/, 'v' + vwOf(k)); }); };
  // Tocar los cuadrados abre el desplegable siempre; elegir un número, tocar afuera o Escape lo cierra
  const vwClose = () => { const k = vwOpen; if (!k) return; vwOpen = ''; vwPaint(k); };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-vw]'), w = b && b.closest('[data-vws]'); if (!w) { if (!e.target.closest('.vwm')) vwClose(); return; } const k = w.dataset.vws, o = ui.vw || {}, g = b.dataset.vw === 'g', v = g ? vwOf(k) || o[k + 'n'] || 2 : +b.dataset.vw;
    vwOpen = g && vwOpen !== k ? k : ''; ui.vw = { ...o, [k]: v, ...(v ? { [k + 'n']: v } : {}) }; setUI(); vwPaint(k);
    const f = document.querySelector(`[data-vws="${k}"] [data-vw="${v ? 'g' : 0}"]`); if (f) f.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && vwOpen) { e.stopPropagation(); vwClose(); } }, true);
  const info = m => { const w = waLink(m.wa), a = (h, i, t, c, l) => `<a class="${c}" href="${esc(h)}" ${/^http/.test(h) ? 'target="_blank" rel="noopener"' : ''} title="${esc(t)}" aria-label="${esc(l)}">${i}</a>`; return `<div class="mkinfo">${m.tel ? a('tel:' + m.tel.replace(/[^\d+]/g, ''), IC.tel, m.tel, 'tel', 'Llamar a ' + m.name) : ''}${w ? a(w, WA, phone(m.wa), 'wa', 'WhatsApp de ' + m.name) : ''}${m.site ? a(m.site, IC.web, m.site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, ''), 'web', 'Página de ' + m.name) : ''}${m.mail ? a('mailto:' + m.mail, IC.mail, m.mail, 'mail', 'Mail de ' + m.name) : ''}${a('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(m.addr || m.name), IC.pin, m.addr || 'Ver en el mapa', 'pin', 'Dónde queda ' + m.name)}</div>`; };

  /* ---------- listas del día ---------- */
  const L = {};   // id → { d, rows, out, cats, brands, ix, by, total, seen, img, busy, err }
  const parse = t => { const j = JSON.parse(t); if (!Array.isArray(j.rows)) throw new Error('formato'); return { d: j.d, rows: j.rows, out: j.out || [], cats: j.cats || [], brands: j.brands || [], img: j.img || '', total: j.total || 0, seen: j.seen || 0, ox: null, nm: null, lk: null, ix: index(j.rows, j.brands), by: new Map(j.rows.map(r => [r[0], r])) }; };
  /* precio al instante: un puente propio (settings.live) le pregunta a la tienda. Lo consultado pisa la lista del día hasta que baje una más nueva */
  function overlay(m, extra = []) {
    const l = L[m.id], lv = ((st().lv || {})[m.id]) || {}, set = new Map(), C = [...l.cats], B = [...l.brands], ix = (A, v) => { let i = A.findIndex(x => JSON.stringify(x) === JSON.stringify(v)); return i < 0 ? A.push(v) - 1 : i; };
    l.lt = new Map(); l.off = new Set(); Object.entries(lv).forEach(([id, [p, lp, t]]) => { const x = l.by.get(id); if (!x || t <= l.d) return; l.lt.set(id, t); if (!p) { l.off.add(id); set.set(id, [...x]); return; } const y = [...x]; y[2] = p; y[3] = lp; set.set(id, y); });
    const add = extra.filter(r => r[2] > 0 && !l.by.has(r[0])).map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6] ? ix(C, [r[6], r[7]]) : -1, ix(B, r[8])]); if (!set.size && !add.length) return;
    const rows = [...l.rows.map(r => set.get(r[0]) || r), ...add]; Object.assign(l, { rows, cats: C, brands: B, ix: patch(l.ix, set, add), by: new Map(rows.map(r => [r[0], r])), nm: null, lk: null });
  }
  async function live(m, quiet) {
    const l = L[m.id], u = S().live; if (!u || m.daily || !m.file || !l || !l.rows) return load(m, true, quiet); if (l.busy) return;
    const list = st().v === 'lista', q = list ? '' : F.q.trim(), ids = (list ? items(m).map(x => x.k) : source(m).slice(0, F.n).map(r => r[0])).filter(k => l.by.has(k)), jobs = []; for (let i = 0; i < ids.length; i += STEP) jobs.push(['ids', ids.slice(i, i + STEP).join(',')]); if (q.length > 2) jobs.push(['q', q]);
    if (!jobs.length) { if (!quiet) toast(list ? 'No hay productos de esta tienda en tu lista' : 'Buscá un producto'); return; }
    l.busy = true; if (!quiet) render(); let ok = 0, ch = 0, off = 0, more = []; const lv = { ...((st().lv || {})[m.id] || {}) }; Object.keys(lv).forEach(k => { if (lv[k][2] <= l.d) delete lv[k]; });
    try {
      for (const [k, v] of jobs) {
        const c = new AbortController(), t = setTimeout(() => c.abort(), 25000); let j; try { const r = await fetch(`${u}${u.includes('?') ? '&' : '?'}s=${m.id}&${k}=${encodeURIComponent(v)}`, { signal: c.signal, credentials: 'omit' }); j = await r.json(); } finally { clearTimeout(t); }
        if (!j.ok) throw new Error(j.error); j.rows.forEach(r => { const x = l.by.get(r[0]); if (!x) { more.push(r); return; } ok++; if (!r[2]) off++; else if (Math.abs(r[2] - x[2]) > .5) ch++; lv[r[0]] = [r[2], r[3], j.t]; });
      }
      keep({ lv: { ...(st().lv || {}), [m.id]: lv } }); overlay(m, more); l.now = new Date().toISOString();
      if (!quiet) toast(`${ok} al día${ch ? ` · ${ch} ${ch === 1 ? 'cambió' : 'cambiaron'}` : ' · sin cambios'}${off ? ` · ${off} sin stock` : ''}`);
    } catch (e) { console.error(e); if (!quiet) toast('La tienda no respondió. Quedan los precios de la última lista.'); } finally { l.busy = false; }
  }
  async function load(m, force, quiet) {
    const l = L[m.id] ||= {}; if (l.busy || (l.rows && !force)) return; l.busy = true; l.err = false;
    try {
      const url = RAW + m.file, C = 'caches' in window ? await caches.open('precios').catch(() => null) : null, old = C && await C.match(url).catch(() => null);
      if (!force && old && Date.now() - +(old.headers.get('x-t') || 0) < FRESH) try { Object.assign(l, parse(await old.clone().text())); overlay(m); return; } catch (e) { }
      try {
        const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const t = await r.text(), x = parse(t), same = l.d === x.d; Object.assign(l, x); overlay(m);
        if (C) C.put(url, new Response(t, { headers: { 'x-t': String(Date.now()) } })).catch(() => { });
        if (force && !quiet) toast(same ? 'Ya tenés la última lista' : 'Lista actualizada');
      } catch (e) { if (!l.rows && old) { Object.assign(l, parse(await old.text())); overlay(m); } if (force || !l.rows) throw e; }
    } catch (e) { console.error(e); l.err = !l.rows; if (force && !quiet) toast('No se pudo actualizar'); }
    finally { l.busy = false; }
  }
  const want = m => { const l = L[m.id]; if (m.file && !(l && (l.rows || l.busy || l.err))) load(m).then(() => (softRender || render)()); };
  // Al entrar a un comercio sus precios se actualizan solos, una vez por visita y sin avisos; el botón queda para hacerlo a mano
  let seen = '';
  function fresh(m) {
    if (!m) { seen = ''; return; } const l = L[m.id]; if (seen === m.id || !m.file || !l || !l.rows || l.busy) return; seen = m.id; if (l.au && Date.now() - l.au < 3e5) return; l.au = Date.now();
    live(m, true).then(() => { l.busy = false; (softRender || render)(); });
  }
  const wantAll = () => provs().forEach(want);
  const pic = (m, r) => { const l = L[m.id]; return r && r[9] ? r[9] : l && l.img && r && r[5] ? l.img.replace('*', r[5]) : ''; };
  const photo = (u, t) => `<span class="mkpic">${u ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-mkerr>` : ''}<i>${emo(t || '')}</i></span>`;
  const catOf = (m, r) => { const l = eff(m); return (l && r && l.cats[r[6]]) || ['', '']; };

  /* ---------- lista de compra: una por tienda y por perfil, en este celular ---------- */
  const key = m => (store.activeId || store.type) + ':' + m.id;
  const cart = m => (st().cart || {})[key(m)] || [];
  const putCart = (m, items) => keep({ cart: { ...(st().cart || {}), [key(m)]: items } });
  const rowOf = (m, k) => { const e = eff(m); return e && e.by.get(k); };
  // Producto de la casa → fila de la tienda: por código de barras, por nombre (o los nombres con que ya vino en tickets) o por parecido
  function lookup(m, p) {
    const e = eff(m); if (!e) return null; e.lk ||= new Map(); const k = [p.id, p.name, p.size, p.unit, p.ean, (p.alias || []).length].join('|'); if (e.lk.has(k)) return e.lk.get(k);
    e.nm ||= new Map(e.rows.map(r => [norm(r[1]), r])); const id = [p.name, full(p.name, p), ...(p.alias || [])].map(n => e.nm.get(norm(n))).find(Boolean);
    const r = (p.ean && e.by.get(p.ean)) || (id && e.by.get(id[0])) || match([p.ean || '', full(p.name, p), 0, 0, p.unit === 'kg' ? 1 : 0], e.ix) || null; e.lk.set(k, r); return r;
  }
  // La lista = lo que se sumó a mano + lo que falta en casa de esta tienda (o sin tienda). `off`: se sacó de esta compra; `ok`: ya está en el carrito; `ep`: precio corregido
  function items(m) {
    const C = cart(m), only = SELLS[rubro(m)], own = p => (p.place && p.place === m.pid) || (!myPlaces().some(x => x.id === p.place) && (!only || only.test(norm(p.cat || '')))), F0 = (store.prods || []).filter(p => lacking(p) && own(p)), used = new Set(C.map(x => x.pid).filter(Boolean)), auto = [], link = new Map();
    F0.forEach(p => { if (used.has(p.id)) return; const r = lookup(m, p), k = r ? r[0] : 'p' + p.id, y = C.find(x => !x.pid && (x.k === k || norm(x.n) === norm(p.name))); if (y) { if (!link.has(y)) link.set(y, p.id); return; } if (r && auto.some(x => x.k === k)) return;
      auto.push({ k, n: r ? r[1] : full(p.name, p), p: r ? r[2] : 0, q: p.mode === 'lvl' ? 1 : need(p) || 1, pid: p.id, ...((r ? r[4] : p.unit === 'kg') ? { kg: 1 } : {}) }); });
    const pos = x => { const r = rowOf(m, x.k), t = r ? catOf(m, r)[0] : ''; const i = t ? EMO.findIndex(e => e[0].test(norm(t))) : -1; return i < 0 ? 99 : i; };
    const H = new Map(((st().cord || {})[key(m)] || []).map((k, i) => [k, i])), hand1 = x => H.has(x.k) ? H.get(x.k) : 1e6;   // orden a mano; lo demás, por rubro
    return [...C.filter(x => !x.off).map(x => link.has(x) ? { ...x, pid: link.get(x) } : x), ...auto].map(x => [pos(x), x]).sort((a, b) => hand1(a[1]) - hand1(b[1]) || a[0] - b[0] || a[1].n.localeCompare(b[1].n, 'es')).map(x => x[1]);
  }
  // Cambia un producto de la lista; null lo saca
  function put(m, k, o) {
    const x = items(m).find(i => i.k === k); if (!x) return; const rest = cart(m).filter(i => i.k !== k && (!x.pid || i.pid !== x.pid));
    putCart(m, o ? [...rest, { ...x, ...o }] : x.pid ? [...rest, { ...x, off: 1, ok: 0 }] : rest);
  }
  function addItem(m, x) { const old = items(m).find(i => i.k === x.k); if (old) return; const p = cart(m).find(i => i.off && i.k === x.k); putCart(m, [...cart(m).filter(i => i !== p), p && !x.pid ? { ...x, pid: p.pid } : x]); }
  // El precio sale de la lista del día, salvo que se haya corregido a mano
  const now = (m, x) => { if (x.ep != null) return x.ep; const r = rowOf(m, x.k); return r ? r[2] : x.p; };
  const total = (m, L = items(m)) => L.reduce((s, x) => s + now(m, x) * x.q, 0);
  const nq = n => String(r3(n)).replace('.', ',');
  const stepper = (x, k) => `<div class="cstep"><button data-prc="less" data-k="${esc(k)}" aria-label="${x.q <= (x.kg ? .5 : 1) ? 'Sacar de la lista' : 'Quitar uno'}">${x.q <= (x.kg ? .5 : 1) ? Ic.trash : '−'}</button><input type="text" data-mkq inputmode="decimal" value="${nq(x.q)}" aria-label="Cantidad${x.kg ? ' en kilos' : ''}">${x.kg ? '<small>kg</small>' : ''}<button data-prc="more" data-k="${esc(k)}" aria-label="Sumar uno">＋</button></div>`;

  /* ---------- lo pagado: cada compra o ticket actualiza el catálogo de su tienda ----------
     Fila: [id, nombre, precio, precio sin descuento, por kilo, foto, categoría, marca, { d: fecha, p: pagado, on: es el precio que se muestra }, foto completa] */
  // Nombre con su medida, si se cargó aparte ("Leche" + 1 l → "Leche 1 l")
  const full = (n, x) => x.unit && x.unit !== 'un' && !(x.unit === 'kg' && (x.size || 1) === 1) && !parts(n).z ? `${n} ${String(x.size || 1).replace('.', ',')} ${x.unit}` : n;
  const day = d => { const x = new Date(d); return isNaN(x) ? '' : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  function paid(m) {
    const o = new Map(); if (!m.pid) return [];
    [...(store.buys || [])].filter(b => b.place === m.pid).sort((a, b) => a.date < b.date ? 1 : -1).forEach(b => (b.lines || []).forEach(l => {
      if (!(l.p > 0)) return; const pr = (store.prods || []).find(p => p.id === l.pid), bc = [l.bc, pr && pr.ean].find(x => /^\d{8,14}$/.test(x || '')) || '', n = full(l.name, l), k = bc || 'm' + norm(n);
      if (!o.has(k)) o.set(k, [k, n, l.p, l.pl > l.p + .5 ? l.pl : 0, l.unit === 'kg' && (l.size || 1) === 1 ? 1 : 0, '', -1, -1, { d: b.date, p: l.p, on: true }, '']);
    }));
    // La lista cargada por foto o PDF: manda lo más nuevo entre eso y lo pagado
    const lp = (places().find(p => p.id === m.pid) || {}).lp; if (lp) unpack(lp).forEach(x => { const k = x.bc || 'm' + norm(x.name), y = o.get(k); if (!x.p || (y && y[8].d >= lp.d)) return; o.set(k, [k, x.name, x.p, 0, x.u === 'kg' ? 1 : 0, '', -1, -1, { d: lp.d, p: x.p, on: true, li: 1, c: x.cat }, '']); });
    return [...o.values()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }
  const sig = m => { let n = 0, t = 0, d = ''; if (m.pid) for (const b of store.buys || []) if (b.place === m.pid) { n++; if (b.date > d) d = b.date; for (const l of b.lines || []) t += (l.p || 0) * (n + 1) + (l.name || '').length + (l.bc ? 7 : 0); } const lp = (places().find(p => p.id === m.pid) || {}).lp; return [m.pid, lp ? lp.d + lp.t.length + ':' + lp.t.slice(0, 60) : '', n, r3(t), d, (store.prods || []).length, ...KNOWN.map(k => (L[k.id] || {}).d || '')].join('|'); };
  const EF = {}, NONE = { rows: [], cats: [], brands: [], ix: index([]), by: new Map() };
  // Lista de la tienda con lo pagado encima. Se rearma solo si cambió algo.
  function eff(m) {
    const l = L[m.id] || {}, has = !!l.rows; if (m.file && !has) return null; const k = sig(m), e = EF[m.id]; if (e && e.k === k && e.l === l.rows) return e.v;
    const base = has ? l : NONE, P = paid(m), set = new Map(), add = [], cats = [...base.cats], ld = has ? day(l.d) : '';
    if (P.length && has) l.nm ||= new Map(l.rows.map(r => [norm(r[1]), r]));
    P.forEach(r => {
      const x = has && (base.by.get(r[0]) || base.nm.get(norm(r[1])) || match(r, base.ix));
      if (x && x[4] === r[4]) {
        if (set.has(x[0]) && set.get(x[0])[8].d >= r[8].d) return;
        const k2 = r[2] / x[2], lt = l.lt && l.lt.get(x[0]), on = r[8].d >= ld && !(lt && r[8].d <= day(lt)) && k2 > .4 && k2 < 2.5, y = [...x];   // un precio muy distinto puede ser una mala lectura: queda solo como nota
        if (on) { y[2] = r[2]; y[3] = r[3]; } y[8] = { ...r[8], on }; set.set(x[0], y); return;
      }
      // No está en su web: se suma, con la foto y el rubro de otra tienda si la tiene
      const n = [...r]; for (const o of KNOWN) { const a = L[o.id]; if (!a || !a.rows || o.id === m.id) continue; const y = match(r, a.ix); if (!y) continue; n[9] = pic(o, y); const c = a.cats[y[6]]; if (c) { n[6] = cats.findIndex(q => q[0] === c[0] && q[1] === c[1]); if (n[6] < 0) n[6] = cats.push(c) - 1; } break; }
      if (n[6] < 0 && r[8].c) { n[6] = cats.findIndex(q => q[0] === r[8].c); if (n[6] < 0) n[6] = cats.push([r[8].c, '']) - 1; }
      add.push(n);
    });
    const rows = [...base.rows.map(r => set.get(r[0]) || r), ...add], v = !P.length ? base : { rows, cats, brands: base.brands, ix: patch(base.ix, set, add), by: new Map(rows.map(r => [r[0], r])), n: P.filter(r => !r[8].li).length };
    EF[m.id] = { k, l: l.rows, v }; return v;
  }
  const ixOf = m => (eff(m) || {}).ix;
  const others = m => provs().filter(o => o.id !== m.id).map(o => [o, ixOf(o)]).filter(x => x[1] && x[1].all.length);
  // La tienda donde el mismo producto está más barato
  function cheaper(m, r, O) { let b = null; O.forEach(([o, ix]) => { const x = match(r, ix); if (x && x[2] < r[2] - .5 && (!b || x[2] < b.r[2])) b = { o, r: x }; }); return b; }

  /* ---------- filtros de la tienda ---------- */
  const F = { m: '', q: '', top: '', sub: '', brand: '', of: false, mine: false, pick: '', n: STEP };
  const reset = o => Object.assign(F, { q: '', top: '', sub: '', brand: '', of: false, mine: false, n: STEP }, o);
  function source(m, noBrand) {
    const l = eff(m), ix = l && l.ix; if (!ix) return [];
    const C = l.cats || [], b = noBrand || !F.brand ? -1 : (l.brands || []).indexOf(F.brand);
    return find(ix, F.q, F.top || F.of || F.mine || b >= 0 ? r => (!F.mine || (r[8] && !r[8].li)) && (!F.of || r[3] > r[2]) && (!F.top || (C[r[6]] && C[r[6]][0] === F.top && (!F.sub || C[r[6]][1] === F.sub))) && (b < 0 || r[7] === b) : null, true);
  }

  /* ---------- vistas ---------- */
  const gone = (m, k) => { const l = L[m.id]; return l && l.off && l.off.has(k) ? '<small class="mkpd mkno">Sin stock<span> en su web ahora</span></small>' : ''; };
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), dt = r => r[8] && r[8].on ? ` <small>${dm(r[8].d)}</small>` : '';   // fecha del precio, si salió de una compra
  function card(m, r, O, I) {
    const x = (I || items(m)).find(c => c.k === r[0]), off = r[3] > r[2] ? Math.round((1 - r[2] / r[3]) * 100) : 0, name = esc(r[1]), ch = cheaper(m, r, O || others(m)), ph = photo(pic(m, r), catOf(m, r)[0]);
    return `<article class="mkc" data-mkc="${esc(r[0])}">${off ? `<i class="mkoff">−${off}%</i>` : ''}${m.item && r[5] ? `<a href="${esc(m.item(r[0], r[1]))}" target="_blank" rel="noopener" aria-label="Ver ${name} en su página">${ph}</a>` : ph}
      <div class="mkb"><div class="mkp"><b>${fmt(r[2])}</b>${r[4] ? '<small>/kg</small>' : ''}${off ? `<s>${fmt(r[3])}</s>` : ''}</div><div class="mkt">${name}</div>${r[8] ? `<small class="mkpd">${r[8].li ? `${Ic.file} ${r[8].on ? 'Lista' : 'Su lista: ' + fmt(r[8].p)}` : `${Ic.receipt} ${r[8].on ? 'Pagado' : 'Pagaste ' + fmt(r[8].p)}`} ${r[8].li ? 'del' : 'el'} ${dm(r[8].d)}</small>` : ''}${gone(m, r[0])}
      ${ch ? `<button class="mkch" data-prc="go" data-k="${esc(ch.o.id)}" data-n="${esc(ch.r[1])}" title="${esc(ch.r[1])}" aria-label="Más barato en ${esc(short(ch.o))}: ${fmt(ch.r[2])}"><i>${Ic.bulb}</i><span> ${esc(short(ch.o))} <b>${fmt(ch.r[2])}</b>${dt(ch.r)}</span></button>` : ''}</div>
      ${!canAdd() ? '' : x ? stepper(x, r[0]) : `<button class="mkadd" data-prc="add" data-k="${esc(r[0])}" aria-label="Sumar ${name} a mi lista">＋</button>`}</article>`;
  }
  /* Inicio: comercios en filas, agrupados por rubro, y un buscador que compara el mismo producto en todos */
  const C = { q: '', g: '' }; let blk = (v, L) => L.map(x => x[2]).join(''), blkBtn = () => '';
  const storeRow = m => { const L = canAdd() ? items(m) : [], t = total(m, L), O = offersOf(m), pend = /sin nombre/i.test(m.name) ? `${Ic.warn} Falta el nombre` : O.some(o => !o.p) ? `${Ic.warn} Faltan precios` : ''; return `<div class="mkprov" data-pv="${esc(m.id)}"><button class="mkgo" data-prc="m" data-k="${esc(m.id)}">${logo(m)}<span><b>${esc(m.name)}</b>${pend || O.length ? `<small>${pend || `${Ic.flame} ${O.length} ${O.length === 1 ? 'oferta' : 'ofertas'}`}</small>` : ''}</span></button>${canAdd() ? `<button class="mkmy ${L.length ? 'on' : ''}" data-prc="list" data-k="${esc(m.id)}" aria-label="Lista de ${esc(m.name)}">${Ic.list}${L.length ? ` ${L.length}${t ? `<span> · ${fmt(t)}</span>` : ''}` : ''}</button>` : ''}<button class="mkdots" data-prc="menu-m" data-k="${esc(m.id)}" aria-label="Opciones de ${esc(m.name)}">${Ic.dots}</button></div>`; };
  const grouped = (L, f) => byRubro(L).map(([[id, n, e, c], G]) => `<section class="mkgr" style="--gc:${c}"><h3><i>${e}</i>${n}<small>${G.length}</small></h3><div class="mkrows">${G.map(f).join('')}</div></section>`).join('');
  function vHome() {
    const P = provs(), G = byRubro(P).map(x => x[0]); if (C.g && !G.some(g => g[0] === C.g)) C.g = '';
    return `<div class="mkhome">${!P.length ? '' : blk('precios', [['buscar', 'Comparar precios', `<input type="text" class="csearch" data-cmpq value="${esc(C.q)}" placeholder="Comparar: tapa de nalga, leche…" aria-label="Comparar un producto en todos los comercios" autocomplete="off">`], ['rubros', 'Rubros', G.length > 1 ? `<div class="cpills">${chip('grp', '', !C.g, 'Todos')}${G.map(g => chip('grp', g[0], C.g === g[0], `${g[2]} ${g[1]}`)).join('')}</div>` : '']])}<div data-cmpr>${homeBody()}</div></div>`;
  }
  const homeBody = () => { const V = provs().filter(m => !C.g || rubro(m) === C.g); return C.q.trim() ? vCompare() : `${V.length ? vwBar(V.length, 'm', blkBtn('precios'), ['comercio', 'comercios']) : ''}<div class="mkall ${vwCls('m')}" ${vwAt('m')}>${grouped(V, storeRow)}</div>${canAdd() ? '<button class="mknew" data-prc="pick-m">＋ Agregar comercio</button>' : ''}`; };
  // Precio comparable: por kilo o por litro cuando se sabe la medida
  const perU = (n, p, kg) => { if (kg) return ['kg', p]; const z = parts(n).z.match(/^(\d+)(g|ml)$/); return z && +z[1] > 0 ? [z[2] === 'g' ? 'kg' : 'l', Math.round(p / z[1] * 1000)] : ['', p]; };
  function compare(q) {
    const E = [], take = (m, loose) => {
      const e = eff(m), l = L[m.id] || {}, out = []; if (e && e.ix) { const k = rank(e.ix, q), R = (k.full.length || !loose ? k.full : k.part.slice(0, 3).map(x => x[1])).slice(0, 12).filter(r => r[2] > 0 && !(l.off && l.off.has(r[0]))); R.forEach(r => { const [u, v] = perU(r[1], r[2], r[4]), b = r[8]; out.push({ m, n: r[1], p: r[2], u, v, s: b && b.li ? `${Ic.file} Lista del ${dm(b.d)}` : b && b.on ? `${Ic.receipt} Pagaste el ${dm(b.d)}` : `Precio de lista${b ? ` · ${Ic.receipt} pagaste ${fmt(b.p)} el ${dm(b.d)}` : ''}`, kg: r[4] }); }); }
      const O = offersOf(m); if (O.length) { const H = new Set(find(index(O.map(o => [o.id, [o.name, ...(o.items || [])].join(' '), 0, 0, 0])), q).map(r => r[0])); O.filter(o => H.has(o.id)).forEach(o => { const k = perKg(o), combo = (o.items || []).length > 0; out.push({ m, n: o.name, p: o.p, u: combo ? 'x' : k ? 'kg' : '', v: k || o.p, s: `${combo ? `${Ic.gift} Combo` : `${Ic.flame} Oferta`}${o.d ? ` del ${dm(o.d)}` : ''}`, kg: o.u === 'kg' }); }); }
      const by = (a, b) => (a.u === 'x') - (b.u === 'x') || !a.p - !b.p || a.v - b.v; return out.sort(by).slice(0, 3);
    };
    const V = provs(); V.forEach(m => E.push(...take(m))); if (!E.length) V.forEach(m => E.push(...take(m, true)));
    // Manda la medida más común: no se mezcla un precio por kilo con uno por paquete
    const N = {}; E.forEach(x => { if (x.p && x.u !== 'x') N[x.u] = (N[x.u] || 0) + 1; }); const top = Object.keys(N).sort((a, b) => N[b] - N[a] || (a === '') - (b === ''))[0], lv = x => !x.p ? 3 : x.u === 'x' ? 2 : x.u === top ? 0 : 1;
    E.sort((a, b) => lv(a) - lv(b) || a.v - b.v); if (E[0] && lv(E[0]) === 0) E[0].best = 1; return E;
  }
  function vCompare() {
    const E = compare(C.q), busy = provs().some(m => m.file && L[m.id] && L[m.id].busy), wait = busy ? '<p class="mut mknone">Cargando listas…</p>' : ''; if (!E.length) return wait || `<p class="mut mknone">Ninguno de tus comercios lo tiene cargado.</p>`;
    const U = { kg: 'el kilo', l: 'el litro' }, row = x => `<button class="mkcp ${x.best ? 'best' : ''}" data-prc="go" data-k="${esc(x.m.id)}" data-n="${esc(C.q)}">${logo(x.m)}<span><b>${esc(x.m.name)}</b><em>${esc(x.n)}</em><small>${x.s}</small></span><strong>${x.best ? '<i>Más barato</i>' : ''}${x.p ? fmt(U[x.u] ? x.v : x.p) : 'Sin precio'}${x.p && U[x.u] ? `<small>${U[x.u]}</small>` : ''}${x.p && U[x.u] && Math.abs(x.v - x.p) > 1 ? `<small>${fmt(x.p)} el envase</small>` : ''}</strong></button>`;
    const sec = (r, L) => L.length ? `<section class="mkgr" style="--gc:${r[3]}"><h3><i>${r[2]}</i>${r[1]}</h3><div class="mkrows">${L.map(row).join('')}</div></section>` : '', g = RUBROS.find(r => r[0] === C.g);
    return (g ? sec(g, E.filter(x => rubro(x.m) === C.g)) || `<p class="mut mknone">${g[1]}: sin resultados</p>` : '') + (g ? sec(['', `En otros comercios`, Ic.scale, 'var(--accent)'], E.filter(x => rubro(x.m) !== C.g)) : sec(['', 'Del más barato al más caro', Ic.scale, 'var(--accent)'], E)) + wait;
  }
  // Opciones de un comercio: con ⋮ o manteniendo apretado
  function menuM(id) {
    const m = provs().find(x => x.id === id); if (!m) return; const n = canAdd() ? items(m).length : 0;
    openModal({ title: esc(m.name), body: `<div class="mkmenu">${canBuy() ? `<button type="button" data-o="edit">${Ic.pencil}<span>Editar datos</span></button><button type="button" data-o="of">${Ic.flame}<span>Precios y ofertas</span></button>` : ''}${n ? `<button type="button" data-o="clear">${Ic.trash}<span>Vaciar su lista (${n})</span></button>` : ''}<button type="button" class="bad" data-o="rm">${Ic.trash}<span>Eliminar<small>Tus compras quedan</small></span></button></div>`,
      onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; el.querySelector('.sh-f .btn:last-child').click(); const o = b.dataset.o; setTimeout(() => { if (o === 'edit') edit(id); else if (o === 'of') editOffers(id); else if (o === 'clear') ACT.clear({ dataset: { k: id } }); else { choose(id, false); render(); toast(`${m.name} eliminado`); } }, 0); }),
      actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }] });
  }
  const chip = (act, k, on, t) => `<button class="cpill ${on ? 'on' : ''}" data-prc="${act}" data-k="${esc(k)}">${t}</button>`;
  function catsIn(l, top) {
    const num = new Map(); l.rows.forEach(r => { const c = l.cats[r[6]]; if (c && c[0]) num.set(c[0], (num.get(c[0]) || 0) + 1); });
    const pos = t => { const i = EMO.findIndex(e => e[0].test(norm(t))); return i < 0 ? 99 : i; }, tops = [...num.keys()].sort((a, b) => pos(a) - pos(b)), subs = top ? [...new Set(l.rows.map(r => l.cats[r[6]]).filter(c => c && c[0] === top && c[1]).map(c => c[1]))].sort((a, b) => a.localeCompare(b, 'es')) : [];
    return { tops, subs };
  }
  function filters(m) {
    const l = eff(m); if (!l || !l.rows.length || (!l.cats.length && !m.file)) return ''; const { tops, subs } = catsIn(l, F.top);
    return `<div class="cpills">${m.file ? chip('of', '', F.of, `${Ic.flame} Ofertas`) : ''}${m.file && l.n ? chip('mine', '', F.mine, `${Ic.receipt} Mis compras`) : ''}${tops.map(t => chip('top', t, F.top === t, `${emo(t)} ${esc(t)}`)).join('')}</div>${subs.length > 1 ? `<div class="cpills mksub">${subs.map(t => chip('sub', t, F.sub === t, esc(t))).join('')}</div>` : ''}`;
  }
  function results(m) {
    const l = L[m.id] || {}, any = F.q.trim() || F.top || F.of || F.mine || F.brand;
    if (m.file && !l.rows) return `<p class="mut mknone">${l.err ? 'Lista no disponible' : 'Cargando…'}</p>`;
    const R = source(m), O = others(m), I = items(m), bs = new Map(); if (m.file && any) source(m, true).forEach(r => { const b = l.brands[r[7]]; if (b) bs.set(b, (bs.get(b) || 0) + 1); });
    const off = m.file && F.q.trim() && !F.of && !F.mine && !F.brand ? missing(l) : [];
    const bar = m.file || R.length ? vwBar(R.length, 'p', bs.size > 1 || F.brand ? `<select data-mkbrand aria-label="Marca"><option value="">Todas las marcas</option>${[...bs.keys()].sort((a, b) => a.localeCompare(b, 'es')).map(b => `<option${b === F.brand ? ' selected' : ''} value="${esc(b)}">${esc(b)} (${bs.get(b)})</option>`).join('')}</select>` : '') : '';
    const else1 = !R.length && F.q.trim() ? O.map(([o, ix]) => [o, find(ix, F.q)[0]]).filter(x => x[1]).map(([o, r]) => `<button class="mkelse" data-prc="go" data-k="${esc(o.id)}"><b>${esc(o.name)} lo tiene a ${fmt(r[2])}</b><small>${esc(r[1])}</small></button>`).join('') : '';
    return bar + (R.length ? `<div class="mkgrid ${vwCls('p')}" ${vwAt('p')}>${R.slice(0, F.n).map(r => card(m, r, O, I)).join('')}</div>` : F.q.trim() || m.file ? `<p class="mut mknone">Sin resultados</p>${else1}` : '') + (off.length ? `<div class="mkout"><b>Sin stock en su web</b>${off.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : '');
  }
  function missing(l) { l.ox ||= index((l.out || []).map(o => ['', o[0], 0, 0, 0, '', o[1], -1])); const C = l.cats; return find(l.ox, F.q, F.top ? r => C[r[6]] && C[r[6]][0] === F.top : null).slice(0, 8).map(r => r[1]); }
  const cartBar = m => { const C = canAdd() ? items(m) : []; return C.length ? `<button class="mkcart" data-prc="list" data-k="${esc(m.id)}"><span>${Ic.list} ${C.length}</span><b>Ver mi lista</b><span>${fmt(total(m, C))}</span></button>` : ''; };
  // Encabezado y las dos partes de cada tienda: siempre en el mismo lugar
  const head = (m, v) => { const l = L[m.id] || {}, n = canAdd() ? items(m).length : 0; return `<div class="mkhead"><button class="mkback" data-prc="home" aria-label="Volver a las tiendas">${Ic.back}</button><span class="mkhl">${logo(m)}</span><h2>${esc(m.name)}</h2>${l.d ? `<button class="mkday ${l.busy ? 'spin' : ''}" data-prc="live"${l.busy ? ' disabled' : ''} aria-label="${l.busy ? 'Actualizando precios' : 'Actualizar precios'}">${IC.re}</button>` : ''}<button class="mkdots" data-prc="menu-m" data-k="${esc(m.id)}" aria-label="Opciones de ${esc(m.name)}">${Ic.dots}</button></div>${info(m)}` +
    (canAdd() ? `<div class="mkseg" role="tablist"><button role="tab" aria-selected="${v !== 'lista'}" class="${v !== 'lista' ? 'on' : ''}" data-prc="prods" data-k="${esc(m.id)}">${Ic.tag} Productos</button><button role="tab" aria-selected="${v === 'lista'}" class="${v === 'lista' ? 'on' : ''}" data-prc="list" data-k="${esc(m.id)}">${Ic.list} Mi lista<i data-mkn>${n || ''}</i></button></div>` : ''); };
  const hand = `<form class="cquick mkhand" data-prcf><input type="text" name="n" placeholder="Anotar algo más" aria-label="Producto" autocomplete="off">${money('<input type="text" name="p" inputmode="decimal" placeholder="Precio" aria-label="Precio">')}<button type="button" class="btn sec" data-prc="say" aria-label="Dictar">${Ic.mic}</button><button class="btn" aria-label="Sumar a mi lista">＋</button></form>`;
  const offersOf = m => (places().find(p => p.id === m.pid) || {}).offers || [];
  const vOffers = m => { const O = offersOf(m); return O.length ? `<div class="ofb"><h4>${Ic.flame} Precios y ofertas${canBuy() ? `<button class="btn sec sm" data-prc="of-edit">${Ic.pencil} Editar</button>` : ''}</h4>${O.map(o => offerCard(o, { esc, fmt, edit: canBuy(), add: canAdd() && (y => !items(m).some(x => x.k === 'of' + y.id)) })).join('')}</div>` : !m.file && canBuy() ? `<button class="btn sec wide mkus" data-prc="of-edit">${Ic.flame} Cargar sus precios u ofertas</button>` : ''; };
  const aiOn = () => !!(S().live && S().ai !== 0), loadOffers = (pl, pre) => openOffers({ edit: pl, pre, photo: pl && aiOn() && (() => ctx.ia({ pid: pl.id, name: pl.name })), openModal, toast, esc, fmt, uid, places, saveOffers: (id, neu, offers) => { seal(); const p = id ? places().find(x => x.id === id) : { id: uid(), every: 0, name: neu.name, ...(neu.cat ? { cat: neu.cat } : {}) }; S().places = id ? places().map(x => x === p ? { ...x, offers, ...(neu.ren ? { name: neu.name } : {}) } : x) : [...places(), { ...p, offers }]; choose(p.id, true); const m = provs().find(x => x.pid === p.id); if (m) keep({ m: m.id, v: '' }); ctx.backend().saveSettings(); render(); } });
  // Lista larga leída de una foto o PDF: se guarda compacta en el lugar y se ve como catálogo de esa tienda
  const loadList = (pl, pre) => openLista({ edit: pl, pre, openModal, toast, esc, places, addStock: L => ctx.addStock(L), saveList: (id, neu, rows, wipe) => {
    const p = id ? places().find(x => x.id === id) : { id: uid(), every: 0, name: neu.name, ...(neu.cat ? { cat: neu.cat } : {}) }, d = (pre && pre.date) || (pl && pl.lp && pl.lp.d) || day(new Date()), N = new Set(rows.map(x => norm(x.name))), lp = rows.length ? pack([...rows, ...(wipe ? [] : unpack(p.lp).filter(x => !N.has(norm(x.name))))], d) : null;
    const np = { ...p }; if (lp) np.lp = lp; else delete np.lp; const all = id ? places().map(x => x === p ? np : x) : [...places(), np]; if (JSON.stringify({ ...S(), places: all }).length > 6e5) { toast('Hay demasiadas listas guardadas. Borrá alguna vieja.'); return false; }
    seal(); S().places = id ? S().places.map(x => x.id === id ? np : x) : [...places(), np]; choose(p.id, true); const m = provs().find(x => x.pid === p.id); if (m) keep({ m: m.id, v: '' }); ctx.backend().saveSettings(); render(); } });
  const editOffers = id => { const m = provs().find(x => x.id === id); if (!m) return; const pid = placeOf(id); loadOffers(places().find(p => p.id === pid)); };
  const lpOf = m => (places().find(p => p.id === m.pid) || {}).lp, vList = m => { const l = lpOf(m); return l ? `<button class="lilk" data-prc="li-edit"${canBuy() ? '' : ' disabled'}>${Ic.file} <b>Su lista</b><span>${l.t.split('\n').length} precios · ${dm(l.d)}</span></button>` : ''; };
  function vStore(m) {
    const pk = F.pick && items(m).find(x => x.k === F.pick);
    return head(m, '') + (pk ? `<div class="mksave">Elegí cuál llevar: <b>${esc(pk.n)}</b></div>` : '') + (!m.file && canAdd() ? hand : '') + vOffers(m) + vList(m) +
      (m.file || paid(m).length ? `<input type="text" class="csearch" data-prcq value="${esc(F.q)}" placeholder="¿Qué producto buscás?" aria-label="Buscar producto" autocomplete="off">` : '') + `<div data-mkf>${filters(m)}</div><div data-prcr>${results(m)}</div><div data-mkcart>${cartBar(m)}</div>`;
  }
  // Lo que se compró en esta tienda dos veces o más (o en la única compra) y todavía no está en la lista
  function usual(m, I) {
    const Bs = m.pid ? (store.buys || []).filter(b => b.place === m.pid) : [], n = new Map(); Bs.forEach(b => new Set((b.lines || []).map(l => l.pid)).forEach(p => n.set(p, (n.get(p) || 0) + 1)));
    return (store.prods || []).filter(p => n.get(p.id) >= Math.min(2, Bs.length)).map(p => ({ p, r: lookup(m, p) })).filter(({ p, r }) => !I.some(x => x.pid === p.id || (r && x.k === r[0]) || norm(x.n) === norm(p.name)));
  }
  const sumOf = (m, x) => { const p = now(m, x); return p ? fmt(p * x.q) : 'Sin precio'; };
  const webOf = (m, x) => { const r = rowOf(m, x.k); return x.ep != null && r && Math.abs(r[2] - x.ep) > .5 ? `${m.file && !(r[8] && r[8].on) ? 'En la web' : 'Antes'} ${fmt(r[2])}` : ''; };
  function li(m, x, O) {
    const r = rowOf(m, x.k), p = now(m, x), ch = p ? cheaper(m, r ? [r[0], r[1], p, 0, r[4]] : [x.k, x.n, p, 0, x.kg ? 1 : 0], O) : null, k = esc(x.k), n = esc(x.n);
    return `<article class="mkc mkli ${x.ok ? 'ok' : ''}" data-mkc="${k}"><button class="mktk" data-prc="ok" data-k="${k}" aria-pressed="${!!x.ok}" aria-label="Ya lo tengo: ${n}">${photo(pic(m, r), catOf(m, r)[0])}<i class="cbox">${x.ok ? Ic.tick : ''}</i></button><div class="mkb"><div class="mkt">${n}</div>
      <label class="mkpr"><span>$</span><input type="text" data-mkp inputmode="decimal" value="${p ? esc((x.ep != null ? p : Math.round(p)).toLocaleString('es-AR', { maximumFractionDigits: 2 })) : ''}" placeholder="Precio" aria-label="Precio de ${n}"><small>${x.kg ? 'el kilo' : 'c/u'}</small></label><small class="mut" data-mkw>${webOf(m, x)}</small>${gone(m, x.k)}
      ${!r && m.file ? `<button class="mkch" data-prc="pick" data-k="${k}" aria-label="Elegir producto"><i>${Ic.search}</i><span> Elegir producto</span></button>` : ch ? `<button class="mkch" data-prc="swap" data-k="${k}" aria-label="Más barato en ${esc(short(ch.o))}: ${fmt(ch.r[2])}"><i>${Ic.bulb}</i><span> ${esc(short(ch.o))} <b>${fmt(ch.r[2])}</b>${dt(ch.r)}</span></button>` : ''}</div>
      <div class="mkr">${stepper(x, x.k)}<b class="mksum" data-mksum>${sumOf(m, x)}</b></div></article>`;
  }
  const tot = (m, C) => { const ok = C.filter(x => x.ok), none = C.filter(x => !now(m, x)).length; return `<div><small>En el carrito</small><b>${ok.length} de ${C.length}</b></div><div><small>Llevás</small><b>${fmt(total(m, ok))}</b></div><div><small>Toda la lista${none ? ` · ${none} sin precio` : ''}</small><b>${fmt(total(m, C))}</b></div>`; };
  const buyT = C => { const n = C.filter(x => x.ok).length; return n ? `Registrar (${n})` : `Registrar todo (${C.length})`; };
  function vCart(m) {
    const C = items(m), O = others(m), save = new Map(), us = usual(m, C), bk = cart(m).filter(x => x.off && (store.prods || []).some(p => p.id === x.pid && lacking(p))).length;
    C.forEach(x => { const p = now(m, x), r = rowOf(m, x.k), ch = p ? cheaper(m, r ? [r[0], r[1], p, 0, r[4]] : [x.k, x.n, p, 0, x.kg ? 1 : 0], O) : null; if (ch) { const s = save.get(ch.o.id) || { o: ch.o, n: 0, d: 0 }; s.n++; s.d += (p - ch.r[2]) * x.q; save.set(ch.o.id, s); } });
    return head(m, 'lista') + (C.length ? `<div class="mktots" data-mktot>${tot(m, C)}</div>` : '') + hand + (bk && !C.length ? `<button class="btn sec wide mkus" data-prc="unoff">${Ic.undo} Volver a traer lo que falta (${bk})</button>` : '') + (us.length ? `<button class="btn sec wide mkus" data-prc="usual">${Ic.receipt} Sumar lo que solés comprar (${us.length})</button>` : '') +
      [...save.values()].map(s => `<div class="mksave">${Ic.bulb} En ${esc(s.o.name)}, ${s.n === 1 ? 'un producto' : s.n + ' productos'} de esta lista te ${s.n === 1 ? 'sale' : 'salen'} <b>${fmt(s.d)}</b> menos</div>`).join('') +
      (C.length ? `${vwBar(C.length, 'l')}<div class="mkgrid ${vwCls('l')}" ${vwAt('l')}>${C.map(x => li(m, x, O)).join('')}<button class="mkc mkplus" data-prc="prods" data-k="${esc(m.id)}">＋<small>Sumar productos</small></button></div><div class="mkfloat"><button class="mkfd" data-prc="clear" data-k="${esc(m.id)}">${Ic.trash} Vaciar</button>${canBuy() ? `<button class="mkfb" data-prc="buy" data-mkbuy>${buyT(C)}</button>` : ''}</div>` : `<div class="empty"><div class="ei">${Ic.list}</div><h3>Tu lista está vacía</h3><button class="btn" data-prc="prods" data-k="${esc(m.id)}">Ver productos</button></div>`);
  }
  function view() { wantAll(); const m = mk(); if (m && F.m !== m.id) reset({ m: m.id }); fresh(m); return `<div class="prc">${!m ? vHome() : st().v === 'lista' && canAdd() ? vCart(m) : vStore(m)}</div>`; }

  // Para Ajustes: las tiendas, para editarlas y ordenarlas
  function admin() {
    return `<div class="cmpt">${tip('Comercios', 'Tocá para editar. Mantené apretado para mover.')}</div><div class="mkadm">${grouped(provs(), m => `<button class="mkprov" data-pv="${esc(m.id)}" data-prc="edit-m" data-k="${esc(m.id)}">${logo(m)}<span><b>${esc(m.name)}</b><small>${(EVERY.find(e => +e[0] === (m.every || 0)) || EVERY[0])[1]}</small></span></button>`)}<button class="mknew" data-prc="pick-m">＋ Agregar o quitar</button></div>`;
  }

  /* ---------- editar proveedor ---------- */
  const shrink = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, 240 / i.width, 120 / i.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .85)); }; i.onerror = () => no(new Error('No es una foto')); i.src = u; });
  // Elegir supermercados: un toque agrega y otro quita. Lo que no está se agrega con el nombre escrito
  function pick() {
    const all = provs(true), N = new Map(all.map(m => [norm(m.name), m])), items = [...KNOWN.map(k => ({ key: k.id, name: (all.find(m => m.id === k.id) || k).name, g: k.file ? 'p' : 'm', m: all.find(m => m.id === k.id) || k, s: k.addr || '' })), ...MORE.map(([id, name, site, g, s]) => { const m = g === 'b' ? null : all.find(x => x.cat === id) || N.get(norm(name)); return { key: m ? m.id : 'c:' + id, name: m ? m.name : name, g, m: m || { name, cat: id }, s: s || '', neu: m ? null : { name, site, cat: id } }; })];
    const has = new Set(items.map(x => x.key)); all.filter(m => !has.has(m.id)).forEach(m => items.unshift({ key: m.id, name: m.name, g: 'o', m, s: m.addr || '' })); let el;
    const sees = k => provs().some(m => m.id === k), tile = (x, i) => { const on = sees(x.key); return `<button type="button" class="${on ? 'on' : ''}" data-i="${i}" aria-pressed="${on}">${x.g === 'o' && canBuy() ? `<em data-ed aria-label="Editar">${Ic.pencil}</em>` : ''}${logo(x.m)}<b>${esc(x.name)}</b><i>${on ? Ic.tick : '＋'}</i></button>`; };
    const full1 = n => items.some(x => norm(x.name) === norm(n));
    const draw = () => { const t = el.querySelector('[data-sq]').value.trim(), w = norm(t).split(/\s+/).filter(Boolean), L = items.map((x, i) => [x, i]).filter(([x]) => w.every(y => norm(x.name + ' ' + x.s).includes(y)));
      el.querySelector('[data-cat]').innerHTML = (L.length ? vwBar(L.length, 'k', '', ['comercio', 'comercios']) + `<div class="mkcgs ${vwCls('k')}" ${vwAt('k')}>` : '') + [['o', 'Los míos', ''], ...GROUPS].map(([g, n, d]) => { const G = L.filter(([x]) => x.g === g); return G.length ? `<div class="mkcg">${d ? `<div class="fld tipl"><h4>${n} <button type="button" class="ii" data-tip aria-label="Más info">i</button></h4><div class="hnt tip hid">${d}</div></div>` : `<h4>${n}</h4>`}<div class="mkct">${G.map(([x, i]) => tile(x, i)).join('')}</div></div>` : ''; }).join('') + (L.length ? '</div>' : '') + (canBuy() && t && !full1(t) ? `<button type="button" class="btn sec wide" data-other>＋ Agregar “${esc(t)}”</button>` : '') || '<p class="mut">Sin resultados.</p>'; };
    const add = o => { seal(); const p = { id: uid(), every: 0, ...o }; S().places = [...places(), p]; choose(p.id, true); return p; };
    openModal({
      title: 'Agregar comercios', body: `<input type="search" class="svq" data-sq placeholder="Buscar: Coto, Toledo, verdulería…" aria-label="Buscar supermercado" autocomplete="off"><div data-cat></div>${canBuy() ? `<button type="button" class="btn sec wide cmt" data-hand>${Ic.pencil} Agregar otro a mano</button>` : ''}`,
      onOpen: x => {
        el = x; draw(); el.querySelector('[data-sq]').addEventListener('input', draw);
        el.addEventListener('click', e => {
          if (e.target.closest('[data-hand]')) { const t = el.querySelector('[data-sq]').value.trim(); setTimeout(() => edit('', full1(t) ? '' : t, null, true), 0); return; }
          if (e.target.closest('[data-other]')) { const i = el.querySelector('[data-sq]'), p = add({ name: i.value.trim() }); items.unshift({ key: p.id, name: p.name, g: 'o', m: p, s: '' }); i.value = ''; draw(); toast(`${p.name} agregado`); render(); return; }
          const b = e.target.closest('[data-i]'); if (!b) return; const y = items[+b.dataset.i], on = !sees(y.key); if (e.target.closest('[data-ed]')) { setTimeout(() => edit(y.key, '', null, true), 0); return; } if (y.g === 'b') { if (!canBuy()) { toast('No tenés permiso para agregar tiendas nuevas'); return; } setTimeout(() => edit('', '', { cat: y.neu.cat, name: y.name }, true), 0); return; }
          if (on && y.neu) { if (!canBuy()) { toast('No tenés permiso para agregar tiendas nuevas'); return; } const { name, site, cat } = y.neu, p = add({ name, cat, ...(site ? { site } : {}) }); y.key = p.id; y.m = p; y.neu = null; } else choose(y.key, on);
          b.outerHTML = tile(y, +b.dataset.i); if (!on) toast(`${y.name} quitado. Tus compras quedan.`); render();
        });
      },
      actions: [{ label: 'Listo', fn: () => { } }]
    });
  }
  function edit(id, name0, kind, back) {
    const old = id ? provs(true).find(x => x.id === id || x.pid === id) : null, k = old && KNOWN.find(x => x.id === old.id), pl = old && places().find(p => p.id === old.pid); let pict = pl && pl.logo || '';
    const rub0 = old ? rubro(old) : kind ? kind.cat : kindOf(name0 || '') || 'super', RUBF = fld('Rubro', `<select class="csel" name="rub">${RUBROS.map(r => `<option value="${r[0]}"${r[0] === rub0 ? ' selected' : ''}>${r[1]}</option>`).join('')}</select>`), save = L2 => { seal(); S().places = L2; ctx.backend().saveSettings(); render(); };
    openModal({
      title: old ? 'Editar tienda' : kind ? `${kind.name}: ¿cómo se llama?` : 'Nueva tienda',
      body: '<div class="two">' + fld('Nombre', `<input type="text" name="name" value="${esc(old ? old.name : name0 || '')}" placeholder="${kind ? esc(`Ej.: ${kind.name} Don José`) : ''}" autocomplete="off">`) + RUBF + '</div>' + `<div class="mkedl"><span data-mkpv>${old ? logo(old) : kind ? logo({ name: kind.name, cat: kind.cat }) : ''}</span><label class="btn sec sm">Cambiar logo<input type="file" accept="image/*" data-mklogo></label></div><div class="two c4">` + fld('Dirección', inp('addr', old ? old.addr || '' : '')) + fld('WhatsApp', `<input type="text" name="wa" inputmode="tel" value="${esc(old ? old.wa || '' : '')}">`) + fld('Teléfono', `<input type="text" name="tel" inputmode="tel" value="${esc(old ? old.tel || '' : '')}">`) + fld('Mail', `<input type="text" name="mail" inputmode="email" value="${esc(old ? old.mail || '' : '')}">`) + fld('Página web', inp('site', old ? old.site || '' : '')) + '</div>' + fld('¿Cada cuánto vas?', chips('every', EVERY, String(old ? old.every || 0 : 0))),
      onOpen: el => el.querySelector('[data-mklogo]').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { pict = await shrink(f); el.querySelector('[data-mkpv]').innerHTML = logo({ name: '', logo: pict }); } catch (x) { toast('No pude leer esa foto'); } }),
      actions: [old && { label: 'Eliminar', cls: 'danger', fn: () => { choose(old.id, false); render(); toast(`${old.name} eliminado. Tus compras quedan.`); } }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(), site = safeUrl(gv(el, 'site')), wa = gv(el, 'wa').trim(); if (!name) { toast('Poné un nombre'); return false; } if (kind && norm(name) === norm(kind.name)) { toast('Ponele un nombre propio, así podés tener más de una'); return false; }
          if (site === null) { toast('Revisá la página web'); return false; } if (wa && !waLink(wa)) { toast('Revisá el WhatsApp'); return false; } const mail = gv(el, 'mail').trim(), tel = gv(el, 'tel').trim(), rub = gv(el, 'rub'); if (mail && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(mail)) { toast('Revisá el mail'); return false; }
          if (provs(true).some(x => (!old || x.id !== old.id) && norm(x.name) === norm(name))) { toast('Ya existe. Si lo quitaste, volvé a tocarlo en Agregar comercio.'); return false; }
          const x = { ...(pl || {}), id: pl ? pl.id : uid(), name, every: +(gc(el, 'every') || 0), wa, site, addr: gv(el, 'addr').trim(), tel, mail, ...(pict ? { logo: pict } : {}), ...(k ? { src: k.id } : {}), ...(kind ? { cat: kind.cat } : {}), ...(!old || rub !== rub0 ? { cat: rub } : {}) };
          if (k) ['wa', 'site', 'addr'].forEach(f => { if (x[f] === (k[f] || '')) x[f] = ''; });   // lo oficial no se copia: si cambia, se actualiza solo
          if (old && !k && !pl) S().mkts = (S().mkts || []).filter(y => y.id !== old.id);
          save(pl ? places().map(p => p === pl ? x : p) : [...places(), x]); if (back) setTimeout(pick, 0);
        }
      }].filter(Boolean)
    });
  }

  /* ---------- acciones ---------- */
  const $ = s => document.querySelector(s);
  const paint = () => { const m = mk(), o = $('[data-prcr]'); if (!m || !o) return; o.innerHTML = results(m); };
  const paintF = () => { const m = mk(), f = $('[data-mkf]'); if (!f) return; const x = [...f.children].map(c => c.scrollLeft); f.innerHTML = filters(m); [...f.children].forEach((c, i) => { c.scrollLeft = x[i] || 0; }); paint(); };
  // Al sumar o quitar se redibuja solo esa tarjeta, para no perder el lugar en la pantalla
  function changed(k) { const m = mk(), c = document.querySelector(`[data-mkc="${CSS.escape(k)}"]`), I = items(m), n = $('[data-mkn]'); if (n) n.textContent = I.length || ''; if (!c) { render(); return; }
    if (st().v === 'lista') { const x = I.find(i => i.k === k); if (!x) { render(); return; } c.outerHTML = li(m, x, others(m)); totals(m, I); return; } c.outerHTML = card(m, rowOf(m, k), null, I); $('[data-mkcart]').innerHTML = cartBar(m); }
  function totals(m, I) { const t = $('[data-mktot]'), b = $('[data-mkbuy]'); if (t) t.innerHTML = tot(m, I); if (b) b.textContent = buyT(I); }
  const change = (k, dir) => { const m = mk(), x = items(m).find(i => i.k === k); if (!x) return; const q = r3(x.q + dir * (x.kg ? .5 : 1)); put(m, k, q > 0 ? { q } : null); changed(k); };
  const item = (r, q) => ({ k: r[0], n: r[1], p: r[2], q, ...(r[4] ? { kg: 1 } : {}) });
  // Anota un producto escrito o dictado en la lista de la tienda
  function note(m, n, q, p, kg) { const k = 'm' + norm(n), x = items(m).find(c => c.k === k || norm(c.n) === norm(n)); if (x) put(m, x.k, { q: r3(x.q + q), ...(p ? { ep: p } : {}) }); else putCart(m, [...cart(m), { k, n, p, q, ...(kg ? { kg: 1 } : {}) }]); }
  const ACT = {
    live: () => { const m = mk(); live(m).then(() => render()); render(); },
    say: () => { const m = mk(); openDictado({ esc, fmt, toast, title: 'Dictar mi lista', label: 'Sumar a mi lista', ok: L => { L.forEach(x => note(m, x.unit === 'un' || x.unit === 'kg' ? x.name : `${x.name} ${fmtSize(x)}`, x.q, x.p, x.unit === 'kg' && x.size === 1)); render(); } }); },
    home: () => { setSt({ m: '', v: '' }); window.scrollTo(0, 0); }, m: b => { const m = provs().find(x => x.id === b.dataset.k); reset({ m: b.dataset.k, pick: '' }); setSt({ m: b.dataset.k, v: m && canAdd() && items(m).length ? 'lista' : '' }); window.scrollTo(0, 0); },
    list: b => { F.pick = ''; setSt({ m: b.dataset.k, v: 'lista' }); window.scrollTo(0, 0); }, prods: b => { reset({ m: b.dataset.k, pick: '' }); setSt({ m: b.dataset.k, v: '' }); window.scrollTo(0, 0); },
    ok: b => { const m = mk(), x = items(m).find(i => i.k === b.dataset.k); if (x) { put(m, x.k, { ok: x.ok ? 0 : 1 }); changed(x.k); } },
    pick: b => { const m = mk(), x = items(m).find(i => i.k === b.dataset.k); if (!x) return; reset({ m: m.id, q: x.n, pick: x.k }); setSt({ v: '' }); window.scrollTo(0, 0); },
    usual: () => { const m = mk(), I = items(m), N = usual(m, I).map(({ p, r }) => ({ k: r ? r[0] : 'p' + p.id, n: r ? r[1] : full(p.name, p), p: r ? r[2] : 0, q: 1, pid: p.id, ...((r ? r[4] : p.unit === 'kg') ? { kg: 1 } : {}) })), ids = new Set(N.map(x => x.pid)); putCart(m, [...cart(m).filter(x => !ids.has(x.pid)), ...N]); render(); },
    mine: () => { Object.assign(F, { mine: !F.mine, n: STEP }); paintF(); }, of: () => { Object.assign(F, { of: !F.of, n: STEP }); paintF(); }, top: b => { const t = b.dataset.k; Object.assign(F, { top: F.top === t ? '' : t, sub: '', brand: '', n: STEP }); paintF(); }, sub: b => { const t = b.dataset.k; Object.assign(F, { sub: F.sub === t ? '' : t, brand: '', n: STEP }); paintF(); },
    refresh: b => { const m = provs().find(x => x.id === b.dataset.k) || mk(), p = load(m, true); render(); p.then(() => render()); },
    add: b => { const m = mk(), k = b.dataset.k, r = rowOf(m, k); if (!r) return; const pk = F.pick && items(m).find(x => x.k === F.pick);
      if (pk) { putCart(m, [...cart(m).filter(x => x.k !== pk.k && x.k !== k && (!pk.pid || x.pid !== pk.pid)), { ...item(r, pk.q), ...(pk.pid ? { pid: pk.pid } : {}) }]); reset({ pick: '' }); setSt({ v: 'lista' }); window.scrollTo(0, 0); return; }
      addItem(m, item(r, 1)); changed(k); },
    'li-edit': () => { const m = mk(), p = m && places().find(x => x.id === m.pid); if (p && canBuy()) loadList(p); }, less: b => change(b.dataset.k, -1), more: b => change(b.dataset.k, 1), 'new-m': () => edit(), 'edit-m': b => edit(b.dataset.k), 'pick-m': () => pick(), 'of-edit': () => { const m = mk(); if (m) editOffers(m.id); }, 'menu-m': b => menuM(b.dataset.k), grp: b => { C.g = b.dataset.k; render(); }, 'of-add': b => { const m = mk(), o = offersOf(m).find(x => x.id === b.dataset.k); if (o) { addItem(m, { k: 'of' + o.id, n: o.name + (o.items.length && !o.pick ? ` (${o.items.join(', ')})`.slice(0, 160) : ''), p: o.p, q: 1, ...(o.u === 'kg' ? { kg: 1 } : {}) }); toast('En tu lista'); render(); } },
    go: b => { reset({ m: b.dataset.k, q: b.dataset.n || F.q, pick: '' }); setSt({ m: b.dataset.k, v: '' }); window.scrollTo(0, 0); },
    swap: b => {
      const m = mk(), x = items(m).find(c => c.k === b.dataset.k), r0 = x && rowOf(m, x.k), ch = x && cheaper(m, r0 ? [r0[0], r0[1], now(m, x), 0, r0[4]] : [x.k, x.n, now(m, x), 0, x.kg ? 1 : 0], others(m)); if (!ch) return;
      openModal({ title: `${ch.o.name}: ${fmt(ch.r[2])}`, body: `<p>${esc(ch.r[1])}</p><p class="mut">Acá: ${fmt(now(m, x))} · ${esc(x.n)}</p>`, actions: [{ label: 'Dejarlo acá', cls: 'sec', fn: () => { } }, { label: 'Pasarlo a esa lista', fn: () => { const y = items(ch.o).find(c => c.k === ch.r[0]); put(m, x.k, null); if (y) put(ch.o, y.k, { q: r3(Math.max(y.q, x.q)) }); else putCart(ch.o, [...cart(ch.o).filter(c => !x.pid || c.pid !== x.pid), { ...item(ch.r, x.q), ...(x.pid ? { pid: x.pid } : {}) }]); render(); toast('Pasado a ' + ch.o.name); } }] });
    },
    unoff: () => { const m = mk(); putCart(m, cart(m).filter(x => !x.off)); render(); },
    clear: b => { const m = provs().find(x => x.id === b.dataset.k); if (!m) return; openModal({ title: `¿Vaciar la lista de ${esc(m.name)}?`, body: '', actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Vaciar', cls: 'danger', fn: () => { putCart(m, items(m).filter(x => x.pid).map(x => ({ ...x, off: 1, ok: 0 }))); render(); } }] }); },
    buy: () => {
      // Se registra lo tildado (o todo, si no se tildó nada); lo demás queda en la lista
      const m = mk(), I = items(m), T = I.some(x => x.ok) ? I.filter(x => x.ok) : I, keys = new Set(T.map(x => x.k));
      // Solo el código de barras real va a la compra: el de la Cooperativa es interno
      buy(null, { place: m.pid, newPlace: { name: m.name, every: 0, ...(m.like ? { src: m.id } : {}) }, lines: T.map(x => ({ pid: x.pid || '', name: x.n, q: x.q, p: now(m, x), kg: !!x.kg, bc: /^\d{8,14}$/.test(x.k) ? x.k : '' })), done: () => { putCart(m, cart(m).filter(x => !x.off && !keys.has(x.k))); keep({ m: '', v: '' }); } });
    }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-prc]'); if (b && ACT[b.dataset.prc]) ACT[b.dataset.prc](b); });
  let ct = 0; document.addEventListener('input', e => { if (!e.target.matches('[data-cmpq]')) return; C.q = e.target.value; clearTimeout(ct); ct = setTimeout(() => { const o = $('[data-cmpr]'); if (o) o.innerHTML = homeBody(); }, 160); });
  document.addEventListener('input', e => { if (!e.target.matches('[data-prcq]')) return; F.q = e.target.value; F.n = STEP; F.brand = ''; paint(); });
  // Cantidad y precio escritos a mano: se actualizan los totales sin redibujar la tarjeta, para no cerrar el teclado
  document.addEventListener('input', e => {
    const t = e.target, isQ = t.matches('[data-mkq]'); if (!isQ && !t.matches('[data-mkp]')) return; const c = t.closest('[data-mkc]'), m = mk(), k = c && c.dataset.mkc; if (!m || !k) return; const v = Math.max(0, plata(t.value));
    if (isQ) { if (!v) return; put(m, k, { q: r3(v) }); } else put(m, k, { ep: t.value.trim() ? v : undefined });
    const I = items(m), x = I.find(i => i.k === k), s = c.querySelector('[data-mksum]'), w = c.querySelector('[data-mkw]'); if (s) s.textContent = sumOf(m, x); if (w) w.textContent = webOf(m, x); totals(m, I); const cb = $('[data-mkcart]'); if (cb) cb.innerHTML = cartBar(m);
  });
  document.addEventListener('change', e => { if (e.target.matches('[data-mkbrand]')) { F.brand = e.target.value; F.n = STEP; paint(); } });
  // Si una foto o un logo no carga, queda el dibujo o el nombre
  document.addEventListener('error', e => { const i = e.target; if (!i.matches || !i.matches('img[data-mkerr]')) return; if (i.parentElement && i.parentElement.classList.contains('mklogo')) { const b = document.createElement('b'); b.textContent = ini(i.alt); i.replaceWith(b); } else i.remove(); }, true);
  // Sigue mostrando productos al bajar, sin botón
  addEventListener('scroll', () => { const g = $('.mkgrid'), m = mk(); if (!g || !m || st().v === 'lista' || !$('[data-prcr]') || g.getBoundingClientRect().bottom > innerHeight + 900) return; const R = source(m); if (F.n >= R.length) return; const O = others(m), I = items(m); g.insertAdjacentHTML('beforeend', R.slice(F.n, F.n + STEP).map(r => card(m, r, O, I)).join('')); F.n += STEP; }, { passive: true });
  // Mantener apretada una tienda para moverla, en el inicio o en Ajustes
  holdDrag({ item: '[data-pv]', key: 'pv', can: canBuy, tap: id => { if (document.querySelector('.mkhome')) menuM(id); else edit(id); }, save: ids => { seal(); const I = [...ids], all = provs().map(m => m.id); S().provOrd = all.map(x => ids.includes(x) ? I.shift() : x); ctx.backend().saveSettings(); }, done: render });
  // Mi lista: apretado y arrastrado cambia el orden
  holdDrag({ item: '.mkli', key: 'mkc', can: canAdd, tap: () => { }, save: ids => keep({ cord: { ...(st().cord || {}), [key(mk())]: ids } }), done: render });
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-prcf]')) return; e.preventDefault(); const n = e.target.n.value.trim(), p = Math.max(0, plata(e.target.p.value)); if (!n) return; document.activeElement.blur();
    note(mk(), n, 1, p); render(); toast('Sumado a tu lista');
  });
  const prodPhoto = p => { for (const m of KNOWN) { const r = p.ean && rowOf(m, p.ean); if (r) return photo(pic(m, r), catOf(m, r)[0]); } return photo('', p.cat); };
  // Para Registrar compra: tiendas conocidas que todavía no son un lugar cargado, y cuál es la del ticket
  const known = () => provs().filter(m => m.like && !m.pid).map(m => ({ id: 'k:' + m.id, name: m.name, src: m.id }));
  const storeAny = src => { const m = provs(true).find(x => x.id === src); return m ? { id: m.pid || 'k:' + m.id, name: m.name, src: m.id } : null; };
  const storeOf = src => { const m = provs().find(x => x.id === src); return m ? m.pid || 'k:' + m.id : ''; };
  const openList = pid => { const m = provs().find(x => x.pid === pid); keep(m ? { m: m.id, v: 'lista' } : { m: '', v: '' }); };
  // Para cargar el stock desde la lista de una tienda
  const get = id => provs().find(m => m.id === id), stores = () => provs().map(m => ({ id: m.id, name: m.name, logo: logo(m) }));
  const ready = async id => { const m = get(id) || refs().find(x => x.id === id); if (m && m.file && !(L[id] && L[id].rows)) { if (L[id] && L[id].busy) { for (let i = 0; i < 100 && L[id].busy; i++) await new Promise(r => setTimeout(r, 200)); } else await load(m); } };
  const sizeOf = r => { if (r[4]) return { size: 1, unit: 'kg' }; const z = parts(r[1]).z.match(/^(\d+)(g|ml|u)$/); if (!z) return { size: 1, unit: 'un' }; return z[2] === 'u' ? { size: +z[1], unit: 'un' } : z[2] === 'ml' && +z[1] >= 1000 ? { size: +z[1] / 1000, unit: 'l' } : { size: +z[1], unit: z[2] }; };
  // Además de la lista de la tienda: lo que hoy no tiene stock en su web y lo que tienen las demás (con la tienda y el precio de referencia, que no se guarda)
  const browse = () => { const R = refs(); return R.find(m => m.id === 'changomas') || R[0]; };   // el que se recorre por categorías en las tiendas sin lista
  const rest = () => Promise.all(refs().map(m => ready(m.id).catch(() => { })));
  const search = (id, t, n, top, sub) => {
    const m = get(id), l = (m && L[id]) || {}, ix = m && ixOf(m), byTop = C => top ? r => { const c = C[r[6]]; return c && c[0] === top && (!sub || c[1] === sub); } : null, code = r => /^\d{8,14}$/.test(r[0]) ? r[0] : '', out = [], names = new Set(), codes = new Set();
    const add = (o, r, kind) => { const k = norm(r[1]), c = code(r); if ((kind && names.has(k)) || (c && codes.has(c))) return; names.add(k); if (c) codes.add(c); out.push([o, r, kind]); };
    if (ix) {
      const C = eff(m).cats, a = rank(ix, t, byTop(C)); a.full.forEach(r => add(m, r, ''));
      if (t) { let b = { full: [], part: [] }; if (l.rows) { l.ox ||= index((l.out || []).map(o => ['', o[0], 0, 0, 0, '', o[1], -1])); b = rank(l.ox, t, byTop(l.cats)); } b.full.forEach(r => add(m, r, 'out')); [...a.part.map(x => [x[0], x[1], '']), ...b.part.map(x => [x[0] - .5, x[1], 'out'])].sort((x, y) => y[0] - x[0]).forEach(x => add(m, x[1], x[2])); }
    }
    const O = refs().filter(o => o.id !== id && L[o.id] && L[o.id].rows), b0 = browse(), more = m && !m.file ? O.filter(o => t || (b0 && o.id === b0.id)) : t ? O : [];
    if (m && !m.file || t) {
      const mine = t ? index(out.map(x => x[1])) : null, push = (o, r) => { if (mine) { if (match(r, mine)) return; const x = index([r]).all[0], z = r[4] ? 'kg' : x.z; mine.all.push(x); if (z) (mine.z.get(z) || mine.z.set(z, []).get(z)).push(x); } add(o, r, 'ref'); };
      const K = more.filter(o => !top || eff(o).cats.some(c => c[0] === top)).map(o => [o, rank(ixOf(o), t, byTop(eff(o).cats))]); K.forEach(([o, x]) => (t ? x.full.slice(0, 60) : x.full).forEach(r => push(o, r))); if (t) K.forEach(([o, x]) => x.part.slice(0, 15).forEach(y => push(o, y[1])));
    }
    const busy = !!(m && (m.file ? !ix && !l.err : refs().some(o => !(L[o.id] && (L[o.id].rows || L[o.id].err)))));
    return { busy, total: out.length, rows: out.slice(0, n).map(([o, r, kind]) => { const e = eff(o) || {}, c = (e.cats && e.cats[r[6]]) || ['', '']; return { name: r[1], p: kind ? 0 : r[2], note: kind === 'out' ? 'Sin precio hoy' : kind === 'ref' && !o.blind ? `${o.name} ${fmt(r[2])}` : '', ean: code(r), ...sizeOf(r), cat: c[0], brand: (e.brands && e.brands[r[7]]) || '', photo: photo(pic(o, r), c[0]) }; }) };
  };
  const catsFor = (id, top) => { const m = get(id), b = m && !m.file && browse(), l = m && ((b && eff(b)) || eff(m)); if (!l || !l.rows) return { tops: [], subs: [] }; const x = catsIn(l, top); return { tops: x.tops.map(t => [t, `${emo(t)} ${esc(t)}`]), subs: x.subs }; };
  // Qué producto puede ser algo dictado: primero lo que hay en stock, después las listas. sure: coincide lo bastante como para elegirlo solo
  const guess = x => {
    const t = full(x.name, x), n = parts(x.name).w.length, ps = store.prods || [], by = new Map(ps.map(p => [p.id, p])), ix = index(ps.map(p => [p.id, full([p.name, p.brand].filter(Boolean).join(' '), p), 0, 0, p.unit === 'kg' ? 1 : 0])), al = ps.filter(p => norm(p.name) === norm(x.name) || (p.alias || []).includes(norm(x.name)));
    const a = rank(ix, t), S0 = [...new Set([...al, ...a.full.map(r => by.get(r[0])), ...a.part.slice(0, 2).map(y => by.get(y[1][0]))])].slice(0, 5), out = S0.map((p, i) => ({ kind: 'stock', pid: p.id, name: p.name, sure: al.includes(p) || (i < a.full.length && (n > 1 || a.full.length === 1)) })), seen = new Set(S0.map(p => norm(p.name))), codes = new Set(S0.map(p => p.ean).filter(Boolean));
    const L1 = []; for (const m of refs()) { const e = eff(m); if (!e || !e.ix) continue; const k = rank(e.ix, t), few = n > 1 && k.full.length <= 3; [...k.full.slice(0, 4).map(r => [r, few]), ...k.part.slice(0, 2).map(y => [y[1], false])].forEach(([r, sure]) => { const c = /^\d{8,14}$/.test(r[0]) ? r[0] : '', w = norm(r[1]); if (seen.has(w) || (c && codes.has(c))) return; seen.add(w); if (c) codes.add(c); L1.push({ kind: 'list', sid: m.blind ? '' : m.id, store: m.blind ? '' : m.name, name: r[1], p: m.blind ? 0 : r[2], ean: c, ...sizeOf(r), cat: catOf(m, r)[0], brand: (e.brands && e.brands[r[7]]) || '', sure }); }); }
    return [...out, ...L1.sort((p, q) => q.sure - p.sure).slice(0, 8)];
  };
  const placeOf = id => { const m = get(id); if (!m) return ''; if (m.pid) return m.pid; const p = { id: uid(), name: m.name, every: 0, ...(m.like ? { src: m.id } : {}) }; seal(); S().places = [...places(), p]; ctx.backend().saveSettings(); return p.id; };
  return { useBlocks: (f, b) => { blk = f; blkBtn = b; }, vwBar, vwCls, vwAt, aiOn, loadOffers, loadList, bridge: () => S().live || '', storeLike: n => { const t = norm(n || ''); return t ? (provs(true).find(m => norm(m.name) === t) || provs(true).find(m => alike(m.name, n) > .75) || {}).id || '' : ''; }, storeAny, isHome: () => !get(st().m), seal, user: f => { user = f; }, myPlaces, pick, view, admin, edit, stores, ready, rest, guess, search, catsFor, placeOf, openList, known, storeOf, photo: prodPhoto, warm: () => { if ((store.prods || []).some(p => p.ean)) wantAll(); }, home: () => keep({ m: '', v: '' }) };
}
