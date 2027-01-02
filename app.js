import { FIREBASE_CONFIG } from './firebase-config.js';
import { initCompras, localBatch, fireBatch, ocrTicket, norm, parseTicket, findStore } from './compras.js';
import { initIA, readWithAI } from './ia.js';
import { initPrecios } from './precios.js';

/* ================= utilidades ================= */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const lymd = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const curMonth = () => lymd(new Date()).slice(0, 7);
const monthLabel = m => { const [y, mo] = m.split('-'); return MONTHS_ES[+mo - 1] + ' ' + y; };
const nextMonth = m => { let [y, mo] = m.split('-').map(Number); mo++; if (mo > 12) { mo = 1; y++; } return y + '-' + String(mo).padStart(2, '0'); };
const prevMonth = m => { let [y, mo] = m.split('-').map(Number); mo--; if (!mo) { mo = 12; y--; } return y + '-' + String(mo).padStart(2, '0'); };
const $ = id => document.getElementById(id);
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

/* ================= configuración por defecto ================= */
const METHODS = {
  prop: 'Proporcional al ingreso',
  half: 'Mitad y mitad',
  pct: 'Porcentaje fijo',
  fixed: 'Monto fijo de uno (el otro cubre el resto)',
  eq: 'Igualar el % que le sobra a cada uno'
};
const TAB_KEYS = ['resumen', 'ingresos', 'gastos', 'reportes', 'mas'];
const DEF_LABELS = { resumen: 'Inicio', ingresos: 'Ingresos', gastos: 'Gastos', servicios: 'Servicios', cajas: 'Cajas', reportes: 'Reportes', compras: 'Compras', mas: 'Más' };
const DEFAULT_SETTINGS = {
  title: 'Cuentas', emoji: '💸',
  labels: { ...DEF_LABELS },
  nameA: 'Persona 1', nameB: 'Persona 2', colorA: '#2563eb', colorB: '#f59e0b',
  currency: '$',
  method: 'prop', pctA: 50, fixedA: 0, varMethod: 'same', fund: 0, varBudget: 0,
  categories: ['Comida', 'Súper', 'Transporte', 'Salidas', 'Salud', 'Casa', 'Otros']
};
const EV_LABELS = { personas: 'Personas', gastos: 'Gastos', saldos: 'Saldos', mas: 'Más' };
const EV_SETTINGS = {
  title: 'Evento', emoji: '🎉', labels: { ...EV_LABELS }, currency: '$',
  days: ['Día 1', 'Día 2', 'Día 3'],
  categories: ['Comida', 'Bebida', 'Transporte', 'Alojamiento', 'Actividades', 'Otros']
};
const defaultSettings = t => structuredClone(t === 'event' ? EV_SETTINGS : DEFAULT_SETTINGS);
const defLabels = () => store.type === 'event' ? EV_LABELS : DEF_LABELS;
const PATTERNS = {
  none: { name: 'Liso', emojis: [] },
  doodles: { name: 'Plata y casa', emojis: ['💰', '🛒', '🏠', '🍕', '🎬', '✈️', '🧾', '🎁'] },
  hearts: { name: 'Corazones', emojis: ['❤️', '💕', '✨', '💌', '🌷'] },
  food: { name: 'Comida', emojis: ['🍕', '🥑', '🍓', '🍔', '🍩', '🥐', '🍋'] },
  nature: { name: 'Plantas', emojis: ['🌿', '🌼', '🍃', '🌵', '☀️', '🦋'] },
  space: { name: 'Espacio', emojis: ['⭐', '🌙', '🪐', '🚀', '✨'] },
  dots: { name: 'Puntos', shape: 'dots' },
  lines: { name: 'Rayas', shape: 'lines' },
  custom: { name: 'Mis emojis', emojis: [] }
};
const FONTS = {
  system: ['Normal', 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'],
  round: ['Redondeada', 'ui-rounded,"SF Pro Rounded","Nunito","Trebuchet MS",sans-serif'],
  serif: ['Con serif', 'Georgia,"Times New Roman",serif'],
  mono: ['Monoespaciada', 'ui-monospace,Menlo,Consolas,monospace'],
  hand: ['Manuscrita', '"Segoe Print","Bradley Hand","Comic Sans MS",cursive']
};
const DEFAULT_THEME = { mode: 'light', accent: '#0d9488', bg: '#edf3f2', pattern: 'doodles', patEmojis: '🍕 ❤️ 🏠', patOpacity: 0.18, patSize: 70, font: 'system' };

/* ================= estado ================= */
const store = { type: 'couple', settings: structuredClone(DEFAULT_SETTINGS), incomes: [], fixed: [], vars: [], people: [], items: [], pays: [], goals: [], debts: [], prods: [], buys: [], menu: [], mine: [], members: [], roles: {}, owner: '', hhName: '', profiles: [], activeId: '' };
const COLS = ['incomes', 'fixed', 'vars', 'people', 'items', 'pays', 'goals', 'debts', 'prods', 'buys', 'menu'];
let theme = Object.assign({}, DEFAULT_THEME, lsGet('cuentas-theme', {}));
let ui = Object.assign({ month: curMonth(), tab: 'resumen', evTab: 'personas' }, lsGet('cuentas-ui', {}));
let backend = null;          // {upsert, remove, saveSettings, ...}
let session = { mode: 'boot', email: '', msg: '' };   // boot | login | nohome | app
const setUI = () => lsSet('cuentas-ui', ui);
const S = () => store.settings;
const EXTRA = () => S().extra || [];
const isSolo = () => store.type !== 'event' && (S() || {}).nPeople === '1' && !EXTRA().length;
const PIDS = () => isSolo() ? ['A'] : ['A', 'B', ...EXTRA().map(e => e.id)];
const cOf = p => { try { return (store.contacts || {})[emailOf(p)] || {}; } catch (e) { return {}; } };
const nm = p => { if (p === 'C') return nm0(p); const c = cOf(p), b = nm0(p); return c.nm || (/^Persona \d+$/.test(b) && c.gn ? String(c.gn).split(' ')[0] : b); };
const nm0 = p => p === 'A' ? S().nameA : p === 'B' ? S().nameB : ((EXTRA().find(e => e.id === p) || {}).name || (p === 'C' ? 'Cuenta común' : 'Cuenta común'));
const bothL = () => PIDS().length > 2 ? 'Todos' : 'Ambos';
/* ---------- Calendario único (un solo pop-up): un día, o desde–hasta por meses o por días ---------- */
const MESC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], MESL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const p2 = n => String(n).padStart(2, '0'), ymd = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`, eom = ym => { const [y, m] = ym.split('-').map(Number); return ymd(y, m, new Date(y, m, 0).getDate()); };
const dShort = d => d ? `${+d.slice(8, 10)} ${MESC[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '';
const wholeMonths = (f, t) => f && f.slice(8) === '01' && (!t || t === eom(t.slice(0, 7)));
function rangeTxt(f, t) {
  if (!f) return 'Elegir fecha'; if (!t) return wholeMonths(f, '') ? 'Desde ' + MESC[+f.slice(5, 7) - 1] + ' ' + f.slice(0, 4) + ' · sin fin' : 'Desde ' + dShort(f) + ' · sin fin';
  if (wholeMonths(f, t)) { const a = MESC[+f.slice(5, 7) - 1], b = MESC[+t.slice(5, 7) - 1], ya = f.slice(0, 4), yb = t.slice(0, 4); return f.slice(0, 7) === t.slice(0, 7) ? `${a} ${ya}` : ya === yb ? `${a} – ${b} ${ya}` : `${a} ${ya} – ${b} ${yb}`; }
  return `${dShort(f)} – ${dShort(t)}`;
}
function calPop({ from, to, range, title, month }) {
  return new Promise(res => {
    let f = from || '', t = range ? (to || '') : '', mode = month || (range && (!f || wholeMonths(f, t))) ? 'm' : 'd', ym = (f || todayStr()).slice(0, 7), yr = +ym.slice(0, 4), pk = 0;
    const ov = document.createElement('div'); ov.className = 'ov top2 calov'; document.body.appendChild(ov);
    const done = v => { ov.remove(); res(v); };
    const draw = () => {
      let body;
      if (mode === 'm') {
        const fm = f ? f.slice(0, 7) : '', tm = t ? t.slice(0, 7) : fm;
        body = `<div class="calh"><button type="button" data-cn="-12">‹</button><b>${yr}</b><button type="button" data-cn="12">›</button></div><div class="calm">${MESL.map((n, i) => { const k = `${yr}-${p2(i + 1)}`, on = fm && (k === fm || k === tm), inr = fm && tm && k > fm && k < tm; return `<button type="button" class="${on ? 'on' : inr ? 'inr' : ''}" data-cm="${k}">${n.slice(0, 3)}</button>`; }).join('')}</div>`;
      } else {
        const [y, m] = ym.split('-').map(Number), off = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), td = todayStr();
        let g = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<i class="dw">${x}</i>`).join('') + '<i></i>'.repeat(off);
        for (let d = 1; d <= n; d++) { const k = ymd(y, m, d), on = k === f || k === t, inr = f && t && k > f && k < t; g += `<button type="button" class="${on ? 'on' : inr ? 'inr' : ''}${k === td ? ' td' : ''}" data-cd="${k}">${d}</button>`; }
        body = `<div class="calh"><button type="button" data-cn="-1">‹</button><b>${MESL[m - 1]} ${y}</b><button type="button" data-cn="1">›</button></div><div class="cald">${g}</div>`;
      }
      const hint = month ? 'Tocá el mes' : range ? (f && !t && pk === 1 ? `Tocá ${mode === 'm' ? 'el mes' : 'el día'} final` : f ? rangeTxt(f, t) : `Tocá ${mode === 'm' ? 'el mes' : 'el día'} de inicio`) : (f ? dShort(f) : 'Tocá un día');
      ov.innerHTML = `<div class="sheet calsh"><div class="sh-h"><h2>${title || '📅'}</h2>${range ? `<button type="button" class="calmode" data-cmode aria-label="${mode === 'm' ? 'Elegir días exactos' : 'Elegir por meses'}" title="${mode === 'm' ? 'Elegir días exactos' : 'Elegir por meses'}">${mode === 'm' ? '✏️' : '🗓️'}</button>` : ''}<button class="x" data-cx>✕</button></div><div class="sh-b">${body}<div class="calf"><span class="calhint">${esc(hint)}</span>${range && f ? '<button type="button" class="chip" data-cnofin>∞ Sin fin</button>' : ''}<button type="button" class="btn" data-cok ${f ? '' : 'disabled'}>Listo</button></div></div></div>`;
    };
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('[data-cx]')) return done(null);
      const nv = e.target.closest('[data-cn]'); if (nv) { const k = +nv.dataset.cn; if (mode === 'm') yr += k / 12; else { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + k, 1); ym = ymd(d.getFullYear(), d.getMonth() + 1, 1).slice(0, 7); } return draw(); }
      if (e.target.closest('[data-cmode]')) { mode = mode === 'm' ? 'd' : 'm'; if (f) { ym = f.slice(0, 7); yr = +ym.slice(0, 4); } return draw(); }
      if (e.target.closest('[data-cnofin]')) { t = ''; return done({ from: f, to: '' }); }
      if (e.target.closest('[data-cok]')) return done({ from: f, to: t });
      const cm = e.target.closest('[data-cm]'); if (cm) { const k = cm.dataset.cm; if (month) return done({ from: k + '-01', to: '' }); if (pk === 1 && f) { const fm = f.slice(0, 7); if (k < fm) { t = eom(fm); f = k + '-01'; } else t = eom(k); pk = 0; } else { f = k + '-01'; t = ''; pk = 1; } return draw(); }
      const cd = e.target.closest('[data-cd]'); if (cd) { const k = cd.dataset.cd; if (!range) { f = k; return done({ from: f, to: '' }); } if (pk === 1 && f) { if (k < f) { t = f; f = k; } else t = k; pk = 0; } else { f = k; t = ''; pk = 1; } return draw(); }
    });
    draw();
  });
}
/* Reemplaza los <input type=date> de un formulario por un botón con el calendario de arriba */
function modernDates(el) {
  el.querySelectorAll('input[data-rangeto]').forEach(i => { const r = el.querySelector(`[name="${i.dataset.rangeto}"]`); if (r) { r.dataset.mod = '1'; r.type = 'hidden'; } });
  el.querySelectorAll('input[type=date]').forEach(inp => {
    if (inp.dataset.mod) return; inp.dataset.mod = '1'; const rt = inp.dataset.rangeto ? el.querySelector(`[name="${inp.dataset.rangeto}"]`) : null, hs = el.querySelector('[name=hasend]');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'datebtn'; inp.type = 'hidden'; inp.after(b);
    if (rt) { if (hs) { const w = hs.closest('.sw'); if (w) w.style.display = 'none'; const sc = el.querySelector('[data-sec=endd]'); if (sc) sc.style.display = 'none'; } }
    const isR = () => !!rt && (gc(el, 'rep') || 'monthly') === 'monthly' && !el.querySelector('[data-sec=cu]:not(.hid)');
    const paint = () => { b.innerHTML = `<span>📅</span><b>${esc(isR() ? rangeTxt(inp.value, hs && hs.checked ? rt.value : '') : inp.value ? dShort(inp.value) : 'Elegir fecha')}</b>${isR() ? '<i>✏️</i>' : ''}`; };
    b.addEventListener('click', async () => { const lb = (inp.closest('.fld') || {}).querySelector ? inp.closest('.fld').querySelector('label') : null, r = await calPop({ from: inp.value, to: rt && hs && hs.checked ? rt.value : '', range: isR(), title: lb ? lb.textContent.replace(/\s*i$/, '').trim() : '📅' }); if (!r) return; inp.value = r.from; if (rt) { rt.value = r.to || ''; if (hs) { hs.checked = !!r.to; hs.dispatchEvent(new Event('change')); } } inp.dispatchEvent(new Event('change', { bubbles: true })); paint(); });
    el.addEventListener('chip', paint); inp.addEventListener('change', paint); paint();
  });
}
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const bothC = () => `<span class="cpics">${PIDS().slice(0, 3).map(i => { const c = cOf(i), u = c.pic || c.gp; return u ? `<img class="cpic" src="${esc(u)}" alt="" referrerpolicy="no-referrer">` : `<i class="cpic ini">${esc((nm(i) || '?')[0].toUpperCase())}</i>`; }).join('')}</span>${bothL()}`;
const pch = () => PIDS().map(i => [i, ((cOf(i).pic || cOf(i).gp) ? `<img class="cpic" src="${esc(cOf(i).pic || cOf(i).gp)}" alt="" referrerpolicy="no-referrer">` : '') + esc(nm(i))]);
const sumP = o => PIDS().reduce((q, i) => q + (o[i] || 0), 0);
const cur = () => S().currency || '$';
const FXT = { mine: '📒 Mi promedio', oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', contadoconliqui: 'CCL', tarjeta: 'Tarjeta', mayorista: 'Mayorista' };
let fxData = lsGet('cuentas-fx', { t: 0, r: {} });
const fxLogOf = () => [...(S().fxLog || [])].sort((a, b) => a.d < b.d ? 1 : -1);
const myAvg = () => { const l = fxLogOf().slice(0, S().fxN || 4); return l.length ? l.reduce((s, x) => s + x.v, 0) / l.length : 0; };
const rateOf = k => k === 'mine' ? myAvg() : fxData.r[k];
const fxT = () => ui.fxType || (myAvg() ? 'mine' : 'oficial');
const fxRate = () => num(ui.fxMan) || rateOf(fxT()) || 0;
const usdOn = () => !!ui.usd && fxRate() > 0;
const fmt = n => usdOn() ? (n < 0 ? '-' : '') + 'US$ ' + (Math.abs(n) / fxRate() || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (n < 0 ? '-' : '') + cur() + Math.round(Math.abs(n) || 0).toLocaleString('es-AR');
async function fxLoad(force) {
  if (!force && Date.now() - fxData.t < 600000 && Object.keys(fxData.r).length) return;
  try { const l = await fetch('https://dolarapi.com/v1/dolares').then(r => r.json()), r = {}; l.forEach(x => { if (x.casa && x.venta) r[x.casa] = x.venta; }); fxData = { t: Date.now(), r }; lsSet('cuentas-fx', fxData); render(); if (force) toast('Cotización actualizada'); }
  catch (e) { if (force) toast('No pude traer la cotización'); }
}
/* ---------- Monedas libres ---------- */
const CUR_MAIN = ['ARS', 'USD', 'EUR', 'BRL', 'UYU', 'CLP', 'COP', 'MXN', 'PYG', 'BOB', 'PEN', 'GBP', 'JPY', 'CNY', 'CAD', 'CHF'];
const CUR_SYM = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', UYU: '$U', MXN: 'MX$', PYG: '₲', BOB: 'Bs', PEN: 'S/', GBP: '£', JPY: '¥', CNY: 'CN¥', CAD: 'CA$' };
const CUR_NAME = { ARS: 'Peso argentino', USD: 'Dólar', EUR: 'Euro', BRL: 'Real', UYU: 'Peso uruguayo', CLP: 'Peso chileno', COP: 'Peso colombiano', MXN: 'Peso mexicano', PYG: 'Guaraní', BOB: 'Boliviano', PEN: 'Sol', GBP: 'Libra', JPY: 'Yen', CNY: 'Yuan', CAD: 'Dólar canadiense', CHF: 'Franco suizo' };
let fxAll = lsGet('cuentas-fx2', { t: 0, r: {} });
async function fxLoad2(force) { if (!force && Date.now() - fxAll.t < 6 * 3600e3 && Object.keys(fxAll.r).length) return; try { const j = await fetch('https://open.er-api.com/v6/latest/USD').then(r => r.json()); if (j && j.rates) { fxAll = { t: Date.now(), r: j.rates }; lsSet('cuentas-fx2', fxAll); } } catch (e) { } }
const arsPerUsd = () => rateOf(fxT()) || fxAll.r.ARS || 0;
const autoRate = c => { const v = c === 'ARS' ? 1 : c === 'USD' ? arsPerUsd() : (fxAll.r[c] && arsPerUsd() ? arsPerUsd() / fxAll.r[c] : 0); return v ? Math.round(v * 10000) / 10000 : 0; };
const curSym = c => CUR_SYM[c] || c;
const curAmt = it => it.cur && it.cur !== 'ARS' && it.amt0 ? it.amt0 : it.amt;
const nfmt = n => (+n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const curTag = it => it && it.cur && it.cur !== 'ARS' && it.amt0 ? ` · ${curSym(it.cur)} ${nfmt(it.amt0)}` : '';
const curSel = (cur, rate, amt, lbl) => { const c = cur || 'ARS', known = CUR_MAIN.includes(c); return `<div class="fld curf"><label>${lbl || 'Monto'}</label><div class="amrow"><button type="button" class="curpill" data-curtog aria-label="Cambiar moneda"><b>${esc(known ? (CUR_SYM[c] || c) : c)}</b><i>▾</i></button>${numInp('amt', amt, '0')}</div><input type="hidden" name="cur" value="${known ? c : 'OTRA'}"><div class="curs hid">${CUR_MAIN.map(k => `<button type="button" class="cur${k === c ? ' on' : ''}" data-cu="${k}" title="${esc(CUR_NAME[k])}" aria-label="${esc(CUR_NAME[k])}"><b>${esc(CUR_SYM[k] || k)}</b></button>`).join('')}<button type="button" class="cur${known ? '' : ' on'}" data-cu="OTRA" aria-label="Otra moneda"><b>＋</b></button></div></div><div data-sec="curx" class="${known ? 'hid' : ''}">${fld('Nombre de la moneda', inp('curx', known ? '' : c, 'placeholder="Ej: patacones"'))}</div><div data-sec="rt" class="${c === 'ARS' ? 'hid' : ''}">${fld('Cotización (pesos por 1 de esa moneda)', numInp('rate', rate || '', 'Ej: 1500'), 'Se completa sola con la cotización del día. Podés cambiarla.')}</div>`; };
const curBind = el => { const sel = el.querySelector('[name=cur]'); if (!sel) return; el.addEventListener('click', e => { const tg = e.target.closest('[data-curtog]'); if (tg) { el.querySelector('.curs').classList.toggle('hid'); return; } const b = e.target.closest('[data-cu]'); if (!b) return; const pb = el.querySelector('.curpill b'); if (pb && b.dataset.cu !== 'OTRA') { pb.textContent = b.querySelector('b').textContent; el.querySelector('.curs').classList.add('hid'); } sel.value = b.dataset.cu; el.querySelectorAll('[data-cu]').forEach(x => x.classList.toggle('on', x === b)); sel.dispatchEvent(new Event('change')); }); const rt = el.querySelector('[name=rate]'); const upd = () => { const c = sel.value; el.querySelector('[data-sec=curx]').classList.toggle('hid', c !== 'OTRA'); el.querySelector('[data-sec=rt]').classList.toggle('hid', c === 'ARS'); }; const fill = () => { const c = sel.value; if (c !== 'ARS' && c !== 'OTRA' && !num(rt.value)) { const r = autoRate(c); if (r) rt.value = String(r).replace('.', ','); } }; sel.addEventListener('change', () => { const c = sel.value; if (c !== 'OTRA') rt.value = c === 'ARS' ? '' : (autoRate(c) ? String(autoRate(c)).replace('.', ',') : ''); upd(); fxLoad2().then(fill); }); upd(); fxLoad2().then(fill); };
const readCur = el => { const s = el.querySelector('[name=cur]'); if (!s) return { cur: 'ARS', rate: 1 }; let c = s.value; if (c === 'OTRA') c = (gv(el, 'curx') || '').trim() || 'OTRA'; if (c === 'ARS') return { cur: 'ARS', rate: 1 }; const r = num(gv(el, 'rate')) || autoRate(c); if (!r) { toast('Poné la cotización de ' + c); return null; } return { cur: c, rate: r }; };
function fxModal() {
  const T = fxT(), hh = fxData.t ? new Date(fxData.t) : null;
  openModal({
    title: '💵 Cotización del dólar',
    body: `<p class="mut">${hh ? 'Actualizada ' + String(hh.getHours()).padStart(2, '0') + ':' + String(hh.getMinutes()).padStart(2, '0') : 'Todavía sin datos'}. Se actualiza sola al abrir la app. Uso el precio de venta.</p>` + fld('¿Cuál usar?', chips('t', Object.entries(FXT).map(([k, v]) => [k, `${v}${rateOf(k) ? ' · $' + Math.round(rateOf(k)).toLocaleString('es-AR') : ''}`]), T)) + fld('O tu propia cotización (opcional)', numInp('man', ui.fxMan || '', 'Ej: 1450'), 'Si la completás, se usa esa en vez de la de arriba.') +
      `<div class="hnt">Fuente: dolarapi.com (precios de mercado). Mercado Pago y Galicia no publican sus cotizaciones para otras apps; la “Oficial” es muy parecida pero puede diferir unos pesos. Los montos se cargan siempre en pesos.</div>`,
    actions: [{ label: 'Actualizar', cls: 'sec', fn: () => { fxLoad(true); return false; } }, { label: '📒 Cargar valor', cls: 'sec', fn: () => { setTimeout(fxAddModal, 60); } }, { label: 'Listo', fn: el => { ui.fxType = gc(el, 't') || fxT(); ui.fxMan = num(gv(el, 'man')) || 0; setUI(); render(); } }]
  });
}
function fxAddModal() {
  if (!canP()) return toast('Tu rol no permite esto');
  const l = fxLogOf(), N = S().fxN || 4, avg = myAvg();
  openModal({
    title: '📒 Valor del dólar',
    body: fld('¿A cuánto está hoy? (en pesos)', numInp('v', '', 'Ej: 1500')) + fld('Fecha', `<input type="date" name="d" value="${todayStr()}">`) + fld('Promediar las últimas', numInp('n', N, '4'), 'Cargadas. Con una por semana, 4 = el último mes.') +
      (l.length ? `<div class="card sum"><div class="mut">Promedio actual</div><div class="big">$${Math.round(avg).toLocaleString('es-AR')}</div></div>` + l.slice(0, 12).map((x, i) => `<div class="mem"><span class="mm">${esc(dm(x.d))} · <b>$${Math.round(x.v).toLocaleString('es-AR')}</b>${i < N ? ' <small>cuenta</small>' : ''}</span><button class="x" data-fxdel="${esc(x.id)}">✕</button></div>`).join('') : '<p class="mut">Cargá el valor cada tanto (por ejemplo una vez por semana) y la app promedia. Después se usa en el botón de dólares.</p>'),
    onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-fxdel]'); if (!b) return; S().fxLog = (S().fxLog || []).filter(x => x.id !== b.dataset.fxdel); backend.saveSettings(); render(); setTimeout(fxAddModal, 60); }),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, { label: 'Guardar valor', fn: el => { const v = num(gv(el, 'v')); if (!v) { toast('Poné el valor'); return false; } S().fxN = Math.max(1, Math.min(30, Math.round(num(gv(el, 'n'))) || 4)); S().fxLog = [...(S().fxLog || []), { id: uid(), d: gv(el, 'd') || todayStr(), v }].slice(-60); ui.fxType = 'mine'; ui.fxMan = 0; setUI(); backend.saveSettings(); render(); toast('Valor guardado'); } }]
  });
}
let lpFired = false;
document.addEventListener('pointerdown', e => { const b = e.target.closest('.curb'); if (!b || !usdOn()) return; clearTimeout(window.__lp); window.__lp = setTimeout(() => { lpFired = true; setTimeout(() => { lpFired = false; }, 900); fxAddModal(); }, 600); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(window.__lp)));
document.addEventListener('contextmenu', e => { if (e.target.closest('.curb')) e.preventDefault(); });
const toggleUsd = async () => { if (lpFired) { lpFired = false; return; } if (!fxRate()) { await fxLoad(true); if (!fxRate()) { toast('Sin cotización: cargala a mano'); return fxModal(); } } ui.usd = !ui.usd; setUI(); render(); };
const pc = n => (isFinite(n) ? (n * 100).toFixed(1).replace('.0', '') : '–') + '%';

/* ================= cálculo ================= */
/* Facturas leídas del mail (las carga un script de Gmail como pays kind 'bill'): reemplazan el monto del mes del gasto fijo de ese servicio */
const BILLRE = { EDES: /\bluz\b|edes|electric/i, Camuzzi: /\bgas\b|camuzzi/i };
function billOf(f, m) { return (store.pays || []).filter(p => p.kind === 'bill' && BILLRE[p.svc] && BILLRE[p.svc].test(f.desc || '') && String(p.due || '').slice(0, 7) === m).sort((a, b) => a.due < b.due ? 1 : -1)[0]; }
const billBar = b => { const u = /^https:\/\//.test(b.url || '') ? b.url : ''; return `<div class="billrow">🧾 Factura del mail · vence ${esc(dm(b.due))}${u ? ` <a href="${esc(u)}" target="_blank" rel="noopener">Pagar ahora</a>` : ''}</div>`; };
const fxAmt = (f, m) => { const b = billOf(f, m); if (b) return b.amt; if (!f.aum || !f.next || m < f.next) return f.amt; let r = 1; if (f.amode === 'idx') { for (let t = f.next, i = 0; t <= m && i < 60; t = addM(t, f.aum), i++) r *= idxStep(f, t).r; } else r = Math.pow(1 + (f.apct || 0) / 100, Math.floor(mdiff(f.next, m) / f.aum) + 1); return Math.round(f.amt * r); };
function activeFixed(m, src) { return (src || store.fixed).filter(f => (!f.from || f.from <= m) && (!f.to || f.to >= m)).map(f => ({ ...f, amt: fxAmt(f, m) })); }
export function compute(m, method) {
  const P = S(); method = method || P.method; const ids = PIDS(), n = ids.length, Z = () => Object.fromEntries(ids.map(i => [i, 0]));
  const inc = incomesOf(m);
  const g = Z(), tot = Z(), priv = Z();
  let jointIn = 0;
  inc.forEach(i => { if (i.p === 'C') jointIn += i.amt; else if (!ids.includes(i.p)) return; else if (!i.counts) priv[i.p] += i.amt; else { tot[i.p] += i.amt; g[i.p] += i.amt; } });
  const act = activeFixed(m);
  const pers = Z(), persD = Z();
  act.filter(f => f.kind !== 'comun').forEach(f => { const p = ids.includes(f.p) ? f.p : 'A'; pers[p] += f.amt; if (f.ded !== false) persD[p] += f.amt; });
  const common = act.filter(f => f.kind === 'comun');
  const fundAmt = P.fund || 0, budget = P.varBudget || 0;
  const vs = store.vars.filter(v => (v.date || '').slice(0, 7) === m);
  const vc = vs.filter(v => v.kind === 'comun');
  const spentCommon = { ...Z(), C: 0 }; vc.forEach(v => { const k = ids.includes(v.paidBy) ? v.paidBy : 'C'; spentCommon[k] += v.amt; });
  const spentCommonTot = Object.values(spentCommon).reduce((q, x) => q + x, 0);
  const varAmt = budget > 0 ? Math.max(budget, spentCommonTot) : spentCommonTot;
  const Cfixed = common.reduce((q, f) => q + f.amt, 0);
  const C = Cfixed + fundAmt;
  const Cx = C + (P.varMethod === 'same' ? varAmt : 0);
  const base = Object.fromEntries(ids.map(i => [i, Math.max(g[i] - persD[i], 0)]));
  const clamp = x => Math.min(1, Math.max(0, x));
  const equal = () => Object.fromEntries(ids.map(i => [i, 1 / n]));
  const nrm = o => { const t = ids.reduce((q, i) => q + o[i], 0); return t > 0 ? Object.fromEntries(ids.map(i => [i, o[i] / t])) : equal(); };
  const restF = fa => { const others = ids.filter(i => i !== 'A'), sb = others.reduce((q, i) => q + base[i], 0), o = { A: fa }; others.forEach(i => { o[i] = (1 - fa) * (sb > 0 ? base[i] / sb : 1 / others.length); }); return o; };
  const setF = (vals, tt) => {
    const set = ids.filter(i => vals[i] !== undefined && vals[i] !== null && vals[i] !== ''), uns = ids.filter(i => !set.includes(i));
    if (!set.length) return equal();
    const s = set.reduce((q, i) => q + Math.max(0, +vals[i] || 0) / tt, 0), o = {};
    if (!uns.length || s >= 1) { set.forEach(i => { o[i] = Math.max(0, +vals[i] || 0) / tt / Math.max(s, 1e-9); }); uns.forEach(i => { o[i] = 0; }); return s > 0 ? o : equal(); }
    set.forEach(i => { o[i] = Math.max(0, +vals[i] || 0) / tt; });
    const sb = uns.reduce((q, i) => q + base[i], 0); uns.forEach(i => { o[i] = (1 - s) * (sb > 0 ? base[i] / sb : 1 / uns.length); }); return o;
  };
  function fracs(mt) {
    if (mt === 'half') return equal();
    if (mt === 'pct') return setF(P.pcts || (P.pctA !== undefined ? { A: P.pctA } : {}), 100);
    if (mt === 'fixed') return Cx > 0 ? setF(P.fixeds || (P.fixedA !== undefined ? { A: P.fixedA } : {}), Cx) : equal();
    if (mt === 'eq') {
      const G = ids.reduce((q, i) => q + g[i], 0), PD = ids.reduce((q, i) => q + persD[i], 0); if (Cx <= 0 || G <= 0) return equal();
      return nrm(Object.fromEntries(ids.map(i => [i, Math.max(0, g[i] * (Cx + PD) / G - persD[i])])));
    }
    return nrm(base);
  }
  const fMain = fracs(method);
  const sh = Z();
  common.forEach(f => { const mt = (f.ov && f.ov !== 'def') ? f.ov : method, fr = mt === 'custom' ? restF(clamp((f.pctA ?? 50) / 100)) : (mt === method ? fMain : fracs(mt)); ids.forEach(i => { sh[i] += f.amt * fr[i]; }); });
  ids.forEach(i => { sh[i] += fundAmt * fMain[i]; });
  const fVar = P.varMethod === 'same' ? fMain : fracs(P.varMethod);
  const bud = Object.fromEntries(ids.map(i => [i, varAmt * fVar[i]]));
  const pot = C + varAmt, kk = pot > 0 ? Math.max(0, pot - jointIn) / pot : 1;
  const ap = Object.fromEntries(ids.map(i => [i, (sh[i] + bud[i]) * kk]));
  const persVar = Z(); vs.filter(v => v.kind === 'personal').forEach(v => { persVar[ids.includes(v.p) ? v.p : 'A'] += v.amt; });
  const left = Object.fromEntries(ids.map(i => [i, tot[i] - pers[i] - ap[i] - persVar[i]]));
  const leftBV = Object.fromEntries(ids.map(i => [i, tot[i] - pers[i] - ap[i]]));
  return {
    inc, g, tot, priv, jointIn, varAmt, pers, act, common, C, Cfixed, fundAmt, budget, fMain: fMain.A, fVar: fVar.A, fm: fMain, fv: fVar, sh, bud, ap, shA: sh.A, shB: sh.B, budA: bud.A, budB: bud.B, apA: ap.A, apB: ap.B, vs, vc, spentCommon, spentCommonTot, persVar, left, leftBV,
    leftPct: Object.fromEntries(ids.map(i => [i, tot[i] > 0 ? left[i] / tot[i] : NaN])),
    leftBVPct: Object.fromEntries(ids.map(i => [i, tot[i] > 0 ? leftBV[i] / tot[i] : NaN])), base
  };
}

/* ================= apariencia ================= */
function patternSVG() {
  const p = PATTERNS[theme.pattern] || PATTERNS.none;
  const op = Math.min(1, Math.max(0.02, num(theme.patOpacity) || .18));
  const size = Math.min(160, Math.max(40, num(theme.patSize) || 70));
  const dark = theme.mode === 'dark';
  const ink = dark ? '#ffffff' : '#000000';
  let inner = '';
  if (p.shape === 'dots') {
    inner = `<circle cx="${size * .25}" cy="${size * .25}" r="${size * .07}" fill="${ink}" opacity="${op}"/><circle cx="${size * .75}" cy="${size * .75}" r="${size * .07}" fill="${ink}" opacity="${op}"/>`;
  } else if (p.shape === 'lines') {
    inner = `<path d="M0 ${size * .5}L${size} ${size * .5}" stroke="${ink}" stroke-width="2" opacity="${op}"/>`;
  } else {
    let em = p.emojis;
    if (theme.pattern === 'custom') em = Array.from(String(theme.patEmojis || '').replace(/\s+/g, '')).filter(c => c.trim());
    if (!em.length) return '';
    const fs = size * .3;
    // dos emojis por baldosa, escalonados y rotados como el fondo de WhatsApp
    const pick = i => em[i % em.length];
    inner = `<text x="${size * .12}" y="${size * .38}" font-size="${fs}" opacity="${op}" transform="rotate(-14 ${size * .2} ${size * .3})">${pick(0)}</text>` +
      `<text x="${size * .58}" y="${size * .88}" font-size="${fs}" opacity="${op}" transform="rotate(12 ${size * .65} ${size * .8})">${pick(1)}</text>`;
    if (em.length > 2) inner += `<text x="${size * .6}" y="${size * .3}" font-size="${fs * .75}" opacity="${op}" transform="rotate(8 ${size * .65} ${size * .25})">${pick(2)}</text>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${inner}</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}
function applyTheme() {
  const r = document.documentElement;
  r.setAttribute('data-mode', theme.mode === 'dark' ? 'dark' : 'light');
  document.body.classList.toggle('hideamt', lsGet('cuentas-hideamt', false) === true);
  const T2 = theme.t2 || '#7c5cff', T3 = theme.t3 || '#ffb627'; r.style.setProperty('--accent', theme.accent); r.style.setProperty('--t2', T2); r.style.setProperty('--t3', T3); r.style.setProperty('--gold', T3);
  r.style.setProperty('--font', (FONTS[theme.font] || FONTS.system)[1]);
  r.style.setProperty('--a', cOf('A').col || S().colorA || '#2f6fed');
  r.style.setProperty('--b', cOf('B').col || S().colorB || '#d9468f');
  const bg = theme.mode === 'dark' ? shade(theme.bg, -0.88) : theme.bg;
  r.style.setProperty('--bg', bg);
  // Fondo con color: manchas suaves que salen del color elegido, sobre el color de fondo del tema
  const dk = theme.mode === 'dark', mx = (c, p) => `color-mix(in srgb,${c} ${p}%,transparent)`, blobs = dk ? [['100% 0', 'var(--accent)', 42, 480], ['0 30%', T2, 26, 420], ['100% 70%', `color-mix(in srgb,${T2} 50%,${T3})`, 18, 420], ['0 100%', T3, 16, 440]] : [['100% 0', 'var(--accent)', 62, 520], ['0 28%', T2, 34, 440], ['100% 66%', `color-mix(in srgb,${T2} 45%,${T3})`, 32, 440], ['0 100%', T3, 48, 480]];
  document.body.style.backgroundImage = [...blobs.map(([at, c, p, r]) => `radial-gradient(circle at ${at},${mx(c, p)},transparent ${r}px)`), patternSVG(), `linear-gradient(170deg,color-mix(in srgb,var(--accent) ${dk ? 14 : 30}%,var(--bg)),color-mix(in srgb,${T2} ${dk ? 8 : 16}%,var(--bg)) 55%,color-mix(in srgb,${T3} ${dk ? 5 : 22}%,var(--bg)))`].filter(Boolean).join(',');
  document.body.style.backgroundSize = `auto,auto,auto,auto,${num(theme.patSize) || 70}px,auto`;
  document.body.style.backgroundAttachment = 'fixed';
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = theme.accent;
  document.title = S().title || 'Cuentas';
}
function shade(hex, amt) { // amt negativo oscurece hacia casi negro
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return '#' + c.map(v => Math.round(v * (1 + amt)).toString(16).padStart(2, '0')).join('');
}

/* ================= UI: ayudas ================= */
const pColor = p => p === 'A' ? 'var(--a)' : p === 'B' ? 'var(--b)' : (cOf(p).col) || ((EXTRA().find(e => e.id === p) || {}).color || 'var(--mut)');
const dot = p => `<i class="dot" style="background:${pColor(p)}"></i>`;
const chips = (name, opts, val, multi) => `<div class="chips" data-name="${name}" ${multi ? 'data-multi="1"' : ''}>${opts.map(([v, l]) => `<button type="button" class="chip ${(multi ? (val || []).map(String).includes(String(v)) : String(val) === String(v)) ? 'on' : ''}" data-v="${esc(v)}">${l}</button>`).join('')}</div>`;
const fld = (label, inner, hint) => `<div class="fld"><label>${label}${hint ? ' <button type="button" class="ii" data-tip aria-label="Más info">i</button>' : ''}</label>${hint ? `<div class="hnt tip hid">${hint}</div>` : ''}${inner}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-tip]'); if (!b) return; e.preventDefault(); const h = b.closest('.fld').querySelector('.tip'); if (h) h.classList.toggle('hid'); });
const inp = (name, val, extra) => `<input type="text" name="${name}" value="${esc(val ?? '')}" ${extra || ''}>`;
const dOf = (d, m) => d || (m ? m + '-01' : ''), eOf = (d, m) => d || (m ? m + '-' + String(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate()).padStart(2, '0') : '');
const numInp = (name, val, ph) => `<input type="text" inputmode="decimal" name="${name}" value="${val === '' || val == null ? '' : esc(val)}" placeholder="${esc(ph || '')}">`;
const sw = (name, on, label) => `<label class="sw"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span class="knob"></span><span>${label}</span></label>`;
const sugs = (name, list) => `<div class="sugs">${list.map(s => `<button type="button" class="sug" data-fill="${name}" data-val="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
const gv = (el, n) => (el.querySelector(`[name="${n}"]`) || {}).value ?? '';
const gb = (el, n) => !!(el.querySelector(`[name="${n}"]`) || {}).checked;
const gc = (el, n) => { const g = el.querySelector(`.chips[data-name="${n}"]`); if (!g) return ''; const on = [...g.querySelectorAll('.chip.on')].map(c => c.dataset.v); return g.dataset.multi ? on : (on[0] ?? ''); };
const nA = () => esc(S().nameA), nB = () => esc(S().nameB);
const personName = p => esc(nm(p));
function toast(msg, ms) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2200); }

const addM = (m, k) => { let [y, mo] = m.split('-').map(Number); mo += k; y += Math.floor((mo - 1) / 12); mo = (((mo - 1) % 12) + 12) % 12 + 1; return y + '-' + String(mo).padStart(2, '0'); };
const ROLES = { owner: 'Dueño', admin: 'Administrador', editor: 'Colaborador', viewer: 'Solo ver' };
const myRole = () => { if (backend && backend.demo) { const r = new URLSearchParams(location.search).get('role'); return ROLES[r] ? r : 'owner'; } if (session.email && session.email === store.owner) return 'owner'; const r = (store.roles || {})[session.email]; return (r === 'editor' || r === 'viewer') ? r : 'admin'; };
const isAdmin = () => { const r = myRole(); return r === 'owner' || r === 'admin'; };
const isOwner = () => myRole() === 'owner';
const OWN = ['vars', 'items', 'pays', 'incomes', 'fixed', 'goals', 'debts'];
const PG = [['gasto', '🧾', 'gastos variables'], ['fijo', '📌', 'gastos fijos'], ['ingreso', '💵', 'ingresos'], ['pagar', '✅', 'pagos'], ['meta', '🎯', 'metas'], ['deuda', '🤝', 'deudas'], ['compras', '🛒', 'compras y comidas'], ['cuenta', '🏦', 'cuentas y ahorros']];
const PV = { v: 'Ver', c: 'Cargar', e: 'Editar', d: 'Eliminar' };
const PEXTRA = { rep: 'Ver balance y reportes', act: 'Ver la actividad', any: 'Editar y borrar lo que cargaron otros', prm: 'Cambiar parámetros (reparto, nombres, moneda, cotización)', bud: 'Presupuestos por categoría', exp: 'Exportar a Excel', bak: 'Respaldo e importar datos' };
const canP = () => isAdmin() || has('prm'), canB = () => isAdmin() || has('bud'), canA = () => isAdmin() || hasAny('cuenta'), canX = () => isAdmin() || has('exp');
const PALL = [...PG.flatMap(([g]) => Object.keys(PV).map(a => g + ':' + a)), ...Object.keys(PEXTRA)];
const PCOL = { vars: 'gasto', items: 'gasto', incomes: 'ingreso', fixed: 'fijo', pays: 'pagar', goals: 'meta', debts: 'deuda' };
const LEG = { gasto: 'gasto:c', ingreso: 'ingreso:c', fijo: 'fijo:c', pagar: 'pagar:c', meta: 'meta:c', deuda: 'deuda:c', ver: 'rep' };
const expandP = l => { const o = new Set(l || []); (l || []).forEach(k => { if (PG.some(x => x[0] === k)) Object.keys(PV).forEach(a => o.add(k + ':' + a)); if (k === 'ver') { PG.forEach(([g]) => o.add(g + ':v')); o.add('rep'); } }); return [...o]; };
const permsOf = () => { const r = myRole(); if (r === 'owner' || r === 'admin') return PALL; if (r === 'viewer') return expandP(['ver']); if (backend && backend.demo) { const q = new URLSearchParams(location.search).get('perms'); if (q) return expandP(q.split(',')); } return expandP((store.perms || {})[session.email] || ['gasto', 'pagar']); };
const canMod = () => permsOf().some(k => k.startsWith('compras:'));
const has = k => permsOf().includes(LEG[k] || k);
const hasAny = g => Object.keys(PV).some(a => has(g + ':' + a));
const allRoles = () => ({ admin: { name: 'Administrador', emoji: '🛡️', fixed: 1, d: 'Carga, edita y borra todo. Ve ingresos, ajustes y actividad. No maneja accesos.' }, viewer: { name: 'Solo ver', emoji: '👁️', fixed: 1, d: 'Mira balance, gastos y reportes. No cambia nada.' }, ...(store.rolesDef || {}) });
const roleIdOf = e => { const b = (store.roles || {})[e] || 'admin'; if (b === 'admin' || b === 'viewer') return b; const r = (store.roleOf || {})[e]; return (store.rolesDef || {})[r] ? r : 'custom'; };
const roleLbl = e => { if (e === store.owner) return '👑 Dueño'; const r = allRoles()[roleIdOf(e)]; return r ? r.emoji + ' ' + r.name : '✍️ Personalizado'; };
const mdiff = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };
const occurs = (it, m) => (it.rep === 'monthly') ? (it.m <= m && (!it.to || it.to >= m) && !(it.ps || []).includes(m)) : it.m === m;
// Fijo mensual: el monto del mes pasado se repite; si lo cambiás en un mes, vale desde ese mes en adelante (it.ov = {mes: monto})
const ovAmt = (it, m) => { const k = Object.keys(it.ov || {}).filter(x => x <= m).sort().pop(); return k ? it.ov[k] : it.amt; };
function incomesOf(m, src) { return (src || store.incomes).filter(i => occurs(i, m)).map(i => i.rep === 'monthly' && i.ov ? { ...i, amt: ovAmt(i, m) } : i); }
const rangeField = (na, nb, a, b, hint) => `<div class="rp" data-rp data-m="${esc(((a || b || todayStr()) + '').slice(0, 7))}"><input type="hidden" name="${na}" value="${esc(a || '')}"><input type="hidden" name="${nb}" value="${esc(b || '')}"><div class="rpc"></div>${hint ? `<div class="hnt">${hint}</div>` : ''}</div>`;
function rpDraw(bx) {
  const ins = bx.querySelectorAll('input[type=hidden]'), a = ins[0].value, b = ins[1].value, m = bx.dataset.m, [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate(), off = (new Date(y, mo - 1, 1).getDay() + 6) % 7, pad = n => String(n).padStart(2, '0');
  const dd = x => x.slice(8, 10) + '/' + x.slice(5, 7);
  let g = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<i class="rpw">${x}</i>`).join('') + '<i></i>'.repeat(off);
  for (let d = 1; d <= last; d++) { const k = m + '-' + pad(d), c = [a && k === a ? 'st' : '', b && k === b ? 'en' : '', a && b && k > a && k < b ? 'mid' : '', k === todayStr() ? 'td' : ''].join(' '); g += `<button type="button" class="rpd ${c}" data-rpd="${k}">${d}</button>`; }
  bx.querySelector('.rpc').innerHTML = `<div class="rpn"><button type="button" data-rpn="-1">‹</button><b>${esc(monthLabel(m))}</b><button type="button" data-rpn="1">›</button></div><div class="rpg">${g}</div><div class="rps">${a ? (b ? 'Del ' + dd(a) + ' al ' + dd(b) : 'Desde el ' + dd(a) + ' · tocá el día final') : 'Tocá el día de inicio'}${a ? ' <button type="button" class="lnk" data-rpc="1">Borrar</button>' : ''}</div>`;
  bx.dataset.ok = '1';
}
new MutationObserver(() => document.querySelectorAll('[data-rp]:not([data-ok])').forEach(rpDraw)).observe(document.body || document.documentElement, { childList: true, subtree: true });
document.addEventListener('click', e => {
  const bx = e.target.closest('[data-rp]'); if (!bx) return; const ins = bx.querySelectorAll('input[type=hidden]');
  const n = e.target.closest('[data-rpn]'), d = e.target.closest('[data-rpd]'), c = e.target.closest('[data-rpc]');
  if (n) bx.dataset.m = addM(bx.dataset.m, +n.dataset.rpn);
  else if (c) { ins[0].value = ''; ins[1].value = ''; }
  else if (d) { const k = d.dataset.rpd, a = ins[0].value, b = ins[1].value; if (!a || b) { ins[0].value = k; ins[1].value = ''; } else if (k < a) { ins[0].value = k; } else { ins[1].value = k; } }
  else return;
  rpDraw(bx); bx.dispatchEvent(new Event('rp', { bubbles: true }));
});
const IDXN = { icl: ['ICL', 'BCRA'], ipc: ['IPC', 'INDEC'], uva: ['UVA', 'BCRA'], cer: ['CER', 'BCRA'], cp: ['Casa Propia', 'a mano'] };
let idxD = lsGet('cuentas-idx', {}), idxBusy = false;
const bcraSer = async (id, desde) => { const out = []; for (let o = 0; o < 6000; o += 1000) { const j = await (await fetch(`https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/${id}?desde=${desde}&limit=1000&offset=${o}`)).json(); const d = ((j.results || [])[0] || {}).detalle || []; out.push(...d); if (d.length < 1000) break; } return out; };
const monthMap = arr => { const m = {}, dd = {}; for (const x of arr) { const ym = x.fecha.slice(0, 7); if (!dd[ym] || x.fecha < dd[ym]) { dd[ym] = x.fecha; m[ym] = +x.valor; } } return m; };
async function idxLoad(force) {
  if (idxBusy || (!force && idxD.t && Date.now() - idxD.t < 864e5)) return; idxBusy = true;
  const n = { ...idxD, t: Date.now() };
  for (const [k, id] of [['icl', 40], ['uva', 31], ['cer', 30]]) { try { n[k] = monthMap(await bcraSer(id, '2020-07-01')); } catch (e) { } }
  try { const ip = await (await fetch('https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26&start_date=2020-01-01&limit=200&format=json')).json(); const q = {}; (ip.data || []).forEach(([d, v]) => q[d.slice(0, 7)] = v); if (Object.keys(q).length) n.ipc = q; } catch (e) { }
  idxD = n; lsSet('cuentas-idx', n); idxBusy = false; window.dispatchEvent(new Event('idxready')); try { render(); } catch (e) { }
}
const idxLag = k => k === 'ipc' ? 2 : 0;
function idxStep(f, t) {
  const k = f.aidx, a = f.aum, v = idxD[k];
  if (k && k !== 'cp' && v) {
    const p1 = addM(t, -idxLag(k)), p0 = addM(p1, -a);
    if (v[p1] && v[p0]) return { r: v[p1] / v[p0], est: false, p0, p1, k };
    const L = Object.keys(v).sort().pop(), L0 = L && addM(L, -a);
    if (L && v[L0]) return { r: v[L] / v[L0], est: true, p0: L0, p1: L, k };
  }
  return { r: 1 + (f.apct || 0) / 100, est: f.amode === 'idx', man: true, k };
}
function raiseInfo(f, m) { if (!f.aum || !f.next) return null; let t = f.next; for (let i = 0; t < m && i < 120; i++) t = addM(t, f.aum); const am = f.amode || 'pct', st = am === 'idx' ? idxStep(f, t) : { r: 1 + (f.apct || 0) / 100, est: false, man: true, k: '' }; return { t, st, pct: (st.r - 1) * 100, am }; }
const raiseTxt = (f, m) => { const i = raiseInfo(f, m); if (!i) return ''; return ` · sube ${i.am === 'idx' ? esc((IDXN[f.aidx] || ['índice'])[0]) + ' ' : ''}${i.pct.toFixed(1).replace('.0', '')}%${i.st.est ? ' est.' : ''} en ${esc(monthLabel(i.t))}`; };
const SVG = d => `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SI = { rep: SVG('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'), once: SVG('<circle cx="12" cy="12" r="9"/><path d="M10 9.5 12 8v8"/>'), cuotas: SVG('<circle cx="12" cy="6" r="1.3"/><path d="M5 12h14"/><circle cx="12" cy="18" r="1.3"/>'), cam: SVG('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.2"/>'), lock: SVG('<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), pause: SVG('<rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/>'), clip: SVG('<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6a4 4 0 1 1 5.6 5.7l-8.6 8.5a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'), cal: SVG('<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>'), pie: SVG('<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>'), x: SVG('<path d="M18 6 6 18M6 6l12 12"/>'), plus: SVG('<path d="M12 5v14M5 12h14"/>'), check: SVG('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'), clock: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), tag: SVG('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>'), trash: SVG('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>'), undo: SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), noc: SVG('<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M3 3l18 18"/>'), all: SVG('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>'), home: SVG('<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'), user: SVG('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'), receipt: SVG('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'), users: SVG('<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14a5 5 0 0 1 5 5"/>'), goal: SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'), swap: SVG('<path d="M7 7h13l-3-3M17 17H4l3 3"/>'), sliders: SVG('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'), up: SVG('<path d="m6 15 6-6 6 6"/>'), down: SVG('<path d="m6 9 6 6 6-6"/>'), eye: SVG('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), eyeoff: SVG('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.5C3.6 8.3 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'), bell: SVG('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>') };
const FQ = { once: [SI.once, 'Eventual', 'pasa una sola vez', 'Una vez'], monthly: [SI.rep, 'Fijo mensual', 'se repite todos los meses', 'Mensual'], cuotas: [SI.cuotas, 'En cuotas', 'se divide en varios meses', 'Cuotas'] };
const fqO = k => [k, `<span class="fq" title="${FQ[k][1]}" aria-label="${FQ[k][1]}">${FQ[k][0]}<em>${FQ[k][3] || FQ[k][1]}</em></span>`];
const freqHTML = (rep0, n0, opts, extra) => `<div class="frq">${fld('¿Cada cuánto?', chips('rep', opts, rep0), opts.map(o => FQ[o[0]] ? `${FQ[o[0]][1]}: ${FQ[o[0]][2]}.` : '').filter(Boolean).join(' '))}</div><div data-sec="cu" class="cuo ${rep0 === 'cuotas' ? '' : 'hid'}">${fld('Cantidad de cuotas', numInp('n', n0 || '', '3'))}<div class="fld"><label>El monto de arriba es…</label>${chips('mode', [['per', 'Por cuota'], ['total', 'El total']], 'per')}</div></div>` + (extra || '');
const endSw = (on, to) => sw('hasend', on, 'Tiene fecha de fin') + `<div data-sec="endd" class="${on ? '' : 'hid'}">${fld('Hasta (fecha)', `<input type="date" name="to" value="${esc(to || '')}">`)}</div>`;
const endBind = el => { const c = el.querySelector('[name=hasend]'), d = el.querySelector('[data-sec=endd]'); if (c && d) c.addEventListener('change', () => d.classList.toggle('hid', !c.checked)); };
const freqBind = el => { endBind(el); el.addEventListener('chip', e => { if (e.target.dataset.name !== 'rep') return; const r = gc(el, 'rep'); const au = el.querySelector('[data-sec=aum]'); if (au) au.classList.toggle('hid', r === 'cuotas'); const a2 = el.querySelector('[data-sec=aum2]'); if (a2) a2.classList.toggle('hid', r === 'cuotas'); el.querySelector('[data-sec=cu]').classList.toggle('hid', r !== 'cuotas'); const mo = el.querySelector('[data-sec=mo]'); if (mo) mo.classList.toggle('hid', r !== 'monthly'); const ev_ = el.querySelector('[data-sec=ev]'); if (ev_) ev_.hidden = r !== 'once'; const fe = el.querySelector('[data-sec=fend]'); if (fe) fe.classList.toggle('hid', r === 'cuotas'); }); };
const readCuotas = (el, amt) => { const n = Math.max(2, Math.min(60, Math.round(num(gv(el, 'n'))) || 2)); return { n, per: gc(el, 'mode') === 'total' ? Math.round(amt / n * 100) / 100 : amt }; };
const delGrp = (col, it) => it.grp ? { label: 'Borrar todas las cuotas', cls: 'danger', fn: () => askDel('todas las cuotas', () => store[col].filter(x => x.grp === it.grp).forEach(x => backend.remove(col, x.id))) } : null;
const todayStr = () => lymd(new Date());
const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';
const isPast = p => !!p.closed || (!!p.end && p.end < todayStr());
function daysFromRange(s, e) { const out = [], W = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; const d = new Date(s + 'T12:00:00'), end = new Date(e + 'T12:00:00'); for (let i = 0; i < 31 && d <= end; i++) { out.push(W[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1)); d.setDate(d.getDate() + 1); } return out; }
const readURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
async function processFile(f) {
  if (f.type === 'application/pdf') { if (f.size > 6e6) throw new Error('El PDF pesa mucho (máx. 6 MB). Sacale una captura.'); return { name: f.name, type: f.type, data: await readURL(f) }; }
  if (!f.type.startsWith('image/')) throw new Error('Solo fotos, capturas o PDF.');
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
  let max = 1400, q = .72, data;
  for (let k = 0; k < 6; k++) { const sc = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); data = c.toDataURL('image/jpeg', q); if (data.length < 800000) break; max *= .75; q -= .08; }
  return { name: f.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data };
}
const fileFld = (name, cur, label) => fld(label || 'Comprobante', `<div class="fpr"><label class="fpk${cur ? ' has' : ''}"><input type="file" name="${name}" accept="image/*,application/pdf" hidden>${SI.clip}<span>${cur ? 'Cambiar' : 'Adjuntar'}</span></label>${cur ? `<button type="button" class="fv" data-view="${esc(cur)}">Ver</button>` : ''}</div>`, 'Foto, captura o PDF. Se guarda en la app; solo lo ven ustedes.');
document.addEventListener('change', e => { const f = e.target; if (f && f.type === 'file' && f.closest('.fpk')) { const sp = f.closest('.fpk').querySelector('span'); sp.textContent = f.files[0] ? f.files[0].name.slice(0, 22) : 'Adjuntar'; f.closest('.fpk').classList.toggle('has', !!f.files[0]); } });
async function saveFile(el, name, cur, priv) {
  const f = (el.querySelector(`[name="${name}"]`) || {}).files?.[0]; if (!f) return cur || '';
  const obj = await processFile(f), id = uid(); await backend.putFile(id, obj, priv); if (cur) backend.delFile(cur); return id;
}
async function viewFile(id) {
  const ov = document.createElement('div'); ov.className = 'ov top2'; ov.innerHTML = '<div class="sheet"><div class="sh-h"><h2>Comprobante</h2><button class="x" data-close2>✕</button></div><div class="sh-b c"><p class="mut">Cargando…</p></div></div>';
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close2]')) ov.remove(); }); document.body.appendChild(ov);
  const b = ov.querySelector('.sh-b');
  try {
    const o = await backend.getFile(id); if (!o) throw new Error('No encontrado');
    const blob = await (await fetch(o.data)).blob(), url = URL.createObjectURL(blob);
    b.innerHTML = (o.type.startsWith('image/') ? `<img class="proof" src="${url}">` : '<p>📄 ' + esc(o.name) + '</p>') + `<p><a class="btn" href="${url}" target="_blank" download="${esc(o.name)}">${o.type.startsWith('image/') ? 'Descargar' : 'Abrir / descargar PDF'}</a></p>`;
  } catch (e) { b.innerHTML = '<p class="bad">No se pudo cargar el comprobante.</p>'; }
}
function shareWA(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); }
const waN2 = t => { let d = String(t || '').replace(/\D/g, ''); if (!d) return ''; d = d.replace(/^00/, ''); if (d.startsWith('54')) return d.startsWith('549') || d.length < 12 ? d : '549' + d.slice(2); d = d.replace(/^0/, '').replace(/^(\d{2,4})15(\d{6,8})$/, '$1$2'); return d.length === 10 ? '549' + d : d; };
// Mandar por WhatsApp al chat de una persona del legajo, o a un número, con el texto ya escrito
function waModal(text) {
  if (backend.legajoStart) backend.legajoStart();
  const P = (store.legajo || []).filter(x => x.tel).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es')), last = lsGet('cuentas-wa-last', '');
  openModal({
    title: '💬 Enviar por WhatsApp',
    body: (P.length ? `<div class="hnt">Elegí a quién (del legajo)</div><div class="ptl wal">${P.map(x => `<button type="button" data-wn="${esc(x.tel)}"><span>💬</span><b>${esc(x.name || x.mail)}</b></button>`).join('')}</div>` : '') + fld('Número', `<input type="tel" inputmode="tel" name="wn" value="${esc(last)}" placeholder="291 555 1234 (con código de área)">`, 'Sin número, WhatsApp te deja elegir el chat.') + fld('Mensaje', `<textarea name="wt" rows="7">${esc(text)}</textarea>`),
    onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-wn]'); if (!b) return; el.querySelector('[name=wn]').value = b.dataset.wn; el.querySelectorAll('[data-wn]').forEach(y => y.classList.toggle('on', y === b)); }),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Abrir WhatsApp', fn: el => { const raw = gv(el, 'wn').trim(), n = waN2(raw); if (raw) lsSet('cuentas-wa-last', raw); window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(gv(el, 'wt')), '_blank'); } }]
  });
}

let modalEl = null;
const PVL = SI.lock + '<em>Privado</em>';
let pvDef = false;
const admOk = () => { const d = (store.mine || []).find(x => x.k === 'admok' && x.own === myMail()); return d ? d.ok === true : null; };
let admBusy = false;
function admAsk() {
  if (admBusy || admOk() !== null || !backend || backend.demo) return; admBusy = true;
  const el = document.createElement('div'); el.className = 'ov'; el.style.zIndex = 99;
  el.innerHTML = `<div class="sheet admq"><div class="admi">${SI.lock}</div><h3>Tu espacio privado</h3><p>Lo que marques como privado no lo ve nadie más. Si querés, el administrador puede verlo también, a la vista tuya y con tu permiso. Te lo preguntamos una sola vez.</p><div class="admb"><button type="button" class="btn sec" data-r="0">No, solo yo</button><button type="button" class="btn" data-r="1">Sí, que lo vea</button></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; const id = 'admok_' + myMail().replace(/[^a-z0-9]/g, '_'); backend.mineSet({ id, k: 'admok', own: myMail(), pv: false, ok: b.dataset.r === '1' }); el.remove(); admBusy = false; toast(b.dataset.r === '1' ? 'El administrador podrá ver lo nuevo que marques privado' : 'Lo privado queda solo para vos'); });
}
document.addEventListener('change', e => { const t = e.target; if (t && t.name === 'pv' && t.type === 'checkbox' && t.checked) admAsk(); });
const myMail = () => (backend && backend.demo) ? 'demo' : session.email;
const emailOf = p => { if (backend && backend.demo) return 'demo'; const o = store.owner; if (p === 'A') return o; const x = EXTRA().find(e => e.id === p); if (x) return (x.mail || '').trim().toLowerCase() || undefined; const taken = EXTRA().map(e => (e.mail || '').trim().toLowerCase()); return (store.members || []).find(e => e !== o && !taken.includes(String(e).toLowerCase())); };
const mineOf = k => store.mine.filter(x => x.k === k && x.own === myMail());
const findIt = (col, id) => store[col].find(x => x.id === id) || store.mine.find(x => x.k === col && x.id === id);
const pvOn = old => old ? !!old.own : pvDef;
function saveItem(col, it) {
  const sw_ = window.__pvEl && window.__pvEl.querySelector('[name=pv]'), pv = !!(sw_ && sw_.checked);
  const was = store.mine.some(x => x.k === col && x.id === it.id);
  const { k, own, pv: _p, mig, ...rest } = it;
  if (pv) { if (!was && store[col].some(x => x.id === it.id)) backend.remove(col, it.id); Promise.resolve(backend.mineSet({ ...rest, k: col, own: myMail(), pv: true })).catch(e => { console.error(e); toast('No se pudo guardar lo privado'); }); }
  else { if (was) backend.mineDel(it.id); backend.upsert(col, rest); }
}
const rmItem = (col, id) => store.mine.some(x => x.k === col && x.id === id) ? backend.mineDel(id) : backend.remove(col, id);
let migBusy = false;
async function migrateAccts() {
  const L = S().accts || []; if (!L.length || migBusy || !backend || backend.demo === undefined || !isOwner()) return;
  const mA = emailOf('A'), mB = emailOf('B'); if (!mA) return; migBusy = true;
  try {
    lsSet('cuentas-bak-accts-' + todayStr(), L);
    const rest = [];
    for (const x of L) { const own = x.p === 'B' ? mB : mA; if (!own) { rest.push(x); continue; } await backend.mineSet({ id: x.id, k: 'accts', own, pv: true, mig: true, name: x.name, bal: x.bal, d: x.d }); }
    S().accts = rest; backend.saveSettings(); toast('Cuentas y ahorros pasados a tu espacio privado');
  } catch (e) { console.error(e); S().accts = L; }
  migBusy = false;
}
function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; } document.body.classList.remove('noscroll'); }
const tipify = root => root.querySelectorAll('.hnt:not(.tip):not(.svhint)').forEach(h => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ii'; b.textContent = 'i'; b.setAttribute('data-tip2', ''); b.setAttribute('aria-label', 'Más info'); h.classList.add('tip', 'hid'); const lb = h.closest('.fld') && h.closest('.fld').querySelector(':scope > label'); if (lb && !lb.querySelector('.ii') && !h.closest('.fld').querySelector(':scope > .tip:not(.hid)')) { lb.append(' ', b); lb.after(h); } else h.before(b); });
document.addEventListener('click', e => { const b = e.target.closest('[data-tip2]'); if (b) { e.preventDefault(); const t = b.parentElement.tagName === 'LABEL' ? b.parentElement.nextElementSibling : b.nextElementSibling; if (t) t.classList.toggle('hid'); } });
function openModal({ title, body, actions = [], onOpen }) {
  closeModal();
  const el = document.createElement('div'); el.className = 'ov';
  el.innerHTML = `<div class="sheet" role="dialog"><div class="sh-h"><h2>${title}</h2><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="sh-b">${body}</div>${actions.length ? `<div class="sh-f">${actions.map((a, i) => `<button type="button" class="btn ${a.cls || ''}" data-ai="${i}">${a.label}</button>`).join('')}</div>` : ''}</div>`;
  tipify(el);
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-close]')) return closeModal();
    const ra = e.target.closest('[data-act=goal-edit],[data-act=debt-edit],[data-act=acct-edit]'); if (ra && el.contains(ra)) { const a = ra.dataset.act, d = { ...ra.dataset }; closeModal(); setTimeout(() => ACT[a]({ dataset: d }), 60); return; }
    const ch = e.target.closest('.chip');
    if (ch) {
      const g = ch.parentElement;
      if (g.dataset.multi) ch.classList.toggle('on'); else { g.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); ch.classList.add('on'); }
      g.dispatchEvent(new CustomEvent('chip', { bubbles: true })); return;
    }
    const sg = e.target.closest('[data-fill]');
    if (sg) { const i = el.querySelector(`[name="${sg.dataset.fill}"]`); if (i) { i.value = sg.dataset.val; i.dispatchEvent(new Event('input', { bubbles: true })); } return; }
    const ab = e.target.closest('[data-ai]');
    const vw = e.target.closest('[data-view]'); if (vw) return viewFile(vw.dataset.view);
    if (ab) { const a = actions[+ab.dataset.ai]; ab.disabled = true; const r = a.fn(el); if (r && r.then) r.then(x => { if (x !== false) closeModal(); else ab.disabled = false; }, err => { toast(err.message || 'Error'); ab.disabled = false; }); else if (r !== false) closeModal(); else ab.disabled = false; }
  });
  document.body.appendChild(el); document.body.classList.add('noscroll'); modalEl = el; window.__pvEl = el;
  if (onOpen) onOpen(el);
  try { modernDates(el); } catch (e) { console.error(e); }
  return el;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
function askDel(what, fn) {
  openModal({ title: '¿Borrar?', body: `<p>Se borra “${esc(what)}” para los dos. No se puede deshacer.</p>`, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Sí, borrar', cls: 'danger', fn }] });
  return false;
}
const HELP = {
  reparto: ['Cómo se reparte', 'Los gastos <b>comunes</b> (alquiler, internet…) se pagan entre los dos. El <b>método</b> decide cuánto pone cada uno. Los gastos <b>personales</b> los paga solo cada persona. Podés probar métodos y ver los números al instante.'],
  quedan: ['Lo que queda', 'Es el ingreso de cada uno, menos sus gastos personales, menos lo que aporta a lo común. Si querés que sobre lo mismo en %, probá “Igualar lo que sobra”.'],
  uso: ['Cómo usar la app', '<ol><li><b>Ingresos:</b> cargá lo que cobra cada uno en el mes.</li><li><b>Gastos → Fijos:</b> alquiler, servicios, cuotas. Elegí si es de los dos o de uno.</li><li><b>Gastos → Variables:</b> súper, salidas, lo del día a día.</li><li><b>Inicio:</b> te dice cuánto pone cada uno.</li></ol>Todo se toca para editar. El botón <b>＋</b> agrega.'],
  usoEv: ['Cómo usar el evento', '<ol><li><b>Personas:</b> agregá a los que van (no necesitan cuenta) y marcá qué días estuvieron.</li><li><b>Gastos:</b> cargá cada compra: quién pagó, qué día y quiénes consumieron.</li><li><b>Saldos:</b> te dice quién le paga a quién.</li></ol>Por defecto un gasto se divide entre los presentes ese día. Podés elegir otros o dar “partes” distintas (ej. 0,5 para un chico).']
};
function help(k) { const h = HELP[k]; openModal({ title: h[0], body: `<div class="txt">${h[1]}</div>`, actions: [{ label: 'Entendido', fn: () => { } }] }); }

/* ================= UI: pantallas ================= */
const tabsFor = ev => { const t0 = tabsFor0(ev), hid = ui.tabH || [], ord = ui.tabO || [], r = t0.filter(x => x[0] === 'mas' || !hid.includes(x[0])).map((x, i) => [x, i]); r.sort((a, b) => (a[0][0] === 'mas') - (b[0][0] === 'mas') || (ord.indexOf(a[0][0]) < 0 ? 99 + a[1] : ord.indexOf(a[0][0])) - (ord.indexOf(b[0][0]) < 0 ? 99 + b[1] : ord.indexOf(b[0][0]))); return r.map(x => x[0]); };
const tabsFor0 = ev => { const t = ev ? EVENT_TABS : COUPLE_TABS.filter(x => x[0] !== 'compras'); return (!ev && myRole() === 'editor') ? t.filter(x => x[0] === 'mas' || (x[0] === 'gastos' && (hasAny('gasto') || hasAny('fijo') || hasAny('pagar'))) || ((x[0] === 'ingresos' || x[0] === 'cajas') && hasAny('ingreso')) || (['resumen', 'reportes'].includes(x[0]) && has('rep')) || (x[0] === 'servicios' && hasAny('fijo'))) : t; };
const COUPLE_TABS = [['resumen', '🏠'], ['ingresos', '💵'], ['cajas', '🏦'], ['gastos', '🧾'], ['servicios', '💡'], ['reportes', '📊'], ['mas', '⚙️']];
const EVENT_TABS = [['personas', '👥'], ['gastos', '🧾'], ['saldos', '⚖️'], ['mas', '⚙️']];
const OLD_TAB = { fijos: 'gastos', variables: 'gastos', comparar: 'resumen', ajustes: 'mas' };
const ttl = () => (S().title === 'Cuentas de a dos' ? 'Cuentas' : S().title);
const tabLabel = k => S().labels[k] || defLabels()[k] || k;
const mesLargo = m => monthLabel(m);

let renderPending = false;
function scheduleRender() {
  const a = document.activeElement;
  if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && $('app') && $('app').contains(a)) { renderPending = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (renderPending) setTimeout(() => { const a = document.activeElement; if (!(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) { renderPending = false; render(); } }, 150); });

function createFormHTML(has) {
  return fld('¿Cuántas personas lo van a administrar?', chips('npe', [['1', '🙋 Solo yo'], ['2', '👫 Dos'], ['3', '👥 Más de dos']], '2'), 'Podés compartirlo ahora o después, y cambiar permisos cuando quieras.') +
    `<div data-sec="shr" class="">${fld('Compartir con (mail de Google, opcional)', `<input type="text" inputmode="email" name="smail" placeholder="nombre@gmail.com">`)}${fld('¿Qué puede hacer?', chips('srole', [['admin', '🛡 Admin'], ['editor', '✍️ Solo cargar'], ['viewer', '👁 Solo ver']], 'admin'))}</div>` +
    fld('¿Qué querés armar?', chips('ptype', [['couple', '👤 Fijo<small>reparto mensual, sumás personas cuando quieras</small>'], ['event', '✈️ Eventual<small>viaje, salida o evento por días</small>']], 'couple')) +
    fld('Nombre', inp('pname', '', `placeholder="${has ? 'Ej: Viaje a Bariloche' : 'Nuestro hogar'}"`)) +
    `<div data-sec="cpd">${fld('Empieza el (opcional)', '<input type="date" name="cstart">', 'Podés ir cargando desde ya: el perfil queda listo para esa fecha.')}</div>` +
    `<div data-sec="evd" class="hid">${rangeField('start', 'end', '', '', 'Tocá el día de inicio y después el de fin, en el mismo calendario.')}<div class="hnt">Cuando pasa la fecha final, el evento se guarda solo en el historial con todos sus datos.</div></div>`;
}
const toggleCreate = el => { el.querySelector('[data-sec=evd]').classList.toggle('hid', gc(el, 'ptype') !== 'event'); el.querySelector('[data-sec=cpd]').classList.toggle('hid', gc(el, 'ptype') === 'event'); const n = gc(el, 'npe'); el.querySelector('[data-sec=shr]').classList.toggle('hid', n === '1'); };
const doCreate = el => { const type = gc(el, 'ptype') || 'couple'; const sm = gv(el, 'smail').trim().toLowerCase(), npe = gc(el, 'npe') || '2'; backend.createHome(gv(el, 'pname').trim() || (type === 'event' ? 'Mi evento' : 'Nuestro hogar'), type, { start: type === 'event' ? gv(el, 'start') : gv(el, 'cstart'), end: gv(el, 'end'), npe, share: npe !== '1' && /^\S+@\S+\.\S+$/.test(sm) ? { mail: sm, role: gc(el, 'srole') || 'admin' } : null }); };
function newProfileModal() { openModal({ title: 'Nuevo perfil', body: createFormHTML(true), onOpen: el => { el.addEventListener('chip', () => toggleCreate(el)); toggleCreate(el); }, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Crear', fn: doCreate }] }); }
const PCOLS = ['#0d9488', '#6366f1', '#f59e0b', '#ec4899', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6'];
const profColor = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PCOLS[h % PCOLS.length]; };
const profState = p => p.st === 'del' ? 'E' : p.st === 'arch' ? 'A' : isPast(p) ? 'C' : 'V';
const PST = { V: ['Activo', '#16a34a'], C: ['Completado', '#2563eb'], A: ['Archivado', '#d97706'], E: ['Eliminado', '#dc2626'] };
const profIcon = p => p.type === 'event' ? '🎉' : '💞';
const activeProfs = () => { const o = lsGet('cuentas-prof-ord', []); return (store.profiles || []).filter(p => profState(p) === 'V').sort((a, b) => { const i = o.indexOf(a.id), j = o.indexOf(b.id); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j) || a.name.localeCompare(b.name); }); };
function setProfSt(id, st) { const p = (store.profiles || []).find(x => x.id === id); if (!p) return; p.st = st; backend.setProfSt(id, st); toast(st === 'del' ? 'Pasó a Eliminados' : st === 'arch' ? 'Archivado' : 'Listo'); render(); }
const profRow = p => { const s = profState(p), [lb, col] = PST[s], mi = p.mine, A = [];
  if (s !== 'E') A.push(['open', 'Abrir']); if (mi && s === 'A') A.push(['unarch', 'Desarchivar']); if (mi && (s === 'V' || s === 'C')) A.push(['arch', 'Archivar']); if (mi && s === 'E') A.push(['rest', 'Restaurar']); else if (mi) A.push(['del', 'Eliminar']);
  return `<div class="hrow" style="--pc:${profColor(p.id)}"><span class="hst"></span><span class="hi">${profIcon(p)}</span><span class="ht"><b>${esc(p.name)}</b><small><i class="tag" style="background:${col}">${lb}</i> ${p.type === 'event' ? 'Eventual' : 'Fijo'}${p.end ? ' · hasta ' + esc(dm(p.end)) : ''}</small></span><span class="hx">${A.map(([k, l]) => `<button type="button" class="chp" data-pa="${k}" data-id="${esc(p.id)}">${l}</button>`).join('')}</span></div>`; };
function profAct(k, id, redraw) {
  if (k === 'open') { closeModal(); if (id !== store.activeId) backend.switchTo(id); else render(); return; }
  const st = { arch: 'arch', unarch: '', rest: '', del: 'del' }[k]; if (st === undefined) return;
  if (k === 'del') { const p = store.profiles.find(x => x.id === id); return askDel(p ? p.name : 'perfil', () => { setProfSt(id, 'del'); if (redraw) redraw(); }); }
  setProfSt(id, st); if (redraw) redraw();
}
function profListModal(sk) {
  const el = openModal({ title: PST[sk][0] + 's', body: '<div data-pl></div>', actions: [{ label: 'Ver historial completo', cls: 'sec', fn: () => { setTimeout(historyModal, 60); } }, { label: 'Cerrar', fn: () => { } }] });
  const draw = () => { const L = (store.profiles || []).filter(p => profState(p) === sk); el.querySelector('[data-pl]').innerHTML = L.length ? L.map(profRow).join('') : `<p class="mut">No hay perfiles ${PST[sk][0].toLowerCase()}s.</p>`; };
  draw(); el.addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (b) profAct(b.dataset.pa, b.dataset.id, () => draw()); });
}
const HF = { s: 'all', t: 'all', o: 'name', q: '' };
function historyModal() {
  const el = openModal({ title: '🗂️ Historial', body: '<div data-hf></div><div data-hl></div>', actions: [{ label: 'Cerrar', fn: () => { } }] });
  const F = (k, v, l) => `<button type="button" class="chip ${HF[k] === v ? 'on' : ''}" data-hk="${k}" data-hv="${v}">${l}</button>`;
  const drawF = () => { el.querySelector('[data-hf]').innerHTML = `<input type="search" data-hq placeholder="Buscar perfil…" value="${esc(HF.q)}" class="hq"><div class="hfr"><small>Estado</small>${F('s', 'all', 'Todos')}${F('s', 'V', 'Activos')}${F('s', 'C', 'Completados')}${F('s', 'A', 'Archivados')}${F('s', 'E', 'Eliminados')}</div><div class="hfr"><small>Tipo</small>${F('t', 'all', 'Todos')}${F('t', 'couple', '💞 Fijo')}${F('t', 'event', '🎉 Eventual')}</div><div class="hfr"><small>Orden</small>${F('o', 'name', 'Nombre')}${F('o', 'st', 'Estado')}${F('o', 'type', 'Tipo')}${F('o', 'date', 'Fecha')}</div>`; };
  const draw = () => { const q = norm(HF.q), ord = { V: 0, C: 1, A: 2, E: 3 };
    const L = (store.profiles || []).filter(p => (HF.s === 'all' || profState(p) === HF.s) && (HF.t === 'all' || p.type === HF.t) && (!q || norm(p.name).includes(q))).sort((a, b) => HF.o === 'st' ? ord[profState(a)] - ord[profState(b)] || a.name.localeCompare(b.name) : HF.o === 'type' ? a.type.localeCompare(b.type) || a.name.localeCompare(b.name) : HF.o === 'date' ? (b.end || '9').localeCompare(a.end || '9') : a.name.localeCompare(b.name));
    el.querySelector('[data-hl]').innerHTML = (L.length ? L.map(profRow).join('') : '<p class="mut">No hay perfiles con ese filtro.</p>') + `<p class="mut sm">${L.length} de ${(store.profiles || []).length}</p>`; };
  drawF(); draw();
  el.addEventListener('click', e => { const f = e.target.closest('[data-hk]'); if (f) { HF[f.dataset.hk] = f.dataset.hv; drawF(); draw(); return; } const b = e.target.closest('[data-pa]'); if (b) profAct(b.dataset.pa, b.dataset.id, () => draw()); });
  el.addEventListener('input', e => { if (e.target.matches('[data-hq]')) { HF.q = e.target.value; draw(); } });
}
function profilesModal() { historyModal(); }
function profMenu(id) {
  const p = (store.profiles || []).find(x => x.id === id); if (!p) return; const mi = p.mine;
  openModal({
    title: `${profIcon(p)} ${esc(p.name)}`, body: `<div class="pmenu"><button type="button" data-pm2="open">↪️<span>Abrir</span></button><button type="button" data-pm2="l">◀️<span>Mover antes</span></button><button type="button" data-pm2="r">▶️<span>Mover después</span></button>${mi ? `<button type="button" data-pm2="arch">📦<span>Archivar</span></button><button type="button" data-pm2="del" class="dg">🗑️<span>Eliminar</span></button>` : ''}</div>`,
    onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-pm2]'); if (!b) return; const k = b.dataset.pm2;
      if (k === 'l' || k === 'r') { const ids = activeProfs().map(x => x.id), i = ids.indexOf(id), j = k === 'l' ? i - 1 : i + 1; if (j >= 0 && j < ids.length) { [ids[i], ids[j]] = [ids[j], ids[i]]; lsSet('cuentas-prof-ord', ids); } closeModal(); render(); return; }
      closeModal(); profAct(k, id); }),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }]
  });
}
/* ---------- perfiles: modo edición (mantener apretado) ---------- */
const PE = { on: false, sel: [] };
function profDecor() {
  const g = document.querySelector('.pgr4'); let dk = document.getElementById('pdock');
  if (PE.on && !g) { PE.on = false; PE.sel = []; }
  document.body.classList.toggle('pedit', PE.on);
  if (!PE.on) { if (dk) dk.remove(); return; }
  g.classList.add('wob'); g.querySelectorAll('.pch[data-id]').forEach(c => c.classList.toggle('psel', PE.sel.includes(c.dataset.id)));
  if (!dk) { dk = document.createElement('div'); dk.id = 'pdock'; document.body.appendChild(dk); }
  const n = PE.sel.length;
  dk.innerHTML = `<div class="pd-t"><b>${n ? n + (n === 1 ? ' perfil' : ' perfiles') : 'Tocá para elegir'}</b><span class="sp"></span><button class="done" data-pd="done">Listo</button></div><div class="pd-z"><button data-pd="arch" class="pz" ${n ? '' : 'disabled'}><span>📦</span>Archivar</button><button data-pd="del" class="pz dg" ${n ? '' : 'disabled'}><span>🗑️</span>Eliminar</button></div><small>Arrastrá un perfil para moverlo, o soltalo sobre 📦 / 🗑️.</small>`;
}
function profBulk(k) {
  const L = PE.sel.map(id => (store.profiles || []).find(p => p.id === id)).filter(Boolean), ok = L.filter(p => p.mine);
  if (!L.length) return; if (!ok.length) return toast('Solo el dueño puede archivar o eliminar');
  const go = () => { ok.forEach(p => { p.st = k === 'del' ? 'del' : 'arch'; backend.setProfSt(p.id, p.st); }); toast(k === 'del' ? 'Pasó a Eliminados' : 'Archivado'); PE.sel = PE.sel.filter(id => !ok.some(p => p.id === id)); render(); };
  if (k === 'del') openModal({ title: '¿Eliminar?', body: `<p>“${esc(ok.length === 1 ? ok[0].name : ok.length + ' perfiles')}” pasa a Eliminados. Lo podés recuperar desde el historial.</p>`, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Eliminar', cls: 'danger', fn: go }] }); else go();
}
(() => {
  let t = 0, sx = 0, sy = 0, d = null, pend = null; const cl = () => clearTimeout(t);
  const zoneAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest('[data-pd=arch],[data-pd=del]'); };
  document.addEventListener('pointerdown', e => {
    const c = e.target.closest('.pch[data-id]'); if (!c || modalEl) return; sx = e.clientX; sy = e.clientY; cl();
    if (PE.on) { pend = { c, id: c.dataset.id }; return; }
    t = setTimeout(() => { window.__lp = 1; PE.on = true; PE.sel = [c.dataset.id]; if (navigator.vibrate) navigator.vibrate(15); render(); }, 450); });
  document.addEventListener('pointermove', e => {
    if (!d) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cl(); if (!pend || Math.hypot(e.clientX - sx, e.clientY - sy) < 8) return;
      d = { c: pend.c, id: pend.id, par: pend.c.parentNode, moved: true }; pend = null; window.__drag = true; if (!PE.sel.includes(d.id)) PE.sel = [d.id]; profDecor(); const gh = document.createElement('div'); gh.id = 'pghost'; const grp = [...document.querySelectorAll('.pgr4 .pch[data-id]')].filter(c => PE.sel.includes(c.dataset.id) && c !== d.c); const w = d.c.offsetWidth, hh = d.c.offsetHeight; gh.style.width = w + 'px'; gh.style.height = hh + 'px'; [...grp, d.c].forEach((c, i, A) => { const k = A.length - 1 - i, q = c.cloneNode(true); q.classList.remove('psel'); q.style.cssText = `position:absolute;left:${-k * 5}px;top:${-k * 5}px;width:${w}px;height:${hh}px;margin:0;--pc:${c.style.getPropertyValue('--pc')}`; gh.appendChild(q); }); if (grp.length) { const bd = document.createElement('span'); bd.className = 'pbd'; bd.textContent = grp.length + 1; gh.appendChild(bd); } document.body.appendChild(gh); d.gh = gh; d.w = w; d.h = hh; [...grp, d.c].forEach(c => c.classList.add('pgh')); }
    d.gh.style.transform = `translate(${e.clientX - d.w / 2}px,${e.clientY - d.h / 2}px) scale(1.1)`;
    document.querySelectorAll('#pdock .pz').forEach(z => z.classList.toggle('hot', z === zoneAt(e.clientX, e.clientY)));
    const tg = document.elementFromPoint(e.clientX, e.clientY), ch = tg && tg.closest('.pch[data-id]');
    if (ch && ch !== d.c && ch.parentNode === d.par) { const kids = [...d.par.children], i = kids.indexOf(d.c), j = kids.indexOf(ch); d.par.insertBefore(d.c, j < i ? ch : ch.nextSibling); } });
  const end = e => { cl(); pend = null; if (!d) return; const x = d; d = null; window.__drag = false; x.gh.remove(); document.querySelectorAll('.pgh').forEach(q => q.classList.remove('pgh')); window.__lp = 1; setTimeout(() => { window.__lp = 0; }, 50);
    const z = e && e.clientX != null ? zoneAt(e.clientX, e.clientY) : null; document.querySelectorAll('#pdock .pz').forEach(q => q.classList.remove('hot'));
    if (z) { profBulk(z.dataset.pd); return; }
    let ids = [...x.par.querySelectorAll('.pch[data-id]')].map(c => c.dataset.id); const grp = PE.sel.filter(i => i !== x.id && ids.includes(i));
    if (grp.length) { const k = ids.indexOf(x.id); ids = ids.filter(i => !grp.includes(i)); ids.splice(ids.indexOf(x.id) + 1, 0, ...grp); }
    lsSet('cuentas-prof-ord', ids); render(); };
  document.addEventListener('pointerup', e => { end(e); if (window.__lp) setTimeout(() => { window.__lp = 0; }, 350); }); document.addEventListener('pointercancel', end);
  document.addEventListener('touchmove', e => { if (window.__drag) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.pch')) e.preventDefault(); });
  document.addEventListener('click', e => {
    const z = e.target.closest('[data-pd]'); if (z) { e.stopPropagation(); e.preventDefault(); const k = z.dataset.pd; if (k === 'done') { PE.on = false; PE.sel = []; render(); } else profBulk(k); return; }
    const c = e.target.closest('.pch[data-id]');
    if (c && (PE.on || window.__lp)) { e.stopPropagation(); e.preventDefault(); if (PE.on && !window.__lp) { const id = c.dataset.id; PE.sel = PE.sel.includes(id) ? PE.sel.filter(i => i !== id) : [...PE.sel, id]; profDecor(); } window.__lp = 0; return; }
    if (PE.on && e.target.closest('.pch.add')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();

const userName = () => { const e = session.email || ''; const n = lsGet('cuentas-myname', '') || (store.names || {})[e] || session.name || (e ? e.split('@')[0] : 'vos'); const f = n.trim().split(/\s+/)[0] || n; return f.charAt(0).toUpperCase() + f.slice(1); };
const avatarHTML = () => { const src = lsGet('cuentas-avatar', '') || session.photo || ''; return `<button class="avt" data-act="me" aria-label="Mi perfil">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(userName().charAt(0).toUpperCase())}</span>`}</button>`; };
const shrinkPic = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { const z = 128, c = document.createElement('canvas'); c.width = c.height = z; const k = Math.max(z / i.width, z / i.height), w = i.width * k, h = i.height * k; c.getContext('2d').drawImage(i, (z - w) / 2, (z - h) / 2, w, h); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .82)); }; i.onerror = () => no(new Error('No es una foto')); i.src = u; });
const myDefCol = () => { const p = PIDS().find(i => emailOf(i) && String(emailOf(i)).toLowerCase() === session.email); return p === 'A' ? (S().colorA || '#2f6fed') : p === 'B' ? (S().colorB || '#d9468f') : ((EXTRA().find(e => e.id === p) || {}).color || '#2563eb'); };
function meModal() {
  let pic = lsGet('cuentas-avatar', '');
  const el = openModal({
    title: 'Mi perfil', body: `<div class="mepic" data-pv></div><div class="cshot"><label class="btn sec">📷 Subir foto<input type="file" accept="image/*" data-pic></label><button type="button" class="btn sec" data-nopic>Usar la de Google</button></div>` + fld('¿Cómo querés que te diga?', inp('myname', lsGet('cuentas-myname', ''), `placeholder="${esc(userName())}"`), 'Es el nombre que ves en “Hola …”. Se guarda en tu cuenta.') + `<div class="two">${fld('Teléfono', `<input type="tel" inputmode="tel" name="mytel" value="${esc(((lsGet('cuentas-contact', null) || (store.contacts || {})[session.email] || {}).tel) || '')}" placeholder="11 5555 5555">`)}${fld('Cumpleaños', `<input type="date" name="mybday" value="${esc(((lsGet('cuentas-contact', null) || (store.contacts || {})[session.email] || {}).bday) || '')}">`)}</div>${fld('Mi color', `<input type="color" name="mycol" value="${esc(((store.contacts || {})[session.email] || {}).col || myDefCol())}">`)}<p class="mut sm">Teléfono y cumpleaños los ven las personas de este perfil: sirven para avisarles y saludarte el día de tu cumple.</p>`,
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: e2 => { lsSet('cuentas-myname', gv(e2, 'myname').trim()); lsSet('cuentas-avatar', pic); const ct = { tel: gv(e2, 'mytel').trim(), bday: gv(e2, 'mybday'), pic, nm: gv(e2, 'myname').trim(), col: gv(e2, 'mycol') === myDefCol() && !((store.contacts || {})[session.email] || {}).col ? '' : gv(e2, 'mycol'), sb: ((store.contacts || {})[session.email] || {}).sb ?? '' }; lsSet('cuentas-contact', ct); lsSet('cuentas-sync-in', 1); if (session.email) backend.setContact(session.email, ct); render(); } }]
  });
  const pv = () => { const src = pic || session.photo || ''; el.querySelector('[data-pv]').innerHTML = src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(userName().charAt(0).toUpperCase())}</span>`; }; pv();
  el.querySelector('[data-pic]').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { pic = await shrinkPic(f); pv(); } catch (x) { toast('No pude leer esa foto'); } });
  el.querySelector('[data-nopic]').addEventListener('click', () => { pic = ''; pv(); });
}
const roleEmo = () => { const r = myRole(); if (r === 'owner') return '👑'; return (roleLbl(session.email) || '').split(' ')[0] || ''; };
function modsModal() {
  const old = document.getElementById('mpop'); if (old) { old.remove(); return; }
  const ev = store.type === 'event', M = [['cuentas', '💸', 'Cuentas'], ['', '', '']].slice(0, 1); if (canMod()) M.push(['compras', '🛒', 'Compras'], ['menu', '🍽️', 'Menú']);
  const p = document.createElement('div'); p.id = 'mpop'; const h = document.querySelector('header.top'); p.style.top = (h ? h.getBoundingClientRect().bottom + 6 : 70) + 'px';
  p.innerHTML = M.map(([k, i, t]) => `<button type="button" class="mpi ${(ui.mod || 'cuentas') === k ? 'on' : ''}" data-mod="${k}"><span>${i}</span>${t}</button>`).join('');
  document.body.appendChild(p);
  const off = e => { const b = e.target.closest('[data-mod]'); if (b && p.contains(b)) { ui.mod = b.dataset.mod; setUI(); p.remove(); document.removeEventListener('click', off, true); render(); window.scrollTo(0, 0); return; } if (e.target.closest('.hbm') && !p.isConnected) return; if (!p.contains(e.target)) { p.remove(); document.removeEventListener('click', off, true); if (e.target.closest('.hbm')) { e.stopPropagation(); e.preventDefault(); } } };
  setTimeout(() => document.addEventListener('click', off, true), 0);
}

/* ---------- selección múltiple ---------- */
const SEL = { on: false, k: '', ids: {} };
const selK = () => { if (store.type === 'event') return ''; const t = ui._tab; return t === 'ingresos' ? 'incomes' : t === 'gastos' ? (ui.gtab === 'vars' ? 'vars' : 'fixed') : ''; };
const selBtn = () => '';
const SELA = { vars: [['paid', SI.check, 'Pagados'], ['unpaid', SI.clock, 'Sin pagar'], ['cat', SI.tag, 'Categoría'], ['del', SI.trash, 'Eliminar']], fixed: [['pay', SI.check, 'Pagar'], ['unpay', SI.undo, 'Quitar pago'], ['del', SI.trash, 'Eliminar']], incomes: [['counts', SI.pie, 'Cuenta'], ['nocounts', SI.noc, 'No cuenta'], ['del', SI.trash, 'Eliminar']] };
const PBTN = { addvar: () => has('gasto:c'), addinc: () => has('ingreso:c'), addfix: () => has('fijo:c'), 'm-fx': () => canP(), 'm-budgets': () => canB(), 'm-accts': () => canA(), 'm-export': () => canX(), 'priv-new': () => myRole() !== 'viewer', 'm-goals': () => hasAny('meta'), 'm-debts': () => hasAny('deuda'), 'sel-on': () => { const g = { vars: 'gasto', fixed: 'fijo', incomes: 'ingreso' }[selK()]; return !!g && (has(g + ':e') || has(g + ':d')); } };
const PROW = { 'vr-edit': 'gasto:e', 'inc-edit': 'ingreso:e', 'fx-edit': 'fijo:e', 'fx-pay': 'pagar:c', 'goal-edit': 'meta:e', 'debt-edit': 'deuda:e' };
const SGRP = { vars: 'gasto', fixed: 'fijo', incomes: 'ingreso' };
function permDecor() { document.querySelectorAll('[data-act]').forEach(el => { const a = el.dataset.act; if (PBTN[a] && !PBTN[a]()) { el.remove(); return; } if (PROW[a] && !has(PROW[a])) { el.removeAttribute('data-act'); el.classList.add('ro'); } }); }
const selOk = a => { const g = SGRP[SEL.k]; return a === 'del' ? has(g + ':d') : (a === 'pay' || a === 'unpay') ? has('pagar:c') : has(g + ':e'); };
function selDecor() {
  document.body.classList.toggle('selmode', SEL.on); let bar = document.getElementById('selbar');
  if (SEL.on && SEL.k !== selK()) { SEL.on = false; SEL.ids = {}; document.body.classList.remove('selmode'); }
  if (!SEL.on) { if (bar) bar.remove(); document.querySelectorAll('.selr,.selon').forEach(r => r.classList.remove('selr', 'selon')); document.querySelectorAll('.selc').forEach(c => c.remove()); return; }
  document.querySelectorAll('.li[data-id]').forEach(r => { if (SW_COL[r.dataset.act] !== SEL.k) return; r.classList.add('selr'); r.classList.toggle('selon', !!SEL.ids[r.dataset.id]); if (!r.querySelector('.selc')) r.insertAdjacentHTML('afterbegin', '<span class="selc"></span>'); });
  if (!bar) { bar = document.createElement('div'); bar.id = 'selbar'; document.body.appendChild(bar); }
  const n = Object.keys(SEL.ids).length;
  const tot = [...document.querySelectorAll('.li[data-id]')].filter(r => SW_COL[r.dataset.act] === SEL.k).length;
  bar.innerHTML = `<div class="sb-top"><span class="sb-n">${n}</span><b>${n === 1 ? 'seleccionado' : 'seleccionados'}</b><span class="sp"></span><button class="sb-all" data-act="sel-all" aria-label="Seleccionar todos">${SI.all}<span>${n && n >= tot ? 'Ninguno' : 'Todos'}</span></button><button class="done" data-act="sel-off" aria-label="Salir de la selección">${SI.x}</button></div><div class="sb-acts">${SELA[SEL.k].filter(([a]) => selOk(a)).map(([a, i, l]) => `<button class="${a === 'del' ? 'dg' : ''}" data-act="sel-do" data-a="${a}" ${n ? '' : 'disabled'}><span>${i}</span><em>${l}</em></button>`).join('')}</div>`;
}
document.addEventListener('click', e => { if (!SEL.on || modalEl) return; if (Date.now() - (window.__lpSel || 0) < 300) { e.preventDefault(); e.stopPropagation(); return; } const r = e.target.closest('.li[data-id]'); if (!r || SW_COL[r.dataset.act] !== SEL.k) return; e.preventDefault(); e.stopPropagation(); const id = r.dataset.id; if (SEL.ids[id]) delete SEL.ids[id]; else SEL.ids[id] = 1; selDecor(); }, true);
function selDo(a) {
  const ids = Object.keys(SEL.ids), k = SEL.k, m = ui.month; if (!ids.length) return toast('Elegí al menos uno');
  const items = store[k].filter(x => ids.includes(x.id)), done = msg => { SEL.ids = {}; toast(msg); render(); };
  if (a === 'del') return openModal({ title: '¿Borrar ' + ids.length + '?', body: `<p>Se borran ${ids.length} ${ids.length === 1 ? 'elemento' : 'elementos'} para todos. No se puede deshacer.</p>`, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Sí, borrar', cls: 'danger', fn: () => { items.forEach(x => backend.remove(k, x.id)); done('Borrados'); } }] });
  if (a === 'cat') { const cs = [...new Set(store.vars.map(v => v.cat).filter(Boolean))]; return openModal({ title: '🏷️ Categoría', body: fld('Categoría para ' + ids.length, inp('cat', '', 'placeholder="Comida"') + sugs('cat', cs)), actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Aplicar', fn: el => { const c = gv(el, 'cat').trim(); items.forEach(v => backend.upsert('vars', { ...v, cat: c })); done('Categoría aplicada'); } }] }); }
  if (a === 'paid' || a === 'unpaid') items.forEach(v => backend.upsert('vars', { ...v, pd: a === 'paid' }));
  else if (a === 'counts' || a === 'nocounts') items.forEach(i => backend.upsert('incomes', { ...i, counts: a === 'counts' }));
  else if (a === 'pay') items.forEach(f => { if (!payOf('fx', f.id, m)) backend.upsert('pays', { id: uid(), kind: 'fx', ref: f.id, m, by: f.kind === 'comun' ? 'A' : f.p, date: todayStr(), note: '', fid: '', amt: fxAmt(f, m) }); });
  else if (a === 'unpay') items.forEach(f => { const py = payOf('fx', f.id, m); if (py) { if (py.fid) backend.delFile(py.fid); backend.remove('pays', py.id); } });
  done('Listo');
}
function render() {
  if (store.type !== 'event' && typeof S().start === 'string') { S().begin = S().start; delete S().start; }
  document.body.classList.toggle('solo', typeof isSolo === 'function' && !!store && !!store.settings && isSolo());
  applyTheme();
  const root = $('root');
  if (session.mode === 'boot') { root.innerHTML = `<div class="center"><div class="logo">${esc(S().emoji)}</div><h1>${esc(ttl())}</h1><p class="mut">Cargando…</p></div>`; return; }
  if (session.mode === 'login') {
    root.innerHTML = `<div class="center"><div class="logo">${esc(S().emoji)}</div><h1>${esc(ttl())}</h1>
      <p class="mut">Entrá con tu cuenta de Google para ver y cargar los gastos.</p>
      <button class="btn big" id="login">Entrar con Google</button><p class="mut" id="lmsg">${esc(session.msg)}</p></div>`;
    $('login').onclick = () => backend.login(); return;
  }
  if (session.mode === 'nohome') {
    root.innerHTML = `<div class="center"><div class="logo">${esc(S().emoji)}</div><h1>¡Bienvenido!</h1>
      <p class="mut">Sesión: <b>${esc(session.email)}</b><br>Si te invitaron, pedí que agreguen exactamente este mail y volvé a abrir la app. Si sos el primero, creá tu perfil:</p>
      <div class="card left" id="cf">${createFormHTML(false)}</div>
      <p><button class="btn big" id="hcreate">Crear</button></p><p><button class="btn sec" id="logout">Salir</button></p><p class="mut">${esc(session.msg || '')}</p></div>`;
    $('cf').addEventListener('click', e => { const ch = e.target.closest('.chip'); if (ch) { ch.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); ch.classList.add('on'); toggleCreate($('cf')); } });
    $('hcreate').onclick = () => doCreate($('cf')); $('logout').onclick = () => backend.logout(); return;
  }
  const ev = store.type === 'event', tabs = tabsFor(ev);
  let cur0 = ev ? ui.evTab : (OLD_TAB[ui.tab] || ui.tab);
  if (ev && cur0 === 'ajustes') cur0 = 'mas';
  const tabNow = tabs.some(t => t[0] === cur0) ? cur0 : tabs[0][0];
  setTimeout(() => ia.resume(), 0);
  const view = ev ? { personas: vPersonas, gastos: vGastosEv, saldos: vSaldos, mas: vMas } : { resumen: vResumen, ingresos: vIngresos, cajas: vCajas, gastos: vGastos, compras: compras.view, servicios: vServicios, reportes: vReportes, mas: vMas };
  const ro = myRole(), inMod = ['compras', 'precios', 'menu'].includes(ui.mod) && canMod(); if (inMod && ui.mod === 'precios') { ui.mod = 'compras'; ui.cmp = { ...(ui.cmp || {}), t: 'precios' }; }
  const fabOn = inMod ? false : ro === 'viewer' ? false : ro === 'editor' ? (ev ? tabNow === 'gastos' && store.people.length > 0 : (tabNow === 'gastos' && (ui.gtab === 'vars' ? has('gasto') : has('fijo'))) || (tabNow === 'ingresos' && has('ingreso'))) : ev ? ['personas', 'gastos'].includes(tabNow) && (tabNow === 'personas' || store.people.length) : ['ingresos', 'gastos'].includes(tabNow);
  const stB = (() => { const st = ev ? S().start : S().begin; if (typeof st !== 'string' || !st || st <= todayStr()) return ''; const n = Math.ceil((new Date(st) - new Date(todayStr())) / 864e5); if (ev === false && !(ui.sj || {})[store.activeId]) { ui.sj = { ...(ui.sj || {}), [store.activeId]: 1 }; if (ui.month < st.slice(0, 7)) ui.month = st.slice(0, 7); } return `<div class="banner start"><span>🚀 Arranca el ${st.slice(8, 10)}/${st.slice(5, 7)}/${st.slice(0, 4)} (${n === 1 ? 'mañana' : 'en ' + n + ' días'}). Ya podés ir cargando.</span>${ev ? '' : '<button data-act="go-start">Ir a ese mes</button>'}</div>`; })();
  const bdB = bdays().map(b => { const me = b.e === session.email, nmx = (store.names || {})[b.e] || (b.e || '').split('@')[0]; return me ? (b.when === 'hoy' ? `<div class="banner bday"><span>🎂🎉 ¡Feliz cumple, ${esc(userName())}!</span></div>` : '') : `<div class="banner bday"><span>🎂 ${b.when === 'hoy' ? 'Hoy' : 'Mañana'} cumple <b>${esc(nmx)}</b></span>${b.tel ? `<a class="bwa" href="https://wa.me/${waNum(b.tel)}?text=${encodeURIComponent('¡Feliz cumple! 🎂🎉')}" target="_blank" rel="noopener">💬 Saludar</a>` : ''}</div>`; }).join('');
  root.innerHTML = `${backend.demo ? '<div class="banner">Modo demo: datos solo en este navegador.</div>' : ''}${stB}${bdB}${usdOn() ? `<div class="banner usd">Viendo en dólares · 1 US$ = $${Math.round(fxRate()).toLocaleString('es-AR')} (${ui.fxMan ? 'tu cotización' : FXT[fxT()]}) · <button class="lnk" data-act="m-fx">Cambiar</button></div>` : ''}${ev && isPast({ closed: S().closed, end: S().end }) ? '<div class="banner past">🏁 Evento terminado: está en el historial con todos sus datos.</div>' : ''}
  <header class="top"><button class="hbm" data-act="mods" aria-label="Módulos">☰</button>${avatarHTML()}<span class="hb"><span class="hola" data-act="me">Hola ${esc(userName())} ${esc(roleEmo())}</span>${activeProfs().length > 1 ? `<button class="pfs" data-act="pf-menu" aria-label="Cambiar de perfil">${esc(((store.profiles || []).find(p => p.id === store.activeId) || {}).name || ttl())} ▾</button>` : ''}</span><span class="sp"></span>
  <button class="calb" data-act="period" aria-label="Período" title="Elegir mes o período"><span>📅</span><small>${(ui.rng && (ui.rng.a || ui.rng.b)) ? 'rango' : esc(MONTHS_ES[+ui.month.split('-')[1] - 1].slice(0, 3).toLowerCase())}</small></button>
  <button class="curb" data-act="cur" aria-label="Moneda" title="Ver en dólares">${usdOn() ? 'US$' : '$'}</button>
  ${isIOS ? '<button class="wand rld" data-act="reload" aria-label="Recargar" title="Recargar">🔄</button>' : ''}<button class="wand" id="wand" data-act="tour" aria-label="Guía">🪄</button></header>
  <main id="app" class="pg">${inMod ? compras.view(ui.mod) : view[tabNow]()}</main>
  ${fabOn ? '<button class="fab" data-act="fab" aria-label="Agregar">＋</button>' : ''}
  <nav class="tabbar">${inMod ? compras.nav(ui.mod) : tabs.map(([k, i]) => `<button class="tab ${tabNow === k ? 'on' : ''}" data-act="tab" data-k="${k}"><span class="ti">${i}</span><span class="tl">${esc(tabLabel(k))}</span></button>`).join('')}</nav>`;
  ui._tab = tabNow; selDecor(); profDecor(); permDecor(); ntDecor(); ntSoon();
  if (!backend.demo && !tour && !lsGet('cuentas-me-asked3', false) && !lsGet('cuentas-contact', null) && session.mode === 'app') { lsSet('cuentas-me-asked3', true); lsSet('cuentas-me-asked2', true); lsSet('cuentas-me-asked', true); setTimeout(() => { if (!modalEl) meModal(); }, 900); } else if (!backend.demo && !tour && !lsGet('cuentas-me-asked', false) && session.mode === 'app') { lsSet('cuentas-me-asked', true); setTimeout(() => { if (!modalEl) { const n = document.createElement('div'); n.className = 'toast tip3'; n.textContent = '📸 Tocá tu foto para cambiarla (y tu nombre)'; document.body.appendChild(n); setTimeout(() => n.remove(), 3500); } }, 900); }
  if (!tour && !lsGet('cuentas-tour2-' + store.type + '-' + myRole(), false)) { lsSet('cuentas-tour2-' + store.type + '-' + myRole(), true); startTour(); } else if (tour) tourApply(); else wzAuto();
}

const WA_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.4 15.1L2 22l5-1.6A9.9 9.9 0 1 0 12.04 2zm0 1.8a8.1 8.1 0 1 1-4.3 15l-.3-.2-2.9.9.9-2.8-.2-.3a8.1 8.1 0 0 1 6.8-12.6zM8.6 7.4c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4l-.5-.3-1.8-.9c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.5-1.5-1.8-.1-.3 0-.4.1-.5l.4-.5.3-.4c.1-.2.1-.3 0-.5l-.8-2c-.2-.5-.4-.5-.6-.5z"/></svg>';
const waBtn = '<button class="wa-sm" data-act="wa" aria-label="Enviar por WhatsApp" title="Enviar por WhatsApp">' + WA_ICON + '</button>';
const kv = (l, r, cls) => `<div class="kv ${cls || ''}"><span>${l}</span><b>${r}</b></div>`;
const empty = (icon, title, text, btn) => `<div class="empty"><div class="ei">${icon}</div><h3>${title}</h3><p>${text}</p>${btn || ''}</div>`;
// Vista en lista o en cuadrados (1 a 5 por fila), con el selector de Precios: clave propia por pantalla
const VB = (n, k, w) => n > 1 ? precios.vwBar(n, k, '', w) : '', VC = k => `vwl ${precios.vwCls(k)}`, VA = k => precios.vwAt(k);
const li = (act, id, left, title, sub, right, cls) => `<button class="li ${cls || ''}" data-act="${act}" data-id="${esc(id)}">${left ? `<span class="lf">${left}</span>` : ''}<span class="lt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="lr">${right || ''}</span></button>`;

/* ---------- Pareja: Inicio ---------- */
function owesCalc(upTo) {
  const ids = PIDS(); if (ids.length < 2) return null;
  const end = upTo > curMonth() ? curMonth() : upTo; let x = S().begin ? S().begin.slice(0, 7) : addM(end, -11); if (x > end) return null;
  const net = Object.fromEntries(ids.map(i => [i, 0])); let n = 0;
  while (x <= end && n++ < 36) { const c = compute(x), pd = paidOf(x); ids.forEach(i => { net[i] += (pd['c' + i] || 0) - (c.sh[i] - c.fundAmt * c.fm[i] + c.spentCommonTot * c.fv[i]); }); x = addM(x, 1); }
  store.debts.filter(d => d.settle && (d.date || '').slice(0, 7) <= end && net[d.from] != null && net[d.to] != null).forEach(d => { net[d.from] += d.amt; net[d.to] -= d.amt; });
  const avg = ids.reduce((s, i) => s + net[i], 0) / ids.length; ids.forEach(i => { net[i] -= avg; }); return net;
}
const cobraDia = p => { const l = store.incomes.filter(i => i.p === p && i.rep === 'monthly' && (i.md || '').length === 10); return l.length ? +l[0].md.slice(8, 10) : 0; };
function coupleSettle(from, to, amt) {
  const ids = PIDS();
  openModal({ title: '🤝 Registrar pago entre ustedes', body: fld('¿Quién pagó?', chips('from', pch(), from || ids[0])) + fld('¿A quién?', chips('to', pch(), to || ids[1])) + fld('Monto', numInp('amt', amt ? Math.round(amt) : '', '0')) + fld('Fecha', `<input type="date" name="date" value="${todayStr()}">`),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const a = num(gv(el, 'amt')), f = gc(el, 'from'), t = gc(el, 'to'); if (!a || !f || !t || f === t) { toast('Completá monto y personas distintas'); return false; } saveItem('debts', { id: uid(), settle: true, from: f, to: t, amt: a, paid: 0, desc: 'Pago entre ustedes', date: gv(el, 'date') || todayStr() }); } }] });
}
function saldoCard(m) {
  const net = owesCalc(m); if (!net) return '';
  const ids = PIDS(), cr = ids.filter(i => net[i] > 1), de = ids.filter(i => net[i] < -1);
  const body = !cr.length ? '<div class="sdo ok">✅ Están a mano</div>' : de.map(d => { const c = cr.reduce((b, i) => net[i] > net[b] ? i : b, cr[0]); const v = Math.min(-net[d], net[c]); const cd = cobraDia(d); return `<div class="sdo">${dot(d)} <b>${personName(d)}</b> le debe <b class="big">${fmt(Math.round(v))}</b> a <b>${personName(c)}</b>${cd ? `<small class="mut"> · cobra el día ${cd}</small>` : ''}<button class="chp" data-act="csettle" data-f="${d}" data-t="${c}" data-a="${Math.round(v)}">Registrar pago</button></div>`; }).join('');
  return `<div class="card"><div class="ch"><h2>Quién le debe a quién</h2></div>${body}<div class="hnt">Suma mes a mes lo que cada uno puso de su bolsillo para lo común contra lo que le tocaba${S().begin ? ' desde que arrancaron' : ' (últimos 12 meses)'}. Los pagos entre ustedes se restan.</div></div>`;
}
const accum = m => { const st = S().start; if (!st || !st.m || m < st.m) return null; const o = Object.fromEntries(PIDS().map(i => [i, cOf(i).sb != null && cOf(i).sb !== '' ? +cOf(i).sb || 0 : +st[i] || 0])); let x = st.m, n = 0; while (x <= m && n++ < 60) { const k = compute(x); PIDS().forEach(i => { o[i] += k.left[i]; }); x = addM(x, 1); } return o; };
function startModal() {
  const st0 = S().start || { m: curMonth(), A: '', B: '' }, sd0 = sbDoc(), me0 = myPid(), st = sd0 ? { ...st0, m: sd0.m || st0.m, accts: (sd0.accts || []).map(a => ({ ...a, p: me0 })), [me0]: sd0.tot } : st0;
  const rowH = (p, a) => { a = a || {}; const c = a.cur || 'ARS', known = CUR_MAIN.includes(c); return `<div class="arow" data-p="${p}"><input class="an" placeholder="Cuenta (Banco, efectivo…)" value="${esc(a.name || '')}"><select class="ac">${CUR_MAIN.map(k => `<option value="${k}" ${k === c ? 'selected' : ''}>${k}</option>`).join('')}<option value="OTRA" ${known ? '' : 'selected'}>Otra…</option></select><input class="ax ${known ? 'hid' : ''}" placeholder="Moneda (ej: patacones)" value="${esc(known ? '' : c)}"><input class="aa" inputmode="decimal" placeholder="Saldo" value="${a.amt0 != null && a.amt0 !== '' ? esc(String(a.amt0).replace('.', ',')) : ''}"><input class="ar ${c === 'ARS' ? 'hid' : ''}" inputmode="decimal" placeholder="Cotización en pesos" value="${a.rate && c !== 'ARS' ? esc(String(a.rate).replace('.', ',')) : ''}"><button type="button" class="axb" aria-label="Quitar">✕</button></div>`; };
  const list = p => (st.accts || []).filter(a => a.p === p).length ? st.accts.filter(a => a.p === p) : (+st[p] ? [{ name: 'Saldo inicial', cur: 'ARS', amt0: +st[p], rate: 1 }] : [{}]);
  openModal({ title: 'Mi saldo inicial', body: fld('Empezar a contar desde', `<input type="month" name="m" value="${esc(st.m)}">`, 'No se borra nada: los meses anteriores quedan guardados y se ven en Reportes. Desde este mes se suma lo que sobra de cada mes al saldo inicial de cada uno.') + [myPid()].map(i => `<h3 class="sub">${dot(i)} ${personName(i)}</h3><div data-box="${i}">${list(i).map(a => rowH(i, a)).join('')}</div><button type="button" class="chp addacct" data-p="${i}">＋ Agregar cuenta o moneda</button>`).join('') + '<div class="hnt">Cada persona puede tener varias cuentas y cada una en su moneda (pesos, dólares, reales o la que quieras). Todo se suma en pesos con la cotización.</div>',
    onOpen: el => {
      el.addEventListener('click', e => { const ad = e.target.closest('.addacct'); if (ad) { el.querySelector(`[data-box="${ad.dataset.p}"]`).insertAdjacentHTML('beforeend', rowH(ad.dataset.p, {})); return; } const x = e.target.closest('.axb'); if (x) x.closest('.arow').remove(); });
      el.addEventListener('change', e => { const sel = e.target.closest('.ac'); if (!sel) return; const r = sel.closest('.arow'), c = sel.value, rt = r.querySelector('.ar'); r.querySelector('.ax').classList.toggle('hid', c !== 'OTRA'); rt.classList.toggle('hid', c === 'ARS'); if (c !== 'OTRA') rt.value = c === 'ARS' ? '' : (autoRate(c) ? String(autoRate(c)).replace('.', ',') : ''); fxLoad2().then(() => { if (c !== 'ARS' && c !== 'OTRA' && !num(rt.value) && autoRate(c)) rt.value = String(autoRate(c)).replace('.', ','); }); });
    },
    actions: [S().start && { label: 'Quitar', cls: 'danger', fn: () => { delete S().start; backend.saveSettings(); render(); } }, { label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Guardar', fn: el => {
        const accts = []; let bad = '';
        el.querySelectorAll('.arow').forEach(r => { const a0 = num(r.querySelector('.aa').value); if (!a0) return; let c = r.querySelector('.ac').value; if (c === 'OTRA') c = r.querySelector('.ax').value.trim() || 'OTRA'; const rate = c === 'ARS' ? 1 : (num(r.querySelector('.ar').value) || autoRate(c)); if (!rate) { bad = c; return; } accts.push({ p: r.dataset.p, name: r.querySelector('.an').value.trim() || 'Cuenta', cur: c, amt0: a0, rate, amt: Math.round(a0 * rate * 100) / 100 }); });
        if (bad) { toast('Poné la cotización de ' + bad); return false; }
        const me = myPid(), mm = gv(el, 'm') || curMonth(), tot = Math.round(accts.reduce((q, a) => q + a.amt, 0) * 100) / 100;
        backend.mineSet({ id: sbId(), k: 'cajasb', own: myMail(), pv: true, m: mm, tot, accts: accts.map(a => ({ ...a, p: me })) }); window.__sbm = 1; sbScrub(); render();
      }
    }].filter(Boolean) });
}
function paidOf(m) {
  const ids = PIDS(), o = { C: 0 }; ids.forEach(i => { o[i] = 0; o['c' + i] = 0; });
  activeFixed(m).forEach(f => { const py = payOf('fx', f.id, m); if (!py) return; const w = ids.includes(py.by) ? py.by : py.by === 'C' ? 'C' : 'A'; o[w] += f.amt; if (f.kind === 'comun' && w !== 'C') o['c' + w] += f.amt; });
  store.vars.filter(v => (v.date || '').slice(0, 7) === m && v.pd !== false).forEach(v => { const w = v.kind === 'comun' ? (ids.includes(v.paidBy) ? v.paidBy : v.paidBy === 'C' ? 'C' : 'A') : (ids.includes(v.p) ? v.p : 'A'); o[w] += v.amt; if (v.kind === 'comun' && w !== 'C') o['c' + w] += v.amt; });
  return o;
}
const dis = k => (ui.dis || {})[k + '|' + ui.month];
const note = (k, h) => dis(k) ? '' : `<div class="note nt">${h}<button class="nx" data-act="dis" data-k="${k}" aria-label="Ocultar">✕</button></div>`;
const ordRows = (col, arr) => { const o = (ui.rowO || {})[col]; if (!o) return arr; const r = x => { const i = o.indexOf(x.id); return i < 0 ? 9999 : i; }; return [...arr].sort((x, y) => r(x) - r(y)); };
const dueTxt = (f, m) => { if (!f.due) return ''; if (m !== curMonth()) return ' · vence el ' + f.due; const d = f.due - new Date().getDate(); return d < 0 ? ' · venció el ' + f.due : d === 0 ? ' · vence hoy' : ' · vence el ' + f.due + ' (en ' + d + ' d)'; };
const dueSoon = (f, m) => f.due && m === curMonth() && f.due - new Date().getDate() <= 3;
const QA_ALL = [['addvar', '＋', 'Gasto'], ['addinc', '💵', 'Ingreso'], ['addfix', '📌', 'Fijo'], ['gtab-go', '🔔', 'Pagos'], ['m-goals', '🎯', 'Metas'], ['m-debts', '🤝', 'Deudas'], ['wa', '💬', 'WhatsApp'], ['go-rep', '📊', 'Reportes'], ['m-export', '📤', 'Exportar'], ['m-budgets', '📏', 'Presup.'], ['m-accts', '🏦', 'Cuentas'], ['m-bills', '🧾', 'Servicios'], ['m-banks', '📋', 'Alias/CBU']];
function qaOk(k) { const ev = store.type === 'event', ad = canB(); return ({ addvar: has('gasto'), addinc: has('ingreso'), addfix: has('fijo'), 'gtab-go': true, 'm-goals': !ev, 'm-debts': !ev, wa: true, 'go-rep': true, 'm-export': canX(), 'm-budgets': ad, 'm-accts': !ev && canA(), 'm-banks': !ev, 'm-bills': !ev })[k]; }
function qaList() { const hide = ui.qaH || [], ord = ui.qaO || []; const all = QA_ALL.filter(t => qaOk(t[0])); const rank = t => { const i = ord.indexOf(t[0]); return i < 0 ? 100 + QA_ALL.indexOf(t) : i; }; return [...all].sort((x, y) => rank(x) - rank(y)).map(t => ({ t, off: hide.includes(t[0]) })); }
function qaTiles() {
  const ed = !!window.__qe, L = qaList();
  return `<div class="qa ${ed ? 'qedit' : ''}" data-qa>` + L.filter(x => !x.off).map(({ t }) => `<button class="qt" data-act="${t[0]}"><span>${t[1]}</span><small>${t[2]}</small>${!ed && t[0] === 'addinc' && myRole() !== 'viewer' ? '<i class="qimp" data-act="inc-imp" role="button" aria-label="Cargar recibo o comprobante" title="Cargar recibo o comprobante">📄</i>' : ''}${ed ? `<i class="qx" data-qx="${t[0]}">✕</i>` : ''}</button>`).join('') + (ed ? `<button class="qt qadd" data-act="qa-add"><span>＋</span><small>Agregar</small></button><button class="qt qdone" data-act="qa-done"><span>✓</span><small>Listo</small></button>` : `<button class="qt cfgt" data-act="qa-edit" aria-label="Editar atajos"><span>✏️</span><small>Editar</small></button>`) + '</div>';
}const PANELS = [['pone', 'Cada uno pone'], ['queda', 'Lo que le queda'], ['vars', 'Gastos variables comunes'], ['pagos', 'Próximos pagos'], ['metas', 'Metas'], ['ult', 'Últimos gastos'], ['priv', 'Mi espacio privado'], ['cats', 'Gastos por categoría'], ['saldo', 'Quién le debe a quién'], ['deudas', 'Deudas'], ['anual', 'Balance del año']];
function panelList() { const ord = ui.pnO || []; const rank = p => { const i = ord.indexOf(p[0]); return i < 0 ? 100 + PANELS.indexOf(p) : i; }; return [...PANELS].filter(p => !(isSolo() && ['pone', 'deudas', 'priv'].includes(p[0]))).sort((x, y) => rank(x) - rank(y)).map(p => ({ p, off: (ui.pnH || []).includes(p[0]) })); }
function privPanel(m) {
  const inc = incomesOf(m, mineOf('incomes')), fx = activeFixed(m, mineOf('fixed')), vs = mineOf('vars').filter(v => (v.date || '').slice(0, 7) === m), sm = l => l.reduce((s, x) => s + (x.amt || 0), 0);
  const ti = sm(inc), tg = sm(fx) + sm(vs), ac = mineOf('accts').reduce((s, x) => s + (x.bal || 0), 0), dl = mineOf('debts'), gl = mineOf('goals');
  const rows = [...inc.map(i => li('mine-edit', 'incomes:' + i.id, '💵', esc(i.desc), 'ingreso', fmt(i.amt))), ...fx.map(f => li('mine-edit', 'fixed:' + f.id, '📌', esc(f.desc), 'fijo', fmt(f.amt))), ...vs.map(v => li('mine-edit', 'vars:' + v.id, '🧾', esc(v.desc), esc(dm(v.date)), fmt(v.amt))), ...dl.map(d => li('mine-edit', 'debts:' + d.id, '🤝', esc(d.desc || 'Deuda'), 'deuda', fmt(Math.max(0, d.amt - (d.paid || 0))))), ...gl.map(g => li('mine-edit', 'goals:' + g.id, g.emoji || '🎯', esc(g.name), pc((g.saved || 0) / (g.target || 1)), gFmt(g.saved || 0, g)))].join('');
  const btn = myRole() === 'viewer' ? '' : `<div class="pvb">${[['incomes', '＋ Ingreso'], ['vars', '＋ Gasto'], ['fixed', '＋ Fijo'], ['accts', '＋ Cuenta'], ['debts', '＋ Deuda'], ['goals', '＋ Meta']].map(([k, t]) => `<button class="chp" data-act="priv-new" data-k="${k}">${t}</button>`).join('')}</div>`;
  return `<div class="card priv"><div class="ch"><h2>🔒 Mi espacio privado</h2></div><div class="mut sm">${'Solo lo ves vos; el administrador solo si vos lo permitís.'} No suma a lo común.</div><div class="trio t3"><div><span class="mut">Ingresos</span><b>${fmt(ti)}</b></div><div><span class="mut">Gastos</span><b>${fmt(tg)}</b></div><div><span class="mut">Queda</span><b class="${ti - tg < 0 ? 'bad' : 'ok'}">${fmt(ti - tg)}</b></div></div>${li('m-accts', '', '🏦', 'Cuentas y ahorros', 'Tus saldos anotados', fmt(ac))}${rows}${btn}</div>`;
}
function rangeBlock(m) {
  const rg = ui.rng || {}, on = rg.a || rg.b;
  const ctl = `<div class="rngb"><button type="button" class="chp" data-act="period">📅 ${on ? 'Cambiar fechas' : 'Ver por fechas'}</button></div>`;
  if (!on) return ctl;
  const a0 = rg.a || (rg.b.slice(0, 7) + '-01'), b0 = rg.b || (rg.a.slice(0, 7) + '-31');
  const vs = store.vars.filter(v => v.date >= a0 && v.date <= b0), vt = vs.reduce((s, v) => s + v.amt, 0);
  let fp = 0, fn = 0, mm = a0.slice(0, 7), n = 0;
  while (mm <= b0.slice(0, 7) && n++ < 6) { activeFixed(mm).forEach(f => { if (!f.due) return; const dt = mm + '-' + String(f.due).padStart(2, '0'); if (dt < a0 || dt > b0) return; if (payOf('fx', f.id, mm)) fp += f.amt; else fn += f.amt; }); mm = addM(mm, 1); }
  return ctl + `<div class="card sum"><div class="mut">Del ${esc(dm(a0))} al ${esc(dm(b0))}</div><div class="big">${fmt(vt + fp + fn)}</div><div class="trio t3"><div><span class="mut">Variables</span><b>${fmt(vt)}</b></div><div><span class="mut">Fijos pagados</span><b>${fmt(fp)}</b></div><div><span class="mut">Fijos por pagar</span><b>${fmt(fn)}</b></div></div><div class="mut sm">Los fijos cuentan por su día de vencimiento.</div><button class="lnk" data-act="rng-clear">Volver al mes</button></div>`;
}
function inicioCfg() {
  const draw = el => {
    const sz = (k, cur, v, h) => `<button type="button" class="szb ${cur === v ? 'on' : ''}" data-sz="${k}:${v}" aria-label="Tamaño"><i style="height:${h}px"></i></button>`;
    el.querySelector('.sh-b').innerHTML = `<p class="mut sm">Arrastrá ⠿ para ordenar, elegí el tamaño y prendé o apagá cada panel.</p>` + panelList().map(({ p, off }) => { const cu = (ui.pnS || {})[p[0]] || 'n'; return `<div class="cfr" data-pk="${p[0]}"><span class="cgrip" aria-label="Mover">⠿</span><span class="cfn ${off ? 'off' : ''}">${p[1]}</span><span class="szs">${sz(p[0], cu, 'min', 6)}${sz(p[0], cu, 'n', 11)}${sz(p[0], cu, 'big', 16)}</span>${sw('vis_' + p[0], !off, '')}</div>`; }).join('');
  };
  const el = openModal({ title: '⚙️ Paneles de Inicio', body: '', actions: [{ label: 'Restaurar', cls: 'sec', fn: () => { ui.pnH = []; ui.pnO = []; ui.pnS = {}; setUI(); render(); } }, { label: 'Listo', fn: () => { render(); } }] });
  draw(el);
  el.addEventListener('click', e => { const sz = e.target.closest('[data-sz]'); if (sz) { const [k, v] = sz.dataset.sz.split(':'); ui.pnS = { ...(ui.pnS || {}), [k]: v }; setUI(); draw(el); } });
  el.addEventListener('change', e => { const n = e.target.name || ''; if (!n.startsWith('vis_')) return; const k = n.slice(4), l = ui.pnH || []; ui.pnH = e.target.checked ? l.filter(x => x !== k) : [...l, k]; setUI(); el.querySelectorAll('.cfr').forEach(r => r.querySelector('.cfn').classList.toggle('off', (ui.pnH || []).includes(r.dataset.pk))); });
}
const catSpend = m => { const o = {}; store.vars.filter(v => (v.date || '').slice(0, 7) === m).forEach(v => { const k = v.cat || 'Sin categoría'; o[k] = (o[k] || 0) + v.amt; }); return o; };
function budgetAlerts(m) {
  const B = S().catBudgets || {}, sp = catSpend(m), al = Object.keys(B).filter(k => B[k] > 0 && (sp[k] || 0) / B[k] >= .8);
  return al.length ? `<div class="card"><h2>⚠️ Presupuestos</h2>${al.map(k => { const p = (sp[k] || 0) / B[k]; return `<div class="cat"><div class="row2"><span>${esc(k)}</span><b class="${p >= 1 ? 'bad' : ''}">${fmt(sp[k])} de ${fmt(B[k])}</b></div><div class="bar thin"><i style="width:${Math.min(100, p * 100)}%;background:${p >= 1 ? 'var(--bad)' : 'var(--gold)'}"></i></div></div>`; }).join('')}</div>` : '';
}
function budgetsCard(m) {
  const B = S().catBudgets || {}, sp = catSpend(m), ks = Object.keys(B).filter(k => B[k] > 0); if (!ks.length) return canB() ? `<div class="card"><h2>📏 Presupuesto por categoría</h2><p class="mut">Poné un tope por categoría y te aviso cuando te acerques.</p><button class="btn sec" data-act="m-budgets">Configurar</button></div>` : '';
  return `<div class="card"><div class="ch"><h2>📏 Presupuestos</h2>${canB() ? '<button class="lnk" data-act="m-budgets">Editar</button>' : ''}</div>${ks.map(k => { const p = (sp[k] || 0) / B[k]; return `<div class="cat"><div class="row2"><span>${esc(k)}</span><b class="${p >= 1 ? 'bad' : ''}">${fmt(sp[k] || 0)} de ${fmt(B[k])}</b></div><div class="bar thin"><i style="width:${Math.min(100, p * 100)}%;background:${p >= 1 ? 'var(--bad)' : p >= .8 ? 'var(--gold)' : 'var(--ok)'}"></i></div></div>`; }).join('')}</div>`;
}
function vResumen() {
  const m = ui.month, c = compute(m), P = S(), ids = PIDS(), total = sumP(c.ap) || 1;
  if (!store.incomes.length && !store.fixed.length) return `<div class="card hero"><h2>👋 Empecemos</h2><p>${isSolo() ? 'En 3 pasos ordenás tus gastos:' : 'En 3 pasos sabés cuánto pone cada uno:'}</p>
    <div class="steps"><button data-act="addinc"><b>1</b> ${isSolo() ? 'Cargá lo que cobrás' : 'Cargá lo que cobra cada uno'}</button><button data-act="addfix"><b>2</b> Cargá los gastos fijos (alquiler, servicios…)</button><button data-act="menu-names"><b>3</b> ${isSolo() ? 'Poné tu nombre' : 'Poné sus nombres'}</button></div>
    <p class="mut">${isSolo() ? 'Después acá ves cuánto te queda cada mes.' : 'Después acá aparece el reparto del mes.'}</p></div>`;
  const wi = ids.filter(i => c.tot[i] > 0), pctv = wi.map(i => c.leftBVPct[i]), hiP = wi.reduce((b, i) => c.leftBVPct[i] > c.leftBVPct[b] ? i : b, wi[0]), loP = wi.reduce((b, i) => c.leftBVPct[i] < c.leftBVPct[b] ? i : b, wi[0]), diff = wi.length > 1 ? Math.max(...pctv) - Math.min(...pctv) : 0;
  const bl = c.budget - c.spentCommonTot;
  const pend = activeFixed(m).filter(f => !payOf('fx', f.id, m));
  const outOf = x => sumP(x.tot) - sumP(x.left), inTot = sumP(c.tot) + c.jointIn, out = outOf(c), q = sumP(c.left), pm = compute(prevMonth(m)), pout = outOf(pm), dlt = pout > 0 ? (out - pout) / pout : NaN;
  const pd = paidOf(m), paidTot = sumP(pd) + pd.C, real = inTot - paidTot, share = Object.fromEntries(ids.map(i => [i, c.sh[i] - c.fundAmt * c.fm[i] + c.spentCommonTot * c.fv[i]]));
  const stp = total >= 100000 ? 5000 : 1000, kp = compute(prevMonth(m)), kpT = sumP(kp.ap), carry = Object.fromEntries(ids.map(i => [i, kpT > 0 ? kp.ap[i] - Math.round(kp.ap[i] / stp) * stp : 0]));
  const rs = {}; let racc = 0; ids.forEach((i, k) => { if (k < ids.length - 1) { rs[i] = Math.max(0, Math.round((c.ap[i] + carry[i]) / stp) * stp); racc += rs[i]; } }); rs[ids[ids.length - 1]] = Math.max(0, sumP(c.ap) - racc);
  const rdiff = c.ap.A - rs.A, fr = Object.fromEntries(ids.map(i => [i, rs[i] / total]));
  const recent = [...store.vars].sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1).slice(0, 4), rol = myRole();
  const ownr = isOwner() || (backend && backend.demo), planned = activeFixed(m).reduce((s, f) => s + f.amt, 0) + store.vars.filter(v => (v.date || '').slice(0, 7) === m).reduce((s, v) => s + v.amt, 0), toPay = Math.max(0, planned - paidTot), mine_ = ownr ? inTot - planned : c.tot.B + c.jointIn - pd.B, qp = c.left;
  const st = (l, v, cl) => `<div><span class="mut">${l}</span><b class="${cl || ''}">${fmt(v)}</b></div>`;
  const bal = `<div class="card bal"><h2>Balance de ${esc(mesLargo(m))}</h2><div class="qrow"><span>${ownr ? 'Queda este mes' : 'Te queda a vos'}</span><b class="big ${mine_ < 0 ? 'bad' : 'ok'}">${fmt(mine_)}</b></div><div class="mut sm">${ownr ? 'Ingresos − gastos del mes (pagados y por pagar)' : 'Tu ingreso − lo que pagaste'}</div>${ownr && ids.length > 1 ? `<div class="mut sm">De cada uno: ${ids.map(i => personName(i) + ' <b>' + fmt(qp[i]) + '</b>').join(' · ')}</div>` : ''}
  <div class="bsec">Ingresos</div><div class="trio t3">${(ownr ? ids : [ids[ids.length - 1]]).map(i => st(personName(i), c.tot[i])).join('')}${c.jointIn ? st('Conjuntos', c.jointIn) : ''}</div>
  ${ownr && accum(m) ? `<div class="mut sm" style="margin-top:8px">Acumulado desde ${esc(monthLabel(S().start.m))}: ${ids.map(i => personName(i) + ' <b>' + fmt(accum(m)[i]) + '</b>').join(' · ')}</div>` : ''}
  <div class="bsec">Gastos</div><div class="trio t3">${st('Pagado', paidTot)}${st('Por pagar', toPay)}${st('Total', planned)}</div>
  ${qaTiles()}</div>${budgetAlerts(m)}`;
  const goalsC = store.goals.length ? `<div class="card"><div class="ch"><h2>Metas</h2><button class="chp" data-act="m-goals">Ver todas</button></div>${store.goals.filter(g => (g.saved || 0) < (g.target || 1)).slice(0, 3).map(g => `<div class="goal">${li('goal-edit', g.id, g.emoji || '🎯', esc(g.name), pc((g.saved || 0) / (g.target || 1)) + ' de ' + gFmt(g.target, g), gFmt(g.saved || 0, g))}<div class="bar thin"><i style="width:${Math.min(100, (g.saved || 0) / (g.target || 1) * 100)}%;background:var(--accent)"></i></div></div>`).join('') || '<p class="mut">Todas las metas alcanzadas 🎉</p>'}</div>` : '';
  const nextPays = pend.length ? `<div class="card"><h2>Próximos pagos</h2>${[...pend].sort((a, b) => (a.due || 99) - (b.due || 99)).slice(0, 4).map(f => li('fx-pay', f.id, '🔔', esc(f.desc), kindTxt(f) + dueTxt(f, m), fmt(f.amt), dueSoon(f, m) ? 'warn' : '')).join('')}${pend.length > 4 ? `<button class="lnk" data-act="gtab-go">Ver los ${pend.length}</button>` : ''}</div>` : '';
  const lastVars = recent.length ? `<div class="card"><h2>Últimos gastos</h2>${recent.map(v => li('vr-edit', v.id, '🧾', esc(v.desc), esc((v.date || '').slice(8, 10) + '/' + (v.date || '').slice(5, 7)) + ' · ' + esc(v.cat || 'Sin categoría'), fmt(v.amt))).join('')}</div>` : '';
  const noInc = ids.find(i => c.tot[i] === 0), head = `${bal}${noInc ? note('inc', `Falta el ingreso de <b>${personName(noInc)}</b> en ${esc(mesLargo(m))}. <button class="lnk" data-act="addinc">➕ Cargarlo</button> <button class="lnk" data-act="inc-imp" aria-label="Cargar recibo o comprobante" title="Cargar recibo o comprobante">📄</button>`) : ''}`;
  const pn = {};
  pn.pone = `<div class="card hero"><div class="ch"><h2>Este mes cada uno pone</h2><span class="hb">${waBtn}<button class="info" data-act="help" data-k="reparto">ⓘ</button></span></div>
  <div class="duo">${ids.map(p => { const ap = rs[p]; return `<div class="tile">${dot(p)}<span class="who">${personName(p)}</span><div class="big">${fmt(ap)}</div></div>`; }).join('')}</div>
  <div class="bar">${ids.map((i, k) => `<i style="width:${c.ap[i] / total * 100}%;background:rgba(255,255,255,${Math.max(.2, 1 - k * .25)})"></i>`).join('')}</div>
  <div class="row2"><span>Total común: <b>${fmt(sumP(c.ap))}</b>${Math.abs(rdiff) >= 1 ? `<small class="mut"> · redondeado, ajuste ${fmt(Math.abs(rdiff))} el mes que viene</small>` : ''}</span>${canP() ? `<button class="gear" data-act="menu-reparto" aria-label="Configurar reparto" title="Configurar reparto">⚙️</button>` : `<span class="mut sm">${esc(METHODS[P.method])}</span>`}</div></div>`;
  pn.queda = `<div class="card"><div class="ch"><h2>${isSolo() ? 'Lo que me queda' : 'Lo que le queda a cada uno'}</h2><button class="info" data-act="help" data-k="quedan">ⓘ</button></div>
  <div class="duo">${ids.map(p => { const cc = pd.C * fr[p], sd = c.tot[p] - pd[p] - cc; return `<div class="tile">${dot(p)}<span class="who">${personName(p)}</span><div class="big ${sd < 0 ? 'bad' : 'ok'}">${fmt(sd)}</div><div class="mut">cobra ${fmt(c.tot[p])} · pagó ${fmt(pd[p])}${cc > 0 ? ' · cuenta común ' + fmt(cc) : ''}</div>${isSolo() ? '' : `<div class="mut sm">de lo común pagó ${fmt(pd['c' + p])} · le toca ${fmt(Math.round(share[p] / stp) * stp)}</div>`}</div>`; }).join('')}</div>
  <div class="hnt">Se actualiza solo al marcar pagos y gastos, según quién pagó. Verde: sobra. Rojo: falta.</div>
  ${diff > 0.03 && wi.length > 1 ? note('pts', `Después de pagar lo común, a ${personName(hiP)} le sobra el ${pc(c.leftBVPct[hiP])} de su ingreso y a ${personName(loP)} el ${pc(c.leftBVPct[loP])}.${isAdmin() ? ' <button class="lnk" data-act="menu-reparto">⚙️ Cambiar reparto</button>' : ''}`) : ''}
  <button class="lnk" data-act="detail">🧮 Ver cuentas paso a paso</button></div>`;
  pn.vars = `<div class="card"><h2>Gastos variables comunes</h2>
  ${c.budget > 0 ? `<div class="bar thin"><i style="width:${Math.min(100, c.spentCommonTot / c.budget * 100)}%;background:${bl < 0 ? 'var(--bad)' : 'var(--ok)'}"></i></div><div>Gastado ${fmt(c.spentCommonTot)} de ${fmt(c.budget)} · <b class="${bl < 0 ? 'bad' : 'ok'}">${bl < 0 ? 'te pasaste ' + fmt(-bl) : 'quedan ' + fmt(bl)}</b></div>` : `<div>Gastado: <b>${fmt(c.spentCommonTot)}</b></div><div class="mut">Podés fijar un presupuesto mensual en Más → Este perfil.</div>`}
  ${ids.some(i => c.spentCommon[i]) ? note('dev', `A devolver desde la cuenta común: ${ids.filter(i => c.spentCommon[i]).map(i => personName(i) + ' ' + fmt(c.spentCommon[i])).join(' · ')}`) : ''}
  ${c.vc.slice(0, 5).map(v => li('vr-edit', v.id, '🧾', esc(v.desc) + (v.pd === false ? ' · sin pagar' : ''), esc(dm(v.date)) + ' · pagó ' + personName(v.paidBy), fmt(v.amt))).join('')}${c.vc.length > 5 ? `<button class="lnk" data-act="gtab-vars">Ver los ${c.vc.length}</button>` : ''}</div>`;
  pn.cats = c.vs.length ? `<div class="card"><h2>Gastos por categoría</h2>${catChart(c.vs)}</div>` : '';
  const dopen = store.debts.filter(d => !d.settle && (d.amt || 0) - (d.paid || 0) > 0);
  pn.deudas = dopen.length ? `<div class="card"><div class="ch"><h2>Deudas</h2><button class="chp" data-act="m-debts">Ver</button></div>${dopen.slice(0, 3).map(d => li('debt-edit', d.id, '🤝', esc(d.desc || 'Deuda'), 'prestó ' + personName(d.from), fmt(d.amt - (d.paid || 0)))).join('')}</div>` : '';
  pn.anual = yearCard(m);
  pn.priv = privPanel(m); pn.saldo = isSolo() ? '' : saldoCard(m); pn.pagos = nextPays; pn.metas = goalsC; pn.ult = lastVars;
  return head + rangeBlock(m) + panelList().filter(x => !x.off).map(x => pn[x.p[0]] ? `<div class="pw s-${(ui.pnS || {})[x.p[0]] || 'n'}">${pn[x.p[0]]}</div>` : '').join('') + `<button class="pcfg" data-act="inicio-cfg"><span>⚙️</span> Personalizar paneles</button>`;
}
function detailModal() {
  const c = compute(ui.month);
  const blk = p => `<div class="card"><h2>${dot(p)} ${personName(p)}</h2>${kv('Ingresos', fmt(c.tot[p]))}${kv('− Gastos personales y deudas', fmt(c.pers[p]))}${kv('− Aporte a lo común', fmt(c.ap[p]))}${kv('= Sobra', fmt(c.leftBV[p]) + ' · ' + pc(c.leftBVPct[p]), 'sep')}${kv('− Personales variables', fmt(c.persVar[p]))}${kv('= Queda', fmt(c.left[p]) + ' · ' + pc(c.leftPct[p]), 'tot')}</div>`;
  const pages = [...PIDS().map(blk), `<div class="card"><h2>🏠 Lo común</h2>${kv('Gastos fijos', fmt(c.Cfixed))}${kv('Ahorro / fondo', fmt(c.fundAmt))}${kv('Variables', fmt(c.budget))}${kv('Total que se reparte', fmt(sumP(c.ap)), 'tot')}</div>`];
  openModal({ title: 'Cuentas del mes · paso a paso', body: `<div class="wz">${pages.map((p, k) => `<div class="wzp ${k ? 'hid' : ''}">${p}</div>`).join('')}</div><div class="wzd">${pages.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div>`,
    onOpen: el => { el._k = 0; el._go = d => { el._k = (el._k + d + pages.length) % pages.length; el.querySelectorAll('.wzp').forEach((x, k) => x.classList.toggle('hid', k !== el._k)); el.querySelectorAll('.wzd i').forEach((x, k) => x.classList.toggle('on', k === el._k)); }; },
    actions: [{ label: '◀ Anterior', cls: 'sec', fn: el => { el._go(-1); return false; } }, { label: 'Siguiente ▶', fn: el => { el._go(1); return false; } }] });
}

/* ---------- Pareja: Ingresos ---------- */
const amt2 = n => (n || 0) % 1 ? fm2(n) : fmt(n);
const incIcon = i => i.logo ? `<img class="ilogo" src="${esc(i.logo)}" alt="">` : `<i class="icb" style="background:${esc(i.col || pColor(i.p))}">${esc(((i.desc || '?').trim()[0] || '?').toUpperCase())}</i>`;
const ICOLS = ['#2f6fed', '#7c4dff', '#d9468f', '#e5484d', '#f08a24', '#f5b82e', '#2fa66a', '#12a4a4', '#0b1f3a', '#64748b'];
const iconFld = it => { const c0 = it.col || pColor(it.p || 'A'); return `<span class="icof"><button type="button" class="colbtn" data-coltog style="background:${esc(c0)}" aria-label="Color"></button><label class="camb" aria-label="Logo">${SI.cam}<input type="file" name="ilogo" accept="image/*" hidden></label><span class="ilp">${it.logo ? `<img class="ilogo" src="${esc(it.logo)}" alt="">` : ''}</span><button type="button" class="xb" data-nologo aria-label="Quitar logo" ${it.logo ? '' : 'hidden'}>${SI.x}</button><span class="swa hid">${ICOLS.map(c => `<button type="button" class="swc" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<label class="swc swm" aria-label="Otro color">${SI.plus}<input type="color" data-ccustom value="${esc(c0)}" hidden></label></span><input type="hidden" name="icol" value="${esc(c0)}"></span>`; };
document.addEventListener('click', e => { const t = e.target.closest('[data-coltog],.swc[data-c]'); if (!t) return; const f = t.closest('.icof'); if (!f) return; if (t.dataset.coltog !== undefined) { f.querySelector('.swa').classList.toggle('hid'); return; } f.querySelector('[name=icol]').value = t.dataset.c; f.querySelector('.colbtn').style.background = t.dataset.c; f.querySelector('.swa').classList.add('hid'); });
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.ccustom !== undefined) { const f = t.closest('.icof'); f.querySelector('[name=icol]').value = t.value; f.querySelector('.colbtn').style.background = t.value; } });
async function iconRead(el, it) {
  const col = (el.querySelector('[name=icol]') || {}).value || '', o = { col };
  if (el._nologo) o.logo = ''; else { const f = (el.querySelector('[name=ilogo]') || {}).files?.[0]; if (f) o.logo = await logoOf(f); else o.logo = it.logo || ''; }
  if (!o.logo && !it.logo) delete o.logo; return o;
}
async function logoOf(f) { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); }), k = Math.min(1, 96 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }
/* Mes nuevo: trae los ingresos fijos del mes anterior y deja actualizar los montos en un solo paso */
function carryBanner(m) {
  const ids = carryList(m); if (!ids.length || (ui.incOk || {})[m] || myRole() === 'viewer') return '';
  return `<button type="button" class="carry" data-act="inc-carry"><span class="cri">${SI.rep}</span><span class="lt"><b>${esc(mesLargo(m))}: ${ids.length === 1 ? 'tu ingreso fijo' : ids.length + ' ingresos fijos'} ya ${ids.length === 1 ? 'está' : 'están'}</b><small>Tocá para revisar y actualizar los montos</small></span><span>›</span></button>`;
}
const carryList = m => incomesOf(m).filter(i => i.rep === 'monthly' && i.m < m && !(i.ov && Object.keys(i.ov).some(k => k === m)));
function carryModal() {
  const m = ui.month, L = carryList(m);
  openModal({
    title: '🔁 ' + mesLargo(m), body: `<p class="mut sm">Estos ingresos se repiten todos los meses. Cambiá solo lo que varió.</p>` + L.map(i => fld(`${esc(i.desc)} · ${esc(personName(i.p))}`, numInp('c_' + i.id, i.amt, '0'))).join(''),
    actions: [{ label: 'Más tarde', cls: 'sec', fn: () => { } }, { label: 'Listo', fn: el => {
      L.forEach(i => { const v = num(gv(el, 'c_' + i.id)), base = findIt('incomes', i.id); if (base && v > 0) saveItem('incomes', { ...base, ov: { ...(base.ov || {}), [m]: v } }); });
      ui.incOk = { ...(ui.incOk || {}), [m]: true }; setUI(); toast('Ingresos de ' + mesLargo(m) + ' al día');
    } }]
  });
}
function vIngresos() {
  const m = ui.month, list = ordRows('incomes', incomesOf(m, incAll().filter(i => !i.own || i.own === myMail()))), c = compute(m);
  const prevHas = store.incomes.some(i => i.m === prevMonth(m) && i.rep !== 'monthly');
  return `${list.length ? `<div class="card sum"><div class="duo">${PIDS().map(p => `<div>${dot(p)}<span class="who">${personName(p)}</span><div class="big">${amt2(c.tot[p])}</div></div>`).join('')}</div></div>` : ''}
  ${carryBanner(m)}${VB(list.length, 'ingreso', ['ingreso', 'ingresos'])}${[...PIDS(), 'C'].map(p => ({ p, rows: list.filter(i => i.p === p) })).filter(g => g.rows.length).map(g => `<div class="igh">${g.p === 'C' ? bothC() : dot(g.p)}<b>${g.p === 'C' ? 'Ambos' : esc(personName(g.p))}</b><span class="sp"></span><span class="igt">${amt2(g.rows.reduce((a, i) => a + (i.amt || 0), 0))}</span></div><div class="${VC('ingreso')}" ${VA('ingreso')}>${g.rows.map(i => `<div class="vc">${li('inc-edit', i.id, incIcon(i), esc(i.desc), `<span class="fqs">${i.rep === 'monthly' ? SI.rep + 'Mensual' : SI.once + 'Una vez'}</span>${i.counts ? '' : ' · no cuenta para repartir'}${curTag(i)}`, amt2(i.amt))}</div>`).join('')}</div>`).join('')}${list.length ? '' :
    empty('💵', 'Sin ingresos en ' + esc(mesLargo(m)), 'Cargá lo que cobra cada uno para calcular el reparto.', `<button class="btn" data-act="addinc">Agregar ingreso</button> <button class="btn sec" data-act="inc-imp" aria-label="Cargar recibo o comprobante" title="Cargar recibo o comprobante">📄</button>`)}
  ${(() => { const P = [...store.incomes, ...store.mine.filter(x => x.k === 'incomes' && !store.incomes.some(y => y.id === x.id))].filter(i => i.rep === 'monthly' && i.m <= m && (!i.to || i.to >= m) && (i.ps || []).includes(m)); return P.map(i => `<div class="mut sm incps">⏸ ${esc(i.desc)} en pausa este mes <button class="lnk" data-act="inc-resume" data-id="${esc(i.id)}">Reanudar</button></div>`).join(''); })()}
  ${myRole() !== 'viewer' ? '<button class="btn sec wide" data-act="inc-imp">📄 Cargar desde recibo o extracto</button>' : ''}
  ${prevHas && !list.length ? `<button class="btn sec wide" data-act="inc-copy">Copiar los de ${esc(mesLargo(prevMonth(m)))}</button>` : ''}`;
}
// ===== Cargar ingresos desde un recibo de sueldo o un extracto del banco (todo se lee en el equipo, nada se sube) =====
const AR = t => { let s = String(t).replace(/[\s$]/g, ''); const neg = /^-/.test(s) || /-$/.test(s); s = s.replace(/-/g, ''); let n; if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) n = parseFloat(s.replace(/\./g, '').replace(',', '.')); else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) n = parseFloat(s.replace(/,/g, '')); else if (/^\d+,\d{1,2}$/.test(s)) n = parseFloat(s.replace(',', '.')); else if (/^\d+\.\d{1,2}$/.test(s)) n = parseFloat(s); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = parseFloat(s.replace(/\./g, '')); else if (/^\d{1,3}(,\d{3})+$/.test(s)) n = parseFloat(s.replace(/,/g, '')); else n = parseFloat(s.replace(/[.,]/g, '')); return isNaN(n) ? 0 : neg ? -n : n; };
const fm2 = n => '$' + (n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const AMT = /-?\$?\s?\d{1,3}(?:\.\d{3})+,\d{2}-?|-?\$?\s?\d+,\d{2}-?|-?\d{1,3}(?:,\d{3})+\.\d{2}|-?\d+\.\d{2}(?!\d)/g;
const MES_N = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dateOf = l => { const a = l.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/); if (a) { let y = +a[3]; if (y < 100) y += 2000; if (+a[2] <= 12 && +a[1] <= 31) return `${y}-${String(a[2]).padStart(2, '0')}-${String(a[1]).padStart(2, '0')}`; } const b = l.match(/\b(\d{4})-(\d{2})-(\d{2})\b/); return b ? b[0] : ''; };
const moneyA = v => { const s = String(v).replace(/\s/g, ''); return /,\d{1,2}$/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(s.replace(/[.,]/g, '')) || 0; };
const MNY = /\$\s?(\d{1,3}(?:[.,]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g;
const dateName = t => { const n = String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace('setiembre', 'septiembre'), m = n.match(/\b(\d{1,2})\s*(?:\/|-|de|\s)\s*(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s*(?:\/|-|de|\s)\s*(20\d\d)\b/); return m ? `${m[3]}-${String(MES_N.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
/* comprobante de transferencia o pago (Mercado Pago, bancos): monto y fecha; el resto lo completa quien carga */
function parseProof(L, low) {
  const all = L.join('\n'), am = [...all.matchAll(MNY)].map(m => moneyA(m[1])).filter(v => v > 0); if (!am.length) return null;
  const d = dateName(all) || dateOf(all), oi = low.findIndex(x => /origen y destino|de:|remitente|ordenante/.test(x)), nm0 = oi >= 0 ? (L[oi + 1] || '').replace(/^[^A-Za-zÁÉÍÓÚÑ]+/, '').trim() : '';
  const who = /^[A-Za-zÁÉÍÓÚÑáéíóúñ.' ]{4,50}$/.test(nm0) && !/mercado pago|banco/i.test(nm0) ? nm0.toLowerCase().replace(/(^|\s)([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase()) : '';
  return { kind: 'comprobante', items: [{ desc: who ? 'Transferencia de ' + who : 'Transferencia', amt: am[0], date: d, on: true }] };
}
function parseIncome(text) {
  const L = String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean), low = L.map(x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  if (low.some(x => /comprobante de (transferencia|pago|operacion)|transferencia (realizada|recibida|enviada|exitosa)|comprobante de/.test(x)) && !low.some(x => /recibo de (haberes|sueldo)/.test(x))) { const r = parseProof(L, low); if (r) return r; }
  const rec = low.some(x => /recibo de (haberes|sueldo)|neto a cobrar|total neto|liquidacion de haberes|sueldo neto|saldo neto|recibo oficial de haberes/.test(x));
  if (rec) {
    const amts = l => [...l.matchAll(AMT)].map(m => AR(m[0])).filter(v => v > 0), NETL = /neto a (cobrar|percibir)|total neto|importe neto|sueldo neto|saldo neto|neto cobrado|neto final|liquido a (cobrar|percibir)|haberes netos|total a cobrar|^neto\b|\bneto\s*\$?$/, NO = /costo|empleador|contribucion|bruto|remuneracion|descuento|subtotal|aporte|retencion/;
    let best = 0, calc = false;
    low.forEach((x, i) => { if (!best && NETL.test(x) && !NO.test(x)) { const a = amts(L[i]).length ? amts(L[i]) : (L[i + 1] && !NO.test(low[i + 1]) ? amts(L[i + 1]) : []); if (a.length) best = a[a.length - 1]; } });
    if (!best) { const g = re => { const i = low.findIndex((x, k) => re.test(x) && amts(L[k]).length); return i < 0 ? 0 : amts(L[i]).pop(); }, br = g(/total de remuneraci|sueldo bruto|total remunerativo|total haberes/), de = g(/total de descuentos|total descuentos/); if (br && de && br > de) { best = Math.round((br - de) * 100) / 100; calc = true; } }
    const AB = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'], ab = low.map(x => x.replace('sep', 'set').match(/\b(ene|feb|mar|abr|may|jun|jul|ago|set|oct|nov|dic)[a-z]*\.?\s*[\/-]?\s*(20\d\d)\b/)).find(Boolean);
    const per = (low.find(x => /per[ií]odo|liquidaci[oó]n|mes de/.test(x) && (MES_N.some(n => x.includes(n)) || /(20\d\d)/.test(x)) || MES_N.some(n => x.includes(n))) || '').replace('setiembre', 'septiembre'), mi = MES_N.findIndex(n => per.includes(n)), yr = (per.match(/\b(20\d\d)\b/) || [])[1], dm = per.match(/\b(0?[1-9]|1[0-2])[\/-](20\d\d)\b/);
    const pl = L.find((x, i) => /lugar y fecha|fecha de pago|^de pago\b|fecha (de )?liquidaci/.test(low[i]) && dateOf(x)), d = (pl && dateOf(pl)) || (!ab && dateOf(L.join(' '))) || '', m = ab ? `${ab[2]}-${String(AB.indexOf(ab[1]) + 1).padStart(2, '0')}` : mi >= 0 && yr ? `${yr}-${String(mi + 1).padStart(2, '0')}` : dm ? `${dm[2]}-${dm[1].padStart(2, '0')}` : '';
    return { kind: 'recibo', ask: !best, date: (d && (!m || d.slice(0, 7) >= m) ? d : m ? m + '-01' : ''), items: best ? [{ desc: calc ? 'Sueldo (calculado: revisalo)' : 'Sueldo', amt: best, date: d && (!m || d.slice(0, 7) >= m) ? d : m ? m + '-01' : '', on: true }] : [] };
  }
  const out = [];
  L.forEach((l, i) => { const d = dateOf(l); if (!d) return; const a = [...l.matchAll(AMT)].map(m => AR(m[0])).filter(v => v); if (!a.length) return; const x = low[i];
    const cred = /acredit|haberes|sueldo|deposito|transferencia recib|transf\. recib|credito|cobro|pago recib/.test(x), deb = /debito|compra|pago de|extraccion|comision|impuesto|retencion|debin|d[eé]bito/.test(x);
    const v = a.length > 1 && !a.every(y => y > 0) ? a.find(y => y > 0) : a[0]; if (v <= 0 || (deb && !cred)) return;
    const desc = l.replace(d, '').replace(/\d{2}[\/.-]\d{2}[\/.-]\d{2,4}/g, '').replace(AMT, '').replace(/[;|"$]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Ingreso';
    out.push({ desc, amt: v, date: d, on: cred }); });
  if (!out.length) { const r = parseProof(L, low); if (r) return r; }
  return { kind: 'extracto', items: out.slice(0, 60) };
}
const loadJS = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('No pude cargar el lector')); document.head.appendChild(s); });
async function fileText(f, pc) {
  const n = (f.name || '').toLowerCase();
  if (/\.(csv|txt|tsv)$/.test(n) || f.type.startsWith('text/')) return await f.text();
  if (/\.xlsx?$/.test(n)) { if (!window.XLSX) await loadJS('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.mini.min.js'); const w = XLSX.read(await f.arrayBuffer()); return w.SheetNames.map(s => XLSX.utils.sheet_to_csv(w.Sheets[s], { FS: ' ; ' })).join('\n'); }
  if (f.type === 'application/pdf' || /\.pdf$/.test(n)) {
    const P = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'); P.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
    const d = await P.getDocument({ data: await f.arrayBuffer() }).promise; let t = '';
    for (let i = 1; i <= Math.min(d.numPages, 12); i++) { t += rowsOf(await pageItems(P, await d.getPage(i))) + '\n'; }   // filas por posición: el orden interno del PDF no es el de lectura
    if (t.replace(/\s/g, '').length > 40) return t;
    const pg = await d.getPage(1), vp = pg.getViewport({ scale: 2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); return await ocrTicket(blob, pc);
  }
  return await ocrTicket(await smallImg(f, 2600).catch(() => f), pc);
}
async function hardReload() {
  toast('Actualizando…');
  try { const rs = (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? await navigator.serviceWorker.getRegistrations() : []; await Promise.all(rs.map(r => r.update().catch(() => { }))); if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) { console.error(e); }
  location.reload();
}
const nkey = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const incAll = () => store.incomes.concat((store.mine || []).filter(y => y.k === 'incomes' && !store.incomes.some(z => z.id === y.id)));
const mesTxt = m => m && /^\d{4}-\d\d$/.test(m) ? MESC[+m.slice(5) - 1] + ' ' + m.slice(0, 4) : 'Elegir mes';
async function saveFileObj(f) { const o = await processFile(f), id = uid(); await backend.putFile(id, o, true); return id; }
/* Cada recibo queda como el cobro de ese mes de su concepto (un "hilo" por concepto): si el mes ya estaba, se actualiza; los otros meses no se tocan */
async function impApply(sel) {
  const fids = new Map(), streams = new Map(), once = [];
  for (const x of [...sel].sort((a, b) => (a.per || '').localeCompare(b.per || ''))) {
    let fid = ''; if (x.file) { if (!fids.has(x.file)) { try { fids.set(x.file, await saveFileObj(x.file)); } catch (e) { console.error(e); fids.set(x.file, ''); toast('⚠️ Un archivo NO se guardó: ' + (e.message || 'error') + '. Abrí el ingreso y adjuntalo.', 7000); } } fid = fids.get(x.file); }
    const p = x.p || 'A', M = x.per || (x.date || '').slice(0, 7) || ui.month, md = x.date || M + '-01';
    if (x.kind !== 'recibo') { once.push({ id: uid(), p, desc: x.desc, amt: x.amt, counts: true, rep: 'once', m: M, md, ...(fid ? { fid } : {}) }); continue; }
    const k = p + '|' + nkey(x.desc); let S = streams.get(k);
    if (!S) { const ex = incAll().find(i => i.rep === 'monthly' && i.p === p && nkey(i.desc) === nkey(x.desc)); S = ex ? { ...ex, ov: { ...(ex.ov || {}) }, cob: { ...(ex.cob || {}) } } : { id: uid(), p, desc: x.desc, amt: x.amt, counts: true, rep: 'monthly', m: M, md: M + '-01', ov: {}, cob: {} }; streams.set(k, S); }
    S.ov[M] = x.amt; S.cob[M] = { amt: x.amt, md, ...(fid ? { fid } : {}) }; if (M < S.m) { S.m = M; S.md = M + '-01'; }
  }
  const cut = addM(todayStr().slice(0, 7), -2);
  streams.forEach(S => { const ks = Object.keys(S.cob).sort(), last = ks[ks.length - 1], lf = (S.cob[last] || {}).fid; if (lf) S.fid = lf; if (last < cut && !(S.to && S.to > last)) { S.to = last; S.td = eom(last); } else if (last >= cut) { delete S.to; delete S.td; } saveItem('incomes', S); });
  once.forEach(o => saveItem('incomes', o));
  return streams.size + once.length;
}
/* pre: { items:[{desc,amt,date,from,period,kind,file}], done } cuando ya vienen leídos (varios recibos juntos); sin pre: se elige el archivo acá */
function impModal(pre) {
  const ai = aiReady(), acc = ai ? '.csv,.txt,.xls,.xlsx' : 'image/*,application/pdf,.pdf,.csv,.txt,.xls,.xlsx';
  openModal({
    title: '📄 Cargar desde recibo o extracto',
    body: pre ? `<div class="impst mut sm"></div><div class="impl"></div>` : `<p class="mut sm">Elegí fotos, PDF, CSV o Excel. Antes de guardar ves lo que encontró: concepto, mes y monto.</p>${ai ? '<button type="button" class="sbtn wide" data-impai>🤖 Recibos y comprobantes: foto o PDF, varios juntos</button>' : ''}<label class="sbtn wide imp-pick">${ai ? '📊 CSV o Excel del banco' : '📎 Elegir archivos'}<input type="file" name="impf" accept="${acc}" multiple hidden></label><div class="impst mut sm"></div><div class="impl"></div>`,
    onOpen: el => {
      const box = el.querySelector('.impst'), lst = el.querySelector('.impl'); let items = [], askD = null, tot = 0;
      const mem = () => (ui.impc || {}), ppl = PIDS();
      const prep = () => items.forEach(x => {
        if (x._p) return; x._p = 1; const fr = String(x.from || '').trim(), rec = x.kind === 'recibo'; x.key = nkey(rec ? fr : (fr || x.desc)); const m = x.key && mem()[x.key], md = m && (m.d || m);
        x.desc = md || (rec ? (fr ? 'Sueldo ' + fr : '') : (fr || x.desc || '')); x.p = (m && m.p) || x.p || 'A'; x.per = x.per || (x.period && /^\d{4}-\d\d$/.test(x.period) ? x.period : '') || (x.date || '').slice(0, 7) || ui.month; x.on = x.on !== false;
        flag(x);
      });
      const flag = x => { const rec = x.kind === 'recibo', S = rec && incAll().find(i => i.rep === 'monthly' && i.p === x.p && nkey(i.desc) === nkey(x.desc)), c = S && (S.cob || {})[x.per];
        if (rec) { x.upd = !!c; x.dup = !!(c && Math.abs(c.amt - x.amt) < .5 && c.fid); } else x.dup = incAll().some(y => Math.abs((y.amt || 0) - x.amt) < 1 && (y.md || y.m + '-01').slice(0, 7) === x.per); };
      const draw = () => {
        prep();
        if (askD !== null && !items.length) { lst.innerHTML = '<div class="hnt">Leí el recibo pero no pude identificar con seguridad el sueldo neto. Escribí el monto que dice “neto” o “saldo neto”:</div>' + fld('Concepto', inp('mdesc', '', 'placeholder="Ej: Sueldo Redconar, Jake"')) + fld('Sueldo neto', numInp('manual', '', '0')) + (askD ? `<div class="hnt">Fecha encontrada: ${esc(askD)}</div>` : ''); return; }
        lst.innerHTML = items.length ? `<div class="hnt">${items.length} para revisar: tildá lo que querés cargar.</div>` + items.map((x, i) => `<div class="impr ${x.dup ? 'dup' : ''}"><label class="sw"><input type="checkbox" data-i="${i}" ${x.on && !x.dup ? 'checked' : ''} ${x.dup ? 'disabled' : ''}><span class="knob"></span><span><b>${fm2(x.amt)}</b><small class="mut"> ${x.dup ? 'ya cargado' : x.upd ? 'actualiza ese mes' : esc(x.date || '')}</small></span></label><input type="text" class="impc ${x.desc ? '' : 'need'}" data-ic="${i}" value="${esc(x.desc)}" placeholder="¿Qué ingreso es? Ej: Sueldo Redconar, Jake" autocomplete="off"><div class="improw"><button type="button" class="datebtn impm" data-im="${i}"><span>📅</span><b>${esc(mesTxt(x.per))}</b></button>${ppl.length > 1 ? `<select class="impp" data-ip="${i}" aria-label="De quién">${ppl.map(q => `<option value="${q}" ${q === x.p ? 'selected' : ''}>${esc(personName(q))}</option>`).join('')}</select>` : ''}</div></div>`).join('') : '';
      };
      const addAll = async files => {
        box.textContent = 'Leyendo…'; lst.innerHTML = ''; items = []; askD = null; tot = files.length; let sinMonto = 0, n = 0;
        for (const f of files) {
          n++; box.textContent = `Leyendo ${n} de ${tot}…` + (aiReady() && !/\.(csv|txt|xlsx?)$/i.test(f.name || '') ? ' (la IA puede tardar)' : '');
          let got = null;
          if (aiReady() && !/\.(csv|txt|xlsx?)$/i.test(f.name || '')) { let a = null; try { a = await readWithAI(f, 'ingreso'); } catch (err) { console.error(err); } if (a && a.ok && (a.items || []).some(x => x.amt > 0)) got = a.items.filter(x => x.amt > 0).map(x => ({ desc: x.desc || '', amt: x.amt, date: x.date || '', from: x.from || '', period: x.periodo || '', kind: a.kind, file: f })); }
          if (!got) { try { const t = await fileText(f), r = parseIncome(t); if (r.kind === 'recibo' && r.ask && !r.items.length) { sinMonto++; if (files.length === 1) askD = r.date || ''; } else got = r.items.map(x => ({ ...x, kind: r.kind, file: f })); } catch (err) { console.error(err); sinMonto++; } }
          if (got) items.push(...got);
        }
        box.textContent = items.length ? `Encontré ${items.length} ${items.length === 1 ? 'movimiento' : 'movimientos'}.` + (sinMonto ? ` ${sinMonto} archivo(s) sin monto claro: cargalos aparte.` : '') : askD !== null ? 'Leí el recibo, pero falta un dato.' : 'No encontré montos. Probá con otra foto más nítida, o cargalo a mano.'; draw();
      };
      if (pre) { items = pre.items.map(x => ({ ...x })); box.textContent = `${items.length} para revisar.`; draw(); }
      const fi = el.querySelector('[name=impf]'); if (fi) fi.addEventListener('change', e => { const F = [...e.target.files]; if (F.length) addAll(F); });
      const ab = el.querySelector('[data-impai]'); if (ab) ab.addEventListener('click', () => { closeModal(); setTimeout(() => ia.open({ t: 'ingreso' }), 0); });
      lst.addEventListener('input', e => { const c = e.target.closest('[data-ic]'); if (c) { items[+c.dataset.ic].desc = c.value; c.classList.toggle('need', !c.value.trim()); } });
      lst.addEventListener('change', e => { const c = e.target.closest('[data-i]'); if (c) items[+c.dataset.i].on = c.checked; const q = e.target.closest('[data-ip]'); if (q) items[+q.dataset.ip].p = q.value; });
      lst.addEventListener('click', async e => { const b = e.target.closest('[data-im]'); if (!b) return; const x = items[+b.dataset.im], r = await calPop({ from: x.per + '-01', month: true, title: 'Mes que se paga' }); if (r) { x.per = r.from.slice(0, 7); flag(x); draw(); } });
      el._imp = () => ({ items, askD: askD || '' });
    },
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Cargar', fn: async el => {
        const { items, askD } = el._imp(); let sel = items.filter(x => x.on && !x.dup); const mn = el.querySelector('[name=manual]');
        if (mn && !sel.length) { const v = AR(mn.value), d = gv(el, 'mdesc').trim(); if (!(v > 0)) { toast('Escribí el monto'); return false; } if (!d) { toast('Escribí qué ingreso es'); return false; } sel = [{ desc: d, amt: v, date: askD, per: (askD || ui.month + '-01').slice(0, 7), kind: 'recibo', p: 'A', file: (el.querySelector('[name=impf]').files || [])[0] }]; }
        if (!sel.length) { toast('Tildá al menos uno'); return false; }
        if (sel.some(x => !String(x.desc || '').trim())) { toast('Escribí qué ingreso es (ej. Sueldo Redconar, Jake)'); return false; }
        { const im = { ...(ui.impc || {}) }; sel.forEach(x => { if (x.key) im[x.key] = { d: x.desc.trim(), p: x.p || 'A' }; }); ui.impc = im; setUI(); }
        window.__pvEl = null; toast('Guardando…', 4000); const n = await impApply(sel);
        toast(n + (n === 1 ? ' ingreso cargado' : ' ingresos cargados')); if (pre && pre.done) pre.done();
      }
    }]
  });
}
const incHist = it => { const K = Object.keys(it.cob || {}).sort().reverse(); return K.length ? `<div class="fld"><label>Historial de cobros</label><div class="ihist">${K.map(k => { const c = it.cob[k]; return `<div class="ih"><span>${esc(mesTxt(k))}</span><b>${amt2(c.amt)}</b>${c.fid ? `<button type="button" class="lnk" data-view="${esc(c.fid)}">📄</button>` : '<span></span>'}</div>`; }).join('')}</div></div>` : ''; };
function incomeModal(id) {
  const old = findIt('incomes', id), it0 = old || { id: uid(), m: ui.month, p: 'A', desc: '', amt: '', counts: true, rep: 'once' };
  const it = old && old.rep === 'monthly' && old.ov ? { ...it0, amt: ovAmt(it0, ui.month), amt0: undefined } : it0, shown = it.amt, pm0 = it0.ps || [];
  const rep0 = it.rep || 'once', pmList = [...new Set([...pm0, ...Array.from({ length: 12 }, (_, k) => addM(ui.month, k))])].sort();
  openModal({
    title: old ? 'Editar ingreso' : 'Nuevo ingreso',
    body: (old ? '' : `<button type="button" class="impmini" aria-label="Cargar recibo o comprobante" title="Cargar recibo o comprobante">${SI.clip}</button>`) + fld('¿De quién?', chips('p', [...pch(), ['C', bothC()]], it.p)) + fld('Concepto', inp('desc', it.desc, 'placeholder="Sueldo, aguinaldo, bono…"')) + curSel(it.cur, it.rate, curAmt(it), 'Monto') +
      freqHTML(rep0, 0, old ? [fqO('once'), fqO('monthly')] : [fqO('once'), fqO('monthly'), fqO('cuotas')], `<div data-sec="mo" class="${rep0 === 'monthly' ? '' : 'hid'}">${endSw(!!it.to, eOf(it.td, it.to))}<details class="par pz"><summary>${SI.pause}<em>Pausar meses</em></summary><div class="pzg">${pmList.map(x => sw('ps_' + x, pm0.includes(x), esc(mesLargo(x)))).join('')}</div></details></div>`) +
      `<div class="tgs">` + sw('pv', pvOn(old), PVL) + sw('counts', it.counts !== false, SI.pie + '<em>Para repartir</em>') + iconFld(it0) + `</div>` + `<div class="two">` + fld('Fecha', `<input type="date" name="m" data-rangeto="to" value="${esc(dOf(it.md, it.m))}">`) + fileFld('rfile', it0.fid, 'Recibo') + `</div>` + incHist(it0),
    onOpen: el => { freqBind(el); curBind(el); { const ch = el.querySelector('.chips[data-name=rep]'), mo = el.querySelector('[data-sec=mo]'); if (ch && mo) ch.appendChild(mo); } const lg = el.querySelector('[name=ilogo]'); if (lg) { lg.addEventListener('change', async () => { const f = lg.files[0]; if (!f) return; el._nologo = false; el.querySelector('.ilp').innerHTML = `<img class="ilogo" src="${await logoOf(f)}" alt="">`; el.querySelector('[data-nologo]').hidden = false; }); el.querySelector('[data-nologo]').addEventListener('click', e => { el._nologo = true; el.querySelector('.ilp').innerHTML = ''; e.target.hidden = true; if (lg) lg.value = ''; }); } const im = el.querySelector('.impmini'); if (im) im.addEventListener('click', () => impModal()); },
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(it.desc, () => rmItem('incomes', it.id)) }, delGrp('incomes', it), {
      label: 'Guardar', fn: async el => {
        const amt0 = num(gv(el, 'amt')); if (!amt0) { toast('Poné un monto'); return false; } const cx = readCur(el); if (!cx) return false; const amt = Math.round(amt0 * cx.rate * 100) / 100, CP = { cur: cx.cur, rate: cx.rate, amt0 };
        if (el.querySelector('[name=rfile]') && el.querySelector('[name=rfile]').files[0]) { try { it0.fid = await saveFile(el, 'rfile', it0.fid || '', true); } catch (e) { toast(e.message || 'No se pudo guardar el archivo'); return false; } }
        const rep = gc(el, 'rep') || 'once', desc = gv(el, 'desc').trim() || 'Ingreso', md0 = gv(el, 'm') || dOf(it.md, it.m), m0 = md0.slice(0, 7), base = { ...it0, p: gc(el, 'p') || 'A', counts: gb(el, 'counts'), ...(await iconRead(el, it0)) };
        if (rep === 'cuotas' && !old) { const q = readCuotas(el, amt), g = uid(); for (let k = 0; k < q.n; k++) saveItem('incomes', { ...base, id: uid(), grp: g, rep: 'once', desc: `${desc} (${k + 1}/${q.n})`, amt: q.per, ...CP, amt0: Math.round(q.per / cx.rate * 100) / 100, m: addM(m0, k), md: k ? '' : md0 }); return; }
        const td0 = rep === 'monthly' && gb(el, 'hasend') ? gv(el, 'to') : '';
        const ps = rep === 'monthly' ? pmList.filter(x => gb(el, 'ps_' + x)) : [];
        if (old && rep === 'monthly' && old.rep === 'monthly') {
          const chg = Math.abs(amt - shown) > 0.5, ov = chg ? { ...(old.ov || {}), [ui.month]: amt } : old.ov;
          saveItem('incomes', { ...it0, ...base, desc, amt: it0.amt, ...(chg ? {} : CP), m: m0, md: md0, rep, to: td0.slice(0, 7), td: td0, ps, ...(ov ? { ov } : {}) }); return;
        }
        saveItem('incomes', { ...base, desc, amt, ...CP, m: m0, md: md0, rep, to: td0.slice(0, 7), td: td0, ...(ps.length ? { ps } : {}) });
      }
    }].filter(Boolean)
  });
}

/* ---------- Pareja: Gastos ---------- */
const kindTxt = f => f.kind === 'comun' ? (isSolo() ? 'Gasto fijo' : 'De los dos') : (f.kind === 'deuda' ? 'Deuda de ' : 'De ') + personName(f.p);
function vGastos() {
  const m = ui.month, P = S(), seg = `<div class="segrow"><div class="seg"><button class="${ui.gtab !== 'vars' ? 'on' : ''}" data-act="gtab" data-k="fijos">Fijos</button><button class="${ui.gtab === 'vars' ? 'on' : ''}" data-act="gtab" data-k="vars">Variables</button></div>${selBtn()}</div>`;
  if (ui.gtab === 'vars') {
    const rg = ui.rng || {}, useR = rg.a || rg.b, list = [...store.vars, ...mineOf('vars')].filter(v => useR ? ((!rg.a || v.date >= rg.a) && (!rg.b || v.date <= rg.b)) : (v.date || '').slice(0, 7) === m).sort((a, b) => a.date < b.date ? 1 : -1), listO = ordRows('vars', list);
    const tot = list.reduce((s, v) => s + v.amt, 0);
    return seg + `<div class="rngb"><button type="button" class="chp" data-act="period">📅 ${useR ? 'Cambiar fechas' : 'Ver por fechas'}</button>${useR ? '<button type="button" class="lnk" data-act="rng-clear">Volver al mes</button>' : ''}</div>` + (list.length ? `<div class="card sum"><div class="mut">${useR ? 'Total del rango' : 'Total de ' + esc(mesLargo(m))}</div><div class="big">${fmt(tot)}</div></div>` : '') +
      VB(listO.length, 'gasto', ['gasto', 'gastos']) + (listO.length ? `<div class="${VC('gasto')}" ${VA('gasto')}>` : '') + (listO.map(v => `<div class="vc">` + li('vr-edit', v.id, SI.receipt, (v.own ? SI.lock + ' ' : '') + esc(v.desc) + (v.fid ? ' ' + SI.clip : '') + (v.pd === false ? ' · sin pagar' : ''), `${esc((v.date || '').slice(8, 10) + '/' + (v.date || '').slice(5, 7))} · ${esc(v.cat || 'Sin categoría')} · ${v.kind === 'comun' ? 'común' : 'personal'} · ${v.kind === 'comun' ? 'pagó ' + personName(v.paidBy) : personName(v.p)}${curTag(v)}`, fmt(v.amt)) + (v.pd === false ? `<button class="lnk" data-act="vr-tog" data-id="${esc(v.id)}">○ Marcar como pagado</button>` : '') + '</div>').join('') ||
        empty('🛒', 'Sin gastos variables', 'Súper, farmacia, salidas… lo del día a día.', `<button class="btn" data-act="addvar">Agregar gasto</button>`)) + (listO.length ? '</div>' : '');
  }
  if ([...store.fixed, ...mineOf('fixed')].some(f => f.amode === 'idx')) idxLoad();
  const act = new Set(activeFixed(m, [...store.fixed, ...mineOf('fixed')]).map(f => f.id)), list = [...store.fixed, ...mineOf('fixed')].sort((a, b) => (act.has(b.id) - act.has(a.id)) || (a.kind === 'comun' ? -1 : 1) - (b.kind === 'comun' ? -1 : 1));
  const common = activeFixed(m).filter(f => f.kind === 'comun').reduce((s, f) => s + f.amt, 0);
  return seg + (list.length ? `<div class="card sum"><div class="mut">Fijos comunes de ${esc(mesLargo(m))}</div><div class="big">${fmt(common)}</div></div>` : '') +
    VB(list.length, 'fijo', ['gasto fijo', 'gastos fijos']) + (list.length ? `<div class="${VC('fijo')}" ${VA('fijo')}>` : '') + (list.map(f => { const py = payOf('fx', f.id, m); return `<div class="lw vc">${li('fx-edit', f.id, f.kind === 'comun' ? SI.home : SI.user, (f.own ? SI.lock + ' ' : '') + esc(f.desc), `${kindTxt(f)}${f.n ? (act.has(f.id) ? ' · cuota ' + (mdiff(f.from, m) + 1) + '/' + f.n : ' · ' + f.n + ' cuotas desde ' + esc(monthLabel(f.from))) : ' · todos los meses' + (f.from ? ' desde ' + esc(monthLabel(f.from)) : '') + (f.to ? ' hasta ' + esc(monthLabel(f.to)) : '')}${raiseTxt(f, m)}${act.has(f.id) ? '' : ' · no corre este mes'}${curTag(f)}`, fmt(fxAmt(f, m)), act.has(f.id) ? '' : 'off')}${act.has(f.id) && billOf(f, m) ? billBar(billOf(f, m)) : ''}${act.has(f.id) ? `<button class="payrow ${py ? 'done' : ''}" data-act="fx-pay" data-id="${f.id}">${py ? '✓ Pagado por ' + personName(py.by) + (py.date ? ' · ' + dm(py.date) : '') + (py.fid ? ' · 📎 comprobante' : '') : '○ Marcar como pagado'}</button>` : ''}</div>`; }).join('') ||
      empty('🏠', 'Sin gastos fijos', 'Alquiler, internet, gimnasio, cuotas… lo que se repite cada mes.', `<button class="btn" data-act="addfix">Agregar gasto fijo</button>`)) + (list.length ? '</div>' : '');
}
const ajHTML = it => { const am = it.amode || (it.aum ? 'pct' : ''), k = it.aidx || 'icl'; return fld('Ajuste', chips('amode', [['', 'Sin ajuste'], ['pct', 'Porcentaje'], ['idx', 'Índice']], am), 'El monto de arriba es el del inicio; los aumentos se aplican solos desde la fecha y cada tantos meses. Con índice, la app trae el dato oficial (BCRA o INDEC) y calcula el aumento.') +
  `<div data-sec="ajp" class="${am ? '' : 'hid'}"><div data-sec="aji" class="${am === 'idx' ? '' : 'hid'}">${chips('aidx', Object.entries(IDXN).map(([v, l]) => [v, l[0]]), k)}</div><div class="two">${fld('Cada (meses)', numInp('aum', it.aum || '', 'Ej: 4'))}<div data-sec="ajm" class="${am === 'pct' || (am === 'idx' && k === 'cp') ? '' : 'hid'}">${fld('Aumento %', numInp('apct', it.apct || '', 'Ej: 12'))}</div></div><div class="est" data-est></div></div>`; };
function ajRead(el, it, cu, from) {
  const aum = cu ? 0 : Math.round(num(gv(el, 'aum'))) || 0, am = aum ? (gc(el, 'amode') || '') : '';
  const keep = it.next && it.aum === aum && (it.from || '') === from;
  return { aum: am ? aum : 0, amode: am, aidx: gc(el, 'aidx') || 'icl', apct: num(gv(el, 'apct')) || 0, next: am ? (keep ? it.next : addM(from || ui.month, aum)) : '', nextd: '' };
}
function ajBind(el, it) {
  const sync = () => {
    const am = gc(el, 'amode') || '', k = gc(el, 'aidx') || 'icl', q = s_ => el.querySelector(s_);
    q('[data-sec=ajp]').classList.toggle('hid', !am); q('[data-sec=aji]').classList.toggle('hid', am !== 'idx'); q('[data-sec=ajm]').classList.toggle('hid', !(am === 'pct' || (am === 'idx' && k === 'cp')));
    const box = q('[data-est]'); if (!am) { box.innerHTML = ''; return; }
    const from = gv(el, 'from').slice(0, 7), r = ajRead(el, it, false, from); if (!r.aum) { box.innerHTML = '<span class="mut">Poné cada cuántos meses sube.</span>'; return; }
    if (am === 'idx' && k !== 'cp') idxLoad();
    const f = { ...r, amt: num(gv(el, 'amt')) || 0 }, i = raiseInfo(f, ui.month); if (!i) return;
    let t = `Próximo aumento <b>${esc(monthLabel(i.t))}</b>`;
    if (am === 'idx' && !i.st.man) t += ` · <b>${i.st.est ? 'estimado ' : ''}+${i.pct.toFixed(1).replace('.0', '')}%</b> <small>${esc(IDXN[k][0])} de ${esc(monthLabel(i.st.p0))} a ${esc(monthLabel(i.st.p1))} · fuente ${IDXN[k][1]}${i.st.est ? ' · el real se sabe cuando se publique' : ''}</small>`;
    else if (am === 'idx' && k === 'cp') t += ` · +${i.pct.toFixed(1).replace('.0', '')}% <small>Casa Propia se calcula con salarios (INDEC) y CER: cargá la variación a mano</small>`;
    else if (am === 'idx') t += idxBusy || !idxD.t ? ' · <small>buscando el dato oficial…</small>' : ' · <small>sin dato oficial todavía, uso el % cargado</small>';
    else t += ` · +${i.pct.toFixed(1).replace('.0', '')}%`;
    if (f.amt) t += `<br><small>≈ ${fmt(Math.round(f.amt * i.st.r))} ese mes (sobre el monto de arriba)</small>`;
    box.innerHTML = t;
  };
  ['chip', 'input', 'change'].forEach(ev => el.addEventListener(ev, sync)); const onr = () => { if (el.isConnected) sync(); else window.removeEventListener('idxready', onr); }; window.addEventListener('idxready', onr); sync();
}
function fixedModal(id) {
  const old = findIt('fixed', id), it = old || { id: uid(), desc: '', amt: '', kind: 'comun', p: 'A', from: '', to: '', ov: 'def', ded: true };
  const who0 = it.kind === 'comun' ? 'C' : it.p;
  openModal({
    title: old ? 'Editar gasto fijo' : 'Nuevo gasto fijo',
    body: fld('Concepto', inp('desc', it.desc, 'placeholder="Alquiler, internet, gimnasio…"')) + curSel(it.cur, it.rate, curAmt(it), 'Monto (por mes o por cuota)') +
      freqHTML(it.n ? 'cuotas' : 'monthly', it.n, [fqO('monthly'), fqO('cuotas')]) +
      fld('¿Quién lo paga?', chips('who', [['C', bothC()], ...pch()], who0)) +
      `<div data-sec="com" class="${who0 === 'C' ? '' : 'hid'}">${fld('¿Cómo se reparte?', chips('ov', [['def', 'Como el resto'], ['prop', 'Según ingresos'], ['half', '50 y 50'], ['custom', 'Otro %']], it.ov || 'def'))}<div data-sec="pct" class="${it.ov === 'custom' ? '' : 'hid'}">${fld('% que paga ' + nA(), numInp('pctA', it.pctA ?? 50, '50'), 'El resto lo paga ' + nB() + '.')}</div></div>
      <div data-sec="per" class="${who0 === 'C' ? 'hid' : ''}">${sw('ded', it.ded !== false, 'Descontarlo de su ingreso antes de repartir')}<div class="hnt">Si es una deuda o gasto propio, se resta de lo que cobra antes de calcular cuánto aporta a lo común.</div></div>
      <div class="two">${fld('Desde', `<input type="date" name="from" data-rangeto="to" value="${esc(dOf(it.fd, it.from))}">`)}${fld('Vence el día', numInp('due', it.due || '', 'Ej: 10'), 'Del mes, opcional. Te marco en Inicio cuando falten 3 días o menos.')}</div>
      <div data-sec="aum" class="${it.n ? 'hid' : ''}">${ajHTML(it)}</div>
      <div class="tgs">${sw('pv', pvOn(old), PVL)}</div>${fileFld('inv', (invOf(it.id, ui.month) || {}).fid, 'Factura de ' + esc(mesLargo(ui.month)))}${invHist(it.id)}<div data-sec="fend" class="${it.n ? 'hid' : ''}">${endSw(!!it.to, eOf(it.td, it.to))}</div>`,
    onOpen: el => { freqBind(el); curBind(el); ajBind(el, it); el.addEventListener('chip', () => { const w = gc(el, 'who'), o = gc(el, 'ov'); el.querySelector('[data-sec=com]').classList.toggle('hid', w !== 'C'); el.querySelector('[data-sec=per]').classList.toggle('hid', w === 'C'); el.querySelector('[data-sec=pct]').classList.toggle('hid', o !== 'custom'); }); },
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(it.desc, () => rmItem('fixed', it.id)) }, {
      label: 'Guardar', fn: async el => {
        const amt0 = num(gv(el, 'amt')); if (!amt0) { toast('Poné un monto'); return false; } const cx = readCur(el); if (!cx) return false; const amt = Math.round(amt0 * cx.rate * 100) / 100, CP = { cur: cx.cur, rate: cx.rate, amt0 };
        await saveInv(el, it.id, ui.month);
        const w = gc(el, 'who') || 'C', common = w === 'C', cu = gc(el, 'rep') === 'cuotas';
        let fd = gv(el, 'from'), td = gb(el, 'hasend') ? gv(el, 'to') : '', from = fd.slice(0, 7), to = td.slice(0, 7), amt2 = amt, n; if (cu) { const q = readCuotas(el, amt); n = q.n; amt2 = q.per; from = from || ui.month; to = addM(from, n - 1); td = ''; }
        saveItem('fixed', { ...it, n, desc: gv(el, 'desc').trim() || 'Gasto', amt: amt2, ...CP, amt0: Math.round(amt2 / cx.rate * 100) / 100, kind: common ? 'comun' : (it.kind === 'deuda' ? 'deuda' : 'personal'), p: common ? (it.p || 'A') : w, ov: common ? (gc(el, 'ov') || 'def') : 'def', pctA: Math.min(100, Math.max(0, num(gv(el, 'pctA')))), ded: common ? true : gb(el, 'ded'), from, to, fd, td, ...ajRead(el, it, cu, from), due: Math.min(31, Math.max(0, Math.round(num(gv(el, 'due'))) || 0)) });
      }
    }].filter(Boolean)
  });
}
function varModal(id) {
  const old = findIt('vars', id), today = todayStr();
  const it = old || { id: uid(), date: today.slice(0, 7) === ui.month ? today : ui.month + '-01', desc: '', cat: '', amt: '', kind: 'comun', paidBy: 'A', p: 'A' };
  const cats = [...new Set([...(S().categories || []), ...store.vars.map(v => v.cat).filter(Boolean)])];
  const who0 = it.kind === 'comun' ? it.paidBy : it.p;
  openModal({
    title: old ? 'Editar gasto' : 'Nuevo gasto',
    body: fld('Concepto', inp('desc', it.desc, 'placeholder="Súper, farmacia, salida…"')) + curSel(it.cur, it.rate, curAmt(it), 'Monto') + (old ? '' : freqHTML('once', 0, [fqO('once'), fqO('cuotas')])) +
      fld('Categoría (escribí la que quieras)', inp('cat', it.cat, 'placeholder="Comida"') + sugs('cat', cats)) +
      fld('Fecha', `<input type="date" name="date" value="${esc(it.date)}">`) + fileFld('file', it.fid, 'Factura o ticket (foto, captura o PDF)') + fileFld('file2', it.fid2, 'Cupón de pago (opcional)') +
      sw('pv', pvOn(old), PVL) + `<div class="${S().ownSel === false ? 'hid' : ''}">${fld('¿De quién es?', chips('kind', [['comun', bothC()], ['personal', '👤 De una persona']], S().ownSel === false ? 'comun' : it.kind))}</div>` +
      fld('¿Quién lo pagó?', chips('who', [...pch(), ['C', '🏦 Cuenta común']], who0)) + sw('paid', it.pd !== false, 'Ya está pagado') + `<div class="hnt" data-h="c">Si lo pagó uno con su plata, queda “a devolver” desde la cuenta común.</div>`,
    onOpen: el => { const fi = el.querySelector('[name=file]'); if (fi && !old) { let dirty = false, aiw = false; el.addEventListener('change', e => { if (!aiw && e.target.name === 'date') dirty = true; }); const st = document.createElement('div'); st.className = 'hnt'; fi.closest('.fld').after(st); fi.addEventListener('change', async () => { const f = fi.files[0]; if (!f || !aiReady()) return; st.textContent = '🤖 Leyendo… (puede tardar un rato)'; let a = null; try { a = await readWithAI(f, 'gasto'); } catch (err) { console.error(err); } if (!a || !a.ok) { st.textContent = 'No pude leerlo con la IA: completalo a mano.'; return; } st.textContent = '✅ Leído con IA: revisá los datos.'; const put = (n, v, ow) => { const i = el.querySelector(`[name=${n}]`); if (i && v && (ow || !i.value)) { aiw = true; i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); aiw = false; } }; put('amt', a.amt ? String(a.amt).replace('.', ',') : ''); put('date', a.date, !dirty); put('desc', a.shop || a.desc); put('cat', a.rubro); if (!a.amt) st.textContent = 'Leído, pero no encontré el monto: escribilo.'; }); } const sync = () => { const per = gc(el, 'kind') === 'personal'; const c = el.querySelector('.chips[data-name=who] .chip[data-v=C]'); c.classList.toggle('hid', per); if (per && c.classList.contains('on')) { c.classList.remove('on'); el.querySelector('.chips[data-name=who] .chip[data-v=A]').classList.add('on'); } el.querySelector('[data-h=c]').classList.toggle('hid', per); }; sync(); freqBind(el); curBind(el); el.addEventListener('chip', sync); },
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(it.desc, () => rmItem('vars', it.id)) }, delGrp('vars', it), {
      label: 'Guardar', fn: async el => {
        const amt0 = num(gv(el, 'amt')); if (!amt0) { toast('Poné un monto'); return false; } const cx = readCur(el); if (!cx) return false; const amt = Math.round(amt0 * cx.rate * 100) / 100, CP = { cur: cx.cur, rate: cx.rate, amt0 };
        const kind = gc(el, 'kind') || 'comun', w = gc(el, 'who') || 'A', date = gv(el, 'date') || it.date;
        const fid = await saveFile(el, 'file', it.fid), fid2 = await saveFile(el, 'file2', it.fid2);
        ui.month = date.slice(0, 7); setUI();
        if (!old && gc(el, 'rep') === 'cuotas') { const q = readCuotas(el, amt), g = uid(), dd = date.slice(8, 10); const dsc = gv(el, 'desc').trim() || 'Gasto'; for (let k = 0; k < q.n; k++) saveItem('vars', { ...it, id: uid(), grp: g, fid: k ? '' : fid, desc: `${dsc} (${k + 1}/${q.n})`, cat: gv(el, 'cat').trim(), amt: q.per, ...CP, amt0: Math.round(q.per / cx.rate * 100) / 100, date: addM(date.slice(0, 7), k) + '-' + String(Math.min(+dd, 28)).padStart(2, '0'), kind, pd: gb(el, 'paid'), paidBy: kind === 'comun' ? w : 'A', p: kind === 'comun' ? (it.p || 'A') : (PIDS().includes(w) ? w : 'A') }); return; }
        saveItem('vars', { ...it, fid, fid2, desc: gv(el, 'desc').trim() || 'Gasto', cat: gv(el, 'cat').trim(), amt, ...CP, date, kind, pd: gb(el, 'paid'), paidBy: kind === 'comun' ? w : 'A', p: kind === 'comun' ? (it.p || 'A') : (PIDS().includes(w) ? w : 'A') });
      }
    }].filter(Boolean)
  });
}

const invOf = (ref, m) => store.pays.find(p => p.kind === 'inv' && p.ref === ref && p.m === m);
const invHist = ref => { const l = store.pays.filter(p => p.kind === 'inv' && p.ref === ref && p.fid).sort((a, b) => a.m < b.m ? 1 : -1); return l.length ? `<div class="fld"><label>🧾 Historial de facturas</label><div class="invh">${l.map(p => `<button type="button" class="chp" data-view="${esc(p.fid)}">${esc(monthLabel(p.m))}</button>`).join('')}</div></div>` : ''; };
async function saveInv(el, ref, m) { const cur = invOf(ref, m), fid = await saveFile(el, 'inv', cur && cur.fid); if (fid && (!cur || cur.fid !== fid)) backend.upsert('pays', { ...(cur || { id: uid(), kind: 'inv', ref, m }), fid, date: todayStr() }); }
const payOf = (kind, ref, m) => store.pays.find(p => p.kind === kind && p.ref === ref && p.m === m);
function fxPayModal(id) {
  const f = store.fixed.find(x => x.id === id); if (!f) return; const m = ui.month, py = payOf('fx', id, m);
  openModal({
    title: esc(f.desc) + ' · ' + esc(mesLargo(m)),
    body: `<p class="mut">Monto: <b>${fmt(fxAmt(f, m))}</b> · ${kindTxt(f)}</p>` + fld('¿Quién lo pagó?', chips('by', [...pch(), ['C', '🏦 Cuenta común']], py ? py.by : (f.kind === 'comun' ? 'A' : f.p))) +
      fld('Fecha de pago', `<input type="date" name="date" value="${esc(py ? py.date : todayStr())}">`) + fileFld('inv', (invOf(id, m) || {}).fid, 'Factura de este mes') + fileFld('file', py && py.fid, 'Cupón o comprobante de pago') + invHist(id) + fld('Nota (opcional)', inp('note', py ? py.note : '', 'placeholder="Ej: pagado por Mercado Pago"')),
    actions: [py && { label: 'Quitar pago', cls: 'danger', fn: () => { if (py.fid) backend.delFile(py.fid); backend.remove('pays', py.id); } }, {
      label: 'Guardar', fn: async el => { await saveInv(el, id, m); const fid = await saveFile(el, 'file', py && py.fid); backend.upsert('pays', { ...(py || { id: uid(), kind: 'fx', ref: id, m }), by: gc(el, 'by') || 'A', date: gv(el, 'date'), note: gv(el, 'note').trim(), fid, amt: fxAmt(f, m) }); }
    }].filter(Boolean)
  });
}
function coupleReport() {
  const m = ui.month, c = compute(m), P = S(), fx = activeFixed(m), ok = fx.filter(f => payOf('fx', f.id, m)), pend = fx.filter(f => !payOf('fx', f.id, m));
  return `*${P.title} · ${mesLargo(m)}*\n\n*Cada uno pone*\n${PIDS().map(i => '• ' + nm(i) + ': ' + fmt(c.ap[i])).join('\n')}\nTotal común: ${fmt(sumP(c.ap))}\n\n*Les queda*\n${PIDS().map(i => '• ' + nm(i) + ': ' + fmt(c.left[i]) + ' (' + pc(c.leftPct[i]) + ')').join('\n')}` +
    (ok.length ? `\n\n*Pagado ✅*\n` + ok.map(f => { const y = payOf('fx', f.id, m); return `• ${f.desc}: ${fmt(f.amt)} (${PIDS().includes(y.by) ? nm(y.by) : 'cuenta común'})`; }).join('\n') : '') +
    (pend.length ? `\n\n*Falta pagar ⏳*\n` + pend.map(f => `• ${f.desc}: ${fmt(f.amt)}`).join('\n') : '');
}

/* ---------- Pareja: Reportes ---------- */
const PAL = ['#0d9488', '#f59e0b', '#6366f1', '#ef4444', '#10b981', '#ec4899', '#3b82f6', '#8b5cf6', '#84cc16'];
function catChart(vs) {
  const cats = {}; vs.forEach(v => { const k = v.cat || 'Sin categoría'; cats[k] = (cats[k] || 0) + v.amt; });
  const E = Object.entries(cats).sort((x, y) => y[1] - x[1]), T = E.reduce((q, z) => q + z[1], 0) || 1; let off = 0; const r = 40, C = 2 * Math.PI * r;
  const arcs = E.map(([k, v], i) => { const L = v / T * C, el = `<circle r="${r}" cx="60" cy="60" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="22" stroke-dasharray="${L} ${C - L}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`; off += L; return el; }).join('');
  return `<div class="dnt"><svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="Gastos por categoría">${arcs}<text x="60" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)">${E.length}</text></svg><div class="lg">${E.map(([k, v], i) => `<div><i style="background:${PAL[i % PAL.length]}"></i>${esc(k)} <b>${fmt(v)}</b> <small>${pc(v / T)}</small></div>`).join('')}</div></div>`;
}
function personChart(c) {
  const rows = PIDS().map(p => { const i = c.tot[p], g = c.pers[p] + c.ap[p] + c.persVar[p]; return { p, i, g }; }), mx = Math.max(1, ...rows.flatMap(r => [r.i, r.g]));
  return rows.map(r => `<div class="pc"><div class="row2"><span>${dot(r.p)} ${personName(r.p)}</span><small class="mut">queda ${fmt(r.i - r.g)}</small></div><div class="bar thin"><i style="width:${r.i / mx * 100}%;background:var(--ok)"></i></div><div class="bar thin"><i style="width:${r.g / mx * 100}%;background:var(--bad)"></i></div></div>`).join('') + '<div class="mut sm"><span class="ok">■</span> ingresos <span class="bad">■</span> gastos</div>';
}
function yearCard(m) {
  const y = m.slice(0, 4), ms = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0')), K = ms.map(x => compute(x));
  const T = { i: {}, g: {}, j: 0 }; const inc = [], gas = [];
  K.forEach(k => { const iv = sumP(k.tot) + k.jointIn, gv_ = sumP(k.pers) + sumP(k.ap) + sumP(k.persVar); inc.push(iv); gas.push(gv_); PIDS().forEach(p => { T.i[p] = (T.i[p] || 0) + k.tot[p]; T.g[p] = (T.g[p] || 0) + k.pers[p] + k.ap[p] + k.persVar[p]; }); T.j += k.jointIn; });
  const mx = Math.max(1, ...inc, ...gas), W = 320, H = 120, bw = W / 12;
  const bars = ms.map((x, i) => `<rect x="${i * bw + 3}" y="${H - inc[i] / mx * H}" width="${bw / 2 - 3}" height="${inc[i] / mx * H}" rx="3" fill="var(--ok)"/><rect x="${i * bw + bw / 2}" y="${H - gas[i] / mx * H}" width="${bw / 2 - 3}" height="${gas[i] / mx * H}" rx="3" fill="var(--bad)"/><text x="${i * bw + bw / 2}" y="${H + 12}" font-size="9" text-anchor="middle" fill="var(--mut)">${x.slice(5)}</text>`).join('');
  const rate = fxRate() || 0, usd = n => rate ? ' · US$ ' + Math.round(n / rate).toLocaleString('es-AR') : '';
  const row = (p, i, g) => `<div class="kv"><span>${dot(p)} ${personName(p)}</span><b>ganó ${fmt(i)} · gastó ${fmt(g)} · ahorró ${pc(i > 0 ? (i - g) / i : NaN)}</b></div>`;
  return `<div class="card"><h2>📈 Balance de ${y}</h2><svg viewBox="0 0 ${W} ${H + 16}" width="100%" role="img" aria-label="Ingresos y gastos por mes">${bars}</svg><div class="mut sm"><span class="ok">■</span> ingresos <span class="bad">■</span> gastos</div>${PIDS().map(p => row(p, T.i[p] || 0, T.g[p] || 0)).join('')}<div class="kv"><span>${bothL()}</span><b>${fmt(T.j)}</b></div><div class="mut sm">Total del año: ganaron ${fmt(sumP(T.i) + T.j)}${usd(sumP(T.i) + T.j)} · gastaron ${fmt(sumP(T.g))}${usd(sumP(T.g))}</div></div>`;
}
function vReportes() {
  const m = ui.month, P = S(), c = compute(m);
  if (!store.vars.length && !store.incomes.length) return empty('📊', 'Todavía no hay datos', 'Cuando cargues ingresos y gastos, acá ves el resumen por categoría y quién gastó más.');
  const cats = {};
  c.vs.forEach(v => { const k = v.cat || 'Sin categoría'; cats[k] = (cats[k] || 0) + v.amt; });
  const catTot = Object.values(cats).reduce((a, b) => a + b, 0) || 1;
  const fair = Object.fromEntries(PIDS().map(i => [i, c.spentCommonTot * c.fv[i]]));
  const hist = []; let mm = m; for (let i = 0; i < 6; i++) { hist.unshift(mm); mm = prevMonth(mm); }
  const H = hist.map(x => ({ m: x, c: compute(x) }));
  return `${yearCard(m)}<div class="card"><h2>Este mes por persona</h2>${personChart(c)}</div>${budgetsCard(m)}<div class="card"><h2>Gastos variables por categoría</h2>${c.vs.length ? catChart(c.vs) : '<div class="mut">Sin gastos este mes.</div>'}</div>
  <div class="card"><h2>¿Quién gastó de más?</h2>
  <div class="duo">${PIDS().map(p => `<div class="tile">${dot(p)}<span class="who">${personName(p)}</span><div class="big">${fmt(c.spentCommon[p])}</div><div class="mut">pagó de lo común · le tocaba ${fmt(fair[p])}</div></div>`).join('')}</div>
  <div class="mut">Gastos personales variables: ${PIDS().map(p => personName(p) + ' ' + fmt(c.persVar[p])).join(' · ')}</div></div>
  <div class="card"><h2>Últimos 6 meses</h2>${H.slice().reverse().map(({ m: x, c: k }) => `<div class="mo"><b>${esc(monthLabel(x))}</b><div class="mut">Aporta ${PIDS().map(p => personName(p) + ' ' + fmt(k.ap[p])).join(' · ')}</div><div class="mut">Queda ${PIDS().map(p => personName(p) + ' ' + pc(k.leftPct[p])).join(' · ')}</div></div>`).join('')}</div>`;
}

/* ---------- Pareja: cómo repartimos ---------- */
const M_HELP = { prop: 'Cada uno pone según lo que cobra. Es lo más parejo en general.', half: 'Todo mitad y mitad, cobre lo que cobre cada uno.', pct: 'Vos elegís el porcentaje de cada uno.', fixed: 'Uno pone un monto fijo y el otro cubre el resto.', eq: 'A los dos les sobra el mismo % de su ingreso.' };
function methodModal() {
  const P = S(); let sel = P.method; const ids = PIDS();
  const pc0 = P.pcts || (P.pctA !== undefined ? { A: P.pctA } : {}), fx0 = P.fixeds || (P.fixedA !== undefined ? { A: P.fixedA } : {});
  const prev = (k, pcts, fixeds) => { const a = P.pcts, b = P.fixeds; P.pcts = pcts; P.fixeds = fixeds; const c = compute(ui.month, k); P.pcts = a; P.fixeds = b; return c; };
  const card = (k, pcts, fixeds) => { const c = prev(k, pcts, fixeds); return `<button type="button" class="mc ${sel === k ? 'on' : ''}" data-k="${k}"><b>${esc(METHODS[k])}</b><small>${M_HELP[k]}</small><span class="mr">${ids.map(i => `<span style="color:${pColor(i)}">${personName(i)} ${fmt(c.ap[i])}</span>`).join(' · ')}</span></button>`; };
  const hint = ids.length > 2 ? 'Dejá en blanco a quien paga lo que queda (se reparte según ingresos).' : 'Dejá en blanco a quien paga lo que queda.';
  openModal({
    title: isSolo() ? 'Presupuesto y ahorro' : 'Cómo repartimos', body: `<p class="mut">Tocá un método y mirá cuánto pone cada uno en ${esc(mesLargo(ui.month))}.</p><div id="mcs"></div><div data-sec="pct" class="hid">${ids.map(i => fld('% que paga ' + nm(i), numInp('pct_' + i, pc0[i], 'resto'))).join('')}<p class="mut sm">${hint}</p></div><div data-sec="fixed" class="hid">${ids.map(i => fld('Monto fijo que pone ' + nm(i), numInp('fix_' + i, fx0[i], 'resto'))).join('')}<p class="mut sm">${hint}</p></div>
    <h3 class="sub">Variables y ahorro</h3>${fld('Presupuesto mensual de gastos variables comunes', numInp('varBudget', P.varBudget || '', '0'), 'Opcional. Súper, salidas, etc. entre todos.')}${fld('Aporte mensual a ahorro / fondo común', numInp('fund', P.fund || '', '0'))}${sw('ownSel', P.ownSel !== false, 'Elegir de quién es cada gasto (o si es conjunto)') + fld('¿Cómo se reparte el presupuesto variable?', chips('varMethod', [['same', 'Igual que los fijos'], ['half', 'En partes iguales'], ['prop', 'Según ingresos']], P.varMethod))}`,
    onOpen: el => {
      const rd = (pre, mx) => { const o = {}; ids.forEach(i => { const f = el.querySelector(`[name=${pre}${i}]`); if (f && String(f.value).trim() !== '') o[i] = Math.min(mx, Math.max(0, num(f.value))); }); return o; };
      el._rd = rd;
      const paint = () => {
        const pcts = rd('pct_', 100), fixeds = rd('fix_', 1e12);
        el.querySelector('#mcs').innerHTML = Object.keys(METHODS).map(k => card(k, pcts, fixeds)).join('');
        el.querySelector('[data-sec=pct]').classList.toggle('hid', sel !== 'pct'); el.querySelector('[data-sec=fixed]').classList.toggle('hid', sel !== 'fixed');
      };
      paint();
      el.addEventListener('click', e => { const b = e.target.closest('.mc'); if (b) { sel = b.dataset.k; paint(); } });
      el.addEventListener('input', e => { if (/^(pct_|fix_)/.test(e.target.name || '')) paint(); });
    },
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const pcts = el._rd('pct_', 100), fixeds = el._rd('fix_', 1e12); Object.assign(P, { method: sel, pcts, fixeds, pctA: pcts.A !== undefined ? pcts.A : 50, fixedA: fixeds.A || 0, varBudget: num(gv(el, 'varBudget')), fund: num(gv(el, 'fund')), varMethod: gc(el, 'varMethod') || 'same', ownSel: gb(el, 'ownSel') }); backend.saveSettings(); render(); } }]
  });
}

/* ---------- Más ---------- */
function vMas() {
  const ev = store.type === 'event', ad = isAdmin(), pr = canP(), bu = canB(), ow = isOwner(), ro = myRole();
  const row = (k, i, t, sub) => `<button class="mrow" data-act="m-${k}"><span class="mi">${i}</span><span class="mt">${t}<small>${sub}</small></span><span class="ar">›</span></button>`;
  const sec = (t, rows) => rows.filter(Boolean).length ? `<h3 class="sec-t">${t}</h3>${rows.filter(Boolean).join('')}` : '';
  const view = ad || pr || bu || ro === 'viewer';
  const PF = store.profiles || [], cnt = k => PF.filter(p => profState(p) === k).length;
  const pchip = p => `<button class="pch ${p.id === store.activeId ? 'on' : ''}" style="--pc:${profColor(p.id)}" data-act="prof-sw" data-id="${esc(p.id)}" title="${esc(p.name)}"><span class="pe">${profIcon(p)}</span><b>${esc(p.name)}</b></button>`;
  const grp = (ic, t, rows, open) => rows.filter(Boolean).length ? `<details class="par"${open ? ' open' : ''}><summary>${ic} ${t}</summary>${rows.filter(Boolean).join('')}</details>` : '';
  const cur = (store.profiles || []).find(p => p.id === store.activeId);
  const prof = backend.demo && !PF.length ? '' : `<details class="par"><summary>🔀 Perfiles<small class="sumr">${esc(cur ? cur.name : ttl())}</small></summary><div class="pgr4">${activeProfs().map(pchip).join('')}<button class="pch add" data-act="prof-new"><span class="pe">＋</span><b>Nuevo</b></button></div><div class="histrow" role="button" data-act="profiles"><span>🗂️ Ver historial</span><span class="hb2">${['C', 'A', 'E'].map(k => `<i data-act="hist-q" data-s="${k}" style="background:${PST[k][1]}${cnt(k) ? '' : ';opacity:.45'}" title="${PST[k][0]}s">${k} ${cnt(k)}</i>`).join('')}</span></div></details>`;
  const accT = `<div class="card acc"><span class="lf">${esc(S().emoji)}</span><span class="lt"><b>${esc(ttl())}</b><small>${backend.demo ? 'Modo demo' : esc(session.email)}</small></span><span class="role">${ow ? '👑 ' : ''}${ROLES[ro]}</span></div>`;
  return `${accT}
  <div class="menu">${prof}
  ${!ev && view ? grp('💰', 'Plata', [row('goals', '🎯', 'Metas de ahorro', 'Cuánto falta y cuánto por mes'), row('debts', '🤝', 'Deudas entre ustedes', 'Quién prestó y cuánto falta'), row('banks', '📋', 'Alias y CBU', 'Copiar para transferir'), canA() ? row('accts', '🏦', 'Cuentas y ahorros', 'Saldo anotado a mano, privado si querés') : '', bu || ro === 'viewer' ? row('budgets', '📏', 'Presupuesto por categoría', 'Aviso cuando te pasás') : '', ow ? row('start', '🏁', 'Saldo inicial y reinicio', S().start ? 'Desde ' + monthLabel(S().start.m) : 'Empezar a contar de cero') : '', ow ? row('priv', '🔒', 'Privacidad total', S().privOn ? 'Activada: cada uno ve solo lo suyo' : 'Apagada: vos ves lo de la otra persona') : '']) : ''}
  ${grp('👥', 'Personas', [ow ? row('share', '👥', 'Personas, roles y permisos', 'Quién entra y qué puede hacer') : '', row('legajo', '📇', 'Legajo de personas', 'Datos de tus contactos, para reusar')])}
  ${ad || pr ? grp('⚙️', 'Este perfil', [ev ? '' : row('reparto', '🧮', isSolo() ? 'Presupuesto y ahorro' : 'Cómo repartimos', isSolo() ? 'Gastos variables y fondo' : esc(METHODS[S().method])), row('names', '✏️', 'Nombres y textos', ev ? 'Título, fechas, categorías' : 'Título, nombres, colores, categorías'), ev ? (S().closed ? row('reopen', '♻️', 'Reabrir evento', 'Vuelve a los perfiles activos') : row('close', '🏁', 'Terminar y guardar en historial', 'Queda con todos sus datos')) : '']) : ''}
  ${grp('🗂️', 'Datos y seguridad', [row('lock', '🔐', 'Seguridad', 'Huella para entrar y para ver cuentas'), canX() ? row('export', '📤', 'Exportar a Excel', 'Archivo CSV con todos los movimientos') : '', ad || has('bak') ? row('backup', '💾', 'Respaldo', 'Copiar o importar tus datos') : '', ad || has('act') ? row('log', '🕵️', 'Actividad', 'Quién cargó, editó o borró qué') : ''])}
  ${grp('📱', 'En este teléfono', [row('nt', '🔔', 'Avisos', 'Qué te aviso y cuándo, por módulo'), row('tabs', '🧭', 'Pestañas de abajo', 'Activar, quitar y ordenar'), row('fx', '💵', 'Cotización del dólar', usdOn() ? 'Viendo en dólares · $' + Math.round(fxRate()) : 'Elegí cuál usar y tocá $ arriba'), row('look', '🎨', 'Apariencia', 'Colores, fondos y letra'), row('help', '🪄', 'Guía paso a paso', 'Cómo funciona la app'), ...(matchMedia('(display-mode: standalone)').matches ? [] : [row('install', '📲', 'Instalar como app', 'Android o iPhone, sin tienda')])])}
  ${backend.demo ? '' : sec('Cuenta', [row('out', '🚪', 'Cerrar sesión', esc(session.email))])}</div>`;
}
function periodModal() {
  const rg = ui.rng || {}, pad = n => String(n).padStart(2, '0'), m = ui.month, [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate(), t = new Date();
  const d30 = new Date(t.getTime() - 29 * 864e5).toISOString().slice(0, 10);
  const pre = [['Este mes', m + '-01', m + '-' + pad(last)], ['1 al 15', m + '-01', m + '-15'], ['16 a fin de mes', m + '-16', m + '-' + pad(last)], ['Últimos 30 días', d30, todayStr()]];
  openModal({
    title: '📅 Período',
    body: `<div class="mn2"><button type="button" class="btn sec" data-pm="-1">‹</button><b>${esc(monthLabel(m))}</b><button type="button" class="btn sec" data-pm="1">›</button></div><div class="chips">${pre.map(p => `<button type="button" class="chip" data-pre="${p[1]}|${p[2]}">${p[0]}</button>`).join('')}</div><div style="margin-top:12px">${rangeField('a', 'b', rg.a, rg.b)}</div><p class="mut sm">Ingresos y fijos se siguen calculando por mes; los gastos variables y el resumen de Inicio usan tus fechas.</p>`,
    onOpen: el => el.addEventListener('click', e => { const pm = e.target.closest('[data-pm]'); if (pm) { ui.rng = {}; ui.month = pm.dataset.pm === '1' ? nextMonth(ui.month) : prevMonth(ui.month); setUI(); closeModal(); render(); periodModal(); return; } const b = e.target.closest('[data-pre]'); if (!b) return; const [x, z] = b.dataset.pre.split('|'); el.querySelector('[name=a]').value = x; el.querySelector('[name=b]').value = z; const bx = el.querySelector('[data-rp]'); bx.dataset.m = x.slice(0, 7); rpDraw(bx); }),
    actions: [{ label: 'Todo el mes', cls: 'sec', fn: () => { ui.rng = {}; setUI(); render(); } }, { label: 'Aplicar', fn: el => { const a_ = gv(el, 'a'), b_ = gv(el, 'b'); ui.rng = (a_ || b_) ? { a: a_, b: b_ } : {}; if (a_ || b_) ui.month = (a_ || b_).slice(0, 7); setUI(); render(); } }]
  });
}
const EMOJIS = '💸 💰 💵 💳 🏦 🏠 🏡 🛒 🍕 🍔 🥗 🍷 ☕ 🚗 ⛽ 🚌 ✈️ 🏖️ 🎉 🎁 💞 ❤️ 💙 💚 ⭐ 🌟 ✨ 🔥 🌈 🐶 🐱 🌱 🌸 📚 🎮 🎬 🎵 👗 👟 💊 🏥 🧾 📊 📈 🧮 🔧 💡 📱 💻 🧳 🎯 🏆 🎂 🍺 🥂 🛍️ 🧸 👶 🐾 🌍 🇦🇷 🇧🇷 🇺🇸 🇪🇺'.split(' ');
function emojiPick(cur, cb, back) {
  let c = cur || '';
  openModal({
    title: 'Elegí emojis', body: `<div class="epc" id="epc">${esc(c) || '—'}</div><div class="epg">${EMOJIS.map(e => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>`,
    onOpen: el => el.addEventListener('click', ev => { const b = ev.target.closest('[data-e]'); if (b) { c += b.dataset.e; el.querySelector('#epc').textContent = c; } }),
    actions: [{ label: 'Borrar', cls: 'sec', fn: () => { cb(''); } }, { label: 'OK', fn: () => { cb(c); } }]
  });
}
const CURS_NAME = [['$', 'Peso argentino ($)'], ['US$', 'Dólar (US$)'], ['€', 'Euro (€)'], ['R$', 'Real (R$)'], ['$U', 'Peso uruguayo ($U)'], ['CLP$', 'Peso chileno (CLP$)']];
function namesModal(draft) {
  const P = S(), ev = store.type === 'event', tabs = (ev ? EVENT_TABS : COUPLE_TABS).map(t => t[0]), v = (k, def) => draft && draft[k] !== undefined ? draft[k] : def;
  const cur = v('currency', P.currency || '$'), opts = CURS_NAME.some(c => c[0] === cur) ? CURS_NAME : [[cur, cur], ...CURS_NAME];
  const xs = v('extra', EXTRA()), personX = e => `<div class="prs"><label class="avt" style="background:${esc(e.color)}"><span>👤</span><input type="color" name="xcolor_${e.id}" value="${esc(e.color)}" aria-label="Color"></label>${inp('xname_' + e.id, e.name, 'placeholder="Nombre"')}<button type="button" class="x" data-xrm="${e.id}" aria-label="Quitar">✕</button></div><div class="mailr">${inp('xmail_' + e.id, e.mail || '', 'type="email" placeholder="Mail con el que entra (para su espacio privado)"')}</div>`;
  const person = (k, n, col) => `<div class="prs"><label class="avt" style="background:${esc(col)}"><span>👤</span><input type="color" name="color${k}" value="${esc(col)}" aria-label="Color"></label>${inp('name' + k, n, 'placeholder="Nombre"')}</div>`;
  openModal({
    title: 'Nombres y textos',
    body: `<div class="nhead"><button type="button" class="emb" data-emoji>${esc(v('emoji', P.emoji))}</button><input type="hidden" name="emoji" value="${esc(v('emoji', P.emoji))}">${fld('Nombre', inp('title', v('title', P.title)))}${fld('Moneda', `<select name="currency">${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === cur ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`)}</div>` +
      (ev ? rangeField('start', 'end', P.start, P.end, 'Tocá el día de inicio y después el de fin.') + fld('Días del evento (separados por coma)', inp('days', (P.days || []).join(', ')), 'Si cambiás las fechas, los días se arman solos. Podés escribirlos a mano también.') :
        fld('Empieza el', `<input type="date" name="cstart" value="${esc(P.begin || '')}">`, 'Podés cargar antes de esta fecha. Dejalo vacío si ya empezó.') + `<h3 class="sub">Personas</h3>${person('A', v('nameA', P.nameA), v('colorA', P.colorA))}${isSolo() ? '' : person('B', v('nameB', P.nameB), v('colorB', P.colorB))}${xs.map(personX).join('')}<button type="button" class="addp" data-addp>＋ Agregar persona</button>`) +
      `<details class="mini"><summary>Categorías de gasto</summary>${fld('Una por coma', inp('cats', v('cats', (P.categories || []).join(', '))), 'Sirven para ordenar los gastos y armar presupuestos y reportes. Es opcional.')}</details>` +
      `<details class="mini"><summary>Nombre de las pestañas</summary><div class="two">${tabs.map(k => fld(esc(defLabels()[k]), inp('lbl_' + k, tabLabel(k)))).join('')}</div></details>`,
    onOpen: el => el.addEventListener('click', e => {
      const snap = () => { const dr = {}; ['title', 'emoji', 'currency', 'nameA', 'nameB', 'colorA', 'colorB', 'cats'].forEach(k => { const f = el.querySelector(`[name=${k}]`); if (f) dr[k] = f.value; }); dr.extra = [...el.querySelectorAll('[name^=xname_]')].map(i => { const id = i.name.slice(6); return { id, name: i.value, color: el.querySelector(`[name=xcolor_${id}]`).value, mail: (el.querySelector(`[name=xmail_${id}]`) || {}).value || '' }; }); return dr; };
      const rm = e.target.closest('[data-xrm]');
      if (rm) { const id = rm.dataset.xrm, used = [...store.incomes, ...store.fixed, ...store.vars].some(x => x.p === id || x.paidBy === id) || store.debts.some(x => x.from === id || x.to === id); if (used) return toast('Esa persona tiene movimientos cargados: cambialos antes de quitarla'); const dr = snap(); dr.extra = dr.extra.filter(x => x.id !== id); closeModal(); setTimeout(() => namesModal(dr), 60); return; }
      if (e.target.closest('[data-addp]') && isSolo()) { const dr = snap(); P.nPeople = '2'; P.nameA = dr.nameA || P.nameA; backend.saveSettings(); closeModal(); render(); setTimeout(() => namesModal(), 60); return; }
      if (e.target.closest('[data-addp]')) { const dr = snap(), used = new Set(dr.extra.map(x => x.id)), id = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(x => !used.has(x)), cols = ['#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316']; if (!id) return; dr.extra.push({ id, name: 'Persona ' + (dr.extra.length + 3), color: cols[dr.extra.length % cols.length] }); closeModal(); setTimeout(() => namesModal(dr), 60); return; }
      if (e.target.closest('[data-emoji]')) { const dr = snap(); emojiPick('', em => { dr.emoji = em || P.emoji; setTimeout(() => namesModal(dr), 60); }); }
    }),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Guardar', fn: el => {
        P.title = gv(el, 'title').trim() || P.title; P.emoji = gv(el, 'emoji').trim() || P.emoji; P.currency = gv(el, 'currency') || '$';
        P.categories = gv(el, 'cats').split(',').map(s => s.trim()).filter(Boolean);
        if (ev) { const st = gv(el, 'start'), en = gv(el, 'end'), chg = st !== (P.start || '') || en !== (P.end || ''); P.start = st; P.end = en; let d = gv(el, 'days').split(',').map(s => s.trim()).filter(Boolean); if (chg && st && en && en >= st) d = daysFromRange(st, en); P.days = d.length ? d : ['Día 1']; } else { P.begin = gv(el, 'cstart'); P.nameA = gv(el, 'nameA').trim() || 'Persona 1'; if (!isSolo()) { P.nameB = gv(el, 'nameB').trim() || 'Persona 2'; P.colorB = gv(el, 'colorB'); } P.colorA = gv(el, 'colorA'); P.extra = [...el.querySelectorAll('[name^=xname_]')].map(i => { const id = i.name.slice(6); return { id, name: i.value.trim() || 'Persona', color: el.querySelector(`[name=xcolor_${id}]`).value, mail: ((el.querySelector(`[name=xmail_${id}]`) || {}).value || '').trim().toLowerCase() }; }); }
        tabs.forEach(k => { P.labels[k] = gv(el, 'lbl_' + k).trim() || defLabels()[k]; });
        backend.saveSettings(); render();
      }
    }]
  });
}
const PALS = [['Esmeralda', '#0d9488', '#7c5cff', '#ffb627', '#edf3f2'], ['Océano', '#2563eb', '#06b6d4', '#f59e0b', '#eef3fb'], ['Atardecer', '#e11d48', '#f97316', '#fbbf24', '#fbf0f0'], ['Uva', '#7c3aed', '#ec4899', '#38bdf8', '#f3effb'], ['Bosque', '#15803d', '#84cc16', '#facc15', '#eff6ee'], ['Rosa', '#db2777', '#a855f7', '#fb923c', '#fbeff5'], ['Grafito', '#334155', '#64748b', '#38bdf8', '#f1f3f6'], ['Cielo', '#0ea5e9', '#6366f1', '#f472b6', '#eef6fb']];
function lookModal() {
  const T = theme, save = () => { lsSet('cuentas-theme', theme); applyTheme(); };
  const patBtn = k => { const p = PATTERNS[k], saved = theme.pattern; theme.pattern = k; const url = patternSVG(); theme.pattern = saved; return `<div class="pat ${T.pattern === k ? 'on' : ''}" data-pat="${k}" style="background-image:${url};background-size:${num(T.patSize) || 70}px"><span>${p.name}</span></div>`; };
  openModal({
    title: 'Apariencia', body: `<p class="mut">Esto se guarda solo en este teléfono.</p>` + fld('Modo', chips('mode', [['light', '☀️ Claro'], ['dark', '🌙 Oscuro']], T.mode)) +
      fld('Paletas', `<div class="pals">${PALS.map((q, i) => `<button type="button" class="pal" data-pal="${i}"><span class="pd" style="background:linear-gradient(135deg,${q[1]} 0 40%,${q[2]} 40% 70%,${q[3]} 70%)"></span><em>${q[0]}</em></button>`).join('')}</div>`) + fld('Tus 3 tonos', `<div class="tonos">${[['accent', 'Tono 1', T.accent], ['t2', 'Tono 2', T.t2 || '#7c5cff'], ['t3', 'Tono 3', T.t3 || '#ffb627'], ['bg', 'Fondo', T.bg]].map(([n, l, v]) => `<label class="tono"><span style="background:${v}"></span><input type="color" name="${n}" value="${v}" hidden><small>${l}</small></label>`).join('')}</div>`, 'Los tres tonos se combinan en botones, fondos y detalles de toda la app. Se guarda en este teléfono.') +
      fld('Letra', chips('font', Object.entries(FONTS).map(([k, v]) => [k, `<span style="font-family:${v[1]}">${v[0]}</span>`]), T.font)) +
      fld('Dibujitos de fondo', `<div class="pats">${Object.keys(PATTERNS).map(patBtn).join('')}</div>`) +
      `<div data-sec="emo" class="${T.pattern === 'custom' ? '' : 'hid'}">${fld('Tus emojis (separados por espacio)', inp('patEmojis', T.patEmojis))}</div>` +
      `<div class="two">${fld('Intensidad', `<input type="range" name="patOpacity" min="0.04" max="0.6" step="0.02" value="${T.patOpacity}">`)}${fld('Tamaño', `<input type="range" name="patSize" min="40" max="160" step="5" value="${T.patSize}">`)}</div>`,
    onOpen: el => {
      el.addEventListener('chip', e => { const n = e.target.dataset.name; theme[n] = gc(el, n); save(); });
      el.addEventListener('input', e => { const n = e.target.name; if (!n) return; theme[n] = e.target.type === 'range' ? num(e.target.value) : e.target.value; const tn = e.target.closest('.tono'); if (tn) tn.querySelector('span').style.background = e.target.value; save(); });
      el.addEventListener('click', e => { const pl = e.target.closest('[data-pal]'); if (pl) { const q = PALS[+pl.dataset.pal]; Object.assign(theme, { accent: q[1], t2: q[2], t3: q[3], bg: q[4] }); save(); [['accent', q[1]], ['t2', q[2]], ['t3', q[3]], ['bg', q[4]]].forEach(([n, v]) => { const i = el.querySelector(`input[name=${n}]`); if (i) { i.value = v; i.closest('.tono').querySelector('span').style.background = v; } }); el.querySelectorAll('.pal').forEach(x => x.classList.toggle('on', x === pl)); return; } const p = e.target.closest('[data-pat]'); if (!p) return; theme.pattern = p.dataset.pat; save(); el.querySelectorAll('.pat').forEach(x => x.classList.toggle('on', x === p)); el.querySelector('[data-sec=emo]').classList.toggle('hid', theme.pattern !== 'custom'); });
    },
    actions: [{ label: 'Restaurar', cls: 'sec', fn: () => { theme = { ...DEFAULT_THEME }; save(); render(); } }, { label: 'Listo', fn: () => { render(); } }]
  });
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const waNum = t => { let d = String(t || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10) d = '549' + d; return d; };
const cLine = e => { const c = (store.contacts || {})[e] || {}; const b = c.bday ? c.bday.slice(8, 10) + '/' + c.bday.slice(5, 7) : ''; return c.tel || b ? `<small class="cl">${c.tel ? '📞 ' + esc(c.tel) : ''}${b ? ' 🎂 ' + b : ''}</small>` : ''; };
function bdays() { const t = todayStr(), tm = lymd(new Date(Date.now() + 864e5)), out = []; Object.entries(store.contacts || {}).forEach(([e, c]) => { if (!c || !c.bday || !(store.members || []).includes(e)) return; const md = c.bday.slice(5); if (md === t.slice(5)) out.push({ e, when: 'hoy', tel: c.tel }); else if (md === tm.slice(5)) out.push({ e, when: 'mañana', tel: c.tel }); }); return out; }
function shareModal() {
  const draw = el => {
    const R = allRoles(), mem = store.members || [];
    el.querySelector('.sh-b').innerHTML = `<h3 class="sub">Personas</h3>` + mem.map(e => { const nmx = (store.names || {})[e]; return `<div class="mem"><span class="mm"><b>${esc(nmx || e)}</b>${nmx ? `<small>${esc(e)}</small>` : ''}${e === session.email ? ' <small>(vos)</small>' : ''}${cLine(e)}</span>${e === store.owner ? `<small>👑 Dueño</small>` : `<button class="chp" data-role="${esc(e)}">${esc(roleLbl(e))} ✎</button><button class="x" data-inv="${esc(e)}" aria-label="Invitar por mail">✉️</button><button class="x" data-rm="${esc(e)}" aria-label="Quitar">✕</button>`}</div>`; }).join('') +
      `<button type="button" class="addp" data-addperson>＋ Agregar persona</button><h3 class="sub">Roles</h3><p class="mut sm">Vos definís cada rol y qué puede hacer, ítem por ítem.</p>` +
      Object.entries(R).map(([k, r]) => r.fixed ? `<div class="rtab1"><b>${r.emoji} ${esc(r.name)}</b><small>${esc(r.d)}</small></div>` : `<button type="button" class="mrow" data-rol="${esc(k)}"><span class="mi">${esc(r.emoji || '✍️')}</span><span class="mt">${esc(r.name)}<small>${expandP(r.perms).filter(x => x.includes(':')).length} permisos</small></span><span class="ar">›</span></button>`).join('') +
      `<button type="button" class="addp" data-newrol>＋ Crear rol</button>`;
  };
  const el = openModal({ title: 'Personas y roles', body: '', actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }] });
  draw(el);
  el.addEventListener('click', e => {
    if (e.target.closest('[data-addperson]')) { closeModal(); setTimeout(() => memberModal(), 60); return; }
    if (e.target.closest('[data-newrol]')) { closeModal(); setTimeout(() => rolModal(), 60); return; }
    const rl = e.target.closest('[data-rol]'); if (rl) { closeModal(); setTimeout(() => rolModal(rl.dataset.rol), 60); return; }
    const iv = e.target.closest('[data-inv]'); if (iv) { closeModal(); setTimeout(() => inviteModal(iv.dataset.inv), 60); return; }
    const r = e.target.closest('[data-rm]'); if (r) { store.members = store.members.filter(x => x !== r.dataset.rm); backend.removeMember(r.dataset.rm); draw(el); return; }
    const c = e.target.closest('[data-role]'); if (c) { closeModal(); setTimeout(() => memberModal(c.dataset.role), 60); }
  });
}
function memberModal(e) {
  const nw = !e, R = allRoles(), cur = nw ? (Object.keys(R).find(k => !R[k].fixed) || 'viewer') : roleIdOf(e);
  openModal({
    title: nw ? 'Agregar persona' : 'Persona',
    onOpen: el => el.addEventListener('click', ev => { const b = ev.target.closest('[data-lgp]'); if (!b) return; const p = (store.legajo || []).find(x => x.id === b.dataset.lgp); if (!p) return; const sv = (n, v) => { const f = el.querySelector(`[name="${n}"]`); if (f) f.value = v || ''; }; sv('pname', p.name); sv('mail', p.mail); sv('tel', p.tel); sv('bday', p.bday); }),
    body: (nw && (store.legajo || []).filter(p => p.mail && !(store.members || []).includes(p.mail)).length ? `<div class="hx">${(store.legajo || []).filter(p => p.mail && !(store.members || []).includes(p.mail)).map(p => `<button type="button" class="chp" data-lgp="${esc(p.id)}">📇 ${esc(p.name || p.mail)}</button>`).join('')}</div>` : '') + fld('Nombre', inp('pname', nw ? '' : (store.names || {})[e] || '', 'placeholder="Cómo la llamás"')) + fld('Mail de Google', `<input type="text" inputmode="email" name="mail" value="${nw ? '' : esc(e)}" placeholder="nombre@gmail.com">`, nw ? 'Con ese mail entra a la app.' : 'Si te equivocaste, corregilo acá: pierde el acceso el mail viejo y entra el nuevo.') + `<div class="two">${fld('Teléfono', `<input type="tel" inputmode="tel" name="tel" value="${nw ? '' : esc(((store.contacts || {})[e] || {}).tel || '')}" placeholder="11 5555 5555">`)}${fld('Cumpleaños', `<input type="date" name="bday" value="${nw ? '' : esc(((store.contacts || {})[e] || {}).bday || '')}">`)}</div>` +
      fld('Rol', chips('role', Object.entries(R).map(([k, r]) => [k, esc(r.emoji + ' ' + r.name)]), cur)),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => setTimeout(shareModal, 60) }, {
      label: nw ? 'Dar acceso' : 'Guardar', fn: el => {
        let m = gv(el, 'mail').trim().toLowerCase() || e; if (!/^\S+@\S+\.\S+$/.test(m)) { toast('Mail inválido'); return false; }
        if (!nw && m !== e) { if ((store.members || []).includes(m)) { toast('Ese mail ya está en el perfil'); return false; } backend.replaceMember(e, m); }
        const rid = gc(el, 'role') || cur, def = R[rid], base = rid === 'admin' ? 'admin' : rid === 'viewer' ? 'viewer' : 'editor';
        if (nw) { store.members = [...new Set([...(store.members || []), m])]; backend.addMember(m, base); }
        backend.setRole(m, base); if (base === 'editor') backend.setPerms(m, def ? def.perms : ((store.perms || {})[m] || []));
        store.names = { ...(store.names || {}), [m]: gv(el, 'pname').trim() }; store.roleOf = { ...(store.roleOf || {}), [m]: rid }; backend.setContact(m, { tel: gv(el, 'tel').trim(), bday: gv(el, 'bday') });
        backend.setMeta({ names: store.names, roleOf: store.roleOf }); legajoPut(m, gv(el, 'pname').trim(), gv(el, 'tel').trim(), gv(el, 'bday')); toast('Listo'); setTimeout(() => (nw || m !== e) ? inviteModal(m) : shareModal(), 60);
      }
    }]
  });
}
function inviteModal(m) {
  const nmx = (store.names || {})[m] || '', url = location.origin + location.pathname, txt = `Hola${nmx ? ' ' + nmx : ''}! Te invité a “${store.hhName || S().title}” en Cuentas. Entrá acá con tu cuenta de Google (${m}): ${url}`;
  const can = !!navigator.share;
  openModal({
    title: 'Invitar a ' + esc(nmx || m), body: `<div class="note"><b>✅ Ya tiene acceso.</b> No hace falta que le llegue nada: entra a <b>${esc(url)}</b> con la cuenta de Google <b>${esc(m)}</b> y ve el perfil.</div><p class="mut sm">La app no manda mails sola. Para avisarle elegí cómo:</p><div class="note">${esc(txt)}</div><div class="row2">${can ? '<button type="button" class="btn" data-sh>📤 Compartir</button>' : ''}<a class="btn ${can ? 'sec' : ''}" href="mailto:${esc(m)}?subject=${encodeURIComponent('Invitación a Cuentas')}&body=${encodeURIComponent(txt)}">✉️ Mail a ${esc(m)}</a><a class="btn sec" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">💬 WhatsApp</a></div><p class="mut sm">Si elegís mail: se abre tu app de correo con todo listo, tocá <b>Enviar</b> y fijate que el mail de arriba (${esc(m)}) esté bien escrito. A veces cae en spam.</p>`,
    onOpen: el => { const b = el.querySelector('[data-sh]'); if (b) b.addEventListener('click', () => navigator.share({ title: 'Invitación a Cuentas', text: txt }).catch(() => { })); },
    actions: [{ label: 'Copiar mensaje', cls: 'sec', fn: () => { try { navigator.clipboard.writeText(txt); toast('Copiado'); } catch (x) { } return false; } }, { label: 'Listo', fn: () => setTimeout(shareModal, 60) }]
  });
}
function rolModal(id) {
  const old = (store.rolesDef || {})[id], r = old || { name: '', emoji: '✍️', perms: [] }, on = new Set(expandP(r.perms)), key = k => 'p_' + k.replace(':', '_');
  const TPL = { col: expandP(['gasto', 'pagar']), ver: expandP(['ver']), all: PALL, '': [] };
  openModal({
    title: old ? 'Rol' : 'Nuevo rol',
    body: fld('Nombre del rol', inp('rname', r.name, 'placeholder="Ej: Hermano, Contador, Visita…"')) + fld('Emoji', inp('remo', r.emoji, 'maxlength="4"')) + fld('Empezar desde', chips('tpl', [['', 'Vacío'], ['col', 'Colaborador'], ['ver', 'Solo ver'], ['all', 'Todo']], '')) +
      PG.map(([g, ic, nmx]) => `<div class="pgrp"><b>${ic} ${cap(nmx)}</b>${Object.entries(PV).map(([a, l]) => sw(key(g + ':' + a), on.has(g + ':' + a), (g === 'pagar' && a === 'c' ? 'Marcar' : l) + ' ' + nmx)).join('')}</div>`).join('') +
      `<div class="pgrp"><b>🔎 Otros accesos</b>${Object.entries(PEXTRA).map(([k, l]) => sw(key(k), on.has(k), l)).join('')}</div>`,
    onOpen: el => el.addEventListener('chip', ev => { if (ev.target.dataset.name !== 'tpl') return; const t = new Set(TPL[gc(el, 'tpl')] || []); PALL.forEach(k => { const c = el.querySelector(`[name=${key(k)}]`); if (c) c.checked = t.has(k); }); }),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => { if (Object.values(store.roleOf || {}).some(x => x === id)) { toast('Hay personas con este rol: cambiales el rol antes'); return false; } const d = { ...store.rolesDef }; delete d[id]; store.rolesDef = d; backend.setMeta({ rolesDef: d }); setTimeout(shareModal, 60); } }, { label: 'Cancelar', cls: 'sec', fn: () => setTimeout(shareModal, 60) }, {
      label: 'Guardar', fn: el => {
        const name = gv(el, 'rname').trim(); if (!name) { toast('Poné un nombre'); return false; }
        const perms = PALL.filter(k => gb(el, key(k))), rid = old ? id : uid(), d = { ...(store.rolesDef || {}), [rid]: { name, emoji: gv(el, 'remo').trim() || '✍️', perms } };
        store.rolesDef = d; backend.setMeta({ rolesDef: d }); Object.entries(store.roleOf || {}).forEach(([m, x]) => { if (x === rid) backend.setPerms(m, perms); }); toast('Rol guardado'); setTimeout(shareModal, 60);
      }
    }].filter(Boolean)
  });
}
function backupModal() {
  openModal({
    title: 'Respaldo', body: `<p class="mut">Copiá el texto y guardalo, o pegá uno para importar.</p><textarea name="box" placeholder="Acá aparece el respaldo / pegá uno para importar"></textarea><div class="mut" id="bmsg"></div>
    <div class="row2"><button class="btn sec" data-b="exp">Copiar respaldo</button><button class="btn sec" data-b="imp">Importar lo pegado</button></div>`,
    onOpen: el => el.addEventListener('click', async e => {
      const b = e.target.closest('[data-b]'); if (!b) return; const box = el.querySelector('[name=box]'), msg = el.querySelector('#bmsg');
      if (b.dataset.b === 'exp') { const t = JSON.stringify({ type: store.type, settings: store.settings, ...Object.fromEntries(COLS.map(c => [c, store[c]])) }); box.value = t; box.select(); try { await navigator.clipboard.writeText(t); msg.textContent = 'Copiado.'; } catch (x) { msg.textContent = 'Copialo del cuadro.'; } }
      else { try { const o = JSON.parse(box.value); if (!o.settings) throw 0; Object.assign(S(), o.settings); backend.saveSettings(); COLS.forEach(c => (o[c] || []).forEach(it => backend.upsert(c, { ...it, id: it.id || uid() }))); msg.textContent = 'Importado.'; } catch (x) { msg.textContent = 'Respaldo inválido.'; } }
    }), actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }]
  });
}

/* ---------- Evento ---------- */
const dayName = i => (S().days || [])[+i] ?? ('Día ' + (+i + 1));
const presentDays = p => Array.isArray(p.days) ? p.days : (S().days || []).map((_, i) => i);
const pName = id => (store.people.find(p => p.id === id) || { name: '(borrado)' }).name;
const dayOf = it => (it.day === 'all' || it.day == null || it.day === '') ? 'all' : String(it.day);
const defaultCons = day => store.people.filter(p => day === 'all' || presentDays(p).includes(+day)).map(p => p.id);
function consumersOf(it) {
  const ids = store.people.map(p => p.id);
  if (Array.isArray(it.cons) && it.cons.length) return it.cons.filter(id => ids.includes(id));
  return defaultCons(dayOf(it));
}
export function evCompute() {
  const paid = {}, owed = {}, detail = {}, byDay = {};
  store.people.forEach(p => { paid[p.id] = 0; owed[p.id] = 0; detail[p.id] = []; });
  let total = 0, unassigned = 0;
  store.items.forEach(it => {
    const a = num(it.amt); total += a; byDay[dayOf(it)] = (byDay[dayOf(it)] || 0) + a;
    if (paid[it.paidBy] !== undefined) paid[it.paidBy] += a;
    const cons = consumersOf(it); if (!cons.length) { unassigned += a; return; }
    const w = id => { const x = it.w && num(it.w[id]); return x > 0 ? x : 1; };
    const tw = cons.reduce((s, id) => s + w(id), 0);
    cons.forEach(id => { const sh = a * w(id) / tw; owed[id] += sh; detail[id].push({ it, sh }); });
  });
  const bal = {}; store.people.forEach(p => bal[p.id] = paid[p.id] - owed[p.id]);
  store.pays.filter(y => y.kind === 'transfer').forEach(y => { if (y.from in bal) bal[y.from] += num(y.amt); if (y.to in bal) bal[y.to] -= num(y.amt); });
  const cr = store.people.filter(p => bal[p.id] > 0.5).map(p => ({ id: p.id, v: bal[p.id] })).sort((x, y) => y.v - x.v);
  const db = store.people.filter(p => bal[p.id] < -0.5).map(p => ({ id: p.id, v: -bal[p.id] })).sort((x, y) => y.v - x.v);
  const tr = []; let i = 0, j = 0;
  while (i < db.length && j < cr.length) { const x = Math.min(db[i].v, cr[j].v); tr.push({ from: db[i].id, to: cr[j].id, amt: x }); db[i].v -= x; cr[j].v -= x; if (db[i].v < 0.5) i++; if (cr[j].v < 0.5) j++; }
  return { paid, owed, bal, detail, total, unassigned, byDay, transfers: tr };
}
function vPersonas() {
  const days = S().days || [];
  return (store.people.map(p => { const d = presentDays(p); return li('pe-edit', p.id, '👤', esc(p.name), d.length === days.length ? 'Todos los días' : d.length ? d.map(i => esc(dayName(i))).join(', ') : 'Ningún día', '›'); }).join('') ||
    empty('👥', 'Todavía no hay personas', 'Agregá a todos los que van al evento. No necesitan cuenta de Google. Podés cargar varios juntos.', `<button class="btn" data-act="addpe">Agregar personas</button>`)) +
    (store.people.length ? `<p class="mut c">${store.people.length} personas · <button class="lnk" data-act="help" data-k="usoEv">¿Cómo funciona?</button></p>` : '');
}
function personModal(id) {
  const old = store.people.find(x => x.id === id), days = S().days || [];
  openModal({
    title: old ? 'Editar persona' : 'Agregar personas',
    body: (old ? fld('Nombre', inp('name', old.name)) : fld('Nombres (separados por coma)', inp('name', '', 'placeholder="Ana, Beto, Caro"'), 'Podés cargar varios de una.')) + fld('¿Qué días estuvo?', chips('days', days.map((d, i) => [i, esc(d)]), old ? presentDays(old) : days.map((_, i) => i), true)),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(old.name, () => backend.remove('people', old.id)) }, {
      label: 'Guardar', fn: el => {
        const ds = gc(el, 'days').map(Number), names = (old ? [gv(el, 'name')] : gv(el, 'name').split(',')).map(s => s.trim()).filter(Boolean);
        if (!names.length) { toast('Poné un nombre'); return false; }
        if (old) backend.upsert('people', { ...old, name: names[0], days: ds }); else names.forEach(n => backend.upsert('people', { id: uid(), name: n, days: ds }));
      }
    }].filter(Boolean)
  });
}
function vGastosEv() {
  if (!store.people.length) return empty('🧾', 'Primero las personas', 'Agregá a quienes van y después cargás los gastos.', `<button class="btn" data-act="tab" data-k="personas">Ir a Personas</button>`);
  const items = [...store.items].sort((a, b) => (dayOf(a) === 'all' ? -1 : +dayOf(a)) - (dayOf(b) === 'all' ? -1 : +dayOf(b)));
  const c = evCompute();
  return (items.length ? `<div class="card sum"><div class="mut">Total gastado</div><div class="big">${fmt(c.total)}</div></div>` : '') +
    (items.map(it => { const n = consumersOf(it).length; return li('it-edit', it.id, '🧾', esc(it.desc) + (it.fid ? ' 📎' : ''), `Pagó ${esc(pName(it.paidBy))} · ${dayOf(it) === 'all' ? 'Todos los días' : esc(dayName(dayOf(it)))} · ${n} ${n === 1 ? 'persona' : 'personas'}${it.cat ? ' · ' + esc(it.cat) : ''}`, fmt(num(it.amt))); }).join('') ||
      empty('🛒', 'Sin gastos todavía', 'Carne, hielo, nafta… cargá cada compra y quién la pagó.', `<button class="btn" data-act="addit">Agregar gasto</button>`));
}
function itemModal(id) {
  const old = store.items.find(x => x.id === id), days = S().days || [], cats = S().categories || [];
  const it = old || { id: uid(), desc: '', amt: '', paidBy: ui.lastPaid || store.people[0].id, day: ui.lastDay ?? 'all', cat: '' };
  const custom0 = !!(old && Array.isArray(old.cons) && old.cons.length), adj0 = !!(old && old.w && Object.keys(old.w).length);
  const sel0 = custom0 ? consumersOf(it) : defaultCons(dayOf(it));
  let touched = custom0;
  openModal({
    title: old ? 'Editar gasto' : 'Nuevo gasto',
    body: fld('¿Qué se compró?', inp('desc', it.desc, 'placeholder="Carne, hielo, nafta…"')) + fld('Monto', numInp('amt', it.amt, '0')) + `<details class="mini"><summary>💱 Pagado en otra moneda (opcional)</summary><div class="two">${fld('Moneda y monto', inp('cur', it.cur || '', 'placeholder="USD"') + numInp('orig', it.orig || '', 'Monto'))}${fld('Cotización ($ por 1)', numInp('rate', it.rate || ui.lastRate || Math.round(fxRate()) || '', 'Ej: 1200'))}</div><div class="hnt">Si lo completás, el monto de arriba se calcula solo.</div></details>` +
      fld('¿Quién pagó?', chips('paid', store.people.map(p => [p.id, esc(p.name)]), it.paidBy)) +
      fld('¿Qué día?', chips('day', [['all', 'Todos'], ...days.map((d, i) => [i, esc(d)])], dayOf(it))) +
      fld('Categoría (opcional)', inp('cat', it.cat, 'placeholder="Comida"') + sugs('cat', cats)) + fileFld('file', it.fid, 'Ticket o factura (opcional)') +
      fld('¿Quiénes consumieron?', chips('cons', store.people.map(p => [p.id, esc(p.name)]), sel0, true), 'Tocá para sacar o agregar. Por defecto: los que estaban ese día.') +
      sw('adj', adj0, 'Repartir distinto (partes)') + `<div data-sec="w" class="${adj0 ? '' : 'hid'}"><div class="hnt">Poné las partes de cada uno: 1 = normal, 0,5 = la mitad, 2 = el doble.</div>${store.people.map(p => `<div class="wrow"><span>${esc(p.name)}</span>${numInp('w_' + p.id, it.w && it.w[p.id] ? it.w[p.id] : 1, '1')}</div>`).join('')}</div>`,
    onOpen: el => {
      el.addEventListener('chip', e => {
        const n = e.target.dataset.name;
        if (n === 'cons') touched = true;
        if (n === 'day' && !touched) { const d = defaultCons(gc(el, 'day')); el.querySelectorAll('.chips[data-name=cons] .chip').forEach(c => c.classList.toggle('on', d.includes(c.dataset.v))); }
      });
      el.querySelector('[name=adj]').addEventListener('change', e => el.querySelector('[data-sec=w]').classList.toggle('hid', !e.target.checked));
    },
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(it.desc, () => backend.remove('items', it.id)) }, {
      label: 'Guardar', fn: async el => {
        const orig = num(gv(el, 'orig')), rate = num(gv(el, 'rate')), amt = orig && rate ? Math.round(orig * rate * 100) / 100 : num(gv(el, 'amt')); if (!amt) { toast('Poné un monto'); return false; }
        if (rate) { ui.lastRate = rate; setUI(); }
        const sel = gc(el, 'cons'); if (!sel.length) { toast('Elegí al menos una persona'); return false; }
        const day = gc(el, 'day'), def = defaultCons(day), same = sel.length === def.length && sel.every(x => def.includes(x));
        const o = { ...it, cur: orig && rate ? gv(el, 'cur').trim() || 'USD' : '', orig: orig && rate ? orig : 0, rate: orig && rate ? rate : 0, desc: gv(el, 'desc').trim() || 'Gasto', amt, paidBy: gc(el, 'paid'), day, cat: gv(el, 'cat').trim(), fid: await saveFile(el, 'file', it.fid) };
        if (same) delete o.cons; else o.cons = sel;
        delete o.w; if (gb(el, 'adj')) { const w = {}; store.people.forEach(p => { const x = num(gv(el, 'w_' + p.id)); if (x > 0 && x !== 1) w[p.id] = x; }); if (Object.keys(w).length) o.w = w; }
        ui.lastPaid = o.paidBy; ui.lastDay = day; setUI(); backend.upsert('items', o);
      }
    }].filter(Boolean)
  });
}
function evReport() {
  const c = evCompute(), P = S();
  return `*${P.title}*${P.start && P.end ? ' (' + dm(P.start) + ' al ' + dm(P.end) + ')' : ''}\nTotal gastado: ${fmt(c.total)} · ${store.people.length} personas\n\n*Quién le paga a quién*\n` + (c.transfers.length ? c.transfers.map(t => `• ${pName(t.from)} → ${pName(t.to)}: ${fmt(t.amt)}`).join('\n') : '• Todo saldado 🎉') +
    `\n\n*Por persona*\n` + store.people.map(p => `• ${p.name}: puso ${fmt(c.paid[p.id])}, consumió ${fmt(c.owed[p.id])} → ${c.bal[p.id] >= 0 ? 'recibe ' : 'debe '}${fmt(Math.abs(c.bal[p.id]))}`).join('\n') +
    (store.pays.length ? `\n\n*Pagos ya hechos ✅*\n` + store.pays.filter(y => y.kind === 'transfer').map(y => `• ${pName(y.from)} → ${pName(y.to)}: ${fmt(y.amt)}${y.date ? ' (' + dm(y.date) + ')' : ''}`).join('\n') : '');
}
function vSaldos() {
  if (!store.people.length || !store.items.length) return empty('⚖️', 'Todavía no hay saldos', 'Cargá personas y gastos y acá aparece quién le paga a quién.');
  const c = evCompute(), days = S().days || [], pays = store.pays.filter(y => y.kind === 'transfer');
  return `<div class="card hero"><div class="ch"><div class="mut">Total gastado</div>${waBtn}</div><div class="big">${fmt(c.total)}</div><div class="mut">${store.items.length} gastos · ${store.people.length} personas</div></div>
  ${c.unassigned ? `<div class="note">Hay ${fmt(c.unassigned)} en gastos que nadie consumió. Revisá los días o los consumidores.</div>` : ''}
  <div class="card"><h2>Quién le paga a quién</h2>${c.transfers.map(t => `<div class="pay"><span><b>${esc(pName(t.from))}</b> → <b>${esc(pName(t.to))}</b><br><b class="big">${fmt(t.amt)}</b></span><button class="btn sm" data-act="settle" data-from="${t.from}" data-to="${t.to}" data-amt="${Math.round(t.amt)}">Marcar pagado</button></div>`).join('') || '<div class="mut">Todo saldado 🎉</div>'}</div>
  ${pays.length ? `<div class="card"><h2>Pagos hechos</h2>${pays.map(y => li('pay-view', y.id, '✅', esc(pName(y.from)) + ' → ' + esc(pName(y.to)) + (y.fid ? ' 📎' : ''), esc((y.date ? dm(y.date) : '') + (y.note ? ' · ' + y.note : '')), fmt(num(y.amt)))).join('')}</div>` : ''}
  <div class="card"><h2>Por persona</h2>${store.people.map(p => `<button class="li" data-act="pe-det" data-id="${p.id}"><span class="lt"><b>${esc(p.name)}</b><small>puso ${fmt(c.paid[p.id])} · consumió ${fmt(c.owed[p.id])}</small></span><span class="lr ${c.bal[p.id] >= 0 ? 'ok' : 'bad'}">${c.bal[p.id] >= 0 ? 'recibe ' : 'debe '}${fmt(Math.abs(c.bal[p.id]))}</span></button>`).join('')}</div>
  <div class="card"><h2>Gasto por día</h2>${[['Todos los días', c.byDay.all], ...days.map((d, i) => [d, c.byDay[i]])].filter(x => x[1]).map(x => `<div class="row2"><span>${esc(x[0])}</span><b>${fmt(x[1])}</b></div>`).join('')}</div>`;
}
function settleModal(from, to, amt) {
  openModal({
    title: 'Marcar pago', body: `<p><b>${esc(pName(from))}</b> le paga a <b>${esc(pName(to))}</b></p>` + fld('Monto pagado', numInp('amt', amt)) + fld('Fecha', `<input type="date" name="date" value="${todayStr()}">`) + fileFld('file', '') + fld('Nota (opcional)', inp('note', '', 'placeholder="Ej: transferencia Mercado Pago"')),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: async el => { const a = num(gv(el, 'amt')); if (!a) { toast('Poné un monto'); return false; } const fid = await saveFile(el, 'file', ''); backend.upsert('pays', { id: uid(), kind: 'transfer', from, to, amt: a, date: gv(el, 'date'), note: gv(el, 'note').trim(), fid }); } }]
  });
}
function payView(id) {
  const y = store.pays.find(x => x.id === id); if (!y) return;
  openModal({
    title: 'Pago', body: `<p><b>${esc(pName(y.from))}</b> → <b>${esc(pName(y.to))}</b></p><div class="big">${fmt(num(y.amt))}</div><p class="mut">${esc(dm(y.date))}${y.note ? ' · ' + esc(y.note) : ''}</p>` + (y.fid ? `<button class="btn" data-view="${esc(y.fid)}">Ver comprobante</button>` : '<p class="mut">Sin comprobante.</p>'),
    actions: [{ label: 'Borrar pago', cls: 'danger', fn: () => askDel('este pago', () => { if (y.fid) backend.delFile(y.fid); backend.remove('pays', y.id); }) }, { label: 'Cerrar', cls: 'sec', fn: () => { } }]
  });
}
function personDetail(id) {
  const c = evCompute();
  openModal({ title: esc(pName(id)), body: `<p>Consumió <b>${fmt(c.owed[id])}</b> · puso <b>${fmt(c.paid[id])}</b></p>${(c.detail[id] || []).map(d => kv(esc(d.it.desc) + ' <small class="mut">' + (dayOf(d.it) === 'all' ? 'Todos' : esc(dayName(dayOf(d.it)))) + '</small>', fmt(d.sh))).join('') || '<div class="mut">Nada.</div>'}`, actions: [{ label: 'Cerrar', fn: () => { } }] });
}

/* ---------- presupuestos, metas, deudas, exportar, actividad ---------- */
function budgetsModal() {
  const B = S().catBudgets || {}, cats = [...new Set([...(S().categories || []), ...Object.keys(B)])];
  openModal({
    title: 'Presupuesto por categoría', body: `<p class="mut">Tope mensual por categoría. Vacío = sin tope. Te aviso en Inicio al llegar al 80%.</p>` + cats.map((k, i) => fld(esc(k), numInp('b' + i, B[k] || '', '0'))).join('') + fld('Otra categoría', `<div class="two">${inp('nk', '', 'placeholder="Nombre"')}${numInp('nv', '', 'Tope')}</div>`),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const o = {}; cats.forEach((k, i) => { const v = num(gv(el, 'b' + i)); if (v > 0) o[k] = v; }); const nk = gv(el, 'nk').trim(), nv = num(gv(el, 'nv')); if (nk && nv > 0) o[nk] = nv; S().catBudgets = o; backend.saveSettings(); render(); } }]
  });
}
const CURS = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$' };
const gCur = g => g.cur || 'ARS', gRate = g => gCur(g) === 'ARS' ? 1 : (num(g.rate) || (gCur(g) === 'USD' ? (rateOf(fxT()) || 0) : 0));
const gFmt = (v, g) => gCur(g) === 'ARS' ? fmt(v) : `${CURS[gCur(g)] || gCur(g)} ${Math.round(v).toLocaleString('es-AR')}`;
function savCap() { const cur = curMonth(), xs = []; for (let k = 1; k <= 3; k++) { const m = addM(cur, -k), c = compute(m); if (sumP(c.tot) > 0) xs.push(sumP(c.left)); } return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null; }
function goalPlan(g) {
  const left = Math.max(0, (g.target || 0) - (g.saved || 0)); if (!left || !g.due) return '';
  const mo = Math.max(1, mdiff(curMonth(), g.due)), per = left / mo, c = compute(curMonth()), tt = sumP(c.tot), fs = Object.fromEntries(PIDS().map(i => [i, tt > 0 ? c.tot[i] / tt : 1 / PIDS().length])), r = gRate(g);
  let t = `${gFmt(per, g)} por mes hasta ${esc(monthLabel(g.due))} (${mo} ${mo === 1 ? 'mes' : 'meses'}, faltan ${gFmt(left, g)})<br>${PIDS().map(i => personName(i) + ' ' + gFmt(per * fs[i], g) + ' (' + pc(fs[i]) + ')').join(' · ')} · proporcional a lo que cobra cada uno`;
  const cap = savCap(); if (cap != null && r) { const need = per * r; t += need <= cap ? `<br><b class="ok">Con lo que sobra en promedio (${fmt(cap)}) llegan.</b>` : `<br><b class="bad">Sobran ${fmt(Math.max(0, cap))} por mes en promedio: faltan ${fmt(need - Math.max(0, cap))} por mes de ahorro extra.</b>`; }
  return t;
}
function billsHTML() {
  const l = (store.pays || []).filter(p => p.kind === 'bill').sort((a, b) => a.due < b.due ? 1 : -1), td = todayStr();
  const lnk = b => /^https:\/\//.test(b.url || '') ? b.url : '';
  const row = b => `<div class="lw">${li('noop', b.id || '', b.svc === 'Camuzzi' ? '🔥' : '💡', esc(b.svc), `vence ${esc(dm(b.due))}${b.due >= td ? ' · pendiente' : ''}`, fmt(b.amt))}${b.due >= td && lnk(b) ? `<div class="billrow"><a href="${esc(lnk(b))}" target="_blank" rel="noopener">Pagar ahora</a></div>` : ''}</div>`;
  const nx = l.filter(b => b.due >= td).reverse(), old = l.filter(b => b.due < td);
  return (nx.length ? `<h3 class="sub">Por pagar</h3>${nx.map(row).join('')}` : '') + `<h3 class="sub">Historial</h3>${old.map(row).join('') || empty('🧾', 'Sin facturas todavía', 'Aparecen solas cuando llegan al mail.')}`;
}
const SVC_PROV = [['edes', '💡', 'EDES', 'NIS o código de pago', 'https://www.pagomiscuentas.com/', 'Luz', 'Es el número que identifica tu suministro de luz: el NIS (7 dígitos) o el código de pago electrónico (9 dígitos, junto a "Banelco / Red Link"). Para consultar en la web de EDES hace falta el de 9 dígitos. Está en la factura.', 'Ej. 123456789'], ['edenor', '💡', 'Edenor', 'N.º de cliente', 'https://www.edenor.com/', 'Luz', 'Lo encontrás arriba en la factura.', 'Ej. 1234567'], ['edesur', '💡', 'Edesur', 'N.º de cliente', 'https://www.edesur.com.ar/', 'Luz', 'Lo encontrás arriba en la factura.', 'Ej. 1234567'], ['edelap', '💡', 'Edelap', 'N.º de cliente', 'https://www.edelap.com.ar/', 'Luz', 'Lo encontrás arriba en la factura.', ''], ['epec', '💡', 'EPEC', 'N.º de cuenta', 'https://www.epec.com.ar/', 'Luz', 'Está en la factura.', ''], ['epe', '💡', 'EPE Santa Fe', 'N.º de cliente', 'https://www.epe.santafe.gov.ar/', 'Luz', 'Está en la factura.', ''], ['luz_otro', '💡', 'Otra luz / cooperativa', 'N.º de cliente o suministro', '', 'Luz', 'Está en la factura.', ''], ['absa', '💧', 'ABSA', 'Unidad de facturación (o N.º de cuenta)', 'https://www.oficinavirtual.aguasbonaerenses.com.ar/login', 'Agua', 'Es el número de Unidad de Facturación que figura en la factura.', ''], ['aysa', '💧', 'AySA', 'N.º de cuenta', 'https://www.aysa.com.ar/', 'Agua', 'Está en la factura.', ''], ['aguas_cba', '💧', 'Aguas Cordobesas', 'N.º de cuenta', 'https://www.aguascordobesas.com.ar/', 'Agua', 'Está en la factura.', ''], ['agua', '💧', 'Otra agua / cooperativa', 'N.º de cuenta', '', 'Agua', 'Está en la factura.', ''], ['camuzzi', '🔥', 'Camuzzi', 'N.º de cuenta (17 dígitos)', 'https://oficinavirtual.camuzzigas.com.ar/busqueda-suministro', 'Gas', 'Es el número de cuenta de tu suministro de gas: 17 dígitos, arriba a la izquierda de la factura. Podés escanearla y se completa solo.', 'Ej. 12345678901234567'], ['metrogas', '🔥', 'Metrogas', 'N.º de cliente', 'https://www.metrogas.com.ar/', 'Gas', 'Está en la factura.', ''], ['naturgy', '🔥', 'Naturgy', 'N.º de cliente', 'https://www.naturgy.com.ar/', 'Gas', 'Está en la factura.', ''], ['litoralgas', '🔥', 'Litoral Gas', 'N.º de cliente', 'https://www.litoralgas.com.ar/', 'Gas', 'Está en la factura.', ''], ['ecogas', '🔥', 'Ecogas', 'N.º de cliente', 'https://www.ecogas.com.ar/', 'Gas', 'Está en la factura.', ''], ['gas_otro', '🔥', 'Otro gas', 'N.º de cliente', '', 'Gas', 'Está en la factura.', ''], ['bvc', '📡', 'BVC / BVNet', 'N.º de cliente', 'https://www.pagomiscuentas.com/', 'Internet y TV', 'Está en la factura.', ''], ['flow', '📶', 'Personal Flow', 'N.º de cliente o línea', 'https://pagos.telecom.com.ar/', 'Internet y TV', 'Para pagar online te piden el DNI y los datos de la tarjeta.', ''], ['telecentro', '📺', 'Telecentro', 'N.º de cliente', 'https://www.telecentro.com.ar/', 'Internet y TV', 'Está en la factura.', ''], ['movistar_hogar', '📶', 'Movistar Hogar', 'N.º de cliente', 'https://www.movistar.com.ar/', 'Internet y TV', 'Está en la factura.', ''], ['claro_hogar', '📶', 'Claro Hogar', 'N.º de cliente', 'https://www.claro.com.ar/', 'Internet y TV', 'Está en la factura.', ''], ['directv', '📺', 'DirecTV', 'N.º de cliente', 'https://www.directv.com.ar/', 'Internet y TV', 'Está en la factura.', ''], ['iplan', '📶', 'IPLAN', 'N.º de cliente', 'https://www.iplan.com.ar/', 'Internet y TV', 'Está en la factura.', ''], ['internet_otro', '🌐', 'Otro internet o cable', 'N.º de cliente', 'https://www.pagomiscuentas.com/', 'Internet y TV', 'Está en la factura.', ''], ['movistar', '📱', 'Movistar', 'Número de línea', 'https://www.movistar.com.ar/', 'Telefonía', 'El número de celular o línea, con código de área.', 'Ej. 2911234567'], ['personal', '📱', 'Personal', 'Número de línea', 'https://pagos.telecom.com.ar/', 'Telefonía', 'El número de celular o línea, con código de área. Para pagar online te piden el DNI.', 'Ej. 2911234567'], ['claro', '📱', 'Claro', 'Número de línea', 'https://www.claro.com.ar/', 'Telefonía', 'El número de celular o línea, con código de área.', 'Ej. 2911234567'], ['tuenti', '📱', 'Tuenti', 'Número de línea', 'https://www.tuenti.com.ar/', 'Telefonía', 'El número de celular o línea, con código de área.', 'Ej. 2911234567'], ['tel_otro', '📱', 'Otra telefonía', 'Número de línea o DNI', '', 'Telefonía', 'El número de línea o el DNI del titular.', ''], ['netflix', '🎬', 'Netflix', 'Mail de la cuenta', 'https://www.netflix.com/youraccount', 'Streaming', 'El mail con el que entrás.', ''], ['disney', '🎬', 'Disney+', 'Mail de la cuenta', 'https://www.disneyplus.com/', 'Streaming', 'El mail con el que entrás.', ''], ['max', '🎬', 'Max', 'Mail de la cuenta', 'https://www.max.com/', 'Streaming', 'El mail con el que entrás.', ''], ['prime', '🎬', 'Prime Video', 'Mail de la cuenta', 'https://www.primevideo.com/', 'Streaming', 'El mail con el que entrás.', ''], ['paramount', '🎬', 'Paramount+', 'Mail de la cuenta', 'https://www.paramountplus.com/', 'Streaming', 'El mail con el que entrás.', ''], ['youtube', '▶️', 'YouTube Premium', 'Mail de la cuenta', 'https://www.youtube.com/paid_memberships', 'Streaming', 'La cuenta de Google con la que pagás.', ''], ['spotify', '🎵', 'Spotify', 'Mail de la cuenta', 'https://www.spotify.com/account/', 'Streaming', 'El mail con el que entrás.', ''], ['claude', '✨', 'Claude', 'Mail de la cuenta', 'https://claude.ai/settings/billing', 'Apps y suscripciones', 'El mail con el que entrás.', ''], ['chatgpt', '🤖', 'ChatGPT', 'Mail de la cuenta', 'https://chatgpt.com/', 'Apps y suscripciones', 'El mail con el que entrás.', ''], ['googleone', '☁️', 'Google One', 'Cuenta de Google', 'https://one.google.com/', 'Apps y suscripciones', 'La cuenta de Google que paga.', ''], ['icloud', '☁️', 'iCloud', 'Apple ID', 'https://www.icloud.com/', 'Apps y suscripciones', 'Tu Apple ID.', ''], ['microsoft', '🧩', 'Microsoft 365', 'Mail de la cuenta', 'https://account.microsoft.com/services', 'Apps y suscripciones', 'La cuenta de Microsoft.', ''], ['app_otro', '📲', 'Otra suscripción', 'Mail o usuario', '', 'Apps y suscripciones', 'Cuenta con la que la pagás.', ''], ['seguro_auto', '🚗', 'Seguro del auto', 'N.º de póliza', '', 'Seguros y salud', 'Está en la póliza.', ''], ['seguro_hogar', '🏠', 'Seguro del hogar', 'N.º de póliza', '', 'Seguros y salud', 'Está en la póliza.', ''], ['prepaga', '🩺', 'Prepaga / obra social', 'N.º de afiliado', '', 'Seguros y salud', 'Está en tu credencial.', ''], ['arba', '🏛️', 'ARBA (patente / inmobiliario)', 'N.º de partida o dominio', 'https://www.arba.gov.ar/', 'Impuestos y tasas', 'La partida inmobiliaria o la patente del vehículo.', ''], ['arca', '🏛️', 'ARCA (monotributo)', 'CUIT', 'https://www.arca.gob.ar/', 'Impuestos y tasas', 'Tu CUIT.', ''], ['muni', '🏛️', 'Tasa municipal', 'N.º de partida', '', 'Impuestos y tasas', 'Figura en la boleta de la tasa.', ''], ['gimnasio', '🏋️', 'Gimnasio / club', 'Socio o DNI', '', 'Otros', 'Tu número de socio.', ''], ['alquiler', '🏠', 'Alquiler / expensas', '', '', 'Otros', '', ''], ['internet', '🌐', 'Internet', 'N.º de cliente', 'https://www.pagomiscuentas.com/', 'Internet y TV', 'Está en la factura.', ''], ['otro', '✨', 'Otro', 'N.º de cliente o cuenta', '', 'Otros', 'Está en tu factura.', '']];
const SVC_OTRO = SVC_PROV.find(p => p[0] === 'otro'), SVC_CATS = ['Luz', 'Agua', 'Gas', 'Internet y TV', 'Telefonía', 'Streaming', 'Apps y suscripciones', 'Seguros y salud', 'Impuestos y tasas', 'Otros'];
/* Estado de cada servicio: lo real sale de la fuente oficial (Camuzzi, vía el puente) o del mail de la factura. Sin datos = gris, nunca se inventa */
const SV_LIVE = lsGet('cuentas-svclive', {}); let svBusy = {};
/* BVC: un lector en el mail de trabajo (Apps Script) devuelve los PDF de las últimas facturas; acá se leen y se sacan número, vencimientos e importes. Los PDF no se guardan */
const SV_BVC = lsGet('cuentas-svbvc', {});
function parseBvc(t) {
  const s = String(t || '').replace(/\s+/g, ' '), out = { n: '', v: [] }, iso = d => { const m = d.match(/(\d{2})\/(\d{2})\/(\d{2,4})/); if (!m) return ''; let y = +m[3]; if (y < 100) y += 2000; return y + '-' + m[2] + '-' + m[1]; }, am = a => { let t = String(a).replace(/[^\d.,]/g, ''); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, ''); return parseFloat(t) || 0; };
  let m = s.match(/FACTURA N[º°o]?\s*:?\s*FB\s*(\d{6,8})/i); if (m) out.n = 'FB-' + m[1];
  const re = /VTO\.?\s*al\s*(\d{2}\/\d{2}\/\d{2,4})\s*IMPORTE\s*\$?\s*([\d.,]+)/gi, seen = {};
  while ((m = re.exec(s))) { const d = iso(m[1]); if (!seen[d]) { seen[d] = 1; out.v.push({ due: d, amt: am(m[2]) }); } }
  const f = s.match(/VTO\.? ?FACTURA\s*:?\s*(\d{2}\/\d{2}\/\d{2,4})/i); if (f && !seen[iso(f[1])] && out.v.length) out.v.push({ due: iso(f[1]), amt: out.v[out.v.length - 1].amt });
  return out;
}
/* El PDF de BVC trae el texto desordenado: se ordena por posición (fila de arriba abajo, de izquierda a derecha) */
async function pdfItems(bytes) {
  const P = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'); P.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const d = await P.getDocument({ data: bytes }).promise; return pageItems(P, await d.getPage(1));
}
/* textos con su posición tal como se ve la hoja (respeta si está girada) */
async function pageItems(P, pg) { const vp = pg.getViewport({ scale: 1 }), c = await pg.getTextContent(); return c.items.filter(i => i.str.trim()).map(i => { const t = P.Util.transform(vp.transform, i.transform); return { s: i.str.trim(), x: t[4], y: -t[5] }; }); }
const rowsOf = items => { const it = [...items].sort((a, b) => b.y - a.y), rows = []; it.forEach(i => { const r = rows.find(r => Math.abs(r.y - i.y) <= 3); if (r) r.c.push(i); else rows.push({ y: i.y, c: [i] }); }); return rows.map(r => r.c.sort((a, b) => a.x - b.x).map(i => i.s).join(' ')).join('\n'); };
const pdfRows = async bytes => rowsOf(await pdfItems(bytes));
/* valor que está justo arriba de una etiqueta (facturas con el dato impreso encima de su rótulo) */
const aboveOf = (items, re) => { const L = items.find(i => re.test(i.s)); if (!L) return ''; const c = items.filter(i => i.y > L.y + 2 && i.y < L.y + 26 && i.x >= L.x - 3); if (!c.length) return ''; const y0 = Math.min(...c.map(i => i.y)); return c.filter(i => Math.abs(i.y - y0) <= 3).sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim(); };
const nameOk = v => /^[A-Za-zÁÉÍÓÚÑáéíóúñ.' ]{5,50}$/.test(v) && /\s/.test(v), addrOk = v => v.length >= 6 && v.length <= 90 && /\d/.test(v) && /[a-zA-Z]{3}/.test(v), titleC = v => v.toLowerCase().replace(/(^|[\s.'])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase());
async function bvcRefresh(x, force) {
  const c = SV_BVC[x.id]; if (svBusy[x.id] || (!force && c && Date.now() - c.t < 30 * 60000 && c.feed === x.feed)) return; svBusy[x.id] = 1;
  try {
    const r = await (await fetch(x.feed)).json(); if (!r || !r.ok) throw new Error((r && r.error) || 'sin respuesta');
    const done = (c && c.feed === x.feed && c.done) || {}, bills = []; let bad = 0;
    for (const f of r.files || []) {
      let p = done[f.id]; if (!p) { try { const b = Uint8Array.from(atob(f.pdf), ch => ch.charCodeAt(0)); p = parseBvc(await pdfRows(b)); } catch (e) { p = { n: '', v: [] }; } if (p.v.length) done[f.id] = p; else bad++; }
      (p.v || []).forEach(v => bills.push({ id: 'bvc-' + (p.n || f.id) + '-' + v.due, kind: 'bill', svc: 'BVC', due: v.due, amt: v.amt, n: p.n }));
    }
    SV_BVC[x.id] = { t: Date.now(), feed: x.feed, done, bills, bad };
  } catch (e) { SV_BVC[x.id] = { t: Date.now(), feed: x.feed, done: (c && c.done) || {}, bills: (c && c.bills) || [], err: String(e.message || e).slice(0, 80) }; }
  delete svBusy[x.id]; lsSet('cuentas-svbvc', SV_BVC); if (ui.tab === 'servicios' || modalEl) render();
}
/* Carga en Gastos las facturas que se van marcando pagas (una sola vez cada una, desde que se activó) */
let svSyncB = false;
async function svcSync() {
  if (backend && !backend.demo && store.mine) { const mv = store.mine.filter(x => x.k === 'svcs' && x.own === myMail() && svcMe(x)); for (const x of mv) for (const b of (store.pays || []).filter(p => p.kind === 'bill' && p.sid === x.id)) { try { await backend.mineSet({ ...b, k: 'bill', own: myMail(), pv: true }); backend.remove('pays', b.id); } catch (e) { console.error(e); } } }
  if (svSyncB || !backend || !store.mine) return; const me = myMail(), L = store.mine.filter(x => x.k === 'svcs' && x.own === me && x.gk && !x.pz); if (!L.length) return; svSyncB = true;
  try {
    const mp = (backend.demo ? 'A' : PIDS().find(i => emailOf(i) && String(emailOf(i)).toLowerCase() === session.email)) || 'A';
    for (const x of L) {
      const gs = x.gs || [], nw = [], pr = SVC_PROV.find(p => p[0] === x.prov) || SVC_OTRO;
      for (const g of svcGroups(x)) { if (gs.includes(g.key) || g.key < (x.gfrom || '9')) continue; const e = svcPaidEv(x, g.key, g.ids); if (e && e.w !== 'upto' && g.amt > 0) nw.push([g, e]); }
      if (!nw.length) continue;
      for (const [g, e] of nw) {
        const com = x.gk === 'C', it = { id: 'sv-' + String(x.id).slice(0, 10) + '-' + g.key, desc: x.label && x.prov !== 'otro' ? pr[2] + ' · ' + x.label : (x.label || pr[2]), cat: 'Servicios', amt: g.amt, date: /^\d{4}-\d\d-\d\d$/.test(e.d || '') ? e.d : g.key, kind: com ? 'comun' : 'personal', pd: true, paidBy: com ? mp : 'A', p: com ? 'A' : (PIDS().includes(x.gk) ? x.gk : 'A') };
        if (x.pv === false) await backend.upsert('vars', it); else await backend.mineSet({ ...it, k: 'vars', own: me, pv: true });
      }
      await backend.mineSet({ ...x, gs: [...gs, ...nw.map(n => n[0].key)] });
    }
  } catch (e) { console.error(e); } finally { svSyncB = false; }
}
async function svcRefresh(force) {
  setTimeout(svcSync, 1200);
  for (const x of store.mine.filter(v => v.k === 'svcs' && (v.prov === 'bvc' || v.prov === 'internet') && /^https:\/\//.test(v.feed || ''))) bvcRefresh(x, force);
  const u = (S() || {}).live; if (!u || !/^https:\/\//.test(u)) return;
  for (const x of store.mine.filter(v => v.k === 'svcs' && v.prov === 'camuzzi' && /^\d{17}$/.test(v.ref || ''))) {
    const c = SV_LIVE[x.id]; if (svBusy[x.id] || (!force && c && Date.now() - c.t < 30 * 60000 && c.ref === x.ref)) continue; svBusy[x.id] = 1;
    try { const r = await (await fetch(u + '&s=camuzzi&cta=' + x.ref)).json(); SV_LIVE[x.id] = r && r.ok && r.camuzzi ? { t: Date.now(), ref: x.ref, ...r.camuzzi } : { t: Date.now(), ref: x.ref, err: (r && r.error) || 'sin respuesta' }; } catch (e) { SV_LIVE[x.id] = { t: Date.now(), ref: x.ref, err: 'sin conexión' }; }
    delete svBusy[x.id]; lsSet('cuentas-svclive', SV_LIVE); if (ui.tab === 'servicios' || modalEl) render();
  }
}
const svcLegacy = x => isOwner() && !(backend && backend.demo) && store.mine.filter(m => m.k === 'svcs' && m.prov === x.prov).length === 1 ? new RegExp(x.prov === 'camuzzi' ? 'camuzzi' : x.prov === 'edes' ? 'edes' : x.prov === 'bvc' ? 'bvc|bvnet|bahia ?vision' : '^$', 'i') : null;
/* Una factura es de un servicio solo si lo dice su sid (o viene del lector propio de ese servicio). Las viejas sin sid solo las ve el dueño y solo si tiene un único servicio de ese tipo: nunca se mezclan facturas de otra persona */
const svcMe = x => x.pv !== false;   // servicio privado: sus facturas y comprobantes también
const svcPutBill = (x, b) => svcMe(x) ? backend.mineSet({ ...b, k: 'bill', own: myMail(), pv: true }) : backend.upsert('pays', b);
const svcRmBill = id => store.mine.some(m => m.k === 'bill' && m.id === id) ? backend.mineDel(id) : backend.remove('pays', id);
const svcHasBill = (id, sid) => [...(store.pays || []), ...store.mine.filter(m => m.k === 'bill')].some(p => p.id === id && p.sid === sid);
const svcBills = x => { const lg = svcLegacy(x), fd = x.feed && SV_BVC[x.id] && SV_BVC[x.id].feed === x.feed ? SV_BVC[x.id].bills : []; return [...(store.pays || []).filter(p => p.sid === x.id || (!p.sid && lg && lg.test(p.svc || ''))), ...store.mine.filter(m => m.k === 'bill' && m.sid === x.id), ...fd].filter(p => p.kind === 'bill').sort((a, b) => a.due < b.due ? 1 : -1); };
/* Una factura suele llegar con dos vencimientos (1.º y 2.º): se agrupan en una sola */
function svcGroups(x) { const G = []; for (const b of svcBills(x).slice().reverse()) { const g = G[G.length - 1]; if (g && (new Date(b.due) - new Date(g.due)) <= 12 * 864e5) { g.due2 = b.due; g.amt2 = b.amt; g.ids.push(b.id); } else G.push({ key: b.due, due: b.due, amt: b.amt, due2: '', amt2: 0, ids: [b.id] }); } return G.reverse(); }
const evOf = (x, k) => (x.paid || []).find(e => typeof e === 'string' ? e === k : e.k === k);
const svcPaidEv = (x, key, ids = []) => { const e = evOf(x, key) || ids.map(i => evOf(x, i)).find(Boolean); if (e) return typeof e === 'string' ? { w: 'mano' } : e; if (/^\d{4}-\d\d/.test(key) && (x.pm || []).includes(key.slice(0, 7))) return { w: 'mes' }; return x.upto && key <= x.upto ? { w: 'upto' } : null; };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], mLab = k => MESES[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4), mShort = k => MESES[+k.slice(5, 7) - 1];
const ymAdd = (k, n) => { let y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); };
/* Meses que cuenta la lista de facturas pagas: desde el primero que anotó hasta el de la factura actual */
function svcMonths(x) {
  const G = svcGroups(x), now = todayStr().slice(0, 7), cur = G[0] ? G[0].due.slice(0, 7) : now, end = cur > now ? cur : now, pm = x.pm || [];
  const st = [x.pf, pm.slice().sort()[0], G.length ? G[G.length - 1].due.slice(0, 7) : ''].filter(Boolean).sort()[0] || ymAdd(end, -5), L = [];
  for (let k = st; k <= end; k = ymAdd(k, 1)) L.push(k); return { L, cur, end, pm };
}
const SV_SRC = { comprobante: 'Comprobante cargado', mano: 'Marcada a mano', upto: 'Marcada como pagada' };
/* Cada estado dice de dónde sale. Rojo solo con deuda confirmada por la empresa; sin evidencia nunca se afirma que está vencida */
function svcState(x) {
  const st = svcState0(x), M = svcMonths(x), pm = M.pm;
  if (!pm.length) return st;
  const miss = M.L.filter(k => k < M.cur && !pm.includes(k));
  if (miss.length) return { ...st, k: 'debt', t: 'En deuda', s: `Falta pagar ${miss.map(mShort).join(', ')}` + (st.k === 'ok' ? '' : ' y la actual'), src: 'Según tu lista de facturas pagas' };
  return st;
}
let svSel = null, svTE = false; const svOpen = new Set();   // svSel: servicios elegidos (null = no se está eligiendo); svTE: editando los cuadros de estado
function svcState0(x) {
  if (x.pz) return { k: 'pz', t: 'En pausa', s: 'Pausado: no cuenta como deuda ni aviso', src: 'Lo pausaste vos', key: '', want: [] };
  const td = todayStr(), L = SV_LIVE[x.id], G = svcGroups(x), g = G[0], hh = t => { const d = new Date(t); return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); };
  if (L && !L.err && L.ref === x.ref) {
    const src = 'Consulta oficial de Camuzzi · ' + hh(L.t), f = (L.facs || []).slice().sort((a, b) => a.vto < b.vto ? -1 : 1);
    const open = f.filter(y => !svcPaidEv(x, y.n) && !svcPaidEv(x, y.vto)); if (!open.length) return { k: 'ok', t: 'Al día', s: 'Sin deuda', src };
    const v = open.filter(y => y.vencida || y.vto < td), n = v[0] || open[0], want = open.map(y => y.imp);
    return v.length ? { k: 'debt', t: 'En deuda', s: `Venció el ${dm(n.vto)} · ${fmt(n.imp)}`, src, key: n.n, want } : { k: 'due', t: 'Por pagar', s: `Pagá hasta el ${dm(n.vto)} · ${fmt(n.imp)}`, src, key: n.n, want };
  }
  if (g) {
    const e = svcPaidEv(x, g.key, g.ids), want = [g.amt, g.amt2].filter(Boolean), src = 'Mail de la factura del ' + dm(g.due);
    if (e) return { k: 'ok', t: 'Pagada', s: `Factura del ${dm(g.due)} · ${fmt(g.amt)}`, src: e.w === 'upto' ? SV_SRC.upto + ' hasta la del ' + dm(x.upto) : e.w === 'mes' ? 'Según tu lista de facturas pagas' : SV_SRC[e.w] || SV_SRC.mano, key: g.key, want };
    if (g.due >= td) return { k: 'due', t: 'Por pagar', s: `Pagá hasta el ${dm(g.due)} · ${fmt(g.amt)}`, src, key: g.key, want };
    if (g.due2 && g.due2 >= td) return { k: 'due', t: 'Por pagar', s: `Pagá hasta el ${dm(g.due2)} · ${fmt(g.amt2)} con recargo`, src, key: g.key, want };
    return { k: 'debt', t: 'Vencida', q: 1, s: `Venció el ${dm(g.due2 || g.due)} · ${fmt(g.due2 ? g.amt2 : g.amt)}`, src: src + ' · sin comprobante', key: g.key, want };
  }
  if ((x.pm || []).length) { const last = x.pm.slice().sort().pop(), now = td.slice(0, 7); return last >= now ? { k: 'ok', t: 'Al día', s: `Pagada hasta ${mLab(last)}`, src: 'Según tu lista de facturas pagas' } : { k: 'chk', t: 'Revisar', s: `Última paga: ${mLab(last)}`, src: 'Según tu lista de facturas pagas · falta marcar ' + mShort(now) }; }
  if (x.upto) return { k: 'ok', t: 'Al día', s: `Pagada hasta la factura del ${dm(x.upto)}`, src: SV_SRC.upto };
  return { k: 'none', t: 'Sin datos', s: L && L.err ? 'No pude consultar a la empresa' : x.prov === 'camuzzi' || x.feed ? 'Sin facturas todavía' : 'Sin factura cargada', src: x.prov === 'camuzzi' || x.feed ? 'Tocá “＋ Cargar factura” y poné el importe y el vencimiento, o marcá hasta qué factura pagaste' : (x.prov === 'edes' ? 'EDES pide una verificación anti-robot para consultar, así que la app no puede traer la deuda ni los pagos. Tocá 🔎 Consultar para verla en su web, o cargá la factura (foto o PDF) y marcá cuando la pagues' : 'La app no puede consultar la deuda, el historial ni los pagos de esta empresa: solo muestra lo que cargás de tus facturas (foto o PDF). Cargá la última y marcá cuando la pagues'), key: '', want: [] };
}
let svFilter = '';
function svcsHTML(nof) {
  const L = store.mine.filter(x => x.k === 'svcs'), P = id => SVC_PROV.find(p => p[0] === id) || SVC_OTRO, td = todayStr();
  const ST = L.map(x => [x, svcState(x)]), n = k => k === 'all' ? ST.length : ST.filter(y => y[1].k === k).length;
  const rank = { debt: 0, due: 1, chk: 2, none: 3, ok: 4, pz: 5 }; ST.sort((a, b) => rank[a[1].k] - rank[b[1].k]);
  const card = ([x, st]) => { const p = P(x.prov), G = svcGroups(x), mine = x.own === myMail(), url = p[4] || (/^https:\/\//.test(x.url || '') ? x.url : '');
    const sub = [p[5], x.label ? '' : '', x.addr].filter(Boolean).join(' · ');
    return `<details class="sv2 sv-${st.k}${svSel && svSel.has(x.id) ? ' picked' : ''}" data-svcard="${esc(x.id)}"${svOpen.has(x.id) ? ' open' : ''}><summary class="sv2h" data-svid="${esc(x.id)}">${svSel ? `<i class="svck${svSel.has(x.id) ? ' on' : ''}">${svSel.has(x.id) ? '✓' : ''}</i>` : ''}<span class="svi">${p[1]}</span><span class="svt"><b>${esc(x.label && x.prov !== 'otro' ? p[2] + ' · ' + x.label : (x.label || p[2]))}${x.pv === false ? '' : ' <i>🔒</i>'}</b><small>${esc(st.s)}</small>${x.addr ? `<small class="svad">📍 ${esc(x.addr)}</small>` : ''}</span><span class="svp">${st.t}</span></summary>
<div class="sv2b"><div class="sv2m">${esc(st.src || '')}</div>${st.k === 'chk' ? '<div class="sv2m">Revisar: la factura ya venció y no tengo ningún comprobante ni marca de pago. Si la pagaste, tocá “Pagué” o subí el comprobante.</div>' : st.q ? '<div class="sv2m">¿Ya la pagaste? No tengo comprobante ni marca de pago. Tocá “Pagué”, subí el comprobante o marcala abajo, en la factura.</div>' : ''}
<div class="sv2a">${url ? `<a class="sbtn pri" href="${esc(url)}" target="_blank" rel="noopener" data-w="${esc(p[2])}"${x.ref ? ` data-cpa="${esc(x.ref)}"` : ''}>Pagar</a>` : ''}${x.prov === 'edes' ? `<a class="sbtn" href="https://oficinavirtual.infoedes.com/pagar-servicios" target="_blank" rel="noopener"${(x.cpe || x.ref) ? ` data-cpa="${esc(x.cpe || x.ref)}"` : ''}>🔎 Consultar</a>` : ''}<button class="sbtn" data-svbill="${esc(x.id)}">＋ Cargar factura</button><button class="sbtn" data-svproof="${esc(x.id)}" aria-label="Comprobante" title="Comprobante">📎</button>${mine ? `<button class="sbtn" data-svpaid="${esc(x.id)}">✓ Pagué</button>` : ''}${x.prov === 'camuzzi' ? `<button class="sbtn" data-svr="1" aria-label="Actualizar">↻</button>` : ''}${mine ? `<button class="sbtn" data-svpz="${esc(x.id)}">${x.pz ? '▶ Reanudar' : '⏸ Pausar'}</button><button class="sbtn dng" data-svdel="${esc(x.id)}" aria-label="Eliminar servicio">🗑️</button>` : ''}</div>
<div class="svd"><small class="mut">Datos e historial</small>${legCp(p[3], x.ref)}${x.tit ? `<small class="mut">👤 ${esc(x.tit)}</small>` : ''}${x.addr ? `<small class="mut">📍 ${esc(x.addr)}</small>` : ''}${x.mail ? `<small class="mut">✉️ ${esc(x.mail)}</small>` : ''}${G.length ? G.map(g => { const e = svcPaidEv(x, g.key, g.ids); return `<div class="lw">${li('noop', g.key, '🧾', dm(g.due) + (g.due2 ? ' · 2.º ' + dm(g.due2) : ''), e ? 'pagada' : g.due >= td ? 'por pagar' : 'vencida · sin comprobante', fmt(g.amt))}${mine && (!e || e.w === 'mano') ? `<button class="lnk" data-svig="${esc(x.id)}" data-k="${esc(g.key)}">${e ? '↩ Marcar no pagada' : '✓ Marcar pagada'}</button>` : ''}${e && e.f ? `<button class="lnk" data-view="${esc(e.f)}">Ver comprobante</button>` : ''}${mine && g.ids.some(i => svcHasBill(i, x.id)) ? `<button class="lnk" data-svbill="${esc(x.id)}" data-k="${esc(g.key)}">✏️ Corregir</button>` : ''}</div>`; }).join('') : `<p class="mut sm">Sin facturas guardadas todavía.</p>`}${mine ? `<button class="sbtn" data-sv="${esc(x.id)}">✏️ Editar servicio</button>` : ''}</div></div></details>`; };
  const TL = [['all', 'Todos'], ['debt', 'En deuda'], ['due', 'Por pagar'], ['chk', 'Revisar'], ['none', 'Sin datos'], ['ok', 'Al día'], ['pz', 'En pausa']], T = ui.svT || {}, hid = T.h || [], ord = T.o || [], te = svTE && !nof;
  const tiles = TL.slice().sort((a, b) => { const i = ord.indexOf(a[0]), j = ord.indexOf(b[0]); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || TL.indexOf(a) - TL.indexOf(b); }).filter(([k]) => te || (k === 'all' || !hid.includes(k)) && (k !== 'pz' || n('pz') > 0 || ST.some(y => y[1].k === 'pz')));
  const tile = (k, t) => te ? `<span data-svt="${k}" class="sv-${k} svte${hid.includes(k) ? ' off' : ''}">${n(k)}<small>${t}</small>${k === 'all' ? '' : `<i data-svx="${k}">${hid.includes(k) ? '＋' : '✕'}</i>`}</span>` : `<${nof ? 'span' : 'button type="button" data-svf="' + k + '"'} class="sv-${k}${(svFilter === k || (k === 'all' && !svFilter)) && !nof ? ' on' : ''}">${n(k)}<small>${t}</small></${nof ? 'span' : 'button'}>`;
  return (L.length ? `<div class="svsum${te ? ' svedit' : ''}">${tiles.map(([k, t]) => tile(k, t)).join('')}</div>${te ? '<div class="svhint">Tocá ✕ para sacar un cuadro y ＋ para volver a ponerlo. Arrastralos para moverlos. <button type="button" class="sbtn" data-svte="0">Listo</button></div>' : ''}` : '') + (() => { const SL = svFilter && !nof ? ST.filter(y => y[1].k === svFilter) : ST, h = SL.map(card).join(''); if (!h) return svFilter && !nof ? '<p class="mut sm">No hay servicios en este estado.</p>' : '<p class="mut sm">Sumá tu luz, gas, internet o lo que pagues: elegís, ponés el número y listo.</p>'; return nof ? h : VB(SL.length, 'servicio', ['servicio', 'servicios']) + `<div class="${VC('servicio')}" ${VA('servicio')}>` + h + '</div>'; })() + (svSel && !nof ? `<div class="svbar"><b>${svSel.size} ${svSel.size === 1 ? 'elegido' : 'elegidos'}</b><button type="button" data-svb="paid">✓ Pagué</button><button type="button" data-svb="pause">⏸ Pausar</button><button type="button" data-svb="resume">▶</button><button type="button" data-svb="del">🗑️</button><button type="button" data-svb="off" aria-label="Cancelar">✕</button></div>` : '');
}
const svcBack = () => { if (ui.tab === 'servicios') { render(); svcRefresh(true); } else setTimeout(billsModal, 80); };
const moneyOf = t => ((t || '').match(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}/g) || []).map(m => parseFloat(m.replace(/\./g, '').replace(',', '.')));
/* Foto de la factura: lee el código de barras (monto y vencimiento) y el texto (empresa y número) */
/* Fotos grandes (iPhone: 12 MP o más) tumban la pestaña al leerlas: se achican antes */
async function smallImg(f, max = 2000) {
  const u = URL.createObjectURL(f);
  try {
    const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('foto')); i.src = u; });
    const w = i.naturalWidth, h = i.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); c.width = c.height = 1; if (!b) throw new Error('foto'); return new File([b], 'factura.jpg', { type: 'image/jpeg' });
  } finally { URL.revokeObjectURL(u); }
}
const isPdfF = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
/* Lee una factura (foto o PDF): con la IA si está activada, si no en este celular */
const aiReady = () => { try { return !!(precios.aiOn() && precios.bridge()); } catch (e) { return false; } };
async function billRead(f) {
  if (isPdfF(f) && f.size > 15e6) throw new Error('pesa');
  if (aiReady()) {   // primero la IA de Google (si Facu/el dueño la activó); el lector del celu queda de respaldo y de control
    let a = null; try { a = await readWithAI(f, 'factura'); } catch (e) { console.error(e); }
    if (a && a.ok && (a.importe || a.vence || a.ref)) {
      const o = { prov: a.prov || '', ref: a.ref || '', cpe: a.cpe || '', tit: a.titular || '', addr: a.direccion || '', amt: a.importe || 0, due: a.vence || '', amt2: a.importe2 || 0, due2: a.vence2 || '' };
      if (isPdfF(f)) { try { const l = await svcScan(f); if (l.amt && o.amt && Math.abs(l.amt - o.amt) > 0.5) toast(`⚠️ Revisá el monto: la IA leyó ${fm2(o.amt)} y el celu ${fm2(l.amt)}`, 6000); for (const k of ['prov', 'ref', 'cpe', 'tit', 'addr', 'amt', 'due', 'amt2', 'due2']) if (!o[k] && l[k]) o[k] = l[k]; } catch (e) { } }
      Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }); return o;
    }
  }
  const r = await svcScan(f); if (isPdfF(f) && !r.prov && !r.amt && !r.due && !r.ref) throw new Error('vacio'); return r;
}
const scanBtns = cls => `<div class="scanrow ${cls || ''}"><label class="scanb" title="Sacar foto" aria-label="Sacar foto"><i>📷</i><input type="file" accept="image/*" capture="environment" data-bf></label><label class="scanb" title="Foto o PDF del celular" aria-label="Elegir foto o PDF"><i>📄</i><input type="file" accept="image/*,application/pdf" data-bf></label></div>`;
const billFlow = r => { const x = svcHit(r), bill = id => svcBillModal(id, '', { ...r, done: () => { } }); if (x) bill(x.id); else svcModal('', { ...r, done: bill }); };
function svcLoadModal() {
  openModal({ title: '🧾', body: scanBtns('big') + '<div class="scanmsg" data-scs></div>', onOpen: el => {
    const msg = el.querySelector('[data-scs]'); el.querySelectorAll('[data-bf]').forEach(fi => fi.addEventListener('change', async () => {
      const f = fi.files[0]; fi.value = ''; if (!f) return; msg.textContent = '⏳'; el.classList.add('busy');
      try { const r = await billRead(f); closeModal(); if (!r.prov && !r.amt && !r.due) toast('⚠️ No pude leerla. Cargala a mano.'); setTimeout(() => billFlow(r), 0); }
      catch (e) { console.error(e); el.classList.remove('busy'); msg.textContent = e.message === 'pesa' ? '⚠️ Pesa más de 15 MB' : '⚠️ No pude leerla'; }
    }));
  } });
}
async function svcScan(file, text) {   // text: si la foto ya se leyó
  const o = {}; let code = '', img = file; if (!isPdfF(file) && text == null) img = await smallImg(file).catch(() => file);
  try { if ('BarcodeDetector' in window && !isPdfF(file)) { const r = await new BarcodeDetector().detect(await createImageBitmap(img)); code = ((r[0] || {}).rawValue || '').replace(/\D/g, ''); } } catch (e) { }
  if (code.length === 30) { o.amt = parseInt(code.slice(-14, -6), 10) / 100; const d = code.slice(-6); o.due = `20${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`; }
  let t = text || '', its = null; if (text == null) try { t = isPdfF(file) ? rowsOf(its = await pdfItems(new Uint8Array(await file.arrayBuffer()))) : await ocrTicket(img, () => { }); } catch (e) { console.error(e); }
  if (!o.amt) { const a = t.match(/vence\s+el[^\n$]{0,40}\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i) || t.match(/(?<![a-záéíóú])total(?:\s+a\s+pagar)?[^\d\n]{0,30}(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i); if (a) o.amt = moneyOf(a[1])[0]; }
  { const d2 = t.match(/2(?:do|\.?º)?\.?\s*vencimiento\D{0,6}(\d{2})[\/.-](\d{2})[\/.-](\d{4})[^\n$]{0,10}\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i); if (d2 && +d2[1] < 32 && +d2[2] < 13) { o.due2 = `${d2[3]}-${d2[2]}-${d2[1]}`; o.amt2 = moneyOf(d2[4])[0]; } }
  if (!o.due) { const d = t.match(/(?:venc\w*|vto)[^\d]{0,40}(\d{2})[\/.-](\d{2})[\/.-](\d{4}|\d{2})(?!\d)/i); if (d && +d[1] < 32 && +d[2] < 13) o.due = `${d[3].length === 2 ? '20' + d[3] : d[3]}-${d[2]}-${d[1]}`; }
  const c = (t.match(/(?<!\d)\d{17}(?!\d)/) || [])[0], ed = (t.match(/(?:banelco|red\s*link|d[eé]bito\s*autom[aá]tico)\D{0,25}(\d{9})(?!\d)/i) || [])[1];
  const nis = (t.match(/\bNIR\s+\d\s+(\d{7})(?!\d)/i) || [])[1];
  if (c) { o.prov = 'camuzzi'; o.ref = c; } else if (ed) { o.prov = 'edes'; o.ref = nis || ed; o.cpe = ed; } else if (/camuzzi/i.test(t)) o.prov = 'camuzzi'; else if (/edes|energ[ií]a sur/i.test(t)) o.prov = 'edes'; else if (/bvnet|bvc|bah[ií]a ?vision/i.test(t)) o.prov = 'bvc';
  const Ls = t.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (its) { const a = aboveOf(its, /nombre y apellido del consumidor/i), b = aboveOf(its, /^domicilio del suministro/i); if (nameOk(a)) o.tit = titleC(a); if (addrOk(b)) o.addr = b; }
  for (const [k, l] of Ls.entries()) {
    if (!o.tit && /nombre y apellido del consumidor/i.test(l) && k && nameOk(Ls[k - 1])) o.tit = titleC(Ls[k - 1]);
    if (!o.addr && /^domicilio del suministro/i.test(l) && k && addrOk(Ls[k - 1])) o.addr = Ls[k - 1].replace(/\s+/g, ' ');
    if (!o.tit) { const m = l.match(/^(?:titular|nombre(?: y apellido)?|apellido y nombre|cliente|raz[oó]n social)\s*[:.\-]\s*([A-Za-zÁÉÍÓÚÑáéíóúñ.' ]{5,50})$/i); if (m) o.tit = m[1].trim().replace(/\s+/g, ' '); }
    if (!o.addr) { const m = l.match(/^(?:domicilio(?: de(?:l)? suministro)?|direcci[oó]n(?: de(?:l)? suministro)?|suministro en)\s*[:.\-]\s*(.{6,70})$/i); if (m && /\d/.test(m[1]) && /[a-zA-Z]{3}/.test(m[1])) o.addr = m[1].trim().replace(/\s+/g, ' '); }
  }
  return o;
}
const svNeedL = k => k === 'otro' || k === 'agua' || /_otro$/.test(k) || ['gimnasio', 'alquiler', 'muni', 'seguro_auto', 'seguro_hogar', 'prepaga'].includes(k);
function svcModal(id, pre) {   // pre: { prov, ref, done(id) }, leído de una foto
  let scanned = null; const old = store.mine.find(x => x.k === 'svcs' && x.id === id), x = old || { id: uid(), prov: (pre && pre.prov) || '', label: '', ref: (pre && pre.ref) || '', addr: (pre && pre.addr) || '', tit: (pre && pre.tit) || '', cpe: (pre && pre.cpe) || '', mail: '', url: '', upto: '' };
  openModal({
    title: old ? 'Editar servicio' : 'Nuevo servicio',
    body: `<input type="hidden" name="prov" value="${esc(x.prov)}"><input type="hidden" name="tit" value="${esc(x.tit || '')}"><input type="search" class="svq" data-sq placeholder="🔎 Buscar servicio: luz, ABSA, Netflix, Claro…" autocomplete="off"><div class="svcur mut sm" data-scur></div><div class="svcat">${SVC_CATS.map(c => `<div class="ptg"><h4>${esc(c)}</h4><div class="ptl">${SVC_PROV.filter(p => p[5] === c && p[0] !== 'internet').map(p => `<button type="button" data-pt="${p[0]}" data-s="${esc((p[2] + ' ' + c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))}" class="${x.prov === p[0] || (x.prov === 'internet' && p[0] === 'bvc') ? 'on' : ''}"><span>${p[1]}</span><b>${esc(p[2])}</b></button>`).join('')}</div></div>`).join('')}</div>` +
      (old ? '' : scanBtns() + '<div class="scanmsg" data-scs></div>') +
      fld('<span data-nml>Nombre (opcional)</span>', inp('label', x.label, 'placeholder="Casa, depto, gimnasio…"')) + fld('<span data-svl>Número</span>', inp('ref', x.ref, 'placeholder="" inputmode="numeric" autocomplete="off"') + '<div class="hnt svhint" data-svh></div>') +
      fld('Mail donde te llega la factura (opcional)', inp('mail', x.mail || '', 'type="email" list="svml" placeholder="Si querés, tu mail" autocomplete="off" autocapitalize="none" inputmode="email"') + '<datalist id="svml"></datalist>', 'Puede ser otra cuenta de Google distinta en cada servicio.') +
      fld('Cargarlo en Gastos cuando lo pagues', chips('gk', [['', 'No'], ['C', bothC()], ...pch()], x.gk || ''), 'Al marcar una factura como paga se carga sola en Gastos, con el monto de esa factura. No carga las anteriores.') +
      `<details class="par"><summary>Más opciones</summary><div data-urlf>` + fld('Link para pagar', inp('url', x.url || '', 'placeholder="https://…"')) + `</div>` + (x.prov === 'bvc' || x.prov === 'internet' || !old ? `<div data-feedf>` + fld('Lector de facturas del mail (enlace)', inp('feed', x.feed || '', 'placeholder="https://script.google.com/…"'), 'Lo configura quien armó el lector; no hace falta tocarlo.') + `</div>` : '') + fld('Dirección (opcional)', inp('addr', x.addr, 'placeholder="Calle y número"')) + sw('pv', old ? old.pv !== false : false, '🔒 Privado: solo lo veo yo') + `</details>`,
    onOpen: el => {
      const cur = () => gv(el, 'prov') || x.prov, up = () => { const k = cur(), pr = SVC_PROV.find(p => p[0] === k), req = k === 'edes' || k === 'camuzzi', h = pr ? [pr[3] + (req || !pr[3] ? '' : ' (opcional)'), pr[6] || 'Está en tu factura.', pr[7] || ''] : ['N.º de cliente o cuenta (opcional)', 'Está en tu factura.', '']; el.querySelector('[data-svl]').textContent = h[0]; el.querySelector('[data-svh]').textContent = h[1]; el.querySelector('[name=ref]').placeholder = h[2]; el.querySelector('[name=ref]').inputMode = req || (pr && pr[5] === 'Telefonía') ? 'numeric' : 'text'; el.querySelector('[data-nml]').textContent = svNeedL(k) ? 'Nombre del servicio' : 'Nombre (opcional)'; el.querySelector('[data-urlf]').style.display = pr && pr[4] ? 'none' : ''; el.querySelector('[data-scur]').textContent = pr ? 'Elegiste: ' + pr[1] + ' ' + pr[2] : ''; };
      const pick = k => { el.querySelector('[name=prov]').value = k; el.querySelectorAll('[data-pt]').forEach(b => b.classList.toggle('on', b.dataset.pt === k)); up(); };
      el.querySelector('.svcat').addEventListener('click', e => { const b = e.target.closest('[data-pt]'); if (b) pick(b.dataset.pt); }); up();
      el.querySelector('[data-sq]').addEventListener('input', e => { const q = e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); el.querySelectorAll('.ptg').forEach(g => { let n = 0; g.querySelectorAll('[data-pt]').forEach(b => { const on = !q || b.dataset.s.includes(q); b.style.display = on ? '' : 'none'; if (on) n++; }); g.style.display = n ? '' : 'none'; }); });
      el.querySelector('[name=ref]').addEventListener('input', e => { const k = cur(); if (k === 'edes' || k === 'camuzzi') e.target.value = e.target.value.replace(/\D/g, ''); });
      { const ml = el.querySelector('[name=mail]'), dl = el.querySelector('#svml'), known = [...new Set([session.email, ...PIDS().map(emailOf), ...store.mine.filter(v => v.k === 'svcs').map(v => v.mail)].filter(m => /@/.test(m || '')).map(m => m.toLowerCase()))], doms = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com.ar', 'icloud.com'], fill = () => { const v = ml.value.trim().toLowerCase(), u = v.split('@')[0], d = v.includes('@') ? v.split('@')[1] : ''; dl.innerHTML = [...new Set([...known.filter(m => m.startsWith(v)), ...(u ? doms.filter(o => o.startsWith(d)).map(o => u + '@' + o) : [])])].slice(0, 6).map(m => `<option value="${esc(m)}">`).join(''); }; ml.addEventListener('input', fill); fill(); }
      el.querySelectorAll('[data-bf]').forEach(fi => fi.addEventListener('change', async () => { const msg = el.querySelector('[data-scs]'), f = fi.files[0]; fi.value = ''; if (!f) return; msg.textContent = '⏳'; try { const r = await billRead(f); scanned = r; if (r.prov) pick(r.prov); if (r.ref) el.querySelector('[name=ref]').value = r.ref; if (r.tit) el.querySelector('[name=tit]').value = r.tit; const ad = el.querySelector('[name=addr]'); if (r.addr && ad && !ad.value) ad.value = r.addr; msg.innerHTML = r.ref || r.prov ? `✓ ${esc([r.ref, r.tit, r.amt ? fmt(r.amt) : '', r.due ? 'vence ' + dm(r.due) : ''].filter(Boolean).join(' · ') || 'Escribí el número')}` : '⚠️ No pude leerla'; } catch (e) { console.error(e); msg.textContent = e.message === 'pesa' ? '⚠️ Pesa más de 15 MB' : '⚠️ No pude leerla'; } }));
    },
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(x.label || 'servicio', () => { backend.mineDel(x.id); svcBack(); }) }, {
      label: 'Guardar', fn: el => {
        const prov = gv(el, 'prov') || x.prov; if (!prov) { toast('Elegí el servicio'); return false; } const ref = gv(el, 'ref').trim(), label = gv(el, 'label').trim();
        if (svNeedL(prov) ? !label : !ref && (prov === 'edes' || prov === 'camuzzi')) { toast(svNeedL(prov) ? 'Poné el nombre' : 'Poné el número'); return false; }
        if (prov === 'edes' && !/^(\d{7}|\d{9})$/.test(ref)) { toast('EDES: 9 dígitos (o NIS de 7)'); return false; } if (prov === 'camuzzi' && ref.length !== 17) { toast('Camuzzi: son 17 dígitos'); return false; }
        const url = gv(el, 'url').trim();
        Promise.resolve(backend.mineSet({ id: x.id, k: 'svcs', own: myMail(), pv: gb(el, 'pv'), prov, label, ref, mail: gv(el, 'mail').trim().toLowerCase(), tit: gv(el, 'tit').trim(), cpe: (scanned && scanned.cpe) || x.cpe || '', gk: gc(el, 'gk') || '', gfrom: (gc(el, 'gk') || '') === (x.gk || '') && x.gfrom ? x.gfrom : todayStr(), gs: x.gs || [], url: /^https:\/\//.test(url) ? url : '', upto: x.upto || '', pm: x.pm || [], pf: x.pf || '', paid: x.paid || [], addr: gv(el, 'addr').trim(), feed: (el.querySelector('[name=feed]') ? gv(el, 'feed').trim() : x.feed || '').replace(/^(?!https:\/\/script\.google\.com\/).*$/, ''), d: todayStr() })).catch(e => { console.error(e); toast('No se pudo guardar'); }); svcBack(); if (scanned && scanned.amt > 0 && /^\d{4}-\d\d-\d\d$/.test(scanned.due || '') && !svcBills({ ...x, id: x.id }).some(b => b.due === scanned.due)) { svcPutBill({ ...x, pv: gb(el, 'pv') }, { id: uid(), kind: 'bill', sid: x.id, svc: (SVC_PROV.find(p => p[0] === prov) || SVC_OTRO)[2], due: scanned.due, amt: scanned.amt, man: 1 }); toast(`Factura cargada: ${fmt(scanned.amt)} · vence ${dm(scanned.due)}`); } if (pre) setTimeout(() => pre.done(x.id), 400);
      }
    }].filter(Boolean)
  });
}
/* Lista de facturas pagas por mes: "pagué hasta ahí" tilda todo lo anterior y se puede destildar un mes salteado */
function svcPaidModal(sid) {
  const x = store.mine.find(v => v.k === 'svcs' && v.id === sid); if (!x) return; const M = svcMonths(x), now = todayStr().slice(0, 7), G = svcGroups(x), st = M.L[0], first = M.L.length > 11 ? st : ymAdd(M.end, -11) < st ? ymAdd(M.end, -11) : st;
  const L = []; for (let k = first; k <= M.end; k = ymAdd(k, 1)) L.push(k);
  const row = k => { const g = G.find(y => y.due.slice(0, 7) === k), on = (x.pm || []).includes(k) || !!(g && svcPaidEv(x, g.key, g.ids) && svcPaidEv(x, g.key, g.ids).w !== 'mes' && svcPaidEv(x, g.key, g.ids).w !== 'upto'); return `<div class="mrow2"><label class="sw"><input type="checkbox" name="m_${k}"${on ? ' checked' : ''}><span class="knob"></span><span>${esc(mLab(k))}${g ? `<small class="mut"> · ${fmt(g.amt)}</small>` : ''}</span></label><button type="button" class="sbtn" data-hasta="${k}">hasta acá</button></div>`; };
  openModal({
    title: '✓ Facturas pagas', body: `<p class="mut sm">Tildá los meses que ya pagaste. “Hasta acá” tilda ese mes y todos los anteriores; después destildá el que te salteaste.</p>` + L.slice().reverse().map(row).join(''),
    onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-hasta]'); if (!b) return; const k = b.dataset.hasta; el.querySelectorAll('input[name^="m_"]').forEach(i => { if (i.name.slice(2) <= k) i.checked = true; }); }),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const pm = L.filter(k => gb(el, 'm_' + k)); Promise.resolve(backend.mineSet({ ...x, pm, pf: first, upto: '' })).then(() => render()).catch(() => toast('No se pudo guardar')); } }]
  });
}
/* Comprobante: foto, captura o PDF. Si el monto coincide con la factura, queda pagada */
function svcProof(sid) {
  const x = store.mine.find(v => v.k === 'svcs' && v.id === sid); if (!x) return; const st = svcState(x); let hit = 0;
  openModal({
    title: '📎 Comprobante de pago', body: `<p class="mut sm">Subí una captura, foto o PDF del pago. Si el monto coincide con la factura, la marco como pagada.</p><input type="file" name="pf" accept="image/*,application/pdf"><div class="svpr" data-pr></div>` + sw('force', false, 'Marcar como pagada aunque no coincida'),
    onOpen: el => el.querySelector('[name=pf]').addEventListener('change', async e => {
      const f = e.target.files[0], box = el.querySelector('[data-pr]'); hit = 0; if (!f) return;
      if (!f.type.startsWith('image/')) { box.textContent = 'Es un PDF: no lo leo solo. Se guarda, y lo marcás como pagado abajo.'; return; }
      box.textContent = 'Leyendo…'; let a = []; try { a = moneyOf(await ocrTicket(f, p => { box.textContent = 'Leyendo… ' + p + '%'; })); } catch (err) { box.textContent = 'No pude leer la imagen. Se guarda igual.'; return; }
      hit = a.find(m => (st.want || []).some(w => Math.abs(w - m) < 0.6)) || 0;
      box.textContent = hit ? `✓ Coincide con la factura: ${fmt(hit)}` : a.length ? `Veo estos montos: ${[...new Set(a)].slice(0, 4).map(fmt).join(', ')}. No coinciden con la factura.` : 'No encontré montos en la imagen.';
    }),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Guardar', fn: async el => {
        const f = el.querySelector('[name=pf]').files[0]; if (!f) { toast('Elegí un archivo'); return false; } const force = gb(el, 'force');
        if (!hit && !force) { toast('No coincide: activá "Marcar como pagada aunque no coincida"'); return false; }
        try { const fid = await saveFile(el, 'pf', '', svcMe(x)); await backend.mineSet({ ...x, paid: [...(x.paid || []), { k: st.key || todayStr(), w: 'comprobante', f: fid, a: hit || 0, d: todayStr() }] }); render(); toast('Comprobante guardado'); } catch (err) { console.error(err); toast('No se pudo guardar'); return false; }
      }
    }]
  });
}
function svcBillModal(sid, key, pre) {   // pre: { amt, due, done }, leído de una foto
  const x = store.mine.find(v => v.k === 'svcs' && v.id === sid); if (!x) return; const P = SVC_PROV.find(p => p[0] === x.prov) || SVC_OTRO;
  let sc = null; const G = key ? svcGroups(x).find(g => g.key === key) : null, mi = G ? G.ids.filter(i => svcHasBill(i, x.id)) : [], ev = G ? svcPaidEv(x, G.key, G.ids) : null;
  openModal({
    title: G ? '🧾 Corregir factura' : pre ? `🧾 ${esc(P[2])}${x.label ? ' · ' + esc(x.label) : ''}` : '🧾 Cargar factura',
    body: (G ? '' : scanBtns() + '<div class="scanmsg" data-scs></div>') + `<p class="mut sm">Poné lo que dice la factura. Con esto sé si está por pagar o vencida.</p>` + fld('Importe', numInp('amt', G ? G.amt : (pre && pre.amt) || '', 'Ej: 50000')) + fld('Vence el', `<input type="date" name="due" value="${esc(G ? G.due : (pre && pre.due) || '')}">`) + `<details class="par"${G && G.due2 ? ' open' : ''}><summary>Segundo vencimiento (si tiene)</summary>` + fld('Importe del 2.º vencimiento', numInp('amt2', G && G.due2 ? G.amt2 : (pre && pre.amt2) || '', 'Opcional')) + fld('2.º vence el', `<input type="date" name="due2" value="${esc(G ? G.due2 : (pre && pre.due2) || '')}">`) + `</details>` + sw('paid', !!ev, '✓ Ya está pagada'),
    onOpen: el => { el.querySelectorAll('[data-bf]').forEach(fi => fi.addEventListener('change', async () => {
      const msg = el.querySelector('[data-scs]'), f = fi.files[0]; fi.value = ''; if (!f) return; msg.textContent = '⏳';
      try { const r = await billRead(f); sc = r; const set = (n, v) => { const i = el.querySelector(`[name=${n}]`); if (i && v) i.value = n.startsWith('amt') ? String(v).replace('.', ',') : v; }; set('amt', r.amt); set('due', r.due); set('amt2', r.amt2); set('due2', r.due2); if (r.due2) el.querySelector('details.par').open = true; msg.textContent = r.amt || r.due ? `✓ ${[r.amt ? fmt(r.amt) : '', r.due ? 'vence ' + dm(r.due) : ''].filter(Boolean).join(' · ')}` : '⚠️ No encontré el importe ni el vencimiento'; }
      catch (e) { console.error(e); msg.textContent = e.message === 'pesa' ? '⚠️ Pesa más de 15 MB' : '⚠️ No pude leerla'; }
    })); },
    actions: [G && mi.length && { label: 'Borrar', cls: 'danger', fn: () => askDel('esta factura', () => { mi.forEach(i => svcRmBill(i)); setTimeout(render, 50); }) }, { label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Guardar', fn: el => {
        const a = num(gv(el, 'amt')), d = gv(el, 'due'), a2 = num(gv(el, 'amt2')), d2 = gv(el, 'due2');
        if (!(a > 0) || !/^\d{4}-\d\d-\d\d$/.test(d)) { toast('Poné importe y fecha de vencimiento'); return false; }
        mi.forEach(i => svcRmBill(i));
        const mk = (due, amt) => svcPutBill(x, { id: uid(), kind: 'bill', sid: x.id, svc: P[2], due, amt, man: 1 });
        mk(d, a); if (/^\d{4}-\d\d-\d\d$/.test(d2)) mk(d2, a2 > 0 ? a2 : a);
        const pd = gb(el, 'paid'), rest = (x.paid || []).filter(e => (typeof e === 'string' ? e : e.k) !== d);
        const up = {}; const S0 = sc || pre || {}; if (!x.tit && S0.tit) up.tit = S0.tit; if (!x.addr && S0.addr) up.addr = S0.addr; if (!x.cpe && S0.cpe) up.cpe = S0.cpe;
        if (pd !== !!ev || (G && G.key !== d) || Object.keys(up).length) backend.mineSet({ ...x, ...up, paid: pd ? [...rest, { k: d, w: 'mano', d: todayStr() }] : rest });
        if (pre) pre.done(); setTimeout(render, 80); toast('Factura guardada');
      }
    }].filter(Boolean)
  });
}
/* ---------- Avisos de vencimiento (en este celu) ---------- */
const NT_CATS = [['svc', '💡', 'Servicios', 'Vencimiento de luz, gas, internet…', [3, 0], 1], ['fijo', '📌', 'Gastos fijos y cuotas', 'Cuando vence cada uno', [3, 0], 1], ['ing', '💵', 'Ingresos', 'Cuando te toca cobrar', [0], 1], ['meta', '🎯', 'Metas', 'La fecha objetivo de cada meta', [7, 0], 1], ['cump', '🎂', 'Cumpleaños', 'De quienes cargaste en el legajo', [1, 0], 1], ['deuda', '🤝', 'Deudas', 'Un recordatorio el día 1 de cada mes si quedan deudas sin saldar', null, 0], ['compras', '🛒', 'Compras', 'Cuando hay productos para comprar (una vez por día)', null, 0], ['menu', '🍲', 'Menú', 'El menú del día', null, 0]];
const ntCfg = () => { const N = ui.nt || {}, C = N.cats || {}, o = {}; NT_CATS.forEach(([k, , , , d, on]) => { const c = C[k] || {}; o[k] = { on: c.on === undefined ? !!on : !!c.on, d: c.d || d || [0], ov: k === 'svc' || k === 'fijo' ? { on: true, s: 1, e: 3, t: 3, ...(c.ov || {}) } : null }; }); return o; };
function ntItems() {
  const td = todayStr(), old = lymd(new Date(Date.now() - 60 * 864e5)), lim = lymd(new Date(Date.now() + 45 * 864e5)), me = myMail(), o = [], pad = n => String(n).padStart(2, '0'), m0 = td.slice(0, 7), m1 = ymAdd(m0, 1), dim = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
  for (const x of store.mine.filter(v => v.k === 'svcs' && !v.pz && v.own === me)) { const st = svcState(x); if (!['due', 'chk', 'debt'].includes(st.k)) continue; const g = svcGroups(x)[0], L = SV_LIVE[x.id]; let due = '', amt = 0; if (g) { due = g.due >= td ? g.due : g.due2 >= td ? g.due2 : ''; amt = due === g.due ? g.amt : g.amt2; } else if (L && !L.err) { const f = (L.facs || []).filter(y => y.vto >= td && !svcPaidEv(x, y.n) && !svcPaidEv(x, y.vto)).sort((a, b) => a.vto < b.vto ? -1 : 1)[0]; if (f) { due = f.vto; amt = f.imp; } else { const ov = (L.facs || []).filter(y => y.vto < td && y.vto >= old && !svcPaidEv(x, y.n) && !svcPaidEv(x, y.vto)).sort((a, b) => a.vto < b.vto ? 1 : -1)[0]; if (ov) { due = ov.vto; amt = ov.imp; } } } if (!due && g && (st.k === 'chk' || st.q) && (g.due2 || g.due) >= old) { due = g.due2 || g.due; amt = g.due2 ? g.amt2 : g.amt; } if (!due) continue; const P = SVC_PROV.find(p => p[0] === x.prov) || SVC_OTRO; o.push({ cat: 'svc', id: x.id, name: x.label && x.prov !== 'otro' ? P[2] + ' · ' + x.label : (x.label || P[2]), due, amt }); }
  if (store.type !== 'event') {
    for (const m of [ymAdd(m0, -1), m0, m1]) for (const f of activeFixed(m)) { if (!(f.due > 0) || !(f.kind === 'comun' || !f.cb || f.cb === me) || payOf('fx', f.id, m)) continue; const d = m + '-' + pad(Math.min(f.due, dim(m))); if (d >= old && d <= lim) o.push({ cat: 'fijo', id: f.id + m, name: f.desc || 'Gasto fijo', due: d, amt: f.amt }); }
    for (const m of [m0, m1]) for (const i of incomesOf(m)) { if (!(i.md > 0) || i.rep !== 'monthly' || i.p === 'B' && false) continue; const d = m + '-' + pad(Math.min(+i.md, dim(m))); if (d >= td && d <= lim) o.push({ cat: 'ing', id: i.id + m, name: i.desc || 'Ingreso', due: d, amt: i.amt }); }
    for (const g of store.goals) if (g.due && g.due >= td && g.due <= lim && (g.saved || 0) < (g.target || 1)) o.push({ cat: 'meta', id: g.id, name: (g.emoji || '🎯') + ' ' + (g.name || 'Meta'), due: g.due, amt: 0 });
    Object.entries(store.contacts || {}).forEach(([e, c]) => { if (!c || !c.bday || e === me || !(store.members || []).includes(e)) return; let d = td.slice(0, 4) + c.bday.slice(4); if (d < td) d = (+td.slice(0, 4) + 1) + c.bday.slice(4); if (d <= lim) o.push({ cat: 'cump', id: e, name: '🎂 Cumple de ' + ((store.names || {})[e] || e.split('@')[0]), due: d, amt: 0 }); });
  }
  try { const nd = store.debts.filter(d => !d.settle && (d.paid || 0) < d.amt && (!d.priv || isAdmin() || d.cb === me)).length; if (nd > 0 && td.slice(8) === '01') o.push({ cat: 'deuda', id: 'deuda', name: `🤝 Tenés ${nd} ${nd === 1 ? 'deuda' : 'deudas'} sin saldar`, due: td, amt: 0, plain: 1 }); } catch (e) { }
  try { if (canMod()) { const n = compras.toBuy(); if (n > 0) o.push({ cat: 'compras', id: 'compras', name: `🛒 Tenés ${n} ${n === 1 ? 'producto' : 'productos'} para comprar`, due: td, amt: 0, plain: 1 }); const wk = (store.menu || []).find(x => x.id === 'semana') || {}, dy = ((wk.days || {})[(new Date().getDay() + 6) % 7]) || {}, ds = (store.menu || []).filter(x => x.id !== 'semana'), nm = k => (ds.find(y => y.name && y.name === dy[k]) || {}).name || dy[k] || '', t = [['al', 'Almuerzo'], ['ce', 'Cena']].map(([k, l]) => nm(k) ? l + ': ' + nm(k) : '').filter(Boolean).join(' · '); if (t) o.push({ cat: 'menu', id: 'menu', name: '🍲 Menú de hoy', body: t, due: td, amt: 0, plain: 1 }); } } catch (e) { }
  return o;
}
let ntT = 0;
const NT_OF = { servicios: 'svc', gastos: 'fijo', ingresos: 'ing', compras: 'compras', menu: 'menu' };
function ntDecor() { const m = document.querySelector('header.top .calb'); if (!m || document.querySelector('header.top .ntb')) return; const k = ['compras', 'menu'].includes(ui.mod) && canMod() ? ui.mod : ui._tab; if (!NT_OF[k] || k === 'servicios') return; const b = document.createElement('button'); b.className = 'ntb'; b.dataset.act = 'nt'; b.dataset.cat = NT_OF[k] || ''; b.setAttribute('aria-label', 'Avisos de esta sección'); b.innerHTML = SI.bell; m.before(b); }
function ntSoon(ms) { clearTimeout(ntT); ntT = setTimeout(async () => { try { if (!('caches' in window) || !store.mine) return; const N = ui.nt || {}, ok = !!N.on && window.Notification && Notification.permission === 'granted', c = await caches.open('cuentas-nt'); const its = ok ? ntItems() : []; await c.put('list', new Response(JSON.stringify({ on: ok, cfg: ntCfg(), items: its }))); if (backend && backend.pushSync) backend.pushSync(ok ? { on: true, cfg: ntCfg(), items: its } : { on: false }); if (ok && navigator.serviceWorker) { const r = await navigator.serviceWorker.ready; if (r.active) r.active.postMessage({ t: 'check' }); } } catch (e) { } }, ms == null ? 2500 : ms); }
function ntModal(cat) {
  const N = ui.nt || {}, perm = window.Notification ? Notification.permission : 'no', C = ntCfg(), DL = [[7, '7 días antes'], [3, '3 días antes'], [1, '1 día antes'], [0, 'El día']];
  openModal({
    title: cat ? '🔔 Avisos · ' + (NT_CATS.find(c => c[0] === cat) || [, , ''])[2] : '🔔 Avisos',
    body: `<p class="mut sm">Te aviso en este celu, aunque la app esté cerrada: nadie más ve tus vencimientos. Elegí qué y cuándo.</p>` + sw('on', !!N.on && perm === 'granted', 'Activar avisos') + NT_CATS.filter(c => !cat || c[0] === cat).map(([k, ic, nm, ds, , ]) =>  `<details class="par ntc"${cat ? ' open' : ''}><summary>${ic} ${nm} <i class="nts">${C[k].on ? 'Activado' : 'Apagado'}</i></summary><p class="mut sm">${ds}</p>${sw('c_' + k, C[k].on, 'Avisarme')}${k === 'compras' || k === 'menu' || k === 'deuda' ? '' : DL.map(([d, t]) => sw(`d_${k}_${d}`, C[k].d.includes(d), t)).join('') + fld('Otros días antes', numInp('x_' + k, C[k].d.filter(x => ![7, 3, 1, 0].includes(x)).join(', '), 'Ej: 10, 15'), 'Separá con comas.') + (k === 'svc' || k === 'fijo' ? `<h5 class="ntov">Si vence y sigue sin pagar</h5>` + sw('ov_on_' + k, C[k].ov.on, 'Seguir avisando') + fld('Empezar a los (días de vencido)', numInp('ov_s_' + k, C[k].ov.s, '1'), 'Ej: 1 = al día siguiente del vencimiento.') + fld('Repetir cada (días)', numInp('ov_e_' + k, C[k].ov.e, '3')) + fld('Cantidad de avisos', numInp('ov_t_' + k, C[k].ov.t, '3'), 'Deja de avisar cuando lo marcás pagado.') : '')}</details>`).join('') + (perm === 'denied' ? '<p class="mut sm">Los avisos están bloqueados en este celu. Activalos en los ajustes del navegador para este sitio.</p>' : perm === 'no' ? '<p class="mut sm">Este navegador no permite avisos.</p>' : '') + `<p class="mut sm">En Android funciona mejor con la app instalada. Con la app cerrada el aviso puede llegar con demora; al abrirla siempre lo muestro.</p>`,
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
      label: 'Guardar', fn: async el => {
        try { const r0 = await navigator.serviceWorker.ready; if (r0.active) r0.active.postMessage({ t: 'reset', cat: cat || '' }); if (backend && backend.pushReset) backend.pushReset(cat || ''); } catch (e) { }
        const on = gb(el, 'on'), cats = {}; NT_CATS.forEach(([k]) => { if (cat && k !== cat) { cats[k] = C[k]; return; } const nl = v => [...new Set(String(v || '').split(/[^0-9]+/).map(Number).filter(x => x >= 1 && x <= 365))], d = [...new Set([...[7, 3, 1, 0].filter(x => gb(el, `d_${k}_${x}`)), ...nl(gv(el, 'x_' + k))])].sort((a, b) => b - a); cats[k] = { on: gb(el, 'c_' + k), d: k === 'compras' || k === 'menu' || k === 'deuda' ? C[k].d : d.length ? d : [0], ov: k === 'svc' || k === 'fijo' ? { on: gb(el, 'ov_on_' + k), s: Math.min(365, Math.max(1, parseInt(gv(el, 'ov_s_' + k)) || 1)), e: Math.min(90, Math.max(1, parseInt(gv(el, 'ov_e_' + k)) || 3)), t: Math.min(20, Math.max(1, parseInt(gv(el, 'ov_t_' + k)) || 3)) } : null }; });
        if (on && window.Notification && Notification.permission !== 'granted') { const r = await Notification.requestPermission(); if (r !== 'granted') { toast('No diste permiso para avisos'); ui.nt = { on: false, cats }; setUI(); return; } }
        ui.nt = { on: on && !!window.Notification, cats }; setUI();
        try { const r = await navigator.serviceWorker.ready; if (on && r.periodicSync) { const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null); if (!st || st.state === 'granted') await r.periodicSync.register('svc-due', { minInterval: 12 * 3600 * 1000 }).catch(() => { }); } else if (!on && r.periodicSync) await r.periodicSync.unregister('svc-due').catch(() => { }); } catch (e) { }
        toast(on ? 'Avisos activados' : 'Avisos apagados'); ntSoon(200);
      }
    }]
  });
}
function ntPaid(id) { const x = store.mine.find(v => v.k === 'svcs' && v.id === id); if (!x) return false; const st = svcState(x), m = (st.key && /^\d{4}-\d\d/.test(st.key) ? st.key : todayStr()).slice(0, 7); Promise.resolve(backend.mineSet({ ...x, pm: [...new Set([...(x.pm || []), m])], pf: x.pf || m })).then(() => { toast('Marcado como pagado'); render(); }); return true; }
const NT_TAB = { deuda: 'resumen', svc: 'servicios', fijo: 'gastos', ing: 'ingresos', meta: 'resumen', cump: 'resumen' };
function ntOpen(kind, id, cat) { let n = 0; const t = setInterval(() => { n++; if (store.mine && (store.mine.length || n > 6)) { clearInterval(t); if (cat === 'ia') { if (canMod()) ui.mod = 'compras'; setTimeout(() => ia.open(), 0); } else if (cat === 'compras' || cat === 'menu') { if (canMod()) ui.mod = cat; } else { ui.mod = ''; ui.tab = NT_TAB[cat] || (kind === 'paid' || kind === 'svc' ? 'servicios' : 'resumen'); } setUI(); render(); if (kind === 'paid') ntPaid(id); } else if (n > 40) clearInterval(t); }, 500); }
(() => { const q = new URLSearchParams(location.search), a = q.get('paid'), b = q.get('svc'), c = q.get('go'); if (a || b || c) { history.replaceState(null, '', location.pathname); ntOpen(a ? 'paid' : 'go', a || b || '', c || (a || b ? 'svc' : '')); } if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && ['paid', 'svc', 'go'].includes(e.data.t)) ntOpen(e.data.t, e.data.id, e.data.cat); }); })();
function svcDo(kind) {
  const L = store.mine.filter(x => x.k === 'svcs' && svSel && svSel.has(x.id)); if (!L.length) { toast('Elegí al menos un servicio'); return; }
  const done = () => { svSel = null; render(); };
  if (kind === 'del') { askDel(L.length === 1 ? (L[0].label || 'este servicio') : L.length + ' servicios', () => { L.forEach(x => backend.mineDel(x.id)); done(); }); return; }
  if (kind === 'pause' || kind === 'resume') { Promise.all(L.map(x => backend.mineSet({ ...x, pz: kind === 'pause' }))).then(() => { toast(kind === 'pause' ? 'En pausa' : 'Reanudados'); done(); }).catch(() => toast('No se pudo guardar')); return; }
  if (kind === 'paid') { const ym = todayStr().slice(0, 7); Promise.all(L.map(x => { const st = svcState(x), m = (st.key && /^\d{4}-\d\d/.test(st.key) ? st.key : todayStr()).slice(0, 7); return backend.mineSet({ ...x, pm: [...new Set([...(x.pm || []), m])], pf: x.pf || m }); })).then(() => { toast('Marcados como pagados'); done(); }).catch(() => toast('No se pudo guardar')); }
}
function svcClick(e) {
  const sb = e.target.closest('[data-svb]'); if (sb) { const k = sb.dataset.svb; if (k === 'nt') { ntModal('svc'); return true; } else if (k === 'pick') svSel = svSel ? null : new Set(); else if (k === 'off') svSel = null; else { svcDo(k); return true; } render(); return true; }
  if (svSel) { const h = e.target.closest('.sv2[data-svcard]'); if (h) { e.preventDefault(); const i = h.dataset.svcard; svSel.has(i) ? svSel.delete(i) : svSel.add(i); render(); return true; } }
  const tx = e.target.closest('[data-svx]'); if (tx) { const k = tx.dataset.svx, T = ui.svT || {}, h = T.h || []; ui.svT = { ...T, h: h.includes(k) ? h.filter(y => y !== k) : [...h, k] }; setUI(); render(); return true; }
  if (e.target.closest('[data-svte]')) { svTE = false; render(); return true; }
  const pz = e.target.closest('[data-svpz]'); if (pz) { const x = store.mine.find(v => v.id === pz.dataset.svpz); if (x) Promise.resolve(backend.mineSet({ ...x, pz: !x.pz })).then(() => { toast(x.pz ? 'Reanudado' : 'En pausa'); render(); }); return true; }
  const dl = e.target.closest('[data-svdel]'); if (dl) { const x = store.mine.find(v => v.id === dl.dataset.svdel); if (x) askDel(x.label || 'este servicio', () => { backend.mineDel(x.id); render(); }); return true; }
  const fl = e.target.closest('[data-svf]'); if (fl) { svFilter = fl.dataset.svf === 'all' || svFilter === fl.dataset.svf ? '' : fl.dataset.svf; render(); return true; }
  const c = e.target.closest('[data-cp]'); if (c) { copyTxt(c.dataset.cp, c.dataset.w); return true; }
  const a = e.target.closest('[data-cpa]'); if (a) { copyTxt(a.dataset.cpa, 'Número'); return false; }
  const r = e.target.closest('[data-svr]'); if (r) { toast('Consultando…'); svcRefresh(true); return true; }
  const bb = e.target.closest('[data-svbill]'); if (bb) { const i = bb.dataset.svbill, k = bb.dataset.k || ''; closeModal(); setTimeout(() => svcBillModal(i, k), 60); return true; }
  const ig = e.target.closest('[data-svig]'); if (ig) { const x = store.mine.find(v => v.k === 'svcs' && v.id === ig.dataset.svig), g = x && svcGroups(x).find(y => y.key === ig.dataset.k); if (g) { const ks = [g.key, ...g.ids], has = (x.paid || []).some(ev => ks.includes(typeof ev === 'string' ? ev : ev.k)); const paid = has ? (x.paid || []).filter(ev => !ks.includes(typeof ev === 'string' ? ev : ev.k)) : [...(x.paid || []), { k: g.key, w: 'mano', d: todayStr() }]; Promise.resolve(backend.mineSet({ ...x, paid })).then(() => { toast(has ? 'Marcada como no pagada' : 'Marcada como pagada'); render(); }).catch(() => toast('No se pudo guardar')); } return true; }
  const p = e.target.closest('[data-svpaid]'); if (p) { const i = p.dataset.svpaid; closeModal(); setTimeout(() => svcPaidModal(i), 60); return true; }
  const q = e.target.closest('[data-svproof]'); if (q) { const i = q.dataset.svproof; closeModal(); setTimeout(() => svcProof(i), 60); return true; }
  return false;
}
const billsModal = () => openModal({
  title: '🧾 Servicios', body: (svcRefresh(), svcsHTML(1)),
  onOpen: el => el.addEventListener('click', e => { if (svcClick(e)) return; const b = e.target.closest('[data-sv]'); if (b) { closeModal(); setTimeout(() => svcModal(b.dataset.sv), 60); } }),
  actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, myRole() !== 'viewer' && { label: '＋ Servicio', fn: () => setTimeout(() => svcModal(), 60) }].filter(Boolean)
});
function goalsModal() {
  const ad = isAdmin() || has('meta');
  const row = g => { const left = Math.max(0, (g.target || 0) - (g.saved || 0)), r = gRate(g); return `<div class="goal">${li(ad ? 'goal-edit' : 'noop', g.id, g.emoji || '🎯', esc(g.name), `${pc((g.saved || 0) / (g.target || 1))} · faltan ${gFmt(left, g)}${gCur(g) !== 'ARS' && r ? ' (≈ ' + fmt(left * r) + ')' : ''}`, gFmt(g.saved || 0, g))}<div class="bar thin"><i style="width:${Math.min(100, (g.saved || 0) / (g.target || 1) * 100)}%;background:var(--accent)"></i></div>${goalPlan(g) ? `<div class="mut sm plan">${goalPlan(g)}</div>` : ''}</div>`; };
  const done = g => (g.saved || 0) >= (g.target || 1), late = g => !done(g) && g.due && g.due < curMonth();
  const act = store.goals.filter(g => !done(g) && !late(g)), hist = store.goals.filter(g => done(g) || late(g));
  const hrow = g => `<div class="goal">${li(ad ? 'goal-edit' : 'noop', g.id, done(g) ? '✅' : '⏰', esc(g.name), `${done(g) ? 'Alcanzada' : 'No alcanzada · ' + pc((g.saved || 0) / (g.target || 1))}${g.due ? ' · ' + esc(monthLabel(g.due)) : ''}`, gFmt(g.saved || 0, g))}</div>`;
  openModal({ title: '🎯 Metas de ahorro', body: VB(act.length, 'meta', ['meta', 'metas']) + (act.length ? `<div class="${VC('meta')}" ${VA('meta')}>` : '') + (act.map(row).join('') || (hist.length ? '' : empty('🎯', 'Sin metas todavía', 'Creá una meta (colchón, viaje, mudanza) y seguí cuánto falta.'))) + (act.length ? '</div>' : '') + (hist.length ? `<h3 class="sub">Historial</h3>${hist.map(hrow).join('')}` : ''), actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, ad && { label: '＋ Nueva meta', fn: () => { setTimeout(() => goalModal(), 60); } }].filter(Boolean) });
}
function goalModal(id) {
  const old = findIt('goals', id), g = old || { id: uid(), name: '', emoji: '🎯', target: '', saved: 0, due: '', cur: 'ARS', rate: '' };
  let cur0 = gCur(g);
  openModal({
    title: old ? 'Editar meta' : 'Nueva meta',
    body: `<div class="two">${fld('Nombre', inp('name', g.name, 'placeholder="Colchón, viaje, mudanza…"'))}${fld('Emoji', inp('emoji', g.emoji, 'maxlength="4"'))}</div>` + fld('Moneda', chips('cur', [['ARS', '$ Pesos'], ['USD', 'US$'], ['EUR', '€'], ['BRL', 'R$']], cur0), 'Si la cambiás, los montos se convierten con la cotización.') + `<div data-sec="rt" class="${cur0 === 'ARS' ? 'hid' : ''}">${fld('Cotización (pesos por 1)', numInp('rate', g.rate || (cur0 === 'USD' ? Math.round(rateOf(fxT()) || 0) || '' : ''), 'Ej: 1500'))}</div>` + fld('Monto a juntar', numInp('target', g.target, '0')) + fld('Ya ahorrado', numInp('saved', g.saved || '', '0')) + fld('Sumar al ahorro ahora', numInp('add', '', '0'), 'Se suma a lo ya ahorrado. Usalo cada vez que apartás plata para esta meta.') + sw('pv', pvOn(old), PVL) + fld('Fecha objetivo (opcional)', `<input type="month" name="due" value="${esc(g.due || '')}">`, 'Con la fecha te digo cuánto juntar por mes y por persona.'),
    onOpen: el => el.addEventListener('chip', ev => {
      if (ev.target.dataset.name !== 'cur') return; const nw = gc(el, 'cur'), rt = el.querySelector('[name=rate]'), oldR = cur0 === 'ARS' ? 1 : num(rt.value);
      el.querySelector('[data-sec=rt]').classList.toggle('hid', nw === 'ARS');
      if (nw === 'USD' && !num(rt.value)) rt.value = Math.round(rateOf(fxT()) || 0) || '';
      const newR = nw === 'ARS' ? 1 : num(rt.value);
      if (oldR && newR && cur0 !== nw) { ['target', 'saved'].forEach(n => { const f = el.querySelector(`[name=${n}]`), v = num(f.value); if (v) f.value = String(Math.round(v * oldR / newR * 100) / 100).replace('.', ','); }); }
      else if (cur0 !== nw && (num(el.querySelector('[name=target]').value))) toast('Poné la cotización y volvé a elegir la moneda para convertir');
      cur0 = nw;
    }),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(g.name, () => rmItem('goals', g.id)) }, { label: 'Guardar', fn: el => { const t = num(gv(el, 'target')); if (!t) { toast('Poné el monto de la meta'); return false; } const cu = gc(el, 'cur') || 'ARS'; saveItem('goals', { ...g, name: gv(el, 'name').trim() || 'Meta', emoji: gv(el, 'emoji').trim() || '🎯', cur: cu, rate: cu === 'ARS' ? '' : num(gv(el, 'rate')), target: t, saved: num(gv(el, 'saved')) + num(gv(el, 'add')), due: gv(el, 'due') }); setTimeout(goalsModal, 80); } }].filter(Boolean)
  });
}
function debtsModal() {
  const ad = isAdmin() || has('deuda'), dl = store.debts.filter(d => !d.settle && (!d.priv || isAdmin() || d.cb === session.email)), open = dl.filter(d => (d.paid || 0) < d.amt);
  const nets = Object.fromEntries(PIDS().map(i => [i, 0])); open.forEach(d => { const r = d.amt - (d.paid || 0), ot = PIDS().filter(i => i !== d.from), to = d.to && d.to !== d.from && PIDS().includes(d.to) ? [d.to] : ot; if (nets[d.from] !== undefined) nets[d.from] += r; to.forEach(i => { nets[i] -= r / to.length; }); }); const net = Object.values(nets).some(x => Math.abs(x) > 0.5) ? 1 : 0;
  openModal({
    title: '🤝 Deudas entre ustedes',
    body: (open.length ? `<div class="card sum"><div class="mut">Saldo neto</div><div class="big">${net === 0 ? 'Están a mano' : ''}</div>${net === 0 ? '' : PIDS().filter(i => Math.abs(nets[i]) > 0.5).map(i => `<div class="mut">${dot(i)} ${personName(i)}: ${nets[i] > 0 ? 'le deben ' : 'debe '}<b>${fmt(Math.abs(nets[i]))}</b></div>`).join('')}</div>` : '') +
      VB(dl.length, 'deuda', ['deuda', 'deudas']) + (dl.length ? `<div class="${VC('deuda')}" ${VA('deuda')}>` : '') + (dl.map(d => '<div class="vc">' + li(ad ? 'debt-edit' : 'noop', d.id, (d.paid || 0) >= d.amt ? '✅' : (d.priv ? '🔒' : '🤝'), esc(d.desc || 'Préstamo'), `${personName(d.from)} prestó · devuelto ${fmt(d.paid || 0)} de ${fmt(d.amt)}${curTag(d)}${d.date ? ' · ' + esc(dm(d.date)) : ''}`, fmt(Math.max(0, d.amt - (d.paid || 0)))) + '</div>').join('') || empty('🤝', 'Sin deudas', 'Anotá lo que se prestan para no perder la cuenta.')) + (dl.length ? '</div>' : ''),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, ad && { label: '＋ Nueva', fn: () => { setTimeout(() => debtModal(), 60); } }].filter(Boolean)
  });
}
function debtModal(id) {
  const old = findIt('debts', id), d = old || { id: uid(), from: 'A', amt: '', desc: '', date: todayStr(), paid: 0 };
  openModal({
    title: old ? 'Editar deuda' : 'Nueva deuda',
    body: fld('¿Quién prestó?', chips('from', pch(), d.from)) + (PIDS().length > 2 ? fld('¿A quién?', chips('to', [['', 'A todos'], ...pch()], d.to || '')) : '') + fld('Concepto', inp('desc', d.desc, 'placeholder="Préstamo, adelanto, cuota que pagó…"')) + curSel(d.cur, d.rate, curAmt(d), 'Monto') + fld('Ya devolvió (en esa moneda)', numInp('paid', d.cur && d.cur !== 'ARS' && d.rate ? Math.round((d.paid || 0) / d.rate * 100) / 100 || '' : d.paid || '', '0')) + fld('Fecha', `<input type="date" name="date" value="${esc(d.date || '')}">`) + sw('pv', pvOn(old), PVL),
    onOpen: curBind,
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(d.desc, () => rmItem('debts', d.id)) }, old && { label: 'Saldada', cls: 'sec', fn: () => { saveItem('debts', { ...d, paid: d.amt }); setTimeout(debtsModal, 80); } }, { label: 'Guardar', fn: el => { const a0 = num(gv(el, 'amt')); if (!a0) { toast('Poné un monto'); return false; } const cx = readCur(el); if (!cx) return false; const a = Math.round(a0 * cx.rate * 100) / 100, pd0 = Math.min(a0, num(gv(el, 'paid'))); saveItem('debts', { ...d, from: gc(el, 'from') || 'A', to: gc(el, 'to') || '', desc: gv(el, 'desc').trim() || 'Préstamo', amt: a, cur: cx.cur, rate: cx.rate, amt0: a0, paid: Math.round(pd0 * cx.rate * 100) / 100, date: gv(el, 'date') }); setTimeout(debtsModal, 80); } }].filter(Boolean)
  });
}
function acctsModal() {
  const L = store.mine.filter(x => x.k === 'accts'), pOf = x => PIDS().find(i => emailOf(i) && String(emailOf(i)).toLowerCase() === String(x.own).toLowerCase()) || 'B', tot = p => L.filter(x => pOf(x) === p).reduce((s, x) => s + (x.bal || 0), 0);
  const blk = p => `<h3 class="sub">${dot(p)} ${personName(p)} · ${fmt(tot(p))}</h3>` + (L.filter(x => pOf(x) === p).map(x => li(x.own === myMail() ? 'acct-edit' : 'noop', x.id, x.pv === false ? '🏦' : '🔒', esc(x.name), 'actualizado ' + esc(dm(x.d)) + (x.pv === false ? ' · visible para todos' : ' · privada'), fmt(x.bal || 0))).join('') || '<p class="mut sm">Sin cuentas visibles.</p>');
  openModal({ title: '🏦 Cuentas y ahorros', body: `<p class="mut sm">Ves las tuyas y las que la otra persona eligió compartir.</p><div class="card sum"><div class="mut">Total que ves</div><div class="big">${fmt(PIDS().reduce((q, i) => q + tot(i), 0))}</div></div>` + PIDS().map(blk).join(''), actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, myRole() !== 'viewer' && { label: '＋ Cuenta', fn: () => setTimeout(() => acctModal(), 60) }].filter(Boolean) });
}
function acctModal(id) {
  const old = store.mine.find(x => x.k === 'accts' && x.id === id), x = old || { id: uid(), name: '', bal: '' };
  openModal({
    title: old ? 'Actualizar saldo' : 'Nueva cuenta',
    body: fld('Nombre', inp('name', x.name, 'placeholder="Banco, billetera, efectivo, ahorro…"')) + fld('Saldo hoy', numInp('bal', x.bal, '0'), 'Anotalo vos a mano cada tanto: la app no se conecta al banco.') + sw('pv', old ? old.pv !== false : true, '🔒 Privada: solo la veo yo (ni el administrador)'),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(x.name, () => { backend.mineDel(x.id); setTimeout(acctsModal, 80); }) }, { label: 'Guardar', fn: el => { Promise.resolve(backend.mineSet({ id: x.id, k: 'accts', own: myMail(), pv: gb(el, 'pv'), name: gv(el, 'name').trim() || 'Cuenta', bal: num(gv(el, 'bal')), d: todayStr() })).catch(e => { console.error(e); toast('No se pudo guardar'); }); setTimeout(acctsModal, 80); } }].filter(Boolean)
  });
}

function copyTxt(v, what) {
  const ok = () => toast((what || 'Dato') + ' copiado');
  const fb = () => { try { const t = document.createElement('textarea'); t.value = v; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); ok(); } catch (e) { toast('No se pudo copiar'); } };
  try { navigator.clipboard.writeText(v).then(ok, fb); } catch (e) { fb(); }
}
function banksModal() {
  if (backend.legajoStart) backend.legajoStart();
  const L = store.mine.filter(x => x.k === 'banks'), pOf = x => PIDS().find(i => emailOf(i) && String(emailOf(i)).toLowerCase() === String(x.own).toLowerCase()) || 'B';
  const cp = (lbl, v) => v ? `<div class="bkr"><span><small class="mut">${lbl}</small><b>${esc(v)}</b></span><button class="chp" data-cp="${esc(v)}" data-w="${lbl}">📋 Copiar</button></div>` : '';
  const card = x => `<div class="card bk"><div class="bkh"><b>${esc(x.name)}</b>${x.who ? `<small class="mut"> · ${esc(x.who)}</small>` : ''}${x.pv === false ? '' : ' <small class="mut">🔒</small>'}${x.own === myMail() ? `<button class="chp" data-bk="${esc(x.id)}">✏️</button>` : ''}</div>${cp('Alias', x.alias)}${cp('CBU', x.cbu)}</div>`;
  const blk = p => { const a = L.filter(x => pOf(x) === p); return a.length ? `<h3 class="sub">${dot(p)} ${personName(p)}</h3>` + a.map(card).join('') : ''; };
  const LG = (store.legajo || []).filter(x => x.alias || x.cbu), lgc = x => `<div class="card bk"><div class="bkh"><b>${esc(x.name || x.mail)}</b>${x.bank ? `<small class="mut"> · ${esc(x.bank)}</small>` : ''}</div>${cp('Alias', x.alias)}${cp('CBU', x.cbu)}</div>`;
  const body = (PIDS().map(blk).join('') || '<p class="mut sm">Todavía no hay ninguno. Cargá un banco con su alias o CBU.</p>') + (LG.length ? '<h3 class="sub">📇 Del legajo</h3>' + LG.map(lgc).join('') : '');
  openModal({
    title: '📋 Alias y CBU', body: body + '<p class="mut sm">Tocá Copiar y pegalo en tu banco para transferir.</p>',
    onOpen: el => el.addEventListener('click', e => { const c = e.target.closest('[data-cp]'); if (c) { copyTxt(c.dataset.cp, c.dataset.w); return; } const b = e.target.closest('[data-bk]'); if (b) { closeModal(); setTimeout(() => bankModal(b.dataset.bk), 60); } }),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, myRole() !== 'viewer' && { label: '＋ Banco', fn: () => setTimeout(() => bankModal(), 60) }].filter(Boolean)
  });
}
function bankModal(id) {
  const old = store.mine.find(x => x.k === 'banks' && x.id === id), x = old || { id: uid(), name: '', alias: '', cbu: '', who: '' };
  openModal({
    title: old ? 'Editar banco' : 'Nuevo banco',
    body: fld('Banco o billetera', inp('name', x.name, 'placeholder="Banco, Mercado Pago…"')) + fld('Alias', inp('alias', x.alias, 'placeholder="mi.alias" autocapitalize="off" autocomplete="off"')) + fld('CBU / CVU', inp('cbu', x.cbu, 'placeholder="22 números" inputmode="numeric" autocomplete="off"')) + fld('Titular (opcional)', inp('who', x.who, 'placeholder="Nombre"')) + sw('pv', old ? old.pv !== false : false, '🔒 Privado: solo lo veo yo'),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(x.name, () => { backend.mineDel(x.id); setTimeout(banksModal, 80); }) }, { label: 'Guardar', fn: el => { const cbu = gv(el, 'cbu').replace(/\s+/g, ''), al = gv(el, 'alias').trim(); if (!al && !cbu) { toast('Cargá el alias o el CBU'); return false; } if (cbu && !/^\d{22}$/.test(cbu)) { toast('El CBU/CVU tiene 22 números'); return false; } Promise.resolve(backend.mineSet({ id: x.id, k: 'banks', own: myMail(), pv: gb(el, 'pv'), name: gv(el, 'name').trim() || 'Banco', alias: al, cbu, who: gv(el, 'who').trim(), d: todayStr() })).catch(e => { console.error(e); toast('No se pudo guardar'); }); setTimeout(banksModal, 80); } }].filter(Boolean)
  });
}
const legCp = (lbl, v) => v ? `<div class="bkr"><span><small class="mut">${lbl}</small><b>${esc(v)}</b></span><button class="chp" data-cp="${esc(v)}" data-w="${lbl}">📋 Copiar</button></div>` : '';
function legajoModal() {
  if (backend.legajoStart) backend.legajoStart();
  const L = (store.legajo || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
  const card = x => `<div class="card bk"><div class="bkh"><b>${esc(x.name || x.mail)}</b>${x.bank ? `<small class="mut"> · ${esc(x.bank)}</small>` : ''}<button class="chp" data-lg="${esc(x.id)}">✏️</button></div>${x.mail ? `<small class="mut">✉️ ${esc(x.mail)}</small> ` : ''}${x.tel ? `<small class="mut">📞 ${esc(x.tel)}</small> ` : ''}${x.bday ? `<small class="mut">🎂 ${esc(dm(x.bday))}</small>` : ''}${legCp('Alias', x.alias)}${legCp('CBU', x.cbu)}${x.dni ? `<small class="mut">DNI ${esc(x.dni)}</small> ` : ''}${x.note ? `<p class="mut sm">${esc(x.note)}</p>` : ''}</div>`;
  openModal({
    title: '📇 Legajo de personas', body: `<p class="mut sm">Tus contactos quedan guardados en tu usuario: los elegís al armar un perfil nuevo y ya traen sus datos.</p>` + (L.map(card).join('') || '<p class="mut sm">Todavía no hay nadie. Se cargan solos al agregar personas a un perfil, o con ＋ Persona.</p>'),
    onOpen: el => el.addEventListener('click', e => { const c = e.target.closest('[data-cp]'); if (c) { copyTxt(c.dataset.cp, c.dataset.w); return; } const b = e.target.closest('[data-lg]'); if (b) { closeModal(); setTimeout(() => legajoEdit(b.dataset.lg), 60); } }),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }, { label: '＋ Persona', fn: () => setTimeout(() => legajoEdit(), 60) }]
  });
}
function legajoEdit(id) {
  const old = (store.legajo || []).find(x => x.id === id), x = old || { id: uid() };
  openModal({
    title: old ? 'Editar persona' : 'Nueva persona',
    body: fld('Nombre', inp('name', x.name || '', 'placeholder="Nombre"')) + fld('Mail de Google', `<input type="text" inputmode="email" name="mail" value="${esc(x.mail || '')}" placeholder="nombre@gmail.com" autocapitalize="off">`) + `<div class="two">${fld('Teléfono', `<input type="tel" inputmode="tel" name="tel" value="${esc(x.tel || '')}">`)}${fld('Cumpleaños', `<input type="date" name="bday" value="${esc(x.bday || '')}">`)}</div>` + fld('Banco', inp('bank', x.bank || '', 'placeholder="Banco o billetera"')) + fld('Alias', inp('alias', x.alias || '', 'autocapitalize="off" autocomplete="off"')) + fld('CBU / CVU', inp('cbu', x.cbu || '', 'inputmode="numeric" autocomplete="off"')) + fld('DNI (opcional)', inp('dni', x.dni || '', 'inputmode="numeric"')) + fld('Notas', inp('note', x.note || '', '')),
    actions: [old && { label: 'Borrar', cls: 'danger', fn: () => askDel(x.name || x.mail, () => { backend.legajoDel(x.id); setTimeout(legajoModal, 80); }) }, {
      label: 'Guardar', fn: el => {
        const cbu = gv(el, 'cbu').replace(/\s+/g, ''), mail = gv(el, 'mail').trim().toLowerCase(), name = gv(el, 'name').trim();
        if (!name && !mail) { toast('Poné al menos un nombre'); return false; } if (mail && !/^\S+@\S+\.\S+$/.test(mail)) { toast('Mail inválido'); return false; } if (cbu && !/^\d{22}$/.test(cbu)) { toast('El CBU/CVU tiene 22 números'); return false; }
        Promise.resolve(backend.legajoSet({ ...x, name, mail, tel: gv(el, 'tel').trim(), bday: gv(el, 'bday'), bank: gv(el, 'bank').trim(), alias: gv(el, 'alias').trim(), cbu, dni: gv(el, 'dni').trim(), note: gv(el, 'note').trim() })).catch(e => { console.error(e); toast('No se pudo guardar'); }); setTimeout(legajoModal, 80);
      }
    }].filter(Boolean)
  });
}
function legajoPut(mail, name, tel, bday) {
  try { if (!backend.legajoSet || !mail) return; const m = String(mail).toLowerCase(), o = (store.legajo || []).find(x => x.mail === m) || { id: uid(), mail: m }; backend.legajoSet({ ...o, name: name || o.name || '', tel: tel || o.tel || '', bday: bday || o.bday || '' }); } catch (e) { console.error(e); }
}
function exportCSV() {
  const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"', rows = [['Tipo', 'Fecha/Mes', 'Concepto', 'Categoría', 'Quién', 'Monto']], ev = store.type === 'event', pn = id => (store.people.find(p => p.id === id) || {}).name || '';
  if (ev) store.items.forEach(i => rows.push(['Gasto', (S().days || [])[i.day] || 'Todos', i.desc, i.cat || '', pn(i.paidBy), i.amt]));
  else { store.incomes.forEach(i => rows.push(['Ingreso' + (i.rep === 'monthly' ? ' mensual' : ''), i.m, i.desc, '', personName(i.p), i.amt])); store.fixed.forEach(f => rows.push(['Fijo' + (f.n ? ' (' + f.n + ' cuotas)' : ' mensual'), f.from || '', f.desc, '', f.kind === 'comun' ? 'Los dos' : personName(f.p), f.amt])); store.vars.forEach(v => rows.push(['Variable', v.date, v.desc, v.cat || '', v.kind === 'comun' ? personName(v.paidBy === 'C' ? 'A' : v.paidBy) : personName(v.p), v.amt])); }
  const txt = '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'cuentas-' + todayStr() + '.csv'; document.body.appendChild(a); a.click(); a.remove(); toast('Archivo listo: abrilo con Excel');
}
function logModal() {
  const COLN = { incomes: 'un ingreso', fixed: 'un gasto fijo', vars: 'un gasto', people: 'una persona', items: 'un gasto', pays: 'un pago', goals: 'una meta', debts: 'una deuda' };
  const el = openModal({ title: '🕵️ Actividad', body: '<p class="mut">Cargando…</p>', actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }] });
  Promise.resolve(backend.getLog()).then(l => { el.querySelector('.sh-b').innerHTML = (l || []).map(e => { const d = new Date(e.t); return `<div class="lg"><small>${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</small> <b>${esc((e.who || '').split('@')[0])}</b> ${esc(e.act)} ${COLN[e.col] || ''} ${e.d ? '“' + esc(e.d) + '”' : ''}</div>`; }).join('') || '<p class="mut">Todavía no hay movimientos registrados.</p>'; }).catch(() => { el.querySelector('.sh-b').innerHTML = '<p class="mut">No se pudo cargar.</p>'; });
}

/* ---------- guía (wizard) ---------- */
let tour = null;
const ALL = ['owner', 'admin', 'editor', 'viewer'], AD = ['owner', 'admin'];
const TOUR_COUPLE = [
  { t: '👋 ¡Hola! Te muestro la app paso a paso. Soy tu guía y me adapto a lo que podés hacer vos.', te: '👋 ¡Hola! Tenés acceso de <b>colaborador</b>: cargás gastos y tickets. Te muestro cómo.', tv: '👋 ¡Hola! Tenés acceso de <b>solo ver</b>: mirás todo sin cambiar nada. Te muestro dónde.' },
  { s: '.hbm', r: AD, t: '☰ Menú de módulos: pasás de Cuentas a Compras (y a los que se sumen). Al lado ves tu nombre y el emoji de tu rol.' },
  { s: '.avt', t: '🙂 Tu perfil: tocá la foto para cambiar tu foto, tu nombre, tu color, tu saldo inicial, teléfono y cumple. Si no cargás nada, uso nombre y foto de tu cuenta de Google. Lo ve la otra persona también.' },
  { s: '.calb', t: '📅 Elegí el mes (con ‹ ›) o tocá para elegir un rango: un solo calendario, tocás el día de inicio y el de fin. Cada mes tiene sus ingresos y gastos.' },
  { s: '.curb', t: '💵 Tocá el $ para ver todo en dólares (y otra vez para volver). En dólares, mantenelo apretado para cargar el valor del día y la fecha: la app promedia tus cargas.' },
  { tab: 'resumen', s: '.bal', r: ['owner', 'admin', 'viewer'], t: '🏠 Inicio: ingresos, gastos y lo que te queda este mes. Tocá “Cuentas del mes” para ver cómo se calcula, paso a paso.' },
  { tab: 'resumen', s: '.qa', r: ['owner', 'admin', 'viewer'], t: '⚡ Atajos: cargá un gasto, ingreso o fijo, mirá pagos, metas, deudas, mandá el resumen por WhatsApp o exportá a Excel.', tv: '⚡ Atajos: reportes, WhatsApp y exportar a Excel.' },
  { tab: 'resumen', s: '.cfgt', r: ['owner', 'admin', 'viewer'], t: '✏️ Personalizá Inicio: tocá Editar (o mantené apretados los atajos) para ocultar, ordenar y elegir qué paneles ver. En los ingresos y gastos, deslizá una fila a la derecha para ajustar el monto y a la izquierda para borrar.' },
  { tab: 'resumen', r: ['owner', 'admin', 'viewer'], t: '🤝 Quién le debe a quién: en Inicio, suma mes a mes lo que cada uno puso de su bolsillo contra lo que le tocaba. Registrás los pagos entre ustedes y queda a mano.' },
  { tab: 'resumen', s: '.priv', r: ALL, t: '🔒 Mi espacio privado: lo que cargues con el candado 🔒 lo ves solo vos, ni el administrador. No suma a lo común. Ahí van tus ingresos, gastos, cuentas y ahorros propios.' },
  { tab: 'ingresos', s: '[data-k=ingresos]', r: ['owner', 'admin', 'viewer'], t: '💵 Ingresos: lo que cobra cada uno. Elegí 🍪 Eventual (entra cuando pasa: ventas, changas), 🔁 Fijo mensual (con fin opcional) o 🧩 En cuotas. Podés cargar en cualquier moneda.', tv: '💵 Ingresos: lo que cobra cada uno. Acá solo mirás.' },
  { tab: 'gastos', s: '[data-k=gastos]', t: '🧾 Gastos: fijos (alquiler, luz) y variables (súper). Mensuales o en cuotas, con aumentos y día de vencimiento, en cualquier moneda (dólar, euro, real…). Adjuntá la factura de cada mes (queda en un historial) y el cupón de pago.', te: '🧾 Gastos: cargá tus gastos variables con su ticket y marcá los fijos como pagados. Editás solo lo que cargaste vos.', tv: '🧾 Gastos: mirás los gastos y sus comprobantes.' },
  { tab: 'gastos', s: '.selb', r: ['owner', 'admin', 'editor'], t: '☑️ Seleccionar: elegí varios gastos, fijos o ingresos y aplicá algo a todos juntos: marcar pagados, cambiar categoría, quitar pagos o eliminar.' },
  { tab: 'reportes', s: '[data-k=reportes]', r: ['owner', 'admin', 'viewer'], t: '📊 Reportes: presupuestos por categoría con aviso al pasarte, quién gastó de más y los últimos meses.' },
  { tab: 'mas', s: '[data-k=mas]', t: '⚙️ Más: tus metas y deudas, exportar a Excel, apariencia y el menú ⚙️ Parámetros con toda la configuración.', te: '⚙️ Más: exportar a Excel, apariencia, esta guía y cerrar sesión.', tv: '⚙️ Más: metas, deudas, exportar, apariencia y esta guía.' },
  { tab: 'mas', s: '.pfb', t: '💞 Perfiles: tocá uno para cambiar (siempre 4 por fila). Mantené apretado: se activa el modo edición, tocás para elegir varios, los arrastrás para ordenarlos y los soltás sobre 📦 (archivar) o 🗑️ (eliminar). Abajo, “Ver historial” con C = completados, A = archivados y E = eliminados: tocá la letra para ver cuáles son.' },
  { tab: 'mas', s: '[data-act=m-goals]', r: ['owner', 'admin', 'viewer'], t: '🎯 Metas de ahorro: cuánto falta y cuánto juntar por mes. 🤝 Deudas: quién le prestó a quién.' },
  { tab: 'mas', s: 'details.par summary', r: AD, par: 1, t: '⚙️ Parámetros: acá está toda la configuración (reparto, nombres, saldo inicial con varias cuentas y monedas, privacidad, presupuestos, accesos, actividad y respaldo). Desde los roles le das a cada uno permiso para casi todo. Queda plegado para que Más se vea limpio.' },
  { tab: 'mas', s: '[data-act=m-reparto]', r: AD, par: 1, t: '🧮 Cómo repartimos: proporcional al ingreso, mitad y mitad, % fijo o monto fijo por persona. Sumá más personas desde “Nombres y textos”, o dejá “Solo yo” si lo usás solo.' },
  { tab: 'mas', s: '[data-act=m-share]', r: ['owner'], par: 1, t: '👥 Personas, roles y permisos: cargás a cada persona con nombre y mail y le mandás la invitación (se abre tu mail con el mensaje listo). Creás roles con el nombre que quieras y elegís, ítem por ítem, qué puede ver, cargar, editar o borrar.' },
  { tab: 'mas', s: '[data-act=m-log]', r: AD, par: 1, t: '🕵️ Actividad: quién cargó, editó o borró cada cosa.' },
  { s: '.hbm', r: AD, t: '🛒 En ☰ está el módulo Compras (también en viajes y eventos). Vos decidís quién lo usa: en Más → Compartir, cada rol tiene su tilde “compras y comidas” (ver, cargar, editar, eliminar). Lista del súper con precios de Changomas, menú de la semana y ticket por foto: sacás una o varias fotos y la app lee los productos, descuentos y el total.' },
  { s: '#wand', t: '🪄 Esta varita te vuelve a mostrar la guía cuando quieras. ¡Listo!' }
];
const TOUR_EVENT = [
  { t: '👋 ¡Hola! Te muestro cómo armar un evento o viaje, paso a paso.', te: '👋 ¡Hola! Tenés acceso de <b>colaborador</b>: cargás gastos y tickets del evento.', tv: '👋 ¡Hola! Tenés acceso de <b>solo ver</b>: mirás gastos y saldos.' },
  { s: '.calb', t: '📅 Tu período. Cambiás de perfil (o creás uno nuevo) desde Más, arriba de todo.' },
  { s: '.hbm', r: AD, t: '🛒 En ☰ también está Compras para el evento: lista, stock, menú y ticket por foto. El gasto queda cargado con quién pagó. Quién puede usarlo lo definís en los roles (“compras y comidas”).' },
  { s: '.curb', t: '💵 Tocá el $ para ver todo en dólares. En dólares, mantenelo apretado para cargar el valor del día.' },
  { tab: 'personas', s: '[data-k=personas]', t: '👥 Personas: agregá a todos (no necesitan cuenta) y tildá qué días estuvo cada uno.', te: '👥 Personas: quiénes van y qué días.', tv: '👥 Personas: quiénes van y qué días.' },
  { tab: 'gastos', s: '[data-k=gastos]', t: '🧾 Gastos: cada compra, quién pagó, qué día y quiénes consumieron. Podés cargar en otra moneda (dólares) con su cotización y adjuntar el ticket.', te: '🧾 Gastos: cargá tus compras con ticket. Editás solo lo que cargaste vos.', tv: '🧾 Gastos: mirás las compras y tickets.' },
  { tab: 'saldos', s: '[data-k=saldos]', t: '⚖️ Saldos: quién le paga a quién. Marcá los pagos con comprobante y mandá el reporte por WhatsApp.', tv: '⚖️ Saldos: quién le paga a quién.' },
  { tab: 'mas', s: '[data-k=mas]', t: '⚙️ Más: exportar a Excel y el menú ⚙️ Parámetros (fechas, nombres, accesos, actividad y “Terminar” para guardarlo en el historial).', te: '⚙️ Más: exportar a Excel, apariencia y esta guía.', tv: '⚙️ Más: exportar a Excel, apariencia y esta guía.' },
  { tab: 'mas', s: '[data-act=m-share]', r: ['owner'], par: 1, t: '👥 Personas, roles y permisos: cargás a cada amigo con nombre y mail, le mandás la invitación y elegís qué puede ver o cargar (o creás un rol propio).' },
  { s: '#wand', t: '🪄 Esta varita te vuelve a mostrar la guía cuando quieras. ¡Listo!' }
];

// ===== Guía por módulo: se muestra sola la primera vez que entrás y después con la varita 🪄 =====
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__ip = e; });
const WZ = {
  'a:resumen': [{ t: '🏠 <b>Inicio</b>: el resumen del mes. Arriba ves cuánto entró, cuánto salió y cuánto queda.' }, { s: '.calb', t: '📅 Acá cambiás de mes o elegís un rango de fechas.' }, { s: '.qa', t: '⚡ Atajos para cargar rápido. Mantené apretado uno para moverlo, o agregá y sacá los que quieras.' }, { s: '[data-act=inicio-cfg]', t: '🧩 Elegí qué paneles ver y en qué orden.' }],
  'a:ingresos': [{ t: '💵 <b>Ingresos</b>: todo lo que cobra cada persona. De acá sale el reparto de los gastos.' }, { s: '.fab', t: '＋ Agregá un ingreso. Elegís con un ícono cada cuánto entra: <b>1️⃣ eventual</b> (una sola vez), <b>🔁 fijo mensual</b> (se repite solo con el monto del mes pasado) o <b>➗ en cuotas</b> (se divide en meses). La <b>i</b> de al lado lo explica.' }, { s: '[data-act=inc-imp]', t: '📄 Cargá un recibo de sueldo o el extracto del banco (foto, PDF, CSV o Excel). Ves lo que encontró y confirmás antes de guardar.' }, { t: '⏸ En un fijo mensual, “Pausar meses” saca ese mes (ej. enero sin cobrar). Si cambiás el monto, vale desde ese mes en adelante.' }, { t: '👆 Deslizá una fila: a la derecha ajustás el monto, a la izquierda la borrás. Mantenela apretada para moverla.' }],
  'a:gastos': [{ t: '🧾 <b>Gastos</b>: lo que se gasta en el mes.' }, { s: '.fab', t: '＋ Cargá un gasto: monto, categoría, quién pagó y a quién le toca. Podés adjuntar el ticket. Los íconos son: <b>1️⃣</b> una sola vez, <b>🔁</b> se repite todos los meses, <b>➗</b> en cuotas.' }, { t: '📌 Arriba alternás entre gastos <b>variables</b> (del día a día) y <b>fijos</b> (alquiler, cuotas, servicios).' }, { t: '✅ En los fijos marcás cuáles ya pagaste. Los que faltan quedan resaltados.' }, { t: '👆 Deslizá una fila para ajustar o borrar. Mantenela apretada para reordenar.' }],
  'a:servicios': [{ t: '💡 <b>Servicios</b>: luz, gas, internet y lo que pagues todos los meses.' }, { s: '.svsum', t: '🎨 Los cuadros muestran cuántos están en deuda, por pagar, para revisar o al día. Tocá uno para filtrar.' }, { s: '[data-act=svc-new]', t: '＋ Agregá un servicio: elegís el proveedor, ponés el número de cliente (o escaneás la factura) y listo.' }, { t: '👇 Tocá un servicio para ver <b>Pagar</b>, <b>Comprobante</b> (foto o PDF) y <b>Pagué</b>. Siempre te digo de dónde sale cada estado.' }],
  'a:reportes': [{ t: '📊 <b>Reportes</b>: adónde se va la plata, por categoría y por persona.' }, { t: '📆 Cambiás el período arriba. Cuanto más cargues, más útil es.' }],
  'a:mas': [{ t: '⚙️ <b>Más</b>: todo lo demás está acá, en grupos que se abren y se cierran.' }, { t: '👥 <b>Compartir</b>: invitás a otra persona con su mail y elegís qué puede ver o cargar.' }, { t: '🔒 <b>Privacidad</b>: lo que marques como privado lo ve solo su dueño.' }, { t: '🧭 <b>Pestañas</b>: elegí cuáles ver abajo y en qué orden.' }, { t: '📲 <b>Instalar como app</b> y 🪄 esta guía, cuando quieras.' }],
  'e:personas': [{ t: '👥 <b>Personas</b>: sumá a todos los que van. No necesitan cuenta.' }, { t: '📅 Tildá qué días estuvo cada uno, así el reparto es justo.' }],
  'e:gastos': [{ t: '🧾 <b>Gastos</b>: cada compra, quién pagó y quiénes consumieron. Podés adjuntar el ticket.' }],
  'e:saldos': [{ t: '⚖️ <b>Saldos</b>: quién le paga a quién. Marcá los pagos con comprobante.' }],
  'e:mas': [{ t: '⚙️ <b>Más</b>: exportar, apariencia, accesos y “Terminar” para guardar el evento.' }],
  'c:falta': [{ t: '📝 <b>Para comprar</b>: lo que hay que comprar.' }, { s: '.csearch, input[placeholder^="Anotar"]', t: '✍️ Anotá algo que falta, escribiendo o con el 🎤 (podés decir varias cosas juntas).' }, { s: '.cpills', t: '🏪 Arriba filtrás por tienda o proveedor. “＋ Proveedor” suma uno nuevo.' }, { t: '🛍️ “Elegir tienda y armar la lista”: tildás, cambiás cantidad y precio antes de ir. Después “Registrar compra”: elegís si carga stock, gasto o ambos.' }, { t: '🔁 Si hay otra marca del mismo tipo en casa, no te aparece como faltante.' }],
  'c:stock': [{ t: '📦 <b>Stock</b>: lo que hay en casa, por lugar.' }, { s: '.csrow', t: '🔍 Buscás un producto, o tocás 🗑️ para eliminar (podés deshacer).' }, { t: '＋ Para cargar: elegí el logo de la tienda, tocá el producto y suma uno, o usá “Cargar ticket”, “Dictar” o “Pegar lista”. Antes de confirmar ves una vista previa que podés editar.' }, { t: '➖➕ En cada fila subís o bajás la cantidad. Cuando baja del mínimo, pasa solo a Para comprar.' }],
  'c:precios': [{ t: '🏷️ <b>Precios</b>: comparás tiendas.' }, { s: '.mkhome, .mkhead', t: '🏪 Tocá el logo de una tienda para ver su lista. Mantenelo apretado para moverla.' }, { t: '🔍 Buscás por nombre o por categoría, y tildás lo que querés en tu lista.' }, { t: '🔄 “Actualizar” baja los precios del día. Son precios de la web, no de góndola.' }],
  'c:ajustes': [{ t: '⚙️ <b>Ajustes</b>: acá ordenás las categorías de abajo y elegís cuáles ver.' }, { t: '↕️ Mantené apretada una categoría y arrastrala.' }],
  'm:semana': [{ t: '📅 <b>Semana</b>: armás el menú de cada día.' }, { t: '🍲 Elegís un plato por comida. Lo que falte para cocinarlo se suma a Para comprar.' }],
  'm:platos': [{ t: '🍲 <b>Platos</b>: tus recetas con sus ingredientes.' }, { t: '＋ Creá un plato, sumale productos y después lo usás en la semana.' }],
  'm:falta': [{ t: '🛒 <b>Para comprar</b>: lo que falta para cocinar el menú.' }, { t: '👆 Tildás lo que ya tenés y lo demás pasa a la lista de compras.' }]
};
const wzKey = () => { const c = document.querySelector('.ctab.on'); if (c) return (c.dataset.cmp === 'mt' ? 'm:' : 'c:') + c.dataset.k; const t = document.querySelector('.tabbar .tab.on[data-k]'); return t ? (store.type === 'event' ? 'e:' : 'a:') + t.dataset.k : ''; };
function wzGo(auto) { const k = wzKey(), st = WZ[k]; if (!st) { if (!auto) startTour(); return; } if (auto) { if (tour || modalEl || lsGet('cuentas-wz-' + k, false)) return; } lsSet('cuentas-wz-' + k, true); closeModal(); tour = { i: 0, wz: k, steps: st }; document.body.classList.add('touring'); tourGo(0); }
let wzT = 0; const wzAuto = () => { clearTimeout(wzT); wzT = setTimeout(() => { if (lsGet('cuentas-tour2-' + store.type + '-' + myRole(), false)) wzGo(true); }, 700); };
const stText = st => { const r = myRole(); return (r === 'editor' && st.te) || (r === 'viewer' && st.tv) || st.t; };
function startTour() { closeModal(); const av = tabsFor(store.type === 'event').map(x => x[0]); tour = { i: 0, steps: (store.type === 'event' ? TOUR_EVENT : TOUR_COUPLE).filter(x => (!x.tab || av.includes(x.tab)) && (!x.r || x.r.includes(myRole()))) }; document.body.classList.add('touring'); tourGo(0); }
function tourEnd() { tour = null; document.body.classList.remove('touring'); document.querySelectorAll('.tour-hl').forEach(e => e.classList.remove('tour-hl')); const t = $('tour'); if (t) t.remove(); }
function tourGo(i) {
  if (i < 0) i = 0; if (i >= tour.steps.length) return tourEnd();
  tour.i = i; const st = tour.steps[i];
  if (st.tab) { if (store.type === 'event') ui.evTab = st.tab; else ui.tab = st.tab; setUI(); render(); window.scrollTo(0, 0); } else tourApply();
}
function tourApply() {
  if (!tour) return; const st = tour.steps[tour.i], last = tour.i === tour.steps.length - 1;
  document.querySelectorAll('.tour-hl').forEach(e => e.classList.remove('tour-hl'));
  const dt = document.querySelector('details.par'); if (dt) dt.open = !!st.par;
  const tg = st.s ? document.querySelector(st.s) : null; if (tg) { tg.classList.add('tour-hl'); if (st.par) tg.scrollIntoView({ block: 'center' }); }
  let el = $('tour'); if (!el) { el = document.createElement('div'); el.id = 'tour'; document.body.appendChild(el); }
  const top = tg && tg.getBoundingClientRect().top < 220;
  el.className = tg ? '' : 'dim';
  el.innerHTML = `<div class="tour-b ${top ? 'ontop' : ''}"><div class="tour-t">${stText(st)}</div><div class="tour-n"><span class="mut">${tour.i + 1}/${tour.steps.length}</span><span class="sp"></span>${last ? '' : '<button class="lnk" data-tour="skip">Saltar</button>'}${tour.i ? '<button class="btn sm sec" data-tour="prev">Atrás</button>' : ''}<button class="btn sm" data-tour="next">${last ? '¡Listo!' : 'Siguiente'}</button></div></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (!b || !tour) return; const k = b.dataset.tour; if (k === 'skip') tourEnd(); else if (k === 'next') tourGo(tour.i + 1); else tourGo(tour.i - 1); });

/* ---------- arrastrar ---------- */
(() => {
  let timer = 0, pend = null, d = null;
  const QS = '.qt:not(.cfgt):not(.qadd):not(.qdone)';
  const kindOf = t => {
    const g = t.closest('.cfr[data-pk]'); if (g) return t.closest('.cgrip') ? { el: g, sel: '.cfr[data-pk]', par: g.parentNode, key: 'pn', instant: true } : null;
    if (modalEl) return null;
    const q = t.closest(QS); if (q && q.closest('[data-qa]') && !t.closest('[data-qx]')) return { el: q, sel: QS, par: q.parentNode, key: 'qa', instant: !!window.__qe };
    const l = t.closest('.li[data-id]'); if (l && SW_COL[l.dataset.act]) { const w = l.closest('.lw') || l; return { el: w, sel: w.classList.contains('lw') ? '.lw' : '.li[data-id]', par: w.parentNode, key: SW_COL[l.dataset.act] }; } return null;
  };
  const place = (x, y) => { const el = d.el; el.style.transform = ''; const r = el.getBoundingClientRect(); el.style.transform = `translate(${x - (r.left + r.width / 2)}px,${y - (r.top + r.height / 2)}px) scale(1.04)`; };
  const begin = () => { d = { ...pend.k, x: pend.x, y: pend.y, moved: false, x0: pend.x, y0: pend.y }; window.__drag = true; d.el.classList.add('floating'); if (!window.__qe) d.par.classList.add('wob'); d.el.style.pointerEvents = 'none'; place(d.x, d.y); if (navigator.vibrate) navigator.vibrate(15); };
  document.addEventListener('pointerdown', e => { clearTimeout(timer); pend = null; const k = kindOf(e.target); if (!k) return; pend = { k, x: e.clientX, y: e.clientY }; if (k.instant) return;
    timer = setTimeout(() => { if (!pend) return; if (pend.k.key === 'qa') { window.__qe = true; window.__sw = true; setTimeout(() => { window.__sw = false; }, 700); pend = null; render(); return; } begin(); }, 450); });
  document.addEventListener('pointermove', e => {
    if (!d) { if (!pend) return; const ds = Math.hypot(e.clientX - pend.x, e.clientY - pend.y); if (pend.k.instant && ds > 6) { pend.x = e.clientX; pend.y = e.clientY; begin(); } else if (ds > 10) clearTimeout(timer); if (!d) return; }
    d.x = e.clientX; d.y = e.clientY; if (Math.hypot(d.x - d.x0, d.y - d.y0) > 6) d.moved = true;
    const t = document.elementFromPoint(d.x, d.y), tg = t && t.closest(d.sel);
    if (tg && tg !== d.el && tg.parentNode === d.par) { const kids = [...d.par.children], i = kids.indexOf(d.el), j = kids.indexOf(tg); d.par.insertBefore(d.el, j < i ? tg : tg.nextSibling); }
    place(d.x, d.y);
  });
  const end = () => { clearTimeout(timer); pend = null; if (!d) return; const x = d; d = null; window.__drag = false; x.el.classList.remove('floating'); x.par.classList.remove('wob'); x.el.style.transform = ''; x.el.style.pointerEvents = '';
    if (!x.moved) { const g = SGRP[x.key]; if (g && (has(g + ':e') || has(g + ':d')) && !SEL.on) { const id = x.el.dataset.id || (x.el.querySelector('.li[data-id]') || {}).dataset?.id; if (id) { SEL.on = true; SEL.k = x.key; SEL.ids = { [id]: 1 }; window.__lpSel = Date.now(); selDecor(); } } return; }
    const ids = [...x.par.children].filter(c => c.matches(x.sel)).map(c => x.key === 'qa' ? c.dataset.act : x.key === 'pn' ? c.dataset.pk : (c.dataset.id || (c.querySelector('.li') || {}).dataset?.id)).filter(Boolean);
    if (x.key === 'qa') ui.qaO = [...ids, ...(ui.qaO || []).filter(k => !ids.includes(k))]; else if (x.key === 'pn') ui.pnO = ids; else ui.rowO = { ...(ui.rowO || {}), [x.key]: ids };
    setUI(); window.__sw = true; setTimeout(() => { window.__sw = false; }, 500); };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('touchmove', e => { if (window.__drag) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.li,.qt,.cfr')) e.preventDefault(); });
  document.addEventListener('click', e => {
    const x = e.target.closest('[data-qx]'); if (x) { e.stopPropagation(); e.preventDefault(); ui.qaH = [...(ui.qaH || []), x.dataset.qx]; setUI(); render(); return; }
    if (window.__qe && !modalEl) { const q = e.target.closest('[data-qa] .qt'); if (q && !q.classList.contains('qadd') && !q.classList.contains('qdone')) { e.stopPropagation(); e.preventDefault(); } }
  }, true);
})();

const SW_COL = { 'inc-edit': 'incomes', 'vr-edit': 'vars', 'fx-edit': 'fixed', 'caja-tap': 'cajas' };
function quickEdit(col, id) {
  const it = store[col].find(x => x.id === id); if (!it) return;
  openModal({ title: 'Ajustar monto', body: `<p class="mut">${esc(it.desc || '')}</p>` + fld('Monto', numInp('amt', it.amt, '0')) + fld('Nota (opcional)', inp('nota', it.nota || '', 'placeholder="Ej: menos la carne de mi hermano"')), actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const v = num(gv(el, 'amt')); if (!v) { toast('Poné un monto'); return false; } backend.upsert(col, { ...it, amt: v, nota: gv(el, 'nota').trim() }); } }] });
}
(() => { let sx = 0, sy = 0, tg = null, mv = false;
  document.addEventListener('touchstart', e => { const l = e.target.closest('.li'); tg = l && SW_COL[l.dataset.act] && !modalEl ? l : null; if (tg) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; mv = false; } }, { passive: true });
  document.addEventListener('touchmove', e => { if (!tg || window.__drag) return; const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy; if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { mv = true; tg.style.transform = `translateX(${Math.max(-90, Math.min(90, dx))}px)`; tg.style.background = dx > 0 ? 'color-mix(in srgb,var(--accent) 18%,var(--card))' : 'color-mix(in srgb,var(--bad) 18%,var(--card))'; } }, { passive: true });
  document.addEventListener('touchend', e => { if (!tg) return; const l = tg, dx = (e.changedTouches[0].clientX - sx); l.style.transform = ''; l.style.background = ''; tg = null; if (!mv || Math.abs(dx) < 70) return; window.__sw = true; setTimeout(() => { window.__sw = false; }, 500); const col = SW_COL[l.dataset.act], id = l.dataset.id; if (dx > 0) { if (has(SGRP[col] + ':e')) quickEdit(col, id); } else if (has(SGRP[col] + ':d')) { const it = store[col].find(x => x.id === id); askDel(it ? it.desc : '', () => backend.remove(col, id)); } }, { passive: true });
  document.addEventListener('click', e => { if (window.__sw) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
document.addEventListener('change', e => { const r = e.target.closest('[data-rng]'); if (!r) return; ui.rng = { ...(ui.rng || {}), [r.dataset.rng]: r.value }; setUI(); render(); });

/* ---------- acciones ---------- */
const ACT = {
  tab: t => { if (store.type === 'event') ui.evTab = t.dataset.k; else ui.tab = t.dataset.k; setUI(); render(); window.scrollTo(0, 0); },
  gtab: t => { ui.gtab = t.dataset.k; setUI(); render(); },
  mprev: () => { ui.rng = {}; ui.month = prevMonth(ui.month); setUI(); render(); },
  mnext: () => { let [y, m] = ui.month.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } ui.rng = {}; ui.month = y + '-' + String(m).padStart(2, '0'); setUI(); render(); },
  mnow: () => { ui.month = curMonth(); setUI(); render(); }, 'go-start': () => { if (typeof S().begin === 'string' && S().begin) { ui.rng = {}; ui.month = S().begin.slice(0, 7); setUI(); render(); } },
  profiles: () => historyModal(), mods: () => modsModal(), me: () => meModal(),
  'hist-q': t => profListModal(t.dataset.s),
  'prof-sw': t => { if (t.dataset.id !== store.activeId) backend.switchTo(t.dataset.id); else render(); },
  'sel-on': () => { SEL.on = true; SEL.k = selK(); SEL.ids = {}; selDecor(); }, 'sel-off': () => { SEL.on = false; SEL.ids = {}; selDecor(); },
  'sel-all': () => { const rs = [...document.querySelectorAll('.li[data-id]')].filter(r => SW_COL[r.dataset.act] === SEL.k); if (rs.length && rs.every(r => SEL.ids[r.dataset.id])) SEL.ids = {}; else rs.forEach(r => { SEL.ids[r.dataset.id] = 1; }); selDecor(); }, 'sel-do': t => selDo(t.dataset.a),
  'prof-new': () => newProfileModal(),
  fab: () => { const ev = store.type === 'event', t = ui._tab; if (ev) return t === 'personas' ? personModal() : itemModal(); if (t === 'ingresos') incomeModal(); else ui.gtab === 'vars' ? varModal() : fixedModal(); },
  addinc: () => incomeModal(), addfix: () => fixedModal(), addvar: () => varModal(), addpe: () => personModal(), addit: () => itemModal(),
  'inc-edit': t => incomeModal(t.dataset.id), 'fx-edit': t => (isAdmin() || has('fijo')) ? fixedModal(t.dataset.id) : fxPayModal(t.dataset.id), 'vr-edit': t => varModal(t.dataset.id), 'pe-edit': t => personModal(t.dataset.id), 'it-edit': t => itemModal(t.dataset.id), 'pe-det': t => personDetail(t.dataset.id),
  'inc-imp': () => impModal(),
  'inc-carry': () => carryModal(), 'caja-c0': () => cajaC0(), 'caja-start': () => startModal(), 'cj-order': () => cjModal(), 'amt-eye': () => { lsSet('cuentas-hideamt', !(lsGet('cuentas-hideamt', false) === true)); render(); },
  'inc-resume': t => { const i = findIt('incomes', t.dataset.id); if (!i) return; const ps = (i.ps || []).filter(x => x !== ui.month), mn = store.mine.find(x => x.k === 'incomes' && x.id === i.id); if (mn) backend.mineSet({ ...mn, ps }); else backend.upsert('incomes', { ...i, ps }); },
  'inc-copy': () => store.incomes.filter(i => i.m === prevMonth(ui.month) && i.counts && i.rep !== 'monthly').forEach(i => backend.upsert('incomes', { ...i, id: uid(), m: ui.month })),
  help: t => help(t.dataset.k), detail: () => detailModal(),
  wa: () => waModal(store.type === 'event' ? evReport() : coupleReport()),
  settle: t => settleModal(t.dataset.from, t.dataset.to, +t.dataset.amt), 'pay-view': t => payView(t.dataset.id), 'fx-pay': t => fxPayModal(t.dataset.id),
  dis: t => { ui.dis = { ...(ui.dis || {}), [t.dataset.k + '|' + ui.month]: 1 }; setUI(); render(); }, 'vr-tog': t => { const v = store.vars.find(x => x.id === t.dataset.id); if (v) backend.upsert('vars', { ...v, pd: true }); }, 'gtab-vars': () => { ui.tab = 'gastos'; ui.gtab = 'vars'; setUI(); render(); },
  'gtab-go': () => { ui.tab = 'gastos'; ui.gtab = 'fijos'; setUI(); render(); },
  'm-close': () => { S().closed = true; backend.saveSettings(); toast('Guardado en el historial'); render(); }, 'm-reopen': () => { S().closed = false; backend.saveSettings(); render(); },
  'menu-reparto': () => methodModal(), 'm-reparto': () => methodModal(), 'menu-names': () => namesModal(), 'm-names': () => namesModal(),
  reload: () => hardReload(), 'm-nt': () => ntModal(), 'm-look': () => lookModal(), 'm-share': () => shareModal(), 'm-backup': () => backupModal(), 'm-help': () => startTour(), 'm-install': async () => { const ip = window.__ip; if (ip) { ip.prompt(); try { await ip.userChoice; } catch (e) { } window.__ip = null; return; } openModal({ title: '📲 Instalar como app', body: `<p><b>Android (Chrome):</b> tocá ⋮ arriba a la derecha y elegí “Instalar app” o “Agregar a la pantalla principal”.</p><p><b>iPhone (Safari):</b> tocá Compartir y elegí “Agregar a inicio”.</p><p class="mut sm">Se actualiza sola cada vez que la abrís con internet.</p>`, actions: [{ label: 'Listo', fn: () => true }] }); }, tour: () => wzGo(), 'm-goals': () => goalsModal(), 'm-bills': () => { if (store.type !== 'event' && tabsFor(false).some(t => t[0] === 'servicios')) { ui.tab = 'servicios'; ui.mod = ''; setUI(); render(); window.scrollTo(0, 0); } else billsModal(); }, 'm-banks': () => banksModal(), 'm-legajo': () => legajoModal(), 'm-lock': () => lockModal(), 'm-tabs': () => tabsModal(), 'pf-menu': () => profPick(), 'svc-new': () => svcModal(), 'm-fx': () => fxModal(), 'fx-add': () => fxAddModal(), cur: () => toggleUsd(), 'm-debts': () => debtsModal(), 'm-accts': () => gate('accts', acctsModal), 'm-start': () => startModal(), 'm-priv': () => openModal({ title: '🔒 Privacidad total', body: `<p>Apagada (hoy): lo que marquen como privado lo ve su dueño y también vos, como administrador.</p><p>Activada: cada uno ve solo lo suyo privado. Ni el dueño de la app puede verlo.</p>` + sw('on', !!S().privOn, 'Activar privacidad total'), actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { S().privOn = gb(el, 'on'); backend.saveSettings(); render(); } }] }), 'mine-edit': t => { const [k, id] = t.dataset.id.split(':'); ({ incomes: incomeModal, fixed: fixedModal, vars: varModal, debts: debtModal, goals: goalModal })[k](id); }, 'priv-new': t => { pvDef = true; try { ({ incomes: incomeModal, fixed: fixedModal, vars: varModal, debts: debtModal, goals: goalModal, accts: acctModal })[t.dataset.k](); } finally { pvDef = false; } }, 'acct-edit': t => acctModal(t.dataset.id), 'inicio-cfg': () => inicioCfg(), 'qa-edit': () => { window.__qe = true; render(); }, 'qa-done': () => { window.__qe = false; render(); }, 'qa-add': () => { const hid = qaList().filter(x => x.off); if (!hid.length) return toast('Ya tenés todos los atajos'); openModal({ title: 'Agregar atajos', body: `<div class="qa">${hid.map(({ t }) => `<button class="qt" data-addqa="${t[0]}"><span>${t[1]}</span><small>${t[2]}</small></button>`).join('')}</div>`, onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-addqa]'); if (!b) return; ui.qaH = (ui.qaH || []).filter(k => k !== b.dataset.addqa); setUI(); closeModal(); render(); }), actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }] }); }, period: () => periodModal(), 'rng-clear': () => { ui.rng = {}; setUI(); render(); }, 'm-budgets': () => budgetsModal(), 'm-export': () => exportCSV(), 'm-log': () => logModal(), 'goal-edit': t => goalModal(t.dataset.id), 'debt-edit': t => debtModal(t.dataset.id), noop: () => { }, 'go-rep': () => { ui.tab = 'reportes'; setUI(); render(); }, 'm-out': () => backend.logout()
};
ACT.nt = t => ntModal(t && t.dataset ? t.dataset.cat : '');
ACT.csettle = t => coupleSettle(t.dataset.f, t.dataset.t, +t.dataset.a);
document.addEventListener('click', e => { if (modalEl && modalEl.contains(e.target)) return; const t = e.target.closest('[data-act]'); if (t && ACT[t.dataset.act]) ACT[t.dataset.act](t, e); });

/* ================= backend local (demo) ================= */
function localBackend() {
  const isEv = /[?&]demo=event/.test(location.search);
  const KEY = isEv ? 'cuentas-demo-ev' : 'cuentas-demo-v2';
  const saved = lsGet(KEY, null);
  store.type = isEv ? 'event' : 'couple'; store.settings = defaultSettings(store.type);
  if (saved) { store.settings = Object.assign(defaultSettings(store.type), saved.settings); store.settings.labels = Object.assign({ ...defLabels() }, saved.settings?.labels); COLS.forEach(c => store[c] = saved[c] || []); store.mine = saved.mine || []; }
  const persist = () => lsSet(KEY, { settings: store.settings, mine: store.mine, ...Object.fromEntries(COLS.map(c => [c, store[c]])) });
  return {
    demo: true,
    upsert(col, it) { const i = store[col].findIndex(x => x.id === it.id); if (i >= 0) store[col][i] = it; else store[col].push(it); persist(); render(); },
    remove(col, id) { store[col] = store[col].filter(x => x.id !== id); persist(); render(); },
    batch(ops) { localBatch(store, ops); persist(); render(); return Promise.resolve(); },
    saveSettings() { persist(); },
    mineSet(it) { const i = store.mine.findIndex(x => x.id === it.id); if (i >= 0) store.mine[i] = it; else store.mine.push(it); persist(); render(); return Promise.resolve(); },
    mineDel(id) { store.mine = store.mine.filter(x => x.id !== id); persist(); render(); return Promise.resolve(); },
    legajoStart() { if (!store.legajo) store.legajo = lsGet('cuentas-legajo', []); },
    legajoSet(o) { store.legajo = [...(store.legajo || []).filter(x => x.id !== o.id), o]; lsSet('cuentas-legajo', store.legajo); render(); return Promise.resolve(); },
    legajoDel(id) { store.legajo = (store.legajo || []).filter(x => x.id !== id); lsSet('cuentas-legajo', store.legajo); render(); return Promise.resolve(); },
    putFile(id, o) { const f = lsGet('cuentas-files', {}); f[id] = o; lsSet('cuentas-files', f); return Promise.resolve(); },
    getFile(id) { return Promise.resolve(lsGet('cuentas-files', {})[id]); }, delFile(id) { const f = lsGet('cuentas-files', {}); delete f[id]; lsSet('cuentas-files', f); },
    login() { }, logout() { }, createHome() { }, addMember(e, r) { store.members = [...new Set([...(store.members || []), e])]; store.roles = { ...store.roles, [e]: r }; }, removeMember(e) { store.members = (store.members || []).filter(x => x !== e); }, setContact(e, o) { store.contacts = { ...(store.contacts || {}), [e]: o }; }, replaceMember(o, n) { const mv = m => { const x = { ...(m || {}) }; if (o in x) { x[n] = x[o]; delete x[o]; } return x; }; store.members = (store.members || []).map(x => x === o ? n : x); store.roles = mv(store.roles); store.perms = mv(store.perms); store.names = mv(store.names); store.roleOf = mv(store.roleOf); store.contacts = mv(store.contacts); }, setRole(e, r) { store.roles = { ...store.roles, [e]: r }; }, setPerms(e, p) { store.perms = { ...store.perms, [e]: p }; }, setMeta(o) { Object.assign(store, o); }, setProfSt() { }, switchTo() { },
    logAdd(e) { const l = lsGet('cuentas-log', []); l.unshift(e); lsSet('cuentas-log', l.slice(0, 60)); }, getLog() { return Promise.resolve(lsGet('cuentas-log', [])); }
  };
}

/* ================= backend Firebase ================= */
async function firebaseBackend(cfg) {
  const V = '10.14.1', VAPID = 'BAeLArgdGZyPsddt2NRi8HQIZTUp3dvAYVXTGoEo7TzmmM-a0FuS-zvwPkD14_cdy2PTzEGARkSkC-cSrmVCYDY';   // clave pública de avisos (no es secreta)
  const [appM, authM, fsM] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = appM.initializeApp(cfg);
  let auth; try { auth = authM.initializeAuth(app, { persistence: [authM.indexedDBLocalPersistence, authM.browserLocalPersistence, authM.browserSessionPersistence], popupRedirectResolver: authM.browserPopupRedirectResolver }); } catch (e) { auth = authM.getAuth(app); }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
  let db;
  try { db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache() }); } catch (e) { db = fsM.getFirestore(app); }
  let hid = null, unsubs = [], unsubQ = () => { }, unL = null;
  const hhRef = () => fsM.doc(db, 'households', hid);
  const clean = it => { const o = { ...it }; delete o.id; Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); return o; };
  const err = e => { console.error(e); const m = $('d-msg'); if (m) m.textContent = 'Error: ' + (e.code || e.message); };

  const be = {
    demo: false,
    upsert(col, it) {
      const i = store[col].findIndex(x => x.id === it.id); if (i >= 0) store[col][i] = it; else store[col].push(it);
      render();
      fsM.setDoc(fsM.doc(db, 'households', hid, col, it.id), clean(it)).catch(err);
    },
    remove(col, id) { store[col] = store[col].filter(x => x.id !== id); render(); fsM.deleteDoc(fsM.doc(db, 'households', hid, col, id)).catch(err); },
    batch(ops) { return fireBatch(fsM, db, hid, ops); },
    saveSettings() { fsM.updateDoc(hhRef(), { settings: store.settings, end: store.settings.end || '', closed: !!store.settings.closed }).catch(err); },
    // Avisos con la app cerrada: este celu deja su lista en su espacio privado y el servidor de Google de Facu manda el aviso (Firebase Cloud Messaging, gratis)
    pushRef() { if (!session.email) return null; let d = localStorage.getItem('cuentas-dev'); if (!d) { d = uid(); localStorage.setItem('cuentas-dev', d); } return fsM.doc(db, 'users', session.email.toLowerCase(), 'push', d); },
    async pushSync(o) {
      try {
        const ref = this.pushRef(); if (!ref || !navigator.serviceWorker) return;
        if (!o.on) { if (localStorage.getItem('cuentas-pushh') === 'off') return; const s = await fsM.getDoc(ref); if (s.exists()) await fsM.setDoc(ref, { on: false, list: '', ts: Date.now() }, { merge: true }); localStorage.setItem('cuentas-pushh', 'off'); return; }
        const m = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-messaging.js`), reg = await navigator.serviceWorker.ready;
        const tok = await m.getToken(m.getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg }), list = JSON.stringify(o), h = tok + '|' + list;
        if (localStorage.getItem('cuentas-pushh') === h) return;
        await fsM.setDoc(ref, { on: true, token: tok, list, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires', ts: Date.now(), email: session.email.toLowerCase() }, { merge: true });
        localStorage.setItem('cuentas-pushh', h);
      } catch (e) { console.error('push', e); }
    },
    async pushReset(cat) {
      try { const ref = this.pushRef(); if (!ref) return; const s = await fsM.getDoc(ref); if (!s.exists()) return; let x = {}; try { x = JSON.parse(s.data().sent || '{}'); } catch (e) { } Object.keys(x).forEach(k => { if (!cat || k.startsWith(cat + '|')) delete x[k]; }); await fsM.setDoc(ref, { sent: JSON.stringify(x) }, { merge: true }); } catch (e) { console.error('push', e); }
    },
    iaRef(b) { return session.email ? fsM.doc(db, 'users', session.email.toLowerCase(), 'ia', String(b)) : null; },
    async iaQueue(b, ids, n) { try { const r = this.iaRef(b); if (r) await fsM.setDoc(r, { ids: (ids || []).map(String).slice(0, 50), n: +n || 1, at: Date.now() }); } catch (e) { console.error('ia', e); } },
    async iaDone(b) { try { const r = this.iaRef(b); if (r) await fsM.deleteDoc(r); } catch (e) { console.error('ia', e); } },
    mineSet(it) { if (it.pv === true && it.k !== 'admok') { const a0 = admOk(); it = { ...it, adm: a0 === true }; if (a0 === null) admAsk(); } const { id, ...o } = it; Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); return fsM.setDoc(fsM.doc(db, 'households', hid, 'mine', id), o); },
    mineDel(id) { store.mine = store.mine.filter(x => x.id !== id); render(); return fsM.deleteDoc(fsM.doc(db, 'households', hid, 'mine', id)).catch(err); },
    legajoStart() { if (unL || !session.email) return; unL = fsM.onSnapshot(fsM.collection(db, 'users', session.email.toLowerCase(), 'people'), snap => { store.legajo = snap.docs.map(d => ({ ...d.data(), id: d.id })); scheduleRender(); }, e => { console.error(e); unL = null; }); },
    legajoSet(o) { const em = session.email.toLowerCase(); store.legajo = [...(store.legajo || []).filter(x => x.id !== o.id), o]; render(); return fsM.setDoc(fsM.doc(db, 'users', em, 'people', o.id), clean(o)).catch(e => { console.error(e); toast('No se pudo guardar'); }); },
    legajoDel(id) { store.legajo = (store.legajo || []).filter(x => x.id !== id); render(); return fsM.deleteDoc(fsM.doc(db, 'users', session.email.toLowerCase(), 'people', id)).catch(e => console.error(e)); },
    async putFile(id, o, priv) {   // un documento de Firestore admite ~1 MB: lo grande se parte en trozos (gratis, sin Storage)
      const base = { cb: session.email, ...(priv ? { priv: true } : {}) }, D = k => fsM.doc(db, 'households', hid, 'files', k), CH = 700000;
      if (o.data.length <= 900000) return fsM.setDoc(D(id), { ...o, ...base });
      const n = Math.ceil(o.data.length / CH); for (let i = 0; i < n; i++) await fsM.setDoc(D(id + '~' + i), { part: 1, data: o.data.slice(i * CH, (i + 1) * CH), ...base });
      return fsM.setDoc(D(id), { name: o.name, type: o.type, data: '', n, ...base });
    },
    async getFile(id) {
      const D = k => fsM.doc(db, 'households', hid, 'files', k), d = await fsM.getDoc(D(id)); if (!d.exists()) return null; const o = d.data(); if (!o.n) return o;
      let data = ''; for (let i = 0; i < o.n; i++) { const c = await fsM.getDoc(D(id + '~' + i)); if (!c.exists()) throw new Error('falta un trozo'); data += c.data().data; } return { ...o, data };
    },
    async delFile(id) { try { const D = k => fsM.doc(db, 'households', hid, 'files', k), d = await fsM.getDoc(D(id)), n = d.exists() ? d.data().n || 0 : 0; for (let i = 0; i < n; i++) await fsM.deleteDoc(D(id + '~' + i)); await fsM.deleteDoc(D(id)); } catch (e) { err(e); } },
    addMember(e, role) { store.roles = { ...store.roles, [e]: role || 'editor' }; fsM.updateDoc(hhRef(), { members: fsM.arrayUnion(e), roles: store.roles }).catch(err); },
    removeMember(e) { const r = { ...store.roles }; delete r[e]; store.roles = r; fsM.updateDoc(hhRef(), { members: fsM.arrayRemove(e), roles: r }).catch(err); },
    logAdd(e) { fsM.setDoc(fsM.doc(db, 'households', hid, 'log', uid()), { ...e, cb: session.email }).catch(() => { }); },
    async getLog() { const q = fsM.query(fsM.collection(db, 'households', hid, 'log'), fsM.orderBy('t', 'desc'), fsM.limit(60)); const sn = await fsM.getDocs(q); return sn.docs.map(d => d.data()); },
    setRole(e, role) { store.roles = { ...store.roles, [e]: role }; fsM.updateDoc(hhRef(), { roles: store.roles }).catch(err); },
    setPerms(e, p) { store.perms = { ...store.perms, [e]: p }; fsM.updateDoc(hhRef(), { perms: store.perms }).catch(err); },
    setMeta(o) { Object.assign(store, o); fsM.updateDoc(hhRef(), o).catch(err); },
    setContact(e, o) { store.contacts = { ...(store.contacts || {}), [e]: o }; return fsM.setDoc(hhRef(), { contacts: { [e]: o } }, { merge: true }).catch(err); },
    replaceMember(o, n) { const mv = m => { const x = { ...(m || {}) }; if (o in x) { x[n] = x[o]; delete x[o]; } return x; }; store.members = (store.members || []).map(x => x === o ? n : x); store.roles = mv(store.roles); store.perms = mv(store.perms); store.names = mv(store.names); store.roleOf = mv(store.roleOf); store.contacts = mv(store.contacts); return fsM.updateDoc(hhRef(), { members: store.members, roles: store.roles, perms: store.perms, names: store.names, roleOf: store.roleOf, contacts: store.contacts }).catch(err); },
    setProfSt(id, st) { fsM.updateDoc(fsM.doc(db, 'households', id), { st }).catch(err); },
    async login() {
      const provider = new authM.GoogleAuthProvider(); const lm = lsGet('cuentas-lastmail', ''); provider.setCustomParameters(lm ? { login_hint: lm } : { prompt: 'select_account' });
      try { await authM.signInWithPopup(auth, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) await authM.signInWithRedirect(auth, provider);
        else { session.msg = 'No se pudo entrar: ' + (e.code || e.message); render(); }
      }
    },
    async logout() { unsubQ(); unsubs.forEach(u => u()); unsubs = []; if (unL) { unL(); unL = null; } store.legajo = []; hid = null; store.profiles = []; await authM.signOut(auth); },
    async createHome(name, type, extra) {
      type = type === 'event' ? 'event' : 'couple';
      const ref = fsM.doc(fsM.collection(db, 'households'));
      const settings = defaultSettings(type); if (type === 'event') { settings.title = name; if (extra && extra.start && extra.end && extra.end >= extra.start) { settings.start = extra.start; settings.end = extra.end; settings.days = daysFromRange(extra.start, extra.end); } else if (extra && extra.start) settings.start = extra.start; } else if (extra && extra.start) settings.begin = extra.start;
      lsSet('cuentas-active', ref.id);
      const sh = extra && extra.share; settings.nPeople = (extra && extra.npe) || '2'; if (settings.nPeople === '1' && type !== 'event') settings.nameA = 'Yo';
      try { await fsM.setDoc(ref, { name, type, members: sh ? [session.email, sh.mail] : [session.email], roles: sh ? { [sh.mail]: sh.role } : {}, owner: session.email, settings, end: settings.end || '', closed: false, createdAt: Date.now() }); }
      catch (e) { session.msg = 'No se pudo crear: ' + (e.code || e.message); render(); }
    },
    switchTo(id) { lsSet('cuentas-active', id); attach(id); }
  };
  function mergeSettings(s, type) {
    store.settings = Object.assign(defaultSettings(type), s || {});
    store.settings.labels = Object.assign({ ...(type === 'event' ? EV_LABELS : DEF_LABELS) }, (s || {}).labels);
  }
  async function attach(id) {
    if (id === hid) return;
    unsubs.forEach(u => u()); unsubs = []; hid = id; store.activeId = id; session.creating = false;
    COLS.forEach(c => store[c] = []); store.mine = [];
    let m1 = [], m2 = [], m3 = []; const upM3 = () => upM(); const upM = () => { const seen = new Set(); store.mine = [...m1, ...m2, ...m3].filter(x => (x.own === session.email || x.pv === false || x.adm === true) && !seen.has(x.id) && seen.add(x.id)); scheduleRender(); };
    unsubs.push(fsM.onSnapshot(fsM.query(fsM.collection(db, 'households', id, 'mine'), fsM.where('own', '==', session.email)), snap => { m1 = snap.docs.map(d => ({ ...d.data(), id: d.id })); upM(); }, e => console.error(e)));
    unsubs.push(fsM.onSnapshot(fsM.query(fsM.collection(db, 'households', id, 'mine'), fsM.where('adm', '==', true)), snap => { m3 = snap.docs.map(d => ({ ...d.data(), id: d.id })); upM(); }, () => { }));
    unsubs.push(fsM.onSnapshot(fsM.query(fsM.collection(db, 'households', id, 'mine'), fsM.where('pv', '==', false)), snap => { m2 = snap.docs.map(d => ({ ...d.data(), id: d.id })); upM(); }, e => console.error(e)));
    unsubs.push(fsM.onSnapshot(hhRef(), snap => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (!(d.members || []).includes(session.email)) { be.logout(); return; }
      store.type = d.type === 'event' ? 'event' : 'couple';
      mergeSettings(d.settings, store.type); store.members = d.members || []; store.roles = d.roles || {}; store.perms = d.perms || {}; store.rolesDef = d.rolesDef || {}; store.roleOf = d.roleOf || {}; store.names = d.names || {}; store.contacts = d.contacts || {}; store.owner = d.owner || (d.members || [])[0] || ''; store.hhName = d.name || '';
      session.mode = 'app'; session.msg = '';
      { let lc = lsGet('cuentas-contact', null); const mc = (store.contacts || {})[session.email]; if (mc && !lsGet('cuentas-sync-in', 0)) { lsSet('cuentas-sync-in', 1); if (mc.pic && !lsGet('cuentas-avatar', '')) lsSet('cuentas-avatar', mc.pic); if (mc.nm && !lsGet('cuentas-myname', '')) lsSet('cuentas-myname', mc.nm); if (!lc) { lc = { tel: mc.tel || '', bday: mc.bday || '' }; lsSet('cuentas-contact', lc); } }
        if (lc) { lc = { col: (mc || {}).col || '', sb: (mc || {}).sb ?? '', ...lc, pic: lsGet('cuentas-avatar', ''), nm: lsGet('cuentas-myname', ''), gn: session.name || '', gp: session.photo || '' }; if ((lc.tel || lc.bday || lc.pic || lc.nm || lc.gn || lc.gp) && (!mc || (mc.gn || '') !== lc.gn || (mc.gp || '') !== lc.gp || mc.tel !== lc.tel || mc.bday !== lc.bday || (mc.pic || '') !== lc.pic || (mc.nm || '') !== lc.nm || (mc.col || '') !== (lc.col || '') || (mc.sb ?? '') !== (lc.sb ?? '')) && window.__ctSync !== id) { window.__ctSync = id; be.setContact(session.email, lc); } } else if ((!mc || !mc.gn) && session.email && window.__ctSync !== id) { window.__ctSync = id; be.setContact(session.email, { tel: (mc || {}).tel || '', bday: (mc || {}).bday || '', pic: lsGet('cuentas-avatar', ''), nm: lsGet('cuentas-myname', ''), col: (mc || {}).col || '', sb: (mc || {}).sb ?? '', gn: session.name || '', gp: session.photo || '' }); } scheduleRender(); }
      scheduleRender(); migrateAccts(); if (backend.legajoStart) backend.legajoStart();
    }, e => { console.error(e); }));
    COLS.forEach(col => unsubs.push(fsM.onSnapshot(fsM.collection(db, 'households', id, col), snap => {
      store[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      scheduleRender();
    }, e => console.error(e))));
  }
  backend = be;
  authM.onAuthStateChanged(auth, async user => {
    if (!user) { unsubQ(); unsubs.forEach(u => u()); unsubs = []; hid = null; store.profiles = []; session = { mode: 'login', email: '', msg: session.msg || '' }; render(); return; }
    session.email = (user.email || '').toLowerCase(); lsSet('cuentas-lastmail', session.email); session.name = user.displayName || ''; session.photo = user.photoURL || '';
    const q = fsM.query(fsM.collection(db, 'households'), fsM.where('members', 'array-contains', session.email));
    unsubQ(); unsubQ = fsM.onSnapshot(q, snap => {
      store.profiles = snap.docs.map(d => ({ id: d.id, name: d.data().name || 'Perfil', type: d.data().type === 'event' ? 'event' : 'couple', end: d.data().end || '', closed: !!d.data().closed, st: d.data().st || '', mine: (d.data().owner || (d.data().members || [])[0]) === session.email })).sort((a, b) => a.name.localeCompare(b.name));
      const okP = store.profiles.filter(p => p.st !== 'del');
      if (!okP.length) { unsubs.forEach(u => u()); unsubs = []; hid = null; store.activeId = ''; session.mode = 'nohome'; render(); return; }
      const pick = okP.find(p => p.id === hid && p.st !== 'arch') || okP.find(p => p.id === hid) || okP.find(p => p.id === lsGet('cuentas-active', '')) || okP.find(p => !p.st) || okP[0];
      if (pick.id !== hid) attach(pick.id); else scheduleRender();
    }, e => { session.mode = 'login'; session.msg = 'Error al cargar: ' + (e.code || e.message); render(); });
  });
  return be;
}

/* ================= permisos ================= */
function lockBackend() {
  const u = backend.upsert.bind(backend), r = backend.remove.bind(backend), ss = backend.saveSettings.bind(backend), sr = backend.setRole.bind(backend), sp = backend.setPerms.bind(backend), sm = backend.setMeta.bind(backend), am = backend.addMember.bind(backend), rm = backend.removeMember.bind(backend);
  const can = (col, id, act) => { const ro = myRole(); if (ro === 'admin' || ro === 'owner') return true; if (ro === 'viewer' || !OWN.includes(col)) return false; const old = (store[col] || []).find(x => x.id === id); if (!has(PCOL[col] + ':' + (old ? act : 'c'))) return false; return !old || old.cb === session.email || has('any'); };
  const no = () => toast('Tu rol no permite esto');
  const lg = (a, c, it) => { if (it.grp && !/\(1\//.test(it.desc || '')) return; try { backend.logAdd({ t: Date.now(), who: session.email || 'demo', act: a, col: c, d: it.desc || it.name || '' }); } catch (e) { } };
  backend.upsert = (c, it) => { if (!can(c, it.id, 'e')) return no(); const nw = !store[c].some(x => x.id === it.id); if (!backend.demo && OWN.includes(c) && !it.cb && nw) it = { ...it, cb: session.email }; lg(nw ? 'cargó' : 'editó', c, it); return u(c, it); };
  backend.remove = (c, id) => { if (!can(c, id, 'd')) return no(); lg('borró', c, store[c].find(x => x.id === id) || {}); return r(c, id); };
  backend.saveSettings = () => (isAdmin() || canP() || canB()) ? ss() : no();
  backend.setMeta = o => isOwner() ? sm(o) : no(); backend.setPerms = (e, p) => isOwner() ? sp(e, p) : no(); backend.setRole = (e, r) => isOwner() ? sr(e, r) : no(); backend.addMember = (e, r) => isOwner() ? am(e, r) : no(); backend.removeMember = e => isOwner() ? rm(e) : no(); { const rp = backend.replaceMember.bind(backend), sc = backend.setContact.bind(backend); backend.replaceMember = (o, n) => isOwner() ? rp(o, n) : no(); backend.setContact = (e, o) => (e === session.email || isOwner()) ? sc(e, o) : no(); }
}

/* ================= compras y stock (solo el dueño, por ahora) ================= */
const precios = initPrecios({ store, ui, setUI, render, toast, openModal, uid, esc, fmt, fld, inp, chips, gv, gc, wa: WA_ICON, backend: () => backend, can: a => has('compras:' + a), softRender: scheduleRender, buy: (id, pre) => compras.buy(id, pre), ia: o => ia.open(o), addStock: L => compras.addStock(L.map(x => ({ name: x.name, q: x.q || 1, size: 1, unit: x.u || 'un', p: x.p, cat: x.cat, ean: x.bc }))) });
const compras = initCompras({ ia: o => ia.open(o), store, ui, setUI, render, toast, openModal, closeModal, uid, esc, fmt, fld, inp, numInp, chips, sw, sugs, gv, gb, gc, fileFld, saveFile, personName, addM, backend: () => backend, canUse: () => ['c', 'e', 'd'].some(a => has('compras:' + a)), can: a => has('compras:' + a), email: () => session.email, people: () => pch(), softRender: scheduleRender, ocr: ocrTicket, precios, bills: () => null });

/* Una sola carga con IA: reconoce qué es cada foto y abre la revisión que corresponde */
const svcOf = r => store.mine.filter(x => x.k === 'svcs' && r.prov && x.prov === r.prov), svcHit = r => { const L = svcOf(r), ks = [r.ref, r.cpe].filter(Boolean); return L.find(x => ks.includes(x.ref) || (x.cpe && ks.includes(x.cpe))) || (L.length === 1 && !(r.ref && L[0].ref) ? L[0] : null); };
const ia = initIA({
  provId: n => { const k = String(n || '').toLowerCase().trim(); if (!k) return null; const p = SVC_PROV.find(q => !/^otr/i.test(q[2]) && (k.includes(q[2].toLowerCase()) || q[2].toLowerCase().includes(k))); return p ? p[0] : null; },
  openModal, closeModal, toast, esc, uid, fmt, ocr: async (f, pc) => ocrTicket(isPdfF(f) ? f : await smallImg(f, 2600).catch(() => f), pc), parseTicket, aiOn: () => precios.aiOn(), bridge: () => precios.bridge(), storeId: n => (n && findStore(n)) || precios.storeLike(n), queue: (b, ids, n) => backend && backend.iaQueue && backend.iaQueue(b, ids, n), queueDone: b => backend && backend.iaDone && backend.iaDone(b),
  notif: { on: () => !window.Notification || (!!(ui.nt || {}).on && Notification.permission === 'granted'), ask: () => ntModal(''), enable: async () => { try { if (!window.Notification) return false; let pm = Notification.permission; if (pm !== 'granted') pm = await Notification.requestPermission(); if (pm !== 'granted') return false; const N = ui.nt || {}, cats = { ...(N.cats || {}) }; cats.ia = { ...(cats.ia || {}), on: true }; ui.nt = { ...N, on: true, cats }; setUI(); ntSoon(200); return true; } catch (e) { return false; } } },
  who: () => session.mode === 'app' || (backend && backend.demo) ? myMail() + ':' + (store.activeId || store.type) : '', storeName: s => (precios.storeAny(s) || {}).name || 'Ticket', readBill: svcScan, billPdf: true,
  svcName: r => { const x = svcHit(r), p = SVC_PROV.find(q => q[0] === r.prov); return [p && p[2], x && x.label].filter(Boolean).join(' · '); },
  review: {
    ingreso: g => impModal({ items: g.res.flatMap((r, k) => (r.items || []).filter(x => x.amt > 0).map(x => ({ desc: '', amt: x.amt, date: x.date || '', from: x.from || '', period: x.periodo || '', kind: r.kind, file: (g.files || [])[k] }))), done: g.done }),
    ticket: g => compras.buy('', null, !!g.o.stock, g), ofertas: g => precios.loadOffers(null, g), lista: g => precios.loadList(null, g), stock: g => precios.loadList(null, g),
    factura: g => { const r = g.res[0], x = svcHit(r), bill = id => svcBillModal(id, '', { ...r, done: g.done }); if (x) bill(x.id); else { toast('Ese servicio no está cargado: revisalo y guardalo'); svcModal('', { ...r, done: bill }); } }
  }
});
document.addEventListener('click', e => { if (e.target.closest('[data-svia]')) svcLoadModal(); });

/* ================= arranque ================= */
/* Huella / Face ID: bloqueo local por dispositivo (WebAuthn). No reemplaza al login de Google. */
const LK = { get() { return lsGet('cuentas-lock', {}); }, set(o) { lsSet('cuentas-lock', { ...LK.get(), ...o }); } };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const lockOk = () => !!(window.PublicKeyCredential && navigator.credentials);
async function lockAsk() {
  const c = LK.get(); if (!c.id) return true;
  try { await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ id: unb64(c.id), type: 'public-key', transports: ['internal'] }], userVerification: 'required', timeout: 60000 } }); return true; } catch (e) { return false; }
}
async function lockEnroll() {
  const cr = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Cuentas' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: myMail() || 'yo', displayName: 'Cuentas' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
  LK.set({ id: b64(cr.rawId) });
}
let lockUp = false, lockT = 0;
function lockShow() {
  if (lockUp || !LK.get().on || !LK.get().id || sessionStorage.getItem('cuentas-unl')) return; lockUp = true;
  const d = document.createElement('div'); d.id = 'lockov'; d.innerHTML = '<div class="lkb"><div class="lki">🔐</div><h2>Cuentas</h2><p>Bloqueada</p><button class="btn" data-lk>Desbloquear con huella</button></div>'; document.body.appendChild(d);
  const go = async () => { if (await lockAsk()) { sessionStorage.setItem('cuentas-unl', '1'); d.remove(); lockUp = false; } };
  d.querySelector('[data-lk]').addEventListener('click', go); setTimeout(go, 200);
}
async function gate(k, fn) { fn(); }
function lockModal() {
  const c = LK.get(), on = !!(c.id && c.on);
  openModal({
    title: '🔐 Seguridad', body: lockOk() ? `<p class="mut sm">La huella (o Face ID) se pide en este celu. Es un bloqueo extra sobre tu login de Google, por dispositivo.</p>` + sw('on', on, 'Pedir huella al abrir la app') : '<p class="mut">Este dispositivo no permite huella desde el navegador.</p>',
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, lockOk() && {
      label: 'Guardar', fn: async el => {
        const wOn = gb(el, 'on'), wA = false;
        if ((wOn || wA) && !LK.get().id) { try { await lockEnroll(); } catch (e) { console.error(e); toast('No se pudo activar la huella'); return; } }
        LK.set({ on: wOn, accts: wA }); toast(wOn || wA ? 'Huella activada' : 'Huella apagada');
      }
    }].filter(Boolean)
  });
}
/* ===== Cajas: una por persona y una común. Saldo inicial + lo que sobra de cada mes (ingresos − fijos propios − aporte a lo común − gastos personales); la común suma los aportes y resta lo común gastado ===== */
const myPid = () => (backend && backend.demo) ? 'A' : (PIDS().find(i => emailOf(i) && String(emailOf(i)).toLowerCase() === String(session.email).toLowerCase()) || (isOwner() ? 'A' : 'B'));
const sbDoc = () => (store.mine || []).find(x => x.k === 'cajasb' && x.own === myMail());
const sbId = () => 'cajasb_' + myMail().replace(/[^a-z0-9]/g, '_');
function sbMigrate() {
  if (window.__sbm || !backend || backend.demo || !store.mine || sbDoc()) return; const me = myPid(), st = S().start || {}, mc = (store.contacts || {})[session.email] || {};
  const la = (st.accts || []).filter(a => a.p === me), lt = +st[me] || 0, cs = mc.sb != null && mc.sb !== '' ? +mc.sb || 0 : 0; if (!la.length && !lt && !cs) return; window.__sbm = 1;
  const accts = la.length ? la.map(a => ({ ...a })) : [{ name: 'Saldo inicial', cur: 'ARS', amt0: lt || cs, rate: 1, amt: lt || cs, p: me }];
  Promise.resolve(backend.mineSet({ id: sbId(), k: 'cajasb', own: myMail(), pv: true, m: st.m || '', tot: Math.round(accts.reduce((q, a) => q + (a.amt || 0), 0) * 100) / 100, accts })).then(sbScrub).catch(e => { console.error(e); window.__sbm = 0; });
}
function sbScrub() { const me = myPid(), s0 = S().start; try { if (s0) { s0.accts = (s0.accts || []).filter(a => a.p !== me); s0[me] = 0; backend.saveSettings(); } const mc = (store.contacts || {})[session.email]; if (mc && mc.sb != null && mc.sb !== '') backend.setContact(session.email, { ...mc, sb: '' }); } catch (e) { console.error(e); } }
function cajaCalc(upTo) {
  const st = S().start, ids = PIDS(), sd = sbDoc(); let m0 = (sd && sd.m) || (st && st.m);
  if (!m0) { if (!S().cajaFrom && isAdmin()) { S().cajaFrom = curMonth(); try { backend.saveSettings(); } catch (e) { } } m0 = S().cajaFrom || curMonth(); }
  if (!m0 || m0 > upTo) return { m0: m0 || upTo, rows: [], bal: Object.fromEntries([...ids, 'C'].map(i => [i, 0])), init: Object.fromEntries([...ids, 'C'].map(i => [i, 0])), mov: Object.fromEntries([...ids, 'C'].map(i => [i, 0])), set: !!(sd || (st && st.m)) };
  const init = Object.fromEntries(ids.map(i => [i, cOf(i).sb != null && cOf(i).sb !== '' ? +cOf(i).sb || 0 : (st && +st[i]) || 0])); init.C = +S().cajaC || 0; if (sd) init[myPid()] = +sd.tot || 0;
  const bal = { ...init }, rows = []; let x = m0, n = 0, mov = null;
  while (x <= upTo && n++ < 120) { const k = compute(x); mov = Object.fromEntries(ids.map(i => [i, k.left[i]])); mov.C = ids.reduce((q, i) => q + k.ap[i], 0) + k.jointIn - k.Cfixed - k.spentCommonTot; [...ids, 'C'].forEach(i => { bal[i] += mov[i]; }); rows.push({ m: x, mov, bal: { ...bal } }); x = addM(x, 1); }
  return { m0, rows, bal, init, mov: mov || {}, set: !!(sd || (st && st.m)) };
}
const CJB = [['cajas', 'Cajas', 'users'], ['metas', 'Metas', 'goal'], ['deudas', 'Deudas', 'swap']];
const cjOrder = () => { const o = ui.cjO || []; return [...CJB].sort((x, y) => { const f = k => { const i = o.indexOf(k[0]); return i < 0 ? 99 : i; }; return f(x) - f(y); }).filter(k => !(ui.cjH || []).includes(k[0])); };
function vCajas() {
  sbMigrate();
  const ids = PIDS(), K = cajaCalc(ui.month), ro = myRole() === 'viewer', me = myPid(), all = [me, 'C'], tot = all.reduce((q, i) => q + (K.bal[i] || 0), 0), eye = lsGet('cuentas-hideamt', false) === true;
  const row = p => li('caja-tap', p, p === 'C' ? SI.users : dot(p), p === 'C' ? 'Caja común' : esc(personName(p)), `${(K.mov[p] || 0) >= 0 ? '+' : '−'}${amt2(Math.abs(K.mov[p] || 0))} en ${esc(mesLargo(ui.month))}`, amt2(K.bal[p] || 0));
  const hist = K.rows.slice(-12).reverse().map(r => `<div class="ih"><span>${esc(mesTxt(r.m))}</span>${all.map(i => `<b class="cjn ${r.mov[i] < 0 ? 'neg' : ''}">${(r.mov[i] >= 0 ? '+' : '−') + amt2(Math.abs(r.mov[i]))}</b>`).join('')}</div>`).join('');
  const head = (t, ic, act, lbl) => `<div class="cjbh"><span class="cjbi">${SI[ic]}</span><b>${t}</b><span class="sp"></span>${act && !ro ? `<button type="button" class="chp" data-act="${act}">${lbl}</button>` : ''}</div>`;
  const goals = [...store.goals, ...mineOf('goals')].filter(g => (g.saved || 0) < (g.target || 1)), debts = store.debts.filter(d => !d.settle && (d.paid || 0) < d.amt && (!d.priv || isAdmin() || d.cb === session.email));
  const blk = {
    cajas: `<section class="cjblk">${head('Mis cajas', 'users', 'caja-start', 'Mi saldo inicial')}<div class="cjl">${ordRows('cajas', all.map(id => ({ id }))).map(x => row(x.id)).join('')}</div>${K.set ? '' : `<div class="mut sm">Contamos desde ${esc(mesTxt(K.m0))}.</div>`}${K.rows.length ? `<details class="mini"><summary>Mes a mes</summary><div class="ihist"><div class="ih cjhd"><span></span>${all.map(i => `<b>${i === 'C' ? 'Común' : esc(personName(i))}</b>`).join('')}</div>${hist}</div></details>` : ''}</section>`,
    metas: `<section class="cjblk">${head('Metas', 'goal', 'm-goals', goals.length ? 'Ver todas' : '＋ Nueva')}${goals.length ? `<div class="cjl">${goals.slice(0, 4).map(g => { const left = Math.max(0, (g.target || 0) - (g.saved || 0)); return `<div class="goal">${li('m-goals', g.id, SI.goal, esc(g.name), `${pc((g.saved || 0) / (g.target || 1))} · faltan ${gFmt(left, g)}${g.due ? ' · ' + esc(monthLabel(g.due)) : ''}`, gFmt(g.saved || 0, g))}<div class="bar thin"><i style="width:${Math.min(100, (g.saved || 0) / (g.target || 1) * 100)}%;background:var(--accent)"></i></div></div>`; }).join('')}</div>` : '<div class="mut sm">Sin metas todavía: colchón, viaje, mudanza.</div>'}</section>`,
    deudas: `<section class="cjblk">${head('Deudas', 'swap', 'm-debts', debts.length ? 'Ver todas' : '＋ Nueva')}${debts.length ? `<div class="cjl">${debts.slice(0, 3).map(d => li('m-debts', d.id, SI.swap, esc(d.desc || 'Préstamo'), `${personName(d.from)} prestó · devuelto ${fmt(d.paid || 0)} de ${fmt(d.amt)}`, fmt(Math.max(0, d.amt - (d.paid || 0))))).join('')}</div>` : '<div class="mut sm">Sin deudas entre ustedes.</div>'}</section>`
  };
  return `<div class="cjt"><span>Saldo total <button type="button" class="eyeb" data-act="amt-eye" aria-label="Mostrar u ocultar montos">${eye ? SI.eyeoff : SI.eye}</button></span><b>${amt2(tot)}</b><button type="button" class="eyeb" data-act="cj-order" aria-label="Ordenar y elegir bloques">${SI.sliders}</button></div>${cjOrder().map(k => blk[k[0]]).join('')}`;
}
function cjModal() {
  const draw = el => { const o = [...CJB].sort((x, y) => { const f = k => { const i = (ui.cjO || []).indexOf(k[0]); return i < 0 ? 99 : i; }; return f(x) - f(y); }); el.querySelector('.cjm').innerHTML = o.map((k, i) => `<div class="cjmr"><span class="cjbi">${SI[k[2]]}</span><b>${k[1]}</b><span class="sp"></span><button type="button" class="eyeb" data-mv="${k[0]}" data-d="-1" ${i ? '' : 'disabled'}>${SI.up}</button><button type="button" class="eyeb" data-mv="${k[0]}" data-d="1" ${i < o.length - 1 ? '' : 'disabled'}>${SI.down}</button>${sw('vis_' + k[0], !(ui.cjH || []).includes(k[0]), '')}</div>`).join(''); };
  openModal({ title: 'Ordenar bloques', body: '<div class="cjm"></div><p class="mut sm">Las cajas se reordenan manteniendo apretado.</p>', actions: [{ label: 'Listo', fn: () => { render(); } }], onOpen: el => { draw(el); el.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (!b) return; const o = [...CJB].sort((x, y) => { const f = k => { const i = (ui.cjO || []).indexOf(k[0]); return i < 0 ? 99 : i; }; return f(x) - f(y); }).map(k => k[0]), i = o.indexOf(b.dataset.mv), j = i + +b.dataset.d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; ui.cjO = o; setUI(); draw(el); }); el.addEventListener('change', e => { const n = e.target.name || ''; if (!n.startsWith('vis_')) return; const k = n.slice(4), l = (ui.cjH || []).filter(x => x !== k); ui.cjH = e.target.checked ? l : [...l, k]; setUI(); }); } });
}
function cajaC0() { openModal({ title: '✏️ Saldo inicial de la caja común', body: fld('Monto', numInp('c0', S().cajaC || '', '0'), 'Lo que ya había en la caja común antes de empezar a contar.'), actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { S().cajaC = num(gv(el, 'c0')) || 0; backend.saveSettings(); render(); } }] }); }
function vServicios() { svcRefresh(); return `<div class="svtop"><h3 class="sub">Mis servicios</h3>${myRole() !== 'viewer' ? '<span class="svbtns"><button class="btn sm sec" data-svia aria-label="Cargar factura">🧾</button><button class="btn sm sec" data-svb="nt" aria-label="Avisos de servicios">🔔</button><button class="btn sm" data-act="svc-new">＋ Agregar</button></span>' : ''}</div>${svcsHTML()}`; }
function tabsModal() {
  const ev = store.type === 'event', all = tabsFor0(ev).filter(x => x[0] !== 'mas'), hid = ui.tabH || [];
  openModal({
    title: '🧭 Pestañas de abajo', body: `<p class="mut sm">Activá las que querés ver. Para ordenarlas, mantené apretada una pestaña de abajo y arrastrala.</p>` + all.map(([k, i]) => sw('t_' + k, !hid.includes(k), `${i} ${esc(tabLabel(k))}`)).join(''),
    actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Guardar', fn: el => { const h = all.filter(([k]) => !gb(el, 't_' + k)).map(x => x[0]); if (h.length >= all.length) { toast('Dejá al menos una'); return false; } ui.tabH = h; setUI(); render(); } }]
  });
}
function profPick() {
  const L = activeProfs();
  openModal({
    title: '🔀 Perfiles', body: L.map(p => `<button class="mrow" data-pfx="${esc(p.id)}"><span class="mi">${profIcon(p)}</span><span class="mt">${esc(p.name)}<small>${p.id === store.activeId ? 'Estás acá' : ''}</small></span><span class="ar">${p.id === store.activeId ? '✓' : '›'}</span></button>`).join(''),
    onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-pfx]'); if (!b) return; closeModal(); if (b.dataset.pfx !== store.activeId) backend.switchTo(b.dataset.pfx); }),
    actions: [{ label: 'Cerrar', cls: 'sec', fn: () => { } }]
  });
}
(() => { let t = 0, g = null, sx = 0, sy = 0;   // mantener apretado: un cuadro de estado abre su edición; un servicio abre la selección
  document.addEventListener('pointerdown', e => { clearTimeout(t); if (modalEl || ui.tab !== 'servicios') return;
    const tl = e.target.closest('.svsum [data-svt]'); if (tl && svTE && tl.dataset.svt !== 'all' && !e.target.closest('[data-svx]')) { g = { el: tl, par: tl.parentNode }; tl.classList.add('drg'); return; }
    const b = e.target.closest('.svsum button'), c = e.target.closest('.sv2[data-svcard]'), h = c && !e.target.closest('a,button,input,select,textarea') ? c : null; if (!b && !h) return; sx = e.clientX; sy = e.clientY;
    t = setTimeout(() => { window.__sw = true; setTimeout(() => { window.__sw = false; }, 700); if (navigator.vibrate) navigator.vibrate(15); if (b) svTE = true; else if (!svSel) svSel = new Set([h.dataset.svcard]); render(); }, 450); });
  document.addEventListener('pointermove', e => { if (!t && !g) return; if (g) { const o = document.elementFromPoint(e.clientX, e.clientY), tg = o && o.closest('.svsum [data-svt]'); if (tg && tg !== g.el && tg.dataset.svt !== 'all') { const k = [...g.par.children], i = k.indexOf(g.el), j = k.indexOf(tg); g.par.insertBefore(g.el, j < i ? tg : tg.nextSibling); } } else if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clearTimeout(t); });
  const up = () => { clearTimeout(t); if (!g) return; const o = [...g.par.children].map(c => c.dataset.svt).filter(Boolean); g.el.classList.remove('drg'); g = null; ui.svT = { ...(ui.svT || {}), o }; setUI(); window.__sw = true; setTimeout(() => { window.__sw = false; }, 300); };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.svsum, .sv2')) e.preventDefault(); });
  document.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('.sv2[data-svcard]')) return; const i = d.dataset.svcard; if (d.open) { if (!svOpen.has(i)) { svOpen.add(i); d.classList.add('svan'); setTimeout(() => d.classList.remove('svan'), 340); } } else svOpen.delete(i); }, true);
})();
document.addEventListener('click', e => { if (modalEl && modalEl.contains(e.target)) return; if (svcClick(e)) return; const b = e.target.closest('[data-sv]'); if (b) svcModal(b.dataset.sv); });
/* Mantener apretada una pestaña de abajo para moverla */
{ let dg = null, dgEnd = 0;
  const bar = () => document.querySelector('.tabbar'), drop = save => { if (!dg) return; clearTimeout(dg.t); const d = dg; dg = null; if (!d.on) return; d.el.classList.remove('tdrag'); dgEnd = Date.now(); if (save) { ui.tabO = [...document.querySelectorAll('.tabbar .tab[data-act="tab"]')].map(x => x.dataset.k); setUI(); } render(); };
  document.addEventListener('pointerdown', e => { const c = e.target.closest('.tabbar .tab[data-act="tab"]'); if (!c || !e.isPrimary) return; drop(); dg = { el: c, x: e.clientX, y: e.clientY, on: false }; dg.t = setTimeout(() => { if (!dg) return; dg.on = true; c.classList.add('tdrag'); if (navigator.vibrate) navigator.vibrate(15); }, 450); });
  document.addEventListener('pointermove', e => { if (!dg) return; if (!dg.on) { if (Math.hypot(e.clientX - dg.x, e.clientY - dg.y) > 9) drop(); return; } const o = (document.elementFromPoint(e.clientX, e.clientY) || document.body).closest('.tabbar .tab[data-act="tab"]'); if (!o || o === dg.el || o.dataset.k === 'mas') return; const all = [...o.parentElement.querySelectorAll('.tab[data-k]')]; if (all.indexOf(o) > all.indexOf(dg.el)) o.after(dg.el); else o.before(dg.el); });
  document.addEventListener('pointerup', () => drop(true)); document.addEventListener('pointercancel', () => drop(true));
  document.addEventListener('touchmove', e => { if (dg && dg.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('click', e => { if (Date.now() - dgEnd < 350 && e.target.closest('.tabbar')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.tabbar .tab')) e.preventDefault(); });
}
async function start() {
  render();
  if (FIREBASE_CONFIG.apiKey) {
    try { backend = await firebaseBackend(FIREBASE_CONFIG); }
    catch (e) { console.error(e); backend = localBackend(); }
  } else backend = localBackend();
  lockBackend(); fxLoad(); fxLoad2(); lockShow();
  if (backend.demo) { session = { mode: 'app', email: '', msg: '' }; render(); migrateAccts(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
}
start();
