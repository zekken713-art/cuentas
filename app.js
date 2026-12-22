import { FIREBASE_CONFIG } from './firebase-config.js';

/* ================= utilidades ================= */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; };
const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const curMonth = () => new Date().toISOString().slice(0, 7);
const monthLabel = m => { const [y, mo] = m.split('-'); return MONTHS_ES[+mo - 1] + ' ' + y; };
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
const METHOD_HELP = {
  prop: 'Cada uno aporta según el peso de su ingreso (después de descontar los gastos personales/deudas que marques para descontar).',
  half: 'Todo 50 y 50, sin importar el ingreso.',
  pct: 'Elegís el porcentaje de cada uno (ej. 55% / 45%).',
  fixed: 'Una persona aporta un monto fijo por mes y la otra cubre el resto de lo común.',
  eq: 'Calcula el aporte para que a los dos les sobre el mismo % de su ingreso, después de gastos personales descontables y de la parte común.'
};
const TAB_KEYS = ['resumen', 'ingresos', 'fijos', 'variables', 'comparar', 'reportes', 'ajustes'];
const DEF_LABELS = { resumen: 'Resumen', ingresos: 'Ingresos', fijos: 'Gastos fijos', variables: 'Gastos variables', comparar: 'Comparar métodos', reportes: 'Reportes', ajustes: 'Ajustes' };
const DEFAULT_SETTINGS = {
  title: 'Cuentas de a dos', emoji: '💸',
  labels: { ...DEF_LABELS },
  nameA: 'Persona 1', nameB: 'Persona 2', colorA: '#2f6fed', colorB: '#d9468f',
  currency: '$',
  method: 'prop', pctA: 50, fixedA: 0, varMethod: 'same', fund: 0, varBudget: 0,
  categories: ['Comida', 'Súper', 'Transporte', 'Salidas', 'Salud', 'Casa', 'Otros']
};
const EV_TABS = ['personas', 'gastos', 'saldos', 'ajustes'];
const EV_LABELS = { personas: 'Personas', gastos: 'Gastos', saldos: 'Saldos', ajustes: 'Ajustes' };
const EV_SETTINGS = {
  title: 'Evento', emoji: '🎉', labels: { ...EV_LABELS }, currency: '$',
  days: ['Día 1', 'Día 2', 'Día 3'],
  categories: ['Comida', 'Bebida', 'Transporte', 'Alojamiento', 'Actividades', 'Otros']
};
const defaultSettings = t => structuredClone(t === 'event' ? EV_SETTINGS : DEFAULT_SETTINGS);
const tabKeys = () => store.type === 'event' ? EV_TABS : TAB_KEYS;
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
const DEFAULT_THEME = { mode: 'light', accent: '#2f6fed', bg: '#f4f1ea', pattern: 'doodles', patEmojis: '🍕 ❤️ 🏠', patOpacity: 0.18, patSize: 70, font: 'system' };

/* ================= estado ================= */
const store = { type: 'couple', settings: structuredClone(DEFAULT_SETTINGS), incomes: [], fixed: [], vars: [], people: [], items: [], members: [], hhName: '', profiles: [], activeId: '' };
const COLS = ['incomes', 'fixed', 'vars', 'people', 'items'];
let theme = Object.assign({}, DEFAULT_THEME, lsGet('cuentas-theme', {}));
let ui = Object.assign({ month: curMonth(), tab: 'resumen', evTab: 'personas' }, lsGet('cuentas-ui', {}));
let backend = null;          // {upsert, remove, saveSettings, ...}
let session = { mode: 'boot', email: '', msg: '' };   // boot | login | nohome | app
const setUI = () => lsSet('cuentas-ui', ui);
const S = () => store.settings;
const nm = p => p === 'A' ? S().nameA : p === 'B' ? S().nameB : 'Cuenta común';
const cur = () => S().currency || '$';
const fmt = n => (n < 0 ? '-' : '') + cur() + Math.round(Math.abs(n) || 0).toLocaleString('es-AR');
const pc = n => (isFinite(n) ? (n * 100).toFixed(1).replace('.0', '') : '–') + '%';

/* ================= cálculo ================= */
function activeFixed(m) { return store.fixed.filter(f => (!f.from || f.from <= m) && (!f.to || f.to >= m)); }
export function compute(m, method) {
  const P = S(); method = method || P.method;
  const inc = store.incomes.filter(i => i.m === m);
  const g = { A: 0, B: 0 }, tot = { A: 0, B: 0 };
  inc.forEach(i => { tot[i.p] += i.amt; if (i.counts) g[i.p] += i.amt; });
  const act = activeFixed(m);
  const pers = { A: 0, B: 0 }, persD = { A: 0, B: 0 };
  act.filter(f => f.kind !== 'comun').forEach(f => { pers[f.p] += f.amt; if (f.ded !== false) persD[f.p] += f.amt; });
  const common = act.filter(f => f.kind === 'comun');
  const fundAmt = P.fund || 0, budget = P.varBudget || 0;
  const Cfixed = common.reduce((s, f) => s + f.amt, 0);
  const C = Cfixed + fundAmt;
  const Cx = C + (P.varMethod === 'same' ? budget : 0);
  const base = { A: Math.max(g.A - persD.A, 0), B: Math.max(g.B - persD.B, 0) };
  const clamp = x => Math.min(1, Math.max(0, x));
  function fracA(mt) {
    if (mt === 'half') return .5;
    if (mt === 'pct') return clamp((P.pctA || 0) / 100);
    if (mt === 'fixed') return Cx > 0 ? clamp(P.fixedA / Cx) : .5;
    if (mt === 'eq') {
      if (Cx <= 0 || g.A + g.B <= 0) return .5;
      const sA = g.A * (Cx + persD.A + persD.B) / (g.A + g.B) - persD.A;
      return clamp(sA / Cx);
    }
    return base.A + base.B > 0 ? base.A / (base.A + base.B) : .5;
  }
  const fMain = fracA(method);
  let shA = 0;
  common.forEach(f => { const mt = (f.ov && f.ov !== 'def') ? f.ov : method; shA += f.amt * (mt === method ? fMain : fracA(mt)); });
  shA += fundAmt * fMain;
  const shB = C - shA;
  const fVar = P.varMethod === 'same' ? fMain : fracA(P.varMethod);
  const budA = budget * fVar, budB = budget - budA;
  const apA = shA + budA, apB = shB + budB;
  const vs = store.vars.filter(v => (v.date || '').slice(0, 7) === m);
  const vc = vs.filter(v => v.kind === 'comun');
  const spentCommon = { A: 0, B: 0, C: 0 }; vc.forEach(v => spentCommon[v.paidBy] += v.amt);
  const spentCommonTot = spentCommon.A + spentCommon.B + spentCommon.C;
  const persVar = { A: 0, B: 0 }; vs.filter(v => v.kind === 'personal').forEach(v => persVar[v.p] += v.amt);
  const left = { A: tot.A - pers.A - apA - persVar.A, B: tot.B - pers.B - apB - persVar.B };
  const leftBV = { A: tot.A - pers.A - apA, B: tot.B - pers.B - apB };
  return {
    inc, g, tot, pers, act, common, C, Cfixed, fundAmt, budget, fMain, fVar, shA, shB, budA, budB, apA, apB, vs, vc, spentCommon, spentCommonTot, persVar, left, leftBV,
    leftPct: { A: tot.A > 0 ? left.A / tot.A : NaN, B: tot.B > 0 ? left.B / tot.B : NaN },
    leftBVPct: { A: tot.A > 0 ? leftBV.A / tot.A : NaN, B: tot.B > 0 ? leftBV.B / tot.B : NaN }, base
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
  r.style.setProperty('--accent', theme.accent);
  r.style.setProperty('--font', (FONTS[theme.font] || FONTS.system)[1]);
  r.style.setProperty('--a', S().colorA || '#2f6fed');
  r.style.setProperty('--b', S().colorB || '#d9468f');
  const bg = theme.mode === 'dark' ? shade(theme.bg, -0.88) : theme.bg;
  r.style.setProperty('--bg', bg);
  document.body.style.backgroundImage = patternSVG();
  document.body.style.backgroundSize = (num(theme.patSize) || 70) + 'px';
  document.body.style.backgroundAttachment = 'fixed';
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = theme.accent;
  document.title = S().title || 'Cuentas';
}
function shade(hex, amt) { // amt negativo oscurece hacia casi negro
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return '#' + c.map(v => Math.round(v * (1 + amt)).toString(16).padStart(2, '0')).join('');
}

/* ================= render ================= */
let renderPending = false;
function scheduleRender() {
  const a = document.activeElement;
  if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && $('app') && $('app').contains(a)) { renderPending = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (renderPending) setTimeout(() => { const a = document.activeElement; if (!(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) { renderPending = false; render(); } }, 150); });

function render() {
  applyTheme();
  const root = $('root');
  if (session.mode === 'boot') { root.innerHTML = `<div class="center"><h1>${esc(S().emoji)} ${esc(S().title)}</h1><p class="mut">Cargando…</p></div>`; return; }
  if (session.mode === 'login') {
    root.innerHTML = `<div class="center"><h1>${esc(S().emoji)} ${esc(S().title)}</h1>
      <p class="mut">Ingresá con tu cuenta de Google para ver y cargar los gastos compartidos.</p>
      <button class="btn" id="login">Entrar con Google</button>
      <p class="mut" id="lmsg">${esc(session.msg)}</p></div>`;
    $('login').onclick = () => backend.login();
    return;
  }
  if (session.mode === 'nohome' || (session.creating && session.mode === 'app')) {
    const has = store.profiles.length > 0;
    root.innerHTML = `<div class="center"><h1>${esc(S().emoji)} ${esc(S().title)}</h1>
      <p>Sesión: <b>${esc(session.email)}</b></p>
      <p class="mut">${has ? 'Creá un perfil nuevo:' : 'Todavía no hay perfiles para este mail. Si te invitaron, pedí que agreguen exactamente este mail. Si sos la primera persona, creá uno:'}</p>
      <div class="row" style="justify-content:center"><label>Tipo<select id="htype"><option value="couple">Pareja (reparto mensual de gastos)</option><option value="event">Evento o viaje (grupo, por días)</option></select></label>
      <label>Nombre<input type="text" id="hname" value="${has ? 'Nuevo perfil' : 'Nuestro hogar'}"></label><button class="btn" id="hcreate">Crear</button></div>
      <p>${has ? '<button class="btn sec" id="hcancel">Cancelar</button> ' : ''}<button class="btn sec" id="logout">Salir</button></p></div>`;
    $('htype').onchange = e => { if ($('hname').value === 'Nuevo perfil' || $('hname').value === 'Nuestro hogar' || $('hname').value === 'Mi evento') $('hname').value = e.target.value === 'event' ? 'Mi evento' : (has ? 'Nuevo perfil' : 'Nuestro hogar'); };
    $('hcreate').onclick = () => backend.createHome($('hname').value || 'Perfil', $('htype').value);
    if ($('hcancel')) $('hcancel').onclick = () => { session.creating = false; render(); };
    $('logout').onclick = () => backend.logout();
    return;
  }
  const ev = store.type === 'event';
  const tk = tabKeys(), tabNow = ev ? (EV_TABS.includes(ui.evTab) ? ui.evTab : 'personas') : ui.tab;
  const profSel = !backend.demo && store.profiles.length ? `<select id="prof" title="Perfil">${store.profiles.map(p => `<option value="${p.id}" ${p.id === store.activeId ? 'selected' : ''}>${p.type === 'event' ? '🎉' : '💞'} ${esc(p.name)}</option>`).join('')}<option value="__new">➕ Nuevo perfil…</option></select>` : '';
  root.innerHTML = `${backend.demo ? '<div class="banner">Modo demo: los datos se guardan solo en este navegador. Falta conectar Firebase.</div>' : ''}
  <header><h1>${esc(S().emoji)} ${esc(S().title)}</h1>${profSel}${ev ? '' : `<label class="mut">Mes <input type="month" id="month" value="${ui.month}"></label>`}</header>
  <nav id="nav">${tk.map(k => `<button class="${tabNow === k ? 'on' : ''}" data-tab="${k}">${esc(S().labels[k] || defLabels()[k])}</button>`).join('')}</nav>
  <main id="app"></main>`;
  if ($('month')) $('month').onchange = e => { if (e.target.value) { ui.month = e.target.value; setUI(); render(); } };
  if ($('prof')) $('prof').onchange = e => { if (e.target.value === '__new') { session.creating = true; render(); } else backend.switchTo(e.target.value); };
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { if (ev) ui.evTab = b.dataset.tab; else ui.tab = b.dataset.tab; setUI(); render(); });
  const fn = (ev ? { personas: vPersonas, gastos: vGastosEv, saldos: vSaldos, ajustes: vAjustes } : { resumen: vResumen, ingresos: vIngresos, fijos: vFijos, variables: vVariables, comparar: vComparar, reportes: vReportes, ajustes: vAjustes })[tabNow] || (ev ? vPersonas : vResumen);
  $('app').innerHTML = fn();
  bind();
}

const personSel = (f, val) => `<select data-f="${f}"><option value="A" ${val === 'A' ? 'selected' : ''}>${esc(S().nameA)}</option><option value="B" ${val === 'B' ? 'selected' : ''}>${esc(S().nameB)}</option></select>`;
const L = k => esc(S().labels[k] || DEF_LABELS[k]);

function vResumen() {
  const m = ui.month, c = compute(m), P = S();
  const total = c.apA + c.apB || 1;
  const budgetLeft = c.budget - c.spentCommonTot;
  const diff = Math.abs((c.leftBVPct.A || 0) - (c.leftBVPct.B || 0));
  return `
  ${c.tot.B === 0 || c.tot.A === 0 ? `<div class="hint">Falta cargar ingresos de ${c.tot.A === 0 ? esc(P.nameA) : esc(P.nameB)} en ${monthLabel(m)} (pestaña ${L('ingresos')}).</div>` : ''}
  <div class="card"><h2>Reparto de lo común — ${monthLabel(m)} · ${METHODS[P.method]}</h2>
    <div class="grid">
      ${['A', 'B'].map(p => { const ap = p === 'A' ? c.apA : c.apB; return `<div>
        <div class="mut">${esc(nm(p))} aporta a la cuenta común</div>
        <div class="big ${p}">${fmt(ap)}</div>
        <div class="mut">${pc(ap / total)} del total · ${pc(c.tot[p] > 0 ? ap / c.tot[p] : NaN)} de su ingreso</div></div>`; }).join('')}
      <div><div class="mut">Total a juntar por mes</div><div class="big">${fmt(c.apA + c.apB)}</div>
      <div class="mut">fijos ${fmt(c.Cfixed)} · fondo ${fmt(c.fundAmt)} · variables ${fmt(c.budget)}</div></div>
    </div>
    <div class="bar" style="margin-top:10px"><i style="width:${c.apA / total * 100}%;background:var(--a)"></i><i style="width:${c.apB / total * 100}%;background:var(--b)"></i></div>
  </div>
  <div class="card"><h2>Cuánto le queda a cada uno</h2>
    <div class="scroll"><table><tr><th></th><th class="n">${esc(P.nameA)}</th><th class="n">${esc(P.nameB)}</th></tr>
    <tr><td>Ingresos (todos)</td><td class="n">${fmt(c.tot.A)}</td><td class="n">${fmt(c.tot.B)}</td></tr>
    <tr><td>− Gastos personales y deudas fijas</td><td class="n">${fmt(c.pers.A)}</td><td class="n">${fmt(c.pers.B)}</td></tr>
    <tr><td>− Aporte a la cuenta común</td><td class="n">${fmt(c.apA)}</td><td class="n">${fmt(c.apB)}</td></tr>
    <tr><td><b>= Sobrante antes de personales variables</b></td><td class="n"><b>${fmt(c.leftBV.A)}</b> (${pc(c.leftBVPct.A)})</td><td class="n"><b>${fmt(c.leftBV.B)}</b> (${pc(c.leftBVPct.B)})</td></tr>
    <tr><td>− Gastos personales variables</td><td class="n">${fmt(c.persVar.A)}</td><td class="n">${fmt(c.persVar.B)}</td></tr>
    <tr class="hl"><td><b>= Sobrante final</b></td><td class="n"><b>${fmt(c.left.A)}</b> (${pc(c.leftPct.A)})</td><td class="n"><b>${fmt(c.left.B)}</b> (${pc(c.leftPct.B)})</td></tr>
    </table></div>
    ${diff > 0.03 && c.tot.A > 0 && c.tot.B > 0 ? `<div class="hint">Diferencia de ${(diff * 100).toFixed(1)} puntos en el % que le sobra a cada uno. Probá otros métodos en “${L('comparar')}”.</div>` : ''}
  </div>
  <div class="card"><h2>Variables comunes del mes</h2>
    <div>Presupuesto ${fmt(c.budget)} · gastado ${fmt(c.spentCommonTot)} · <span class="${budgetLeft < 0 ? 'bad' : 'ok'}">${budgetLeft < 0 ? 'excedido en ' + fmt(-budgetLeft) : 'quedan ' + fmt(budgetLeft)}</span></div>
    <div class="mut">Desde la cuenta común: ${fmt(c.spentCommon.C)} · pagado por ${esc(P.nameA)}: ${fmt(c.spentCommon.A)} · por ${esc(P.nameB)}: ${fmt(c.spentCommon.B)}</div>
    ${(c.spentCommon.A || c.spentCommon.B) ? `<div class="hint">A reembolsar desde la cuenta común: ${c.spentCommon.A ? `${esc(P.nameA)} ${fmt(c.spentCommon.A)}` : ''} ${c.spentCommon.B ? `${esc(P.nameB)} ${fmt(c.spentCommon.B)}` : ''}</div>` : ''}
  </div>
  <div class="card"><h2>Cuenta común estimada</h2>
    Entran ${fmt(c.apA + c.apB)} · salen fijos ${fmt(c.Cfixed)} + variables ${fmt(c.spentCommonTot)} · <b>saldo ${fmt(c.apA + c.apB - c.Cfixed - c.spentCommonTot)}</b>
    <div class="mut">Incluye el aporte al fondo (${fmt(c.fundAmt)}) y lo no gastado del presupuesto de variables.</div>
  </div>`;
}

function vIngresos() {
  const m = ui.month;
  const list = store.incomes.filter(i => i.m === m);
  const prevHas = store.incomes.some(i => i.m === prevMonth(m));
  const c = compute(m);
  return `<div class="card"><h2>${L('ingresos')} de ${monthLabel(m)}</h2>
  <div class="row">
    <label>Persona${personSel('np', 'A')}</label>
    <label>Concepto<input type="text" id="ni-desc" placeholder="Sueldo, bono, aguinaldo…"></label>
    <label>Monto<input type="number" id="ni-amt" inputmode="decimal"></label>
    <label>¿Cuenta para el reparto?<select id="ni-counts"><option value="1">Sí (habitual)</option><option value="0">No (extraordinario)</option></select></label>
    <button class="btn" id="ni-add">Agregar</button>
    ${prevHas && !list.length ? `<button class="btn sec" id="ni-copy">Copiar de ${monthLabel(prevMonth(m))}</button>` : ''}
  </div>
  <div class="scroll"><table><tr><th>Persona</th><th>Concepto</th><th class="n">Monto</th><th>Cuenta p/ reparto</th><th></th></tr>
  ${list.map(i => `<tr data-id="${esc(i.id)}" data-list="incomes"><td>${personSel('p', i.p)}</td><td><input type="text" data-f="desc" value="${esc(i.desc)}"></td><td class="n"><input type="number" data-f="amt" value="${i.amt}"></td>
  <td><select data-f="counts"><option value="1" ${i.counts ? 'selected' : ''}>Sí</option><option value="0" ${!i.counts ? 'selected' : ''}>No</option></select></td><td><button class="x" data-del>✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Sin ingresos este mes.</td></tr>'}
  </table></div>
  <div class="hint">Un bono o aguinaldo en “No” suma a lo que te queda pero no cambia el reparto. Ponelo en “Sí” si querés que cuente.</div>
  <div>Cuenta para el reparto: ${esc(S().nameA)} ${fmt(c.g.A)} · ${esc(S().nameB)} ${fmt(c.g.B)}</div></div>`;
}

function vFijos() {
  const m = ui.month;
  const kinds = { comun: 'Común', personal: 'Personal', deuda: 'Deuda/tarjeta (personal)' };
  const ovs = { def: 'Método general', prop: 'Proporcional', half: 'Mitad', pct: 'Porcentaje fijo' };
  return `<div class="card"><h2>${L('fijos')} (los activos en ${monthLabel(m)} resaltados)</h2>
  <div class="row">
    <label>Concepto<input type="text" id="nf-desc" placeholder="Alquiler, internet, gimnasio…"></label>
    <label>Monto mensual<input type="number" id="nf-amt" inputmode="decimal"></label>
    <label>Tipo<select id="nf-kind">${Object.entries(kinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label>De quién (si es personal)${personSel('nfp', 'A')}</label>
    <label>Desde<input type="month" id="nf-from"></label>
    <label>Hasta<input type="month" id="nf-to"></label>
    <button class="btn" id="nf-add">Agregar</button>
  </div>
  <div class="scroll"><table><tr><th>Concepto</th><th class="n">Monto</th><th>Tipo</th><th>De</th><th>Desde</th><th>Hasta</th><th>Reparto / ¿se descuenta?</th><th></th></tr>
  ${store.fixed.map(f => { const on = (!f.from || f.from <= m) && (!f.to || f.to >= m); return `<tr data-id="${esc(f.id)}" data-list="fixed" class="${on ? 'hl' : ''}">
  <td><input type="text" data-f="desc" value="${esc(f.desc)}"></td><td class="n"><input type="number" data-f="amt" value="${f.amt}"></td>
  <td><select data-f="kind">${Object.entries(kinds).map(([k, v]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
  <td>${f.kind === 'comun' ? '<span class="mut">–</span>' : personSel('p', f.p)}</td>
  <td><input type="month" data-f="from" value="${f.from || ''}"></td><td><input type="month" data-f="to" value="${f.to || ''}"></td>
  <td>${f.kind === 'comun' ? `<select data-f="ov">${Object.entries(ovs).map(([k, v]) => `<option value="${k}" ${(f.ov || 'def') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : `<select data-f="ded"><option value="1" ${f.ded !== false ? 'selected' : ''}>Se descuenta</option><option value="0" ${f.ded === false ? 'selected' : ''}>No se descuenta</option></select>`}</td>
  <td><button class="x" data-del>✕</button></td></tr>`; }).join('') || '<tr><td colspan="8" class="mut">Sin gastos fijos.</td></tr>'}
  </table></div>
  <div class="hint"><b>Común</b>: se reparte según el método. <b>Personal / Deuda</b>: lo paga solo esa persona; elegís si se descuenta del ingreso antes de repartir. “Hasta” sirve para cuotas que terminan. Si sube el alquiler: poné “Hasta” al viejo y agregá uno nuevo con “Desde”.</div></div>`;
}

function vVariables() {
  const m = ui.month, P = S();
  const list = store.vars.filter(v => (v.date || '').slice(0, 7) === m).sort((a, b) => a.date < b.date ? 1 : -1);
  const today = new Date().toISOString().slice(0, 10);
  const dflt = today.slice(0, 7) === m ? today : m + '-01';
  const cats = [...new Set([...(P.categories || []), ...store.vars.map(v => v.cat).filter(Boolean)])];
  return `<div class="card"><h2>${L('variables')} de ${monthLabel(m)}</h2>
  <div class="row">
    <label>Fecha<input type="date" id="nv-date" value="${dflt}"></label>
    <label>Concepto<input type="text" id="nv-desc" placeholder="Súper, farmacia…"></label>
    <label>Categoría<input type="text" id="nv-cat" list="cats" placeholder="Comida"></label>
    <datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <label>Monto<input type="number" id="nv-amt" inputmode="decimal"></label>
    <label>Tipo<select id="nv-kind"><option value="comun">Común (compartido)</option><option value="personal">Personal</option></select></label>
    <label>Lo pagó / de quién<select id="nv-who"><option value="A">${esc(P.nameA)}</option><option value="B">${esc(P.nameB)}</option><option value="C">Cuenta común (solo común)</option></select></label>
    <button class="btn" id="nv-add">Agregar</button>
  </div>
  <div class="scroll"><table><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th class="n">Monto</th><th>Tipo</th><th>Pagó / de</th><th></th></tr>
  ${list.map(v => `<tr data-id="${esc(v.id)}" data-list="vars"><td><input type="date" data-f="date" value="${esc(v.date)}"></td><td><input type="text" data-f="desc" value="${esc(v.desc)}"></td><td><input type="text" data-f="cat" list="cats" value="${esc(v.cat || '')}"></td>
  <td class="n"><input type="number" data-f="amt" value="${v.amt}"></td>
  <td><select data-f="kind"><option value="comun" ${v.kind === 'comun' ? 'selected' : ''}>Común</option><option value="personal" ${v.kind === 'personal' ? 'selected' : ''}>Personal</option></select></td>
  <td>${v.kind === 'comun' ? `<select data-f="paidBy"><option value="A" ${v.paidBy === 'A' ? 'selected' : ''}>${esc(P.nameA)}</option><option value="B" ${v.paidBy === 'B' ? 'selected' : ''}>${esc(P.nameB)}</option><option value="C" ${v.paidBy === 'C' ? 'selected' : ''}>Cuenta común</option></select>` : personSel('p', v.p)}</td>
  <td><button class="x" data-del>✕</button></td></tr>`).join('') || '<tr><td colspan="7" class="mut">Sin gastos este mes.</td></tr>'}
  </table></div>
  <div class="hint">Un gasto común pagado desde la cuenta común no genera deuda. Si lo paga ${esc(P.nameA)} o ${esc(P.nameB)} con su plata, queda “a reembolsar” en el resumen.</div></div>`;
}

function vComparar() {
  const m = ui.month, P = S();
  const rows = Object.keys(METHODS).map(k => ({ k, c: compute(m, k) }));
  return `<div class="card"><h2>${L('comparar')} — ${monthLabel(m)}</h2>
  <div class="scroll"><table><tr><th>Método</th><th class="n">${esc(P.nameA)} aporta</th><th class="n">${esc(P.nameB)} aporta</th><th class="n">% ${esc(P.nameA)}</th><th class="n">Sobra ${esc(P.nameA)}</th><th class="n">Sobra ${esc(P.nameB)}</th><th class="n">% sobra ${esc(P.nameA)}</th><th class="n">% sobra ${esc(P.nameB)}</th></tr>
  ${rows.map(({ k, c }) => `<tr class="${k === P.method ? 'hl' : ''}"><td>${METHODS[k]}${k === P.method ? ' ✓' : ''}</td><td class="n">${fmt(c.apA)}</td><td class="n">${fmt(c.apB)}</td><td class="n">${pc(c.apA / ((c.apA + c.apB) || 1))}</td><td class="n">${fmt(c.leftBV.A)}</td><td class="n">${fmt(c.leftBV.B)}</td><td class="n">${pc(c.leftBVPct.A)}</td><td class="n">${pc(c.leftBVPct.B)}</td></tr>`).join('')}
  </table></div>
  <div class="hint">“Porcentaje fijo” y “monto fijo” usan los valores de Ajustes → Reparto. Para elegir uno, cambialo ahí.</div></div>`;
}

function vReportes() {
  const m = ui.month, P = S(), c = compute(m);
  const cats = {};
  c.vs.forEach(v => { const k = v.cat || 'Sin categoría'; cats[k] = cats[k] || { comun: 0, A: 0, B: 0 }; if (v.kind === 'comun') cats[k].comun += v.amt; else cats[k][v.p] += v.amt; });
  const fairA = c.spentCommonTot * c.fVar, fairB = c.spentCommonTot - fairA;
  const hist = []; let mm = m; for (let i = 0; i < 6; i++) { hist.unshift(mm); mm = prevMonth(mm); }
  const H = hist.map(x => ({ m: x, c: compute(x) }));
  return `<div class="card"><h2>Variables por categoría — ${monthLabel(m)}</h2>
  <div class="scroll"><table><tr><th>Categoría</th><th class="n">Común</th><th class="n">Personal ${esc(P.nameA)}</th><th class="n">Personal ${esc(P.nameB)}</th></tr>
  ${Object.entries(cats).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${fmt(v.comun)}</td><td class="n">${fmt(v.A)}</td><td class="n">${fmt(v.B)}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Sin gastos.</td></tr>'}
  </table></div></div>
  <div class="card"><h2>¿Quién gastó de más? (variables comunes)</h2>
  <table><tr><th></th><th class="n">${esc(P.nameA)}</th><th class="n">${esc(P.nameB)}</th></tr>
  <tr><td>Pagó de su bolsillo</td><td class="n">${fmt(c.spentCommon.A)}</td><td class="n">${fmt(c.spentCommon.B)}</td></tr>
  <tr><td>Le correspondía según el reparto</td><td class="n">${fmt(fairA)}</td><td class="n">${fmt(fairB)}</td></tr>
  <tr><td>Gastos personales variables</td><td class="n">${fmt(c.persVar.A)}</td><td class="n">${fmt(c.persVar.B)}</td></tr></table></div>
  <div class="card"><h2>Últimos 6 meses</h2><div class="scroll"><table><tr><th>Mes</th><th class="n">Ingresos ${esc(P.nameA)}</th><th class="n">Ingresos ${esc(P.nameB)}</th><th class="n">Aporte ${esc(P.nameA)}</th><th class="n">Aporte ${esc(P.nameB)}</th><th class="n">Variables</th><th class="n">% sobra ${esc(P.nameA)}</th><th class="n">% sobra ${esc(P.nameB)}</th></tr>
  ${H.map(({ m: x, c: k }) => `<tr><td>${monthLabel(x)}</td><td class="n">${fmt(k.tot.A)}</td><td class="n">${fmt(k.tot.B)}</td><td class="n">${fmt(k.apA)}</td><td class="n">${fmt(k.apB)}</td><td class="n">${fmt(k.vs.reduce((s, v) => s + v.amt, 0))}</td><td class="n">${pc(k.leftPct.A)}</td><td class="n">${pc(k.leftPct.B)}</td></tr>`).join('')}
  </table></div></div>`;
}

function vAjustes() {
  const P = S(), T = theme;
  const patBtn = k => { const p = PATTERNS[k]; const saved = theme.pattern; theme.pattern = k; const url = patternSVG(); theme.pattern = saved; return `<div class="pat ${T.pattern === k ? 'on' : ''}" data-pat="${k}" style="background-image:${url};background-size:${num(T.patSize) || 70}px"><span>${p.name}</span></div>`; };
  const members = store.members || [];
  const ev = store.type === 'event';
  const namesCard = ev ? `<div class="card"><h2>Nombres y textos (compartido)</h2>
  <div class="row"><label>Nombre del evento<input type="text" data-s="title" value="${esc(P.title)}"></label><label>Emoji<input type="text" data-s="emoji" value="${esc(P.emoji)}" size="3"></label><label>Símbolo de moneda<input type="text" data-s="currency" value="${esc(P.currency)}" size="4"></label></div>
  <label class="mut">Días del evento (separados por coma)<textarea data-days style="min-height:50px">${esc((P.days || []).join(', '))}</textarea></label>
  <label class="mut">Categorías de gasto (separadas por coma)<textarea data-cats style="min-height:50px">${esc((P.categories || []).join(', '))}</textarea></label></div>` : '';
  return `
  ${namesCard}
  ${ev ? '' : `<div class="card"><h2>Nombres y textos (compartido)</h2>
  <div class="row"><label>Nombre de la app<input type="text" data-s="title" value="${esc(P.title)}"></label><label>Emoji<input type="text" data-s="emoji" value="${esc(P.emoji)}" size="3"></label><label>Símbolo de moneda<input type="text" data-s="currency" value="${esc(P.currency)}" size="4"></label></div>
  <div class="row"><label>Persona 1<input type="text" data-s="nameA" value="${esc(P.nameA)}"></label><label>Color<input type="color" data-s="colorA" value="${P.colorA}"></label>
  <label>Persona 2<input type="text" data-s="nameB" value="${esc(P.nameB)}"></label><label>Color<input type="color" data-s="colorB" value="${P.colorB}"></label></div>
  <div class="row">${TAB_KEYS.map(k => `<label>Pestaña “${DEF_LABELS[k]}”<input type="text" data-lbl="${k}" value="${esc(P.labels[k] || DEF_LABELS[k])}"></label>`).join('')}</div>
  <label class="mut">Categorías de gasto (separadas por coma)<textarea data-cats style="min-height:50px">${esc((P.categories || []).join(', '))}</textarea></label></div>

  <div class="card"><h2>Reparto (compartido)</h2>
  <div class="row"><label>Método<select data-s="method">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${P.method === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  ${P.method === 'pct' ? `<label>% que paga ${esc(P.nameA)}<input type="number" data-s="pctA" value="${P.pctA}" min="0" max="100"></label><span class="mut">${esc(P.nameB)}: ${100 - P.pctA}%</span>` : ''}
  ${P.method === 'fixed' ? `<label>Monto fijo que aporta ${esc(P.nameA)}<input type="number" data-s="fixedA" value="${P.fixedA}"></label>` : ''}</div>
  <div class="hint">${METHOD_HELP[P.method]}</div>
  <div class="row"><label>Presupuesto mensual de variables comunes<input type="number" data-s="varBudget" value="${P.varBudget}"></label>
  <label>Cómo se reparte ese presupuesto<select data-s="varMethod"><option value="same" ${P.varMethod === 'same' ? 'selected' : ''}>Igual que los fijos</option><option value="half" ${P.varMethod === 'half' ? 'selected' : ''}>Mitad y mitad</option><option value="prop" ${P.varMethod === 'prop' ? 'selected' : ''}>Proporcional al ingreso</option></select></label>
  <label>Aporte mensual al fondo común<input type="number" data-s="fund" value="${P.fund}"></label></div></div>`}

  <div class="card"><h2>Apariencia (solo en este dispositivo)</h2>
  <div class="row"><label>Modo<select data-t="mode"><option value="light" ${T.mode === 'light' ? 'selected' : ''}>Claro</option><option value="dark" ${T.mode === 'dark' ? 'selected' : ''}>Oscuro</option></select></label>
  <label>Color principal<input type="color" data-t="accent" value="${T.accent}"></label>
  <label>Color de fondo<input type="color" data-t="bg" value="${T.bg}"></label>
  <label>Letra<select data-t="font">${Object.entries(FONTS).map(([k, v]) => `<option value="${k}" ${T.font === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label></div>
  <div class="mut" style="margin-bottom:6px">Dibujitos de fondo</div>
  <div class="pats">${Object.keys(PATTERNS).map(patBtn).join('')}</div>
  ${T.pattern === 'custom' ? `<div class="row" style="margin-top:8px"><label>Tus emojis (separados por espacio)<input type="text" data-t="patEmojis" value="${esc(T.patEmojis)}"></label></div>` : ''}
  <div class="row" style="margin-top:8px"><label>Intensidad<input type="range" min="0.04" max="0.6" step="0.02" data-t="patOpacity" value="${T.patOpacity}"></label><label>Tamaño<input type="range" min="40" max="160" step="5" data-t="patSize" value="${T.patSize}"></label>
  <button class="btn sec" id="t-reset">Restaurar apariencia</button></div></div>

  <div class="card"><h2>Compartir con otra persona</h2>
  ${backend.demo ? '<div class="hint">Disponible cuando esté conectado Firebase.</div>' : `
  <div class="mut">Perfil: ${esc(store.hhName)}. Pueden entrar con su cuenta de Google estas personas:</div>
  <div>${members.map(e => `<span class="chip">${esc(e)} ${e !== session.email ? `<button class="x" data-rm="${esc(e)}">✕</button>` : '(vos)'}</span>`).join('')}</div>
  <div class="row" style="margin-top:8px"><label>Mail de Google de la otra persona<input type="email" id="inv-mail" placeholder="nombre@gmail.com"></label><button class="btn" id="inv-add">Dar acceso</button></div>
  <div class="mut">Después abre el link de la app y entra con ese mail de Google. Verá los mismos datos en tiempo real.</div>`}
  </div>

  <div class="card"><h2>Respaldo</h2>
  <div class="row"><button class="btn sec" id="d-exp">Copiar respaldo (texto)</button><button class="btn sec" id="d-imp">Importar respaldo pegado abajo</button></div>
  <textarea id="d-box" placeholder="Acá aparece el respaldo / pegá uno para importar"></textarea><div class="mut" id="d-msg"></div>
  ${backend.demo ? '' : `<div class="row" style="margin-top:10px"><button class="btn sec" id="logout">Cerrar sesión (${esc(session.email)})</button></div>`}</div>`;
}

/* ================= perfil evento ================= */
const dayName = i => (S().days || [])[+i] ?? ('Día ' + (+i + 1));
const presentDays = p => Array.isArray(p.days) ? p.days : (S().days || []).map((_, i) => i);
function consumersOf(it) {
  const ids = store.people.map(p => p.id);
  if (Array.isArray(it.cons) && it.cons.length) return it.cons.filter(id => ids.includes(id));
  return store.people.filter(p => it.day === 'all' || it.day == null || it.day === '' || presentDays(p).includes(+it.day)).map(p => p.id);
}
export function evCompute() {
  const paid = {}, owed = {}, detail = {}, byDay = {};
  store.people.forEach(p => { paid[p.id] = 0; owed[p.id] = 0; detail[p.id] = []; });
  let total = 0, unassigned = 0;
  store.items.forEach(it => {
    const a = num(it.amt); total += a;
    const k = (it.day === 'all' || it.day == null || it.day === '') ? 'all' : String(it.day);
    byDay[k] = (byDay[k] || 0) + a;
    if (paid[it.paidBy] !== undefined) paid[it.paidBy] += a;
    const cons = consumersOf(it);
    if (!cons.length) { unassigned += a; return; }
    cons.forEach(id => { owed[id] += a / cons.length; detail[id].push({ it, sh: a / cons.length }); });
  });
  const bal = {}; store.people.forEach(p => bal[p.id] = paid[p.id] - owed[p.id]);
  const cr = store.people.filter(p => bal[p.id] > 0.5).map(p => ({ id: p.id, v: bal[p.id] })).sort((x, y) => y.v - x.v);
  const db = store.people.filter(p => bal[p.id] < -0.5).map(p => ({ id: p.id, v: -bal[p.id] })).sort((x, y) => y.v - x.v);
  const tr = []; let i = 0, j = 0;
  while (i < db.length && j < cr.length) {
    const x = Math.min(db[i].v, cr[j].v);
    tr.push({ from: db[i].id, to: cr[j].id, amt: x });
    db[i].v -= x; cr[j].v -= x;
    if (db[i].v < 0.5) i++; if (cr[j].v < 0.5) j++;
  }
  return { paid, owed, bal, detail, total, unassigned, byDay, transfers: tr };
}
const pName = id => (store.people.find(p => p.id === id) || { name: '(borrado)' }).name;
const dayOpts = (val, withAll = true) => (withAll ? `<option value="all" ${val === 'all' || val == null || val === '' ? 'selected' : ''}>Todos los días</option>` : '') + (S().days || []).map((d, i) => `<option value="${i}" ${String(val) === String(i) ? 'selected' : ''}>${esc(d)}</option>`).join('');
const peopleOpts = val => store.people.map(p => `<option value="${p.id}" ${p.id === val ? 'selected' : ''}>${esc(p.name)}</option>`).join('');

function vPersonas() {
  const days = S().days || [];
  return `<div class="card"><h2>Personas del evento</h2>
  <div class="hint">Tildá los días en que está cada persona: los gastos de un día se reparten solo entre quienes estaban. No hace falta que tengan cuenta de Google.</div>
  <div class="scroll"><table><tr><th>Nombre</th>${days.map(d => `<th>${esc(d)}</th>`).join('')}<th></th></tr>
  ${store.people.map(p => `<tr data-list="people" data-id="${p.id}"><td><input type="text" data-f="name" value="${esc(p.name)}"></td>
    ${days.map((d, i) => `<td><input type="checkbox" data-pday="${i}" ${presentDays(p).includes(i) ? 'checked' : ''}></td>`).join('')}
    <td><button class="x" data-del>✕</button></td></tr>`).join('') || `<tr><td colspan="${days.length + 2}" class="mut">Todavía no hay personas.</td></tr>`}</table></div>
  <div class="row" style="margin-top:10px"><label>Nueva persona<input type="text" id="np-name" placeholder="Nombre"></label><button class="btn" id="np-add">Agregar</button></div>
  <div class="mut">Los días se editan en Ajustes.</div></div>`;
}
function vGastosEv() {
  if (!store.people.length) return `<div class="card"><div class="hint">Primero agregá personas en la pestaña “${esc(S().labels.personas || 'Personas')}”.</div></div>`;
  const cats = S().categories || [];
  const items = [...store.items].sort((a, b) => (a.day === 'all' ? -1 : a.day) - (b.day === 'all' ? -1 : b.day) || (a.desc || '').localeCompare(b.desc || ''));
  return `<div class="card"><h2>Cargar gasto</h2>
  <div class="row"><label>Qué<input type="text" id="ng-desc" placeholder="Carne, hielo, nafta…"></label><label>Monto<input type="number" id="ng-amt" inputmode="decimal"></label>
  <label>Pagó<select id="ng-paid">${peopleOpts(ui.lastPaid)}</select></label><label>Día<select id="ng-day">${dayOpts(ui.lastDay)}</select></label>
  <label>Categoría<select id="ng-cat">${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></label><button class="btn" id="ng-add">Agregar</button></div>
  <div class="mut">Por defecto se reparte entre quienes estaban ese día. Para excluir o elegir quiénes consumieron, usá “Quiénes” en la lista.</div></div>
  <div class="card"><h2>Gastos (${items.length})</h2><div class="scroll"><table><tr><th>Qué</th><th class="n">Monto</th><th>Pagó</th><th>Día</th><th>Cat.</th><th>Quiénes consumieron</th><th></th></tr>
  ${items.map(it => {
    const cons = consumersOf(it), custom = Array.isArray(it.cons) && it.cons.length;
    const label = custom ? cons.length + ' elegidas' : 'Presentes (' + cons.length + ')';
    return `<tr data-list="items" data-id="${it.id}"><td><input type="text" data-f="desc" value="${esc(it.desc)}"></td>
    <td class="n"><input type="number" data-f="amt" value="${num(it.amt)}"></td>
    <td><select data-f="paidBy">${peopleOpts(it.paidBy)}</select></td>
    <td><select data-f="day">${dayOpts(it.day)}</select></td>
    <td><select data-f="cat">${[...new Set([...cats, it.cat].filter(Boolean))].map(c => `<option ${c === it.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></td>
    <td><details ${ui.openItem === it.id ? 'open' : ''} data-det="${it.id}"><summary>${label}</summary>
      ${store.people.map(p => `<label style="display:block"><input type="checkbox" data-cons="${p.id}" ${cons.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}
      <button class="btn sec" data-consreset>Volver a “presentes”</button></details></td>
    <td><button class="x" data-del>✕</button></td></tr>`;
  }).join('') || '<tr><td colspan="7" class="mut">Sin gastos todavía.</td></tr>'}</table></div></div>`;
}
function vSaldos() {
  if (!store.people.length) return `<div class="card"><div class="hint">Agregá personas y gastos para ver los saldos.</div></div>`;
  const c = evCompute(), days = S().days || [];
  return `<div class="grid"><div class="card"><div class="mut">Total gastado</div><div class="big">${fmt(c.total)}</div><div class="mut">${store.items.length} gastos · ${store.people.length} personas</div></div>
  <div class="card"><div class="mut">Promedio por persona</div><div class="big">${fmt(c.total / store.people.length)}</div><div class="mut">solo referencia; el reparto real depende de quién consumió</div></div></div>
  ${c.unassigned ? `<div class="hint">Hay ${fmt(c.unassigned)} en gastos sin nadie que consuma (revisá los días o los consumidores).</div>` : ''}
  <div class="card"><h2>Quién le paga a quién</h2>${c.transfers.length ? `<table>${c.transfers.map(t => `<tr><td><b>${esc(pName(t.from))}</b> le paga a <b>${esc(pName(t.to))}</b></td><td class="n big">${fmt(t.amt)}</td></tr>`).join('')}</table>` : '<div class="mut">Todo saldado.</div>'}</div>
  <div class="card"><h2>Por persona</h2><div class="scroll"><table><tr><th>Persona</th><th class="n">Puso</th><th class="n">Consumió</th><th class="n">Saldo</th></tr>
  ${store.people.map(p => `<tr><td>${esc(p.name)}</td><td class="n">${fmt(c.paid[p.id])}</td><td class="n">${fmt(c.owed[p.id])}</td><td class="n ${c.bal[p.id] >= 0 ? 'ok' : 'bad'}">${c.bal[p.id] >= 0 ? 'recibe ' : 'debe '}${fmt(Math.abs(c.bal[p.id]))}</td></tr>`).join('')}</table></div></div>
  <div class="card"><h2>Gasto por día</h2><table>${[...days.map((d, i) => [d, c.byDay[i]]), ['Todos los días', c.byDay.all]].filter(x => x[1]).map(x => `<tr><td>${esc(x[0])}</td><td class="n">${fmt(x[1])}</td></tr>`).join('') || '<tr><td class="mut">Sin datos.</td></tr>'}</table></div>
  <div class="card"><h2>Detalle de cada uno</h2>${store.people.map(p => `<details><summary><b>${esc(p.name)}</b> · consumió ${fmt(c.owed[p.id])}</summary><table>${c.detail[p.id].map(d => `<tr><td>${esc(d.it.desc)}</td><td class="mut">${esc(d.it.day === 'all' || d.it.day == null ? 'Todos' : dayName(d.it.day))}</td><td class="n">${fmt(d.sh)}</td></tr>`).join('') || '<tr><td class="mut">Nada.</td></tr>'}</table></details>`).join('')}</div>`;
}
function bindEv(app) {
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  app.querySelectorAll('[data-pday]').forEach(cb => cb.addEventListener('change', () => {
    const tr = cb.closest('tr'), p = store.people.find(x => x.id === tr.dataset.id); if (!p) return;
    const set = new Set(presentDays(p)); const i = +cb.dataset.pday; cb.checked ? set.add(i) : set.delete(i);
    p.days = [...set].sort((a, b) => a - b); backend.upsert('people', p);
  }));
  on('np-add', () => { const n = ($('np-name').value || '').trim(); if (n) backend.upsert('people', { id: uid(), name: n, days: (S().days || []).map((_, i) => i) }); });
  const np = $('np-name'); if (np) np.addEventListener('keydown', e => { if (e.key === 'Enter') $('np-add').click(); });
  on('ng-add', () => {
    const amt = num($('ng-amt').value); if (!amt) return;
    ui.lastPaid = $('ng-paid').value; ui.lastDay = $('ng-day').value; setUI();
    backend.upsert('items', { id: uid(), desc: $('ng-desc').value || 'Gasto', amt, paidBy: ui.lastPaid, day: ui.lastDay, cat: $('ng-cat').value });
  });
  app.querySelectorAll('[data-cons]').forEach(cb => cb.addEventListener('change', () => {
    const tr = cb.closest('tr'), it = store.items.find(x => x.id === tr.dataset.id); if (!it) return;
    const set = new Set(consumersOf(it)); cb.checked ? set.add(cb.dataset.cons) : set.delete(cb.dataset.cons);
    it.cons = [...set]; if (!it.cons.length) delete it.cons; ui.openItem = it.id; backend.upsert('items', it);
  }));
  app.querySelectorAll('[data-consreset]').forEach(b => b.onclick = () => {
    const tr = b.closest('tr'), it = store.items.find(x => x.id === tr.dataset.id); if (!it) return;
    delete it.cons; backend.upsert('items', it);
  });
}

/* ================= eventos ================= */
function bind() {
  const app = $('app');
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  app.querySelectorAll('tr[data-list]').forEach(tr => {
    const col = tr.dataset.list, it = store[col].find(x => x.id === tr.dataset.id);
    if (!it) return;
    tr.querySelectorAll('[data-f]').forEach(el => el.addEventListener('change', () => {
      const f = el.dataset.f; let v = el.value;
      if (el.type === 'number') v = num(v);
      if (f === 'counts' || f === 'ded') v = v === '1';
      it[f] = v;
      if (f === 'kind' && it.kind !== 'comun' && !it.p) it.p = 'A';
      backend.upsert(col, it); render();
    }));
    const d = tr.querySelector('[data-del]'); if (d) d.onclick = () => backend.remove(col, it.id);
  });
  on('ni-add', () => {
    const amt = num($('ni-amt').value); if (!amt) return;
    backend.upsert('incomes', { id: uid(), m: ui.month, p: app.querySelector('[data-f=np]').value, desc: $('ni-desc').value || 'Ingreso', amt, counts: $('ni-counts').value === '1' });
  });
  on('ni-copy', () => store.incomes.filter(i => i.m === prevMonth(ui.month) && i.counts).forEach(i => backend.upsert('incomes', { ...i, id: uid(), m: ui.month })));
  on('nf-add', () => {
    const amt = num($('nf-amt').value); if (!amt) return;
    backend.upsert('fixed', { id: uid(), desc: $('nf-desc').value || 'Gasto', amt, kind: $('nf-kind').value, p: app.querySelector('[data-f=nfp]').value, from: $('nf-from').value, to: $('nf-to').value, ov: 'def', ded: true });
  });
  on('nv-add', () => {
    const amt = num($('nv-amt').value); if (!amt) return;
    const kind = $('nv-kind').value, who = $('nv-who').value;
    const v = { id: uid(), date: $('nv-date').value || new Date().toISOString().slice(0, 10), desc: $('nv-desc').value || 'Gasto', cat: $('nv-cat').value, amt, kind, paidBy: kind === 'comun' ? who : 'A', p: who === 'B' ? 'B' : 'A' };
    ui.month = v.date.slice(0, 7); setUI(); backend.upsert('vars', v);
  });
  // ajustes compartidos
  app.querySelectorAll('[data-s]').forEach(el => el.addEventListener('change', () => {
    const k = el.dataset.s; let v = el.value;
    if (el.type === 'number') v = num(v);
    if (k === 'pctA') v = Math.min(100, Math.max(0, v));
    S()[k] = v; backend.saveSettings(); render();
  }));
  app.querySelectorAll('[data-lbl]').forEach(el => el.addEventListener('change', () => { S().labels[el.dataset.lbl] = el.value || DEF_LABELS[el.dataset.lbl]; backend.saveSettings(); render(); }));
  const dys = app.querySelector('[data-days]');
  if (dys) dys.addEventListener('change', () => { const d = dys.value.split(',').map(s => s.trim()).filter(Boolean); S().days = d.length ? d : ['Día 1']; backend.saveSettings(); render(); });
  bindEv(app);
  const cats = app.querySelector('[data-cats]');
  if (cats) cats.addEventListener('change', () => { S().categories = cats.value.split(',').map(s => s.trim()).filter(Boolean); backend.saveSettings(); render(); });
  // apariencia local
  app.querySelectorAll('[data-t]').forEach(el => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    let v = el.value; if (el.type === 'range') v = num(v);
    theme[el.dataset.t] = v; lsSet('cuentas-theme', theme); applyTheme();
    if (el.type !== 'range' && el.type !== 'color') render();
  }));
  app.querySelectorAll('[data-t][type=range]').forEach(el => el.addEventListener('change', render));
  app.querySelectorAll('[data-pat]').forEach(el => el.onclick = () => { theme.pattern = el.dataset.pat; lsSet('cuentas-theme', theme); render(); });
  on('t-reset', () => { theme = { ...DEFAULT_THEME }; lsSet('cuentas-theme', theme); render(); });
  // compartir
  on('inv-add', () => { const e = ($('inv-mail').value || '').trim().toLowerCase(); if (/^\S+@\S+\.\S+$/.test(e)) backend.addMember(e); });
  app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => backend.removeMember(b.dataset.rm));
  on('logout', () => backend.logout());
  // respaldo
  on('d-exp', async () => {
    const t = JSON.stringify({ type: store.type, settings: store.settings, incomes: store.incomes, fixed: store.fixed, vars: store.vars, people: store.people, items: store.items });
    $('d-box').value = t; $('d-box').select();
    try { await navigator.clipboard.writeText(t); $('d-msg').textContent = 'Copiado.'; } catch (e) { $('d-msg').textContent = 'Copialo del cuadro.'; }
  });
  on('d-imp', () => {
    try {
      const o = JSON.parse($('d-box').value);
      if (!o.settings) throw 0;
      Object.assign(S(), o.settings); backend.saveSettings();
      COLS.forEach(c => (o[c] || []).forEach(it => backend.upsert(c, { ...it, id: it.id || uid() })));
      $('d-msg').textContent = 'Importado.';
    } catch (e) { $('d-msg').textContent = 'Respaldo inválido.'; }
  });
}

/* ================= backend local (demo) ================= */
function localBackend() {
  const isEv = /[?&]demo=event/.test(location.search);
  const KEY = isEv ? 'cuentas-demo-ev' : 'cuentas-demo-v2';
  const saved = lsGet(KEY, null);
  store.type = isEv ? 'event' : 'couple'; store.settings = defaultSettings(store.type);
  if (saved) { store.settings = Object.assign(defaultSettings(store.type), saved.settings); store.settings.labels = Object.assign({ ...defLabels() }, saved.settings?.labels); COLS.forEach(c => store[c] = saved[c] || []); }
  const persist = () => lsSet(KEY, { settings: store.settings, ...Object.fromEntries(COLS.map(c => [c, store[c]])) });
  return {
    demo: true,
    upsert(col, it) { const i = store[col].findIndex(x => x.id === it.id); if (i >= 0) store[col][i] = it; else store[col].push(it); persist(); render(); },
    remove(col, id) { store[col] = store[col].filter(x => x.id !== id); persist(); render(); },
    saveSettings() { persist(); },
    login() { }, logout() { }, createHome() { }, addMember() { }, removeMember() { }, switchTo() { }
  };
}

/* ================= backend Firebase ================= */
async function firebaseBackend(cfg) {
  const V = '10.14.1';
  const [appM, authM, fsM] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = appM.initializeApp(cfg);
  const auth = authM.getAuth(app);
  let db;
  try { db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache() }); } catch (e) { db = fsM.getFirestore(app); }
  let hid = null, unsubs = [], unsubQ = () => { };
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
    saveSettings() { fsM.updateDoc(hhRef(), { settings: store.settings }).catch(err); },
    addMember(e) { fsM.updateDoc(hhRef(), { members: fsM.arrayUnion(e) }).catch(err); },
    removeMember(e) { fsM.updateDoc(hhRef(), { members: fsM.arrayRemove(e) }).catch(err); },
    async login() {
      const provider = new authM.GoogleAuthProvider();
      try { await authM.signInWithPopup(auth, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) await authM.signInWithRedirect(auth, provider);
        else { session.msg = 'No se pudo entrar: ' + (e.code || e.message); render(); }
      }
    },
    async logout() { unsubQ(); unsubs.forEach(u => u()); unsubs = []; hid = null; store.profiles = []; await authM.signOut(auth); },
    async createHome(name, type) {
      type = type === 'event' ? 'event' : 'couple';
      const ref = fsM.doc(fsM.collection(db, 'households'));
      const settings = defaultSettings(type); if (type === 'event') settings.title = name;
      lsSet('cuentas-active', ref.id);
      try { await fsM.setDoc(ref, { name, type, members: [session.email], settings, createdAt: Date.now() }); }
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
    COLS.forEach(c => store[c] = []);
    unsubs.push(fsM.onSnapshot(hhRef(), snap => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (!(d.members || []).includes(session.email)) { be.logout(); return; }
      store.type = d.type === 'event' ? 'event' : 'couple';
      mergeSettings(d.settings, store.type); store.members = d.members || []; store.hhName = d.name || '';
      session.mode = 'app'; session.msg = '';
      scheduleRender();
    }, e => { console.error(e); }));
    COLS.forEach(col => unsubs.push(fsM.onSnapshot(fsM.collection(db, 'households', id, col), snap => {
      store[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      scheduleRender();
    }, e => console.error(e))));
  }
  backend = be;
  authM.onAuthStateChanged(auth, async user => {
    if (!user) { unsubQ(); unsubs.forEach(u => u()); unsubs = []; hid = null; store.profiles = []; session = { mode: 'login', email: '', msg: session.msg || '' }; render(); return; }
    session.email = (user.email || '').toLowerCase();
    const q = fsM.query(fsM.collection(db, 'households'), fsM.where('members', 'array-contains', session.email));
    unsubQ(); unsubQ = fsM.onSnapshot(q, snap => {
      store.profiles = snap.docs.map(d => ({ id: d.id, name: d.data().name || 'Perfil', type: d.data().type === 'event' ? 'event' : 'couple' })).sort((a, b) => a.name.localeCompare(b.name));
      if (!store.profiles.length) { unsubs.forEach(u => u()); unsubs = []; hid = null; store.activeId = ''; session.mode = 'nohome'; render(); return; }
      const pick = store.profiles.find(p => p.id === hid) || store.profiles.find(p => p.id === lsGet('cuentas-active', '')) || store.profiles[0];
      if (pick.id !== hid) attach(pick.id); else scheduleRender();
    }, e => { session.mode = 'login'; session.msg = 'Error al cargar: ' + (e.code || e.message); render(); });
  });
  return be;
}

/* ================= arranque ================= */
async function start() {
  render();
  if (FIREBASE_CONFIG.apiKey) {
    try { backend = await firebaseBackend(FIREBASE_CONFIG); }
    catch (e) { console.error(e); backend = localBackend(); }
  } else backend = localBackend();
  if (backend.demo) { session = { mode: 'app', email: '', msg: '' }; render(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
}
start();
