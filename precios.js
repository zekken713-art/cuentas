// Categoría "Precios" de Compras: proveedores, productos de cada tienda y la lista que pasa a "Registrar compra".
import { norm, plata } from './compras.js';

const RAW = 'https://raw.githubusercontent.com/zekken713-art/cuentas/precios/';
// Tiendas conocidas, con sus datos oficiales. Sin "file" = no publica precios online: se cargan a mano.
const KNOWN = [
  { id: 'changomas', name: 'Changomas', logo: 'https://www.masonline.com.ar/pwa/icons/Logo_MasOnline-180x180.png', wa: '5491127228644', site: 'https://www.masonline.com.ar/', file: 'changomas.json', like: /chan?go ?mas|masonline/, item: k => `https://www.masonline.com.ar/${k}?_q=${k}&map=ft` },
  { id: 'coope', name: 'Cooperativa Obrera', logo: 'https://www.lacoopeencasa.coop/assets/img/compartido/cooperativaobrera/logo_col_en_defensa.png', wa: '542914062914', site: 'https://www.lacoopeencasa.coop/', file: 'coope.json', like: /cooperativa|coope\b/, item: (k, n) => `https://www.lacoopeencasa.coop/producto/${norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/${k.slice(1)}` },
  { id: 'makro', name: 'Makro', logo: 'https://makro-com-ar.b-cdn.net/wp-content/uploads/2024/02/Makro-Logo-Heade.png', wa: 'https://www.whatsapp.com/channel/0029VaMG9ot11ulS6EusU60K', site: 'https://makro.com.ar/ofertas/', like: /makro/ }
];
const FRESH = 432e5, STEP = 40;
const r3 = n => Math.round(n * 1000) / 1000;
const EMO = [[/almac/, '🥫'], [/bebida/, '🥤'], [/fresco/, '🧀'], [/fruta|verdura/, '🥬'], [/carn|pesc/, '🥩'], [/congel/, '🧊'], [/pan/, '🥖'], [/desayun|merienda/, '☕'], [/limpieza/, '🧽'], [/perfum/, '🧴'], [/farmacia/, '💊'], [/beb/, '🍼'], [/mascota/, '🐾'], [/hogar|casa/, '🏠'], [/festiv/, '🎄']];
const emo = t => (EMO.find(e => e[0].test(norm(t))) || [0, '🛒'])[1];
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
export function find(ix, text, only) {
  const base = only ? ix.all.filter(x => only(x.r)) : ix.all, { w, z } = parts(text), raw = norm(text), nums = z ? [] : (raw.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.'));
  if (!raw) return base.map(x => x.r); if (/^\d{8,14}$/.test(raw)) return base.filter(x => x.r[0] === raw).map(x => x.r);
  if (!w.length && !z) return base.filter(x => x.n.includes(raw)).map(x => x.r);
  const hit = (x, a) => x.w.some(b => same(a, b)) ? 2 : (a.length < 4 ? x.w.some(b => b.startsWith(a)) : x.n.includes(stem(a))) ? 1 : 0;
  const out = []; for (const x of base) { let s = 0; if (!w.every(a => { const h = hit(x, a); s += h; return h; })) continue; out.push([s * 2 + nums.filter(n => x.n.replace(/,/g, '.').includes(n)).length * 6 + (w[0] && x.w[0] && x.w[0].startsWith(stem(w[0])) ? 3 : 0) - x.w.length * .1, x]); }
  const exact = z ? out.filter(([, x]) => x.z === z) : []; return (exact.length ? exact : out).sort((a, b) => b[0] - a[0]).map(([, x]) => x.r);
}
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
  const EDIT = ['name', 'logo', 'wa', 'site', 'addr'];
  function provs(all) {
    const used = new Set(), off = S().provOff || [];
    const known = KNOWN.map(k => { const p = places().find(x => !used.has(x.id) && isOf(k, x)); if (p) used.add(p.id); const o = { ...k, pid: p ? p.id : '', every: p ? p.every || 0 : 0, addr: '' }; if (p) EDIT.forEach(f => { if (p[f]) o[f] = p[f]; }); return o; }).filter(k => all || k.pid || !off.includes(k.id));
    return [...known, ...places().filter(p => !used.has(p.id)).map(p => ({ ...p, pid: p.id })), ...(S().mkts || []).filter(m => !places().some(p => norm(p.name) === norm(m.name))).map(m => ({ ...m, pid: '' }))];
  }
  const mk = () => provs().find(m => m.id === st().m);
  const short = m => m.id === 'coope' ? 'Coope' : m.name;
  const logo = (m, c = '') => m.logo ? `<img class="mklogo ${c}" src="${esc(m.logo)}" alt="${esc(m.name)}" referrerpolicy="no-referrer" data-mkerr>` : `<b class="mkname ${c}">${esc(m.name)}</b>`;
  const links = m => { const w = waLink(m.wa); return `<div class="mklinks">${w ? `<a class="wa" href="${esc(w)}" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(m.name)}">${WA}</a>` : ''}${m.site ? `<a href="${esc(m.site)}" target="_blank" rel="noopener" aria-label="Página de ${esc(m.name)}">🌐</a>` : ''}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.addr || m.name)}" target="_blank" rel="noopener" aria-label="Dónde queda ${esc(m.name)}">📍</a></div>`; };

  /* ---------- listas del día ---------- */
  const L = {};   // id → { d, rows, out, cats, brands, ix, by, total, seen, img, busy, err }
  const parse = t => { const j = JSON.parse(t); if (!Array.isArray(j.rows)) throw new Error('formato'); return { d: j.d, rows: j.rows, out: j.out || [], cats: j.cats || [], brands: j.brands || [], img: j.img || '', total: j.total || 0, seen: j.seen || 0, ox: null, nm: null, ix: index(j.rows, j.brands), by: new Map(j.rows.map(r => [r[0], r])) }; };
  async function load(m, force) {
    const l = L[m.id] ||= {}; if (l.busy || (l.rows && !force)) return; l.busy = true; l.err = false;
    try {
      const url = RAW + m.file, C = 'caches' in window ? await caches.open('precios').catch(() => null) : null, old = C && await C.match(url).catch(() => null);
      if (!force && old && Date.now() - +(old.headers.get('x-t') || 0) < FRESH) try { Object.assign(l, parse(await old.clone().text())); return; } catch (e) { }
      try {
        const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const t = await r.text(), x = parse(t), same = l.d === x.d; Object.assign(l, x);
        if (C) C.put(url, new Response(t, { headers: { 'x-t': String(Date.now()) } })).catch(() => { });
        if (force) toast(same ? 'Ya tenés la última lista' : 'Lista actualizada');
      } catch (e) { if (!l.rows && old) Object.assign(l, parse(await old.text())); if (force || !l.rows) throw e; }
    } catch (e) { console.error(e); l.err = !l.rows; if (force) toast('No se pudo actualizar'); }
    finally { l.busy = false; }
  }
  const want = m => { const l = L[m.id]; if (m.file && !(l && (l.rows || l.busy || l.err))) load(m).then(() => (softRender || render)()); };
  const wantAll = () => provs().forEach(want);
  const when = d => new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '');
  const pic = (m, r) => { const l = L[m.id]; return r && r[9] ? r[9] : l && l.img && r && r[5] ? l.img.replace('*', r[5]) : ''; };
  const photo = (u, t) => `<span class="mkpic">${u ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-mkerr>` : ''}<i>${emo(t || '')}</i></span>`;
  const catOf = (m, r) => { const l = eff(m); return (l && r && l.cats[r[6]]) || ['', '']; };

  /* ---------- lista de compra: una por tienda y por perfil, en este celular ---------- */
  const key = m => (store.activeId || store.type) + ':' + m.id;
  const cart = m => (st().cart || {})[key(m)] || [];
  const putCart = (m, items) => keep({ cart: { ...(st().cart || {}), [key(m)]: items } });
  const rowOf = (m, k) => { const e = eff(m); return e && e.by.get(k); };
  // El precio se toma siempre de la lista del día; el guardado queda de respaldo
  const now = (m, x) => { const r = rowOf(m, x.k); return r ? r[2] : x.p; };
  const total = m => cart(m).reduce((s, x) => s + now(m, x) * x.q, 0);
  const nq = n => String(r3(n)).replace('.', ',');
  const stepper = (x, k) => `<div class="cstep"><button data-prc="less" data-k="${esc(k)}" aria-label="Quitar uno">−</button><b>${nq(x.q)}${x.kg ? '<small> kg</small>' : ''}</b><button data-prc="more" data-k="${esc(k)}" aria-label="Sumar uno">＋</button></div>`;

  /* ---------- lo pagado: cada compra o ticket actualiza el catálogo de su tienda ----------
     Fila: [id, nombre, precio, precio sin descuento, por kilo, foto, categoría, marca, { d: fecha, p: pagado, on: es el precio que se muestra }, foto completa] */
  const day = d => { const x = new Date(d); return isNaN(x) ? '' : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  function paid(m) {
    const o = new Map(); if (!m.pid) return [];
    [...(store.buys || [])].filter(b => b.place === m.pid).sort((a, b) => a.date < b.date ? 1 : -1).forEach(b => (b.lines || []).forEach(l => {
      if (!(l.p > 0)) return; const pr = (store.prods || []).find(p => p.id === l.pid), bc = [l.bc, pr && pr.ean].find(x => /^\d{8,14}$/.test(x || '')) || '', k = bc || 'm' + norm(l.name);
      if (!o.has(k)) o.set(k, [k, l.name, l.p, l.pl > l.p + .5 ? l.pl : 0, l.unit === 'kg' && (l.size || 1) === 1 ? 1 : 0, '', -1, -1, { d: b.date, p: l.p, on: true }, '']);
    }));
    return [...o.values()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }
  const sig = m => { let n = 0, t = 0, d = ''; if (m.pid) for (const b of store.buys || []) if (b.place === m.pid) { n++; if (b.date > d) d = b.date; for (const l of b.lines || []) t += (l.p || 0) * (n + 1) + (l.name || '').length + (l.bc ? 7 : 0); } return [m.pid, n, r3(t), d, (store.prods || []).length, ...KNOWN.map(k => (L[k.id] || {}).d || '')].join('|'); };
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
        const k2 = r[2] / x[2], on = r[8].d >= ld && k2 > .4 && k2 < 2.5, y = [...x];   // un precio muy distinto puede ser una mala lectura: queda solo como nota
        if (on) { y[2] = r[2]; y[3] = r[3]; } y[8] = { ...r[8], on }; set.set(x[0], y); return;
      }
      // No está en su web: se suma, con la foto y el rubro de otra tienda si la tiene
      const n = [...r]; for (const o of KNOWN) { const a = L[o.id]; if (!a || !a.rows || o.id === m.id) continue; const y = match(r, a.ix); if (!y) continue; n[9] = pic(o, y); const c = a.cats[y[6]]; if (c) { n[6] = cats.findIndex(q => q[0] === c[0] && q[1] === c[1]); if (n[6] < 0) n[6] = cats.push(c) - 1; } break; }
      add.push(n);
    });
    const rows = [...base.rows.map(r => set.get(r[0]) || r), ...add], v = !P.length ? base : { rows, cats, brands: base.brands, ix: patch(base.ix, set, add), by: new Map(rows.map(r => [r[0], r])), n: P.length };
    EF[m.id] = { k, l: l.rows, v }; return v;
  }
  const ixOf = m => (eff(m) || {}).ix;
  const others = m => provs().filter(o => o.id !== m.id).map(o => [o, ixOf(o)]).filter(x => x[1] && x[1].all.length);
  // La tienda donde el mismo producto está más barato
  function cheaper(m, r, O) { let b = null; O.forEach(([o, ix]) => { const x = match(r, ix); if (x && x[2] < r[2] - .5 && (!b || x[2] < b.r[2])) b = { o, r: x }; }); return b; }

  /* ---------- filtros de la tienda ---------- */
  const F = { m: '', q: '', top: '', sub: '', brand: '', of: false, mine: false, n: STEP };
  const reset = o => Object.assign(F, { q: '', top: '', sub: '', brand: '', of: false, mine: false, n: STEP }, o);
  function source(m, noBrand) {
    const l = eff(m), ix = l && l.ix; if (!ix) return [];
    const C = l.cats || [], b = noBrand || !F.brand ? -1 : (l.brands || []).indexOf(F.brand);
    return find(ix, F.q, F.top || F.of || F.mine || b >= 0 ? r => (!F.mine || r[8]) && (!F.of || r[3] > r[2]) && (!F.top || (C[r[6]] && C[r[6]][0] === F.top && (!F.sub || C[r[6]][1] === F.sub))) && (b < 0 || r[7] === b) : null);
  }

  /* ---------- vistas ---------- */
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), dt = r => r[8] && r[8].on ? ` <small>${dm(r[8].d)}</small>` : '';   // fecha del precio, si salió de una compra
  function card(m, r, O) {
    const x = cart(m).find(c => c.k === r[0]), off = r[3] > r[2] ? Math.round((1 - r[2] / r[3]) * 100) : 0, name = esc(r[1]), ch = cheaper(m, r, O || others(m)), ph = photo(pic(m, r), catOf(m, r)[0]);
    return `<article class="mkc" data-mkc="${esc(r[0])}">${off ? `<i class="mkoff">−${off}%</i>` : ''}${m.item && r[5] ? `<a href="${esc(m.item(r[0], r[1]))}" target="_blank" rel="noopener" aria-label="Ver ${name} en su página">${ph}</a>` : ph}
      <div class="mkp"><b>${fmt(r[2])}</b>${r[4] ? '<small>/kg</small>' : ''}${off ? `<s>${fmt(r[3])}</s>` : ''}</div><div class="mkt">${name}</div>${r[8] ? `<small class="mkpd">🧾 ${r[8].on ? 'Pagado' : 'Pagaste ' + fmt(r[8].p)} el ${dm(r[8].d)}</small>` : ''}
      ${ch ? `<button class="mkch" data-prc="go" data-k="${esc(ch.o.id)}" data-n="${esc(ch.r[1])}" title="${esc(ch.r[1])}">💡 ${esc(short(ch.o))} <b>${fmt(ch.r[2])}</b>${dt(ch.r)}</button>` : ''}
      ${!canAdd() ? '' : x ? stepper(x, r[0]) : `<button class="mkadd" data-prc="add" data-k="${esc(r[0])}" aria-label="Sumar ${name} a mi lista">＋</button>`}</article>`;
  }
  function vHome() {
    const P = provs(), lists = P.filter(m => cart(m).length);
    return (lists.length ? `<div class="mklists">${lists.map(m => `<button data-prc="list" data-k="${esc(m.id)}"><span>${logo(m, 'sm')}</span><span><b>${fmt(total(m))}</b><small>${cart(m).length} en tu lista</small></span></button>`).join('')}</div>` : '') +
      `<div class="mkprovs">${P.map(m => `<div class="mkprov"><button class="mkgo" data-prc="m" data-k="${esc(m.id)}">${logo(m)}</button>${links(m)}</div>`).join('')}${canBuy() ? '<button class="mkprov mknew" data-prc="new-m">＋<small>Proveedor</small></button>' : ''}</div>`;
  }
  const chip = (act, k, on, t) => `<button class="cpill ${on ? 'on' : ''}" data-prc="${act}" data-k="${esc(k)}">${t}</button>`;
  function filters(m) {
    const l = eff(m); if (!l || !l.rows.length || (!l.cats.length && !m.file)) return '';
    const num = new Map(); l.rows.forEach(r => { const c = l.cats[r[6]]; if (c && c[0]) num.set(c[0], (num.get(c[0]) || 0) + 1); });
    const pos = t => { const i = EMO.findIndex(e => e[0].test(norm(t))); return i < 0 ? 99 : i; }, tops = [...num.keys()].sort((a, b) => pos(a) - pos(b)), subs = F.top ? [...new Set(l.rows.map(r => l.cats[r[6]]).filter(c => c && c[0] === F.top && c[1]).map(c => c[1]))].sort((a, b) => a.localeCompare(b, 'es')) : [];
    return `<div class="cpills">${m.file ? chip('of', '', F.of, '🔥 Ofertas') : ''}${m.file && l.n ? chip('mine', '', F.mine, '🧾 Mis compras') : ''}${tops.map(t => chip('top', t, F.top === t, `${emo(t)} ${esc(t)}`)).join('')}</div>${subs.length > 1 ? `<div class="cpills mksub">${subs.map(t => chip('sub', t, F.sub === t, esc(t))).join('')}</div>` : ''}`;
  }
  function results(m) {
    const l = L[m.id] || {}, any = F.q.trim() || F.top || F.of || F.mine || F.brand;
    if (m.file && !l.rows) return `<p class="mut mknone">${l.err ? 'Lista no disponible' : 'Cargando…'}</p>`;
    const R = source(m), O = others(m), bs = new Map(); if (m.file && any) source(m, true).forEach(r => { const b = l.brands[r[7]]; if (b) bs.set(b, (bs.get(b) || 0) + 1); });
    const off = m.file && F.q.trim() && !F.of && !F.mine && !F.brand ? missing(l) : [];
    const bar = m.file ? `<div class="mkbar"><span>${R.length.toLocaleString('es-AR')} ${R.length === 1 ? 'producto' : 'productos'}</span>${bs.size > 1 || F.brand ? `<select data-mkbrand aria-label="Marca"><option value="">Todas las marcas</option>${[...bs.keys()].sort((a, b) => a.localeCompare(b, 'es')).map(b => `<option${b === F.brand ? ' selected' : ''} value="${esc(b)}">${esc(b)} (${bs.get(b)})</option>`).join('')}</select>` : ''}</div>` : '';
    const else1 = !R.length && F.q.trim() ? O.map(([o, ix]) => [o, find(ix, F.q)[0]]).filter(x => x[1]).map(([o, r]) => `<button class="mkelse" data-prc="go" data-k="${esc(o.id)}"><b>${esc(o.name)} lo tiene a ${fmt(r[2])}</b><small>${esc(r[1])}</small></button>`).join('') : '';
    return bar + (R.length ? `<div class="mkgrid">${R.slice(0, F.n).map(r => card(m, r, O)).join('')}</div>` : F.q.trim() || m.file ? `<p class="mut mknone">Sin resultados</p>${else1}` : '') + (off.length ? `<div class="mkout"><b>Sin stock en su web</b>${off.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : '');
  }
  function missing(l) { l.ox ||= index((l.out || []).map(o => ['', o[0], 0, 0, 0, '', o[1], -1])); const C = l.cats; return find(l.ox, F.q, F.top ? r => C[r[6]] && C[r[6]][0] === F.top : null).slice(0, 8).map(r => r[1]); }
  const cartBar = m => { const C = cart(m); return C.length ? `<button class="mkcart" data-prc="list" data-k="${esc(m.id)}"><span>🛒 ${C.length}</span><b>Ver mi lista</b><span>${fmt(total(m))}</span></button>` : ''; };
  const head = m => `<div class="mkhead"><button class="mkback" data-prc="home" aria-label="Ver todas las tiendas">🏬</button><span class="mkhl">${logo(m, 'sm')}</span>`;
  function vStore(m) {
    const l = L[m.id] || {};
    return head(m) + (m.file ? `<button class="mkref" data-prc="refresh"${l.busy ? ' disabled' : ''}>🔄<small>${l.busy ? 'Buscando' : l.d ? when(l.d) : 'Actualizar'}</small></button>` : '') + links(m) + '</div>' +
      (!m.file && canAdd() ? '<form class="cquick mkhand" data-prcf><input type="text" name="n" placeholder="Producto" aria-label="Producto" autocomplete="off"><input type="text" name="p" inputmode="decimal" placeholder="Precio" aria-label="Precio"><button class="btn" aria-label="Sumar a mi lista">＋</button></form>' : '') +
      (m.file || paid(m).length ? `<input type="text" class="csearch" data-prcq value="${esc(F.q)}" placeholder="🔍 ¿Qué producto buscás?" aria-label="Buscar producto" autocomplete="off">` : '') + `<div data-mkf>${filters(m)}</div><div data-prcr>${results(m)}</div><div data-mkcart>${cartBar(m)}</div>`;
  }
  function vCart(m) {
    const C = cart(m), O = others(m), save = new Map();
    const cards = C.map(x => { const r = rowOf(m, x.k), base = r || [x.k, x.n, x.p, 0, x.kg ? 1 : 0], p = now(m, x), ch = p ? cheaper(m, base, O) : null; if (ch) { const s = save.get(ch.o.id) || { o: ch.o, n: 0, d: 0 }; s.n++; s.d += (p - ch.r[2]) * x.q; save.set(ch.o.id, s); }
      return `<article class="mkc">${photo(pic(m, r), catOf(m, r)[0])}<div class="mkp"><b>${p ? fmt(p * x.q) : 'Sin precio'}</b></div><div class="mkt">${esc(x.n)}</div>${p && (x.q !== 1 || x.kg) ? `<small class="mut">${fmt(p)} ${x.kg ? 'el kilo' : 'c/u'}</small>` : ''}${ch ? `<button class="mkch" data-prc="swap" data-k="${esc(x.k)}">💡 ${esc(short(ch.o))} <b>${fmt(ch.r[2])}</b>${dt(ch.r)}</button>` : ''}${stepper(x, x.k)}</article>`; }).join('');
    const none = C.filter(x => !now(m, x)).length;
    return head(m) + (C.length ? `<span class="mktot"><small>${C.length} ${C.length === 1 ? 'producto' : 'productos'}${none ? ` · ${none} sin precio` : ''}</small><b>${fmt(total(m))}</b></span><button class="mkback" data-prc="clear" aria-label="Vaciar la lista">🗑️</button>` : '') + '</div>' +
      [...save.values()].map(s => `<div class="mksave">💡 En ${esc(s.o.name)}, ${s.n === 1 ? 'un producto' : s.n + ' productos'} de esta lista te ${s.n === 1 ? 'sale' : 'salen'} <b>${fmt(s.d)}</b> menos</div>`).join('') +
      (C.length ? `<div class="mkgrid">${cards}<button class="mkc mkplus" data-prc="m" data-k="${esc(m.id)}">＋<small>Sumar productos</small></button></div>${canBuy() ? '<button class="btn wide cbuy" data-prc="buy">Registrar compra</button>' : ''}` : `<div class="empty"><div class="ei">📝</div><h3>Tu lista está vacía</h3><button class="btn" data-prc="m" data-k="${esc(m.id)}">Ver productos</button></div>`);
  }
  function view() { wantAll(); const m = mk(); if (m && F.m !== m.id) reset({ m: m.id }); return `<div class="prc">${!m ? vHome() : st().v === 'lista' && canAdd() ? vCart(m) : vStore(m)}</div>`; }

  // Para Configuración: proveedores y estado de cada lista
  function admin() {
    wantAll(); const hid = KNOWN.filter(k => !provs().some(p => p.id === k.id));
    return `<div class="sec-t">Proveedores</div><div class="mkprovs mkadm">${provs().map(m => `<button class="mkprov" data-prc="edit-m" data-k="${esc(m.id)}">${logo(m)}<small>${(EVERY.find(e => +e[0] === (m.every || 0)) || EVERY[0])[1]}</small></button>`).join('')}<button class="mkprov mknew" data-prc="new-m">＋<small>Proveedor</small></button></div>${hid.length ? `<div class="cbtns cmt">${hid.map(k => `<button class="btn sec sm" data-prc="show-m" data-k="${k.id}">Mostrar ${esc(k.name)}</button>`).join('')}</div>` : ''}
      <div class="sec-t">Listas de precios</div>${provs().filter(m => m.file).map(m => { const l = L[m.id] || {}; return `<div class="card mkst"><div><b>${esc(m.name)}</b><small>${l.rows ? `${when(l.d)} · ${l.rows.length.toLocaleString('es-AR')} con precio${l.out.length ? ` · ${l.out.length.toLocaleString('es-AR')} sin stock` : ''}` : l.err ? 'No disponible' : 'Cargando…'}</small>${l.total ? `<small class="${l.seen >= l.total * .995 ? 'ok' : 'bad'}">Leídos ${l.seen.toLocaleString('es-AR')} de ${l.total.toLocaleString('es-AR')} que publica su web</small>` : ''}</div><button class="btn sec sm" data-prc="refresh" data-k="${esc(m.id)}"${l.busy ? ' disabled' : ''}>Actualizar</button></div>`; }).join('')}`;
  }

  /* ---------- editar proveedor ---------- */
  const shrink = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, 240 / i.width, 120 / i.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .85)); }; i.onerror = () => no(new Error('No es una foto')); i.src = u; });
  function edit(id) {
    const old = id ? provs(true).find(x => x.id === id || x.pid === id) : null, k = old && KNOWN.find(x => x.id === old.id), pl = old && places().find(p => p.id === old.pid); let pict = pl && pl.logo || '';
    const save = L2 => { S().places = L2; ctx.backend().saveSettings(); render(); };
    openModal({
      title: old ? 'Editar proveedor' : 'Nuevo proveedor',
      body: fld('Nombre', inp('name', old ? old.name : '')) + `<div class="mkedl"><span data-mkpv>${old ? logo(old) : ''}</span><label class="btn sec sm">Cambiar logo<input type="file" accept="image/*" data-mklogo></label></div>` + fld('WhatsApp', `<input type="text" name="wa" inputmode="tel" value="${esc(old ? old.wa || '' : '')}">`) + fld('Página web', inp('site', old ? old.site || '' : '')) + fld('Dirección', inp('addr', old ? old.addr || '' : '')) + fld('¿Cada cuánto vas?', chips('every', EVERY, String(old ? old.every || 0 : 0))),
      onOpen: el => el.querySelector('[data-mklogo]').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { pict = await shrink(f); el.querySelector('[data-mkpv]').innerHTML = logo({ name: '', logo: pict }); } catch (x) { toast('No pude leer esa foto'); } }),
      actions: [old && { label: k && !pl ? 'Ocultar' : 'Borrar', cls: 'danger', fn: () => { if (k) S().provOff = [...new Set([...(S().provOff || []), k.id])]; if (!k && !pl) S().mkts = (S().mkts || []).filter(x => x.id !== old.id); if (st().m === old.id) keep({ m: '' }); save(places().filter(p => p !== pl)); } }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(), site = safeUrl(gv(el, 'site')), wa = gv(el, 'wa').trim(); if (!name) { toast('Poné un nombre'); return false; }
          if (site === null) { toast('Revisá la página web'); return false; } if (wa && !waLink(wa)) { toast('Revisá el WhatsApp'); return false; }
          if (provs(true).some(x => (!old || x.id !== old.id) && norm(x.name) === norm(name))) { toast('Ya existe ese proveedor'); return false; }
          const x = { ...(pl || {}), id: pl ? pl.id : uid(), name, every: +(gc(el, 'every') || 0), wa, site, addr: gv(el, 'addr').trim(), ...(pict ? { logo: pict } : {}), ...(k ? { src: k.id } : {}) };
          if (k) ['wa', 'site'].forEach(f => { if (x[f] === k[f]) x[f] = ''; });   // lo oficial no se copia: si cambia, se actualiza solo
          if (old && !k && !pl) S().mkts = (S().mkts || []).filter(y => y.id !== old.id);
          save(pl ? places().map(p => p === pl ? x : p) : [...places(), x]);
        }
      }].filter(Boolean)
    });
  }

  /* ---------- acciones ---------- */
  const $ = s => document.querySelector(s);
  const paint = () => { const m = mk(), o = $('[data-prcr]'); if (!m || !o) return; o.innerHTML = results(m); };
  const paintF = () => { const m = mk(), f = $('[data-mkf]'); if (!f) return; const x = [...f.children].map(c => c.scrollLeft); f.innerHTML = filters(m); [...f.children].forEach((c, i) => { c.scrollLeft = x[i] || 0; }); paint(); };
  // Al sumar o quitar se redibuja solo esa tarjeta, para no perder el lugar en la pantalla
  function changed(k) { const m = mk(), c = document.querySelector(`[data-mkc="${CSS.escape(k)}"]`); if (st().v === 'lista' || !c) { render(); return; } const r = rowOf(m, k); c.outerHTML = card(m, r); $('[data-mkcart]').innerHTML = cartBar(m); }
  const change = (k, dir) => { const m = mk(); putCart(m, cart(m).map(x => x.k === k ? { ...x, q: r3(x.q + dir * (x.kg ? .5 : 1)) } : x).filter(x => x.q > 0)); changed(k); };
  const item = (r, q) => ({ k: r[0], n: r[1], p: r[2], q, ...(r[4] ? { kg: 1 } : {}) });
  const ACT = {
    home: () => { setSt({ m: '', v: '' }); window.scrollTo(0, 0); }, m: b => { reset({ m: b.dataset.k }); setSt({ m: b.dataset.k, v: '' }); window.scrollTo(0, 0); }, list: b => { setSt({ m: b.dataset.k, v: 'lista' }); window.scrollTo(0, 0); },
    mine: () => { Object.assign(F, { mine: !F.mine, n: STEP }); paintF(); }, of: () => { Object.assign(F, { of: !F.of, n: STEP }); paintF(); }, top: b => { const t = b.dataset.k; Object.assign(F, { top: F.top === t ? '' : t, sub: '', brand: '', n: STEP }); paintF(); }, sub: b => { const t = b.dataset.k; Object.assign(F, { sub: F.sub === t ? '' : t, brand: '', n: STEP }); paintF(); },
    refresh: b => { const m = provs().find(x => x.id === b.dataset.k) || mk(), p = load(m, true); render(); p.then(() => render()); },
    add: b => { const m = mk(), k = b.dataset.k, r = rowOf(m, k); if (r) { putCart(m, [...cart(m), item(r, 1)]); changed(k); } },
    less: b => change(b.dataset.k, -1), more: b => change(b.dataset.k, 1), 'new-m': () => edit(), 'edit-m': b => edit(b.dataset.k), 'show-m': b => { S().provOff = (S().provOff || []).filter(x => x !== b.dataset.k); ctx.backend().saveSettings(); render(); },
    go: b => { reset({ m: b.dataset.k, q: b.dataset.n || F.q }); setSt({ m: b.dataset.k, v: '' }); window.scrollTo(0, 0); },
    swap: b => {
      const m = mk(), x = cart(m).find(c => c.k === b.dataset.k), ch = x && cheaper(m, rowOf(m, x.k) || [x.k, x.n, x.p, 0, x.kg ? 1 : 0], others(m)); if (!ch) return;
      openModal({ title: `${ch.o.name}: ${fmt(ch.r[2])}`, body: `<p>${esc(ch.r[1])}</p><p class="mut">Acá: ${fmt(now(m, x))} · ${esc(x.n)}</p>`, actions: [{ label: 'Dejarlo acá', cls: 'sec', fn: () => { } }, { label: 'Pasarlo a esa lista', fn: () => { const C = cart(ch.o), y = C.find(c => c.k === ch.r[0]); putCart(m, cart(m).filter(c => c !== x)); putCart(ch.o, y ? C.map(c => c === y ? { ...c, q: r3(c.q + x.q) } : c) : [...C, item(ch.r, x.q)]); render(); toast('Pasado a ' + ch.o.name); } }] });
    },
    clear: () => { const m = mk(); openModal({ title: '¿Vaciar la lista?', body: '', actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Vaciar', cls: 'danger', fn: () => { putCart(m, []); render(); } }] }); },
    buy: () => {
      const m = mk();
      // Solo el código de barras real va a la compra: el de la Cooperativa es interno
      buy(null, { place: m.pid, newPlace: { name: m.name, every: 0, ...(m.like ? { src: m.id } : {}) }, lines: cart(m).map(x => ({ name: x.n, q: x.q, p: now(m, x), kg: !!x.kg, bc: /^\d{8,14}$/.test(x.k) ? x.k : '' })), done: () => { putCart(m, []); keep({ m: '', v: '' }); } });
    }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-prc]'); if (b && ACT[b.dataset.prc]) ACT[b.dataset.prc](b); });
  document.addEventListener('input', e => { if (!e.target.matches('[data-prcq]')) return; F.q = e.target.value; F.n = STEP; F.brand = ''; paint(); });
  document.addEventListener('change', e => { if (e.target.matches('[data-mkbrand]')) { F.brand = e.target.value; F.n = STEP; paint(); } });
  // Si una foto o un logo no carga, queda el dibujo o el nombre
  document.addEventListener('error', e => { const i = e.target; if (!i.matches || !i.matches('img[data-mkerr]')) return; if (i.classList.contains('mklogo')) { const b = document.createElement('b'); b.className = i.className.replace('mklogo', 'mkname'); b.textContent = i.alt; i.replaceWith(b); } else i.remove(); }, true);
  // Sigue mostrando productos al bajar, sin botón
  addEventListener('scroll', () => { const g = $('.mkgrid'), m = mk(); if (!g || !m || st().v === 'lista' || !$('[data-prcr]') || g.getBoundingClientRect().bottom > innerHeight + 900) return; const R = source(m); if (F.n >= R.length) return; const O = others(m); g.insertAdjacentHTML('beforeend', R.slice(F.n, F.n + STEP).map(r => card(m, r, O)).join('')); F.n += STEP; }, { passive: true });
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-prcf]')) return; e.preventDefault(); const n = e.target.n.value.trim(), p = Math.max(0, plata(e.target.p.value)); if (!n) return; document.activeElement.blur();
    const m = mk(), k = 'm' + norm(n), C = cart(m), x = C.find(c => c.k === k); putCart(m, x ? C.map(c => c === x ? { ...c, p: p || c.p, q: r3(c.q + 1) } : c) : [...C, { k, n, p, q: 1 }]); render(); toast('Sumado a tu lista');
  });
  const prodPhoto = p => { for (const m of KNOWN) { const r = p.ean && rowOf(m, p.ean); if (r) return photo(pic(m, r), catOf(m, r)[0]); } return photo('', p.cat); };
  // Para Registrar compra: tiendas conocidas que todavía no son un lugar cargado, y cuál es la del ticket
  const known = () => provs().filter(m => m.like && !m.pid).map(m => ({ id: 'k:' + m.id, name: m.name, src: m.id }));
  const storeOf = src => { const m = provs().find(x => x.id === src); return m ? m.pid || 'k:' + m.id : ''; };
  return { view, admin, edit, known, storeOf, photo: prodPhoto, warm: () => { if ((store.prods || []).some(p => p.ean)) wantAll(); }, home: () => keep({ m: '', v: '' }) };
}
