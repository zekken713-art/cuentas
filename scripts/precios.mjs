// Arma las listas de precios de todos los mercados. Uso: node precios.mjs <carpeta de salida> <url de las listas publicadas>
// Si un mercado falla, se conserva su última lista publicada y los demás se actualizan igual.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as changomas from './precios-changomas.mjs';
import * as coope from './precios-coope.mjs';
import * as carrefour from './precios-carrefour.mjs';
import * as regionales from './precios-regionales.mjs';
const [out, prev] = process.argv.slice(2), LIMIT = 40 * 6e4;
export const MARKETS = [['changomas', changomas.collect, 5000], ['coope', coope.collect, 3000], ['carrefour', carrefour.collect, 8000], ['regionales', regionales.collect, 1]];
// rows: [id, nombre, precio, precio de lista (0 si es igual), 1 si es por kilo, imagen, nº en cats, nº en brands]. out: sin stock [nombre, nº en cats]
export function pack({ items, total, seen, img }, now = new Date()) {
  const cats = [], brands = [], ix = (a, m) => v => { if (!m.has(v)) { m.set(v, a.length); a.push(JSON.parse(v)); } return m.get(v); }, c = ix(cats, new Map()), b = ix(brands, new Map());
  items.sort((x, y) => x.name.localeCompare(y.name, 'es')); const on = items.filter(x => x.p > 0), off = items.filter(x => !(x.p > 0));
  return { v: 2, d: now.toISOString(), total, seen, img, cats, brands, rows: on.map(x => [x.id, x.name, x.p, x.list, x.kg, x.img, c(JSON.stringify([x.top, x.sub])), b(JSON.stringify(x.brand))]), out: off.map(x => [x.name, c(JSON.stringify([x.top, x.sub]))]) };
}
export async function run(markets, save, last, limit = LIMIT) {
  let ok = 0;
  for (const [id, collect, min] of markets) {
    let t; try {
      const j = pack(await Promise.race([collect(), new Promise((_, no) => { t = setTimeout(() => no(new Error('tardó demasiado')), limit); })]));
      if (j.rows.length < min) throw new Error(`solo ${j.rows.length} productos`);
      save(id, JSON.stringify(j)); ok++; console.log(`::notice::${id}: ${j.rows.length} con precio, ${j.out.length} sin stock. Leídos ${j.seen} de ${j.total}.`);
    } catch (e) { console.log(`::warning::${id}: ${e.message}`); const old = await last(id); if (old) save(id, old); }
    finally { clearTimeout(t); }
  }
  return ok;
}
if (out) {
  // Si no se puede leer la lista anterior (y no es que todavía no exista), se corta: publicar sin ella la borraría
  const last = async id => { const r = await fetch(`${prev}/${id}.json`, { signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status} al leer la lista anterior`); return r.text(); };
  if (!await run(MARKETS, (id, t) => writeFileSync(join(out, id + '.json'), t), last)) throw new Error('Ningún mercado respondió');
  process.exit(0);
}
