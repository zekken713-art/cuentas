// Sección "Precios": listas de cada mercado, aparte de Compras. Desde acá se arma una lista que pasa a "Registrar compra".
import { norm, plata } from './compras.js';

const RAW = 'https://raw.githubusercontent.com/zekken713-art/cuentas/precios/';
// Mercados conocidos. Sin "file" = no publica precios online: solo link y precios cargados a mano.
const KNOWN = [
  { id: 'changomas', name: 'Changomas', site: 'https://www.masonline.com.ar/', file: 'changomas.json', like: /chan?go ?mas|masonline/, item: k => `https://www.masonline.com.ar/${k}?_q=${k}&map=ft` },
  { id: 'coope', name: 'Cooperativa Obrera', site: 'https://www.lacoopeencasa.coop/', file: 'coope.json', like: /cooperativa|coope\b/, item: (k, n) => `https://www.lacoopeencasa.coop/producto/${norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/${k.slice(1)}` },
  { id: 'makro', name: 'Makro', site: 'https://makro.com.ar/ofertas/', like: /makro/ }
];
const FRESH = 432e5, STEP = 40;
const r3 = n => Math.round(n * 1000) / 1000;

export const safeUrl = t => { t = t.trim(); if (!t) return ''; try { const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch (e) { return null; } };
/* ---------- buscar y comparar ---------- */
const UN = { kg: ['g', 1000], kgs: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], g: ['g', 1], gr: ['g', 1], grs: ['g', 1], gramos: ['g', 1], l: ['ml', 1000], lt: ['ml', 1000], lts: ['ml', 1000], litro: ['ml', 1000], litros: ['ml', 1000], ml: ['ml', 1], cc: ['ml', 1], cm3: ['ml', 1], un: ['u', 1], u: ['u', 1], uni: ['u', 1], unidades: ['u', 1] };
const SKIP = new Set('a al con de del el en la las lo los para por x y sachet tetra uat larga vida botella paquete pack bolsa pote caja lata frasco brik doypack'.split(' '));
const EXTRA = /^(gaseosa|seleccion|fresca?|mate|galletitas?|instantaneo|tradicional|envasad[oa]|refrescante|tipo|estilo|nuev[oa]|bebida|producto|liquid[oa])$/;   // palabras que no cambian el producto
// "Leche La Serenísima 1 L" → { w: ['leche','serenisima'], z: '1000ml', c: otros números }
export function parts(text) {
  let z = ''; const c = []; const t = norm(text).replace(/(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gramos|grs?|g|lts?|litros?|l|ml|cc|cm3|unidades|uni|un|u)\b/g, (m, n, u) => { const [k, f] = UN[u], v = Math.round(parseFloat(n.replace(',', '.')) * f); if (k !== 'u' || !z) z = v + k; if (k === 'u' && v > 1) c.push(v + 'u'); return ' '; });
  (t.match(/\d+ x (?=\s|$)|\b(?:xs|s|m|l|xl|xxl)\b|\d+/g) || []).forEach(x => { if (!/^0*$/.test(x)) c.push(/ x/.test(x) ? parseInt(x) + 'u' : /^\d/.test(x) ? x : 'talle ' + x); });
  return { w: [...new Set(t.split(/[^a-z0-9ñ]+/).filter(x => x.length > 1 && !SKIP.has(x) && !/^\d+$/.test(x)))], z, c: [...new Set(c)].sort().join(' ') };
}
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return Math.max(a.length, b.length) - i - j <= 1; };
const stem = x => x.length > 5 ? x.replace(/(as|os|es|a|o|e|s)$/, '') : x;
// Misma palabra aunque cambie el final (proteína / protein) o tenga una letra mal (Serenísina)
const same = (a, b) => a === b || stem(a) === stem(b) || (a.length > 6 && b.length > 6 && near(a, b));
export const index = rows => { const o = rows.map(r => ({ r, n: norm(r[1]), ...parts(r[1]) })), z = new Map(); o.forEach(x => { const k = x.r[4] ? 'kg' : x.z; if (k) (z.get(k) || z.set(k, []).get(k)).push(x); }); return { all: o, z }; };
export function find(ix, text, offers) {
  const base = offers ? ix.all.filter(x => x.r[3] > x.r[2]) : ix.all, { w, z } = parts(text), raw = norm(text), nums = z ? [] : (raw.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.'));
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
  const { store, ui, setUI, render, softRender, toast, openModal, uid, esc, fmt, fld, inp, gv, buy } = ctx;
  const S = () => store.settings, st = () => ui.prc || (ui.prc = {});
  const setSt = o => { ui.prc = { ...st(), ...o }; setUI(); render(); };
  const markets = () => [...KNOWN, ...(S().mkts || [])];
  const mk = () => markets().find(m => m.id === st().m) || markets()[0];
  const canAdd = () => ctx.can('c'), canBuy = () => ctx.can('c') && ctx.can('e');
  let q = '', shown = STEP, all = false;

  /* ---------- listas del día ---------- */
  const L = {};   // id → { d, rows, idx, by, busy, err }
  const parse = t => { const j = JSON.parse(t); if (!Array.isArray(j.rows)) throw new Error('formato'); return { d: j.d, rows: j.rows, ix: index(j.rows), by: new Map(j.rows.map(r => [r[0], r])) }; };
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
  const when = d => new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '');

  /* ---------- lista de compra directa: una por mercado y por perfil, en este celular ---------- */
  const key = m => (store.activeId || store.type) + ':' + m.id;
  const cart = m => (st().cart || {})[key(m)] || [];
  const setCart = (m, items) => setSt({ cart: { ...(st().cart || {}), [key(m)]: items } });
  // El precio se toma siempre de la lista del día; el guardado queda de respaldo
  const now = (m, x) => { const r = L[m.id] && L[m.id].by && L[m.id].by.get(x.k); return r ? r[2] : x.p; };
  const total = m => cart(m).reduce((s, x) => s + now(m, x) * x.q, 0);
  const nq = n => String(r3(n)).replace('.', ',');
  const stepper = (x, k) => `<div class="cstep"><button data-prc="less" data-k="${esc(k)}" aria-label="Quitar uno">−</button><b>${nq(x.q)}${x.kg ? '<small> kg</small>' : ''}</b><button data-prc="more" data-k="${esc(k)}" aria-label="Sumar uno">＋</button></div>`;

  // Mercados sin precios online: lo último que se pagó ahí
  const placeOf = m => (S().places || []).find(p => { const n = norm(p.name); return m.like ? m.like.test(n) : n === norm(m.name); });
  function paid(m) {
    const pl = placeOf(m), o = new Map(); if (!pl) return [];
    [...(store.buys || [])].filter(b => b.place === pl.id).sort((a, b) => a.date < b.date ? 1 : -1).forEach(b => b.lines.forEach(l => { const k = 'm' + norm(l.name); if (l.p > 0 && !o.has(k)) o.set(k, [k, l.name, l.p, 0, l.unit === 'kg' && (l.size || 1) === 1 ? 1 : 0, b.date]); }));
    return [...o.values()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }

  /* ---------- vistas ---------- */
  function row(m, r, ch) {
    const x = cart(m).find(c => c.k === r[0]), off = r[3] > r[2] ? Math.round((1 - r[2] / r[3]) * 100) : 0, name = esc(r[1]);
    const t = `<b>${name}</b><small class="pr"><strong>${fmt(r[2])}${r[4] ? ' /kg' : ''}</strong>${off ? ` <s>${fmt(r[3])}</s> <i class="poff">−${off}%</i>` : ''}${r[5] ? ` · pagado el ${r[5].slice(8, 10)}/${r[5].slice(5, 7)}` : ''}</small>`;
    const note = ch ? `<button class="pnote" data-prc="go" data-k="${esc(ch.o.id)}" data-n="${esc(ch.r[1])}">💡 ${esc(ch.o.name)} lo tiene a <b>${fmt(ch.r[2])}</b>, ${fmt(r[2] - ch.r[2])} más barato<small>${esc(ch.r[1])}</small></button>` : '';
    return `<div class="crow prow">${m.item ? `<a class="cname" href="${esc(m.item(r[0], r[1]))}" target="_blank" rel="noopener">${t}</a>` : `<span class="cname">${t}</span>`}${!canAdd() ? '' : x ? stepper(x, r[0]) : `<button class="padd" data-prc="add" data-k="${esc(r[0])}" aria-label="Sumar ${name} a mi lista">＋</button>`}${note}</div>`;
  }
  const ixOf = m => m.file ? (L[m.id] || {}).ix : index(paid(m));
  const source = m => { const ix = ixOf(m); return ix ? find(ix, q, m.file && st().of) : []; };
  // La tienda donde el mismo producto está más barato
  function cheaper(m, r, others) {
    let b = null; others.forEach(([o, ix]) => { const x = match(r, ix); if (x && x[2] < r[2] - .5 && (!b || x[2] < b.r[2])) b = { o, r: x }; }); return b;
  }
  function results(m) {
    if (m.file && !q.trim() && !st().of && !all) return '<button class="btn sec wide" data-prc="all">Ver toda la lista</button>';
    const R = source(m), others = markets().filter(o => o !== m).map(o => [o, ixOf(o)]).filter(x => x[1] && x[1].all.length);
    if (!R.length) return `<p class="mut pnone">${q.trim() ? 'No está en ' + esc(m.name) : 'Sin resultados'}</p>` + (q.trim() ? others.map(([o, ix]) => [o, find(ix, q)[0]]).filter(x => x[1]).map(([o, r]) => `<button class="crow pch" data-prc="go" data-k="${esc(o.id)}"><span class="cname"><b>${esc(o.name)} lo tiene a ${fmt(r[2])}</b><small>${esc(r[1])}</small></span></button>`).join('') : '');
    return R.slice(0, shown).map(r => row(m, r, cheaper(m, r, others))).join('') + (R.length > shown ? `<button class="btn sec wide" data-prc="more-rows">Ver más (${(R.length - shown).toLocaleString('es-AR')})</button>` : '');
  }
  function vList(m) {
    markets().forEach(want); const l = L[m.id] || {}, own = !KNOWN.includes(m);
    const info = !m.file ? 'Sin precios online' : l.rows ? `Precios de su web · ${when(l.d)}` : l.err ? 'Lista no disponible' : 'Cargando…';
    return `<div class="card hero phero"><div><div class="big">${esc(m.name)}</div><div class="mut">${info}</div></div><div class="cbtns">${m.file ? `<button class="btn" data-prc="refresh"${l.busy ? ' disabled' : ''}>${l.busy ? 'Actualizando…' : 'Actualizar'}</button>` : ''}${m.site ? `<a class="btn" href="${esc(m.site)}" target="_blank" rel="noopener">Página oficial</a>` : ''}${own && canBuy() ? '<button class="btn" data-prc="edit-m">Editar</button>' : ''}</div></div>` +
      (!m.file && canAdd() ? '<form class="cquick phand" data-prcf><input type="text" name="n" placeholder="Producto" aria-label="Producto" autocomplete="off"><input type="text" name="p" inputmode="decimal" placeholder="Precio" aria-label="Precio"><button class="btn" aria-label="Sumar a mi lista">＋</button></form>' : '') +
      (l.rows || paid(m).length ? `<div class="cquick"><input type="text" data-prcq value="${esc(q)}" placeholder="¿Qué producto buscás?" aria-label="Buscar producto" autocomplete="off">${m.file ? `<button class="cpill ${st().of ? 'on' : ''}" data-prc="offers" aria-pressed="${!!st().of}">Ofertas</button>` : ''}</div><div data-prcr>${results(m)}</div>` : '');
  }
  function vCart(m) {
    const C = cart(m); if (!C.length) return '<div class="empty"><div class="ei">📝</div><h3>Tu lista está vacía</h3></div>';
    const none = C.filter(x => !now(m, x)).length;
    return `<div class="card hero phero"><div><div class="mut">${esc(m.name)}</div><div class="big">${fmt(total(m))}</div>${none ? `<div class="mut">${none} sin precio</div>` : ''}</div><div class="cbtns"><button class="btn" data-prc="clear">Vaciar</button></div></div>` +
      C.map(x => `<div class="crow"><span class="cname"><b>${esc(x.n)}</b><small>${now(m, x) ? fmt(now(m, x)) + (x.kg ? ' /kg' : '') : 'Sin precio'}</small></span>${stepper(x, x.k)}</div>`).join('') +
      (canBuy() ? '<button class="btn wide cbuy" data-prc="buy">Registrar compra</button>' : '');
  }
  function view() {
    const m = mk(), v = st().v === 'lista' && canAdd() ? 'lista' : 'precios', n = cart(m).length;
    return `<div class="cmp prc"><div class="cpills">${markets().map(x => `<button class="cpill ${x.id === m.id ? 'on' : ''}" data-prc="m" data-k="${esc(x.id)}">${esc(x.name)}${cart(x).length ? ` <i>${cart(x).length}</i>` : ''}</button>`).join('')}${canBuy() ? '<button class="cpill cadd" data-prc="new-m">＋ Mercado</button>' : ''}</div>` +
      (canAdd() ? `<div class="seg">${[['precios', 'Precios'], ['lista', 'Mi lista' + (n ? ` (${n})` : '')]].map(([k, t]) => `<button class="${v === k ? 'on' : ''}" data-prc="v" data-k="${k}">${t}</button>`).join('')}</div>` : '') + (v === 'lista' ? vCart(m) : vList(m)) + '</div>';
  }

  function marketModal(id) {
    const all = S().mkts || [], old = all.find(x => x.id === id), save = a => { S().mkts = a; ctx.backend().saveSettings(); };
    openModal({
      title: old ? 'Editar mercado' : 'Nuevo mercado', body: fld('Nombre', inp('name', old ? old.name : '')) + fld('Página web', inp('site', old ? old.site : '')),
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => { save(all.filter(x => x.id !== id)); setSt({ m: '' }); } }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(), site = safeUrl(gv(el, 'site')); if (!name) { toast('Poné un nombre'); return false; }
          if (site === null) { toast('Revisá la página web'); return false; }
          if (markets().some(x => x.id !== id && norm(x.name) === norm(name))) { toast('Ya existe ese mercado'); return false; }
          const x = { id: old ? id : uid(), name, site }; save(old ? all.map(y => y.id === id ? x : y) : [...all, x]); setSt({ m: x.id, v: 'precios' });
        }
      }].filter(Boolean)
    });
  }

  /* ---------- acciones ---------- */
  const change = (k, dir) => { const m = mk(); setCart(m, cart(m).map(x => x.k === k ? { ...x, q: r3(x.q + dir * (x.kg ? .5 : 1)) } : x).filter(x => x.q > 0)); };
  const ACT = {
    m: b => { shown = STEP; all = false; setSt({ m: b.dataset.k }); }, all: () => { all = true; render(); },
    go: b => { if (b.dataset.n) q = b.dataset.n; shown = STEP; setSt({ m: b.dataset.k, of: false }); window.scrollTo(0, 0); }, v: b => { setSt({ v: b.dataset.k }); window.scrollTo(0, 0); },
    offers: () => { shown = STEP; setSt({ of: !st().of }); }, 'more-rows': () => { shown += STEP; render(); },
    refresh: () => { const m = mk(), p = load(m, true); render(); p.then(() => render()); },
    add: b => { const m = mk(), r = source(m).find(x => x[0] === b.dataset.k); if (r) setCart(m, [...cart(m), { k: r[0], n: r[1], p: r[2], q: 1, ...(r[4] ? { kg: 1 } : {}) }]); },
    less: b => change(b.dataset.k, -1), more: b => change(b.dataset.k, 1), 'new-m': () => marketModal(), 'edit-m': () => marketModal(mk().id),
    clear: () => { const m = mk(); openModal({ title: '¿Vaciar la lista?', body: '', actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Vaciar', cls: 'danger', fn: () => setCart(m, []) }] }); },
    buy: () => {
      const m = mk(), pl = placeOf(m);
      // Solo el código de barras real va a la compra: el de la Cooperativa es interno
      buy(null, { place: pl ? pl.id : '', placeName: m.name, lines: cart(m).map(x => ({ name: x.n, q: x.q, p: now(m, x), kg: !!x.kg, bc: /^\d{8,14}$/.test(x.k) ? x.k : '' })), done: () => { ui.prc = { ...st(), v: 'precios', cart: { ...(st().cart || {}), [key(m)]: [] } }; ui.mod = 'compras'; } });
    }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-prc]'); if (b && ACT[b.dataset.prc]) ACT[b.dataset.prc](b); });
  document.addEventListener('input', e => { if (!e.target.matches('[data-prcq]')) return; q = e.target.value; shown = STEP; const o = document.querySelector('[data-prcr]'); if (o) o.innerHTML = results(mk()); });
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-prcf]')) return; e.preventDefault(); const n = e.target.n.value.trim(), p = Math.max(0, plata(e.target.p.value)); if (!n) return; document.activeElement.blur();
    const m = mk(), k = 'm' + norm(n), C = cart(m), x = C.find(c => c.k === k); setCart(m, x ? C.map(c => c === x ? { ...c, p: p || c.p, q: r3(c.q + 1) } : c) : [...C, { k, n, p, q: 1 }]); toast('Sumado a tu lista');
  });
  return { view };
}
