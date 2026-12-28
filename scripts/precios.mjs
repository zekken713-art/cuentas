// Arma las listas de precios de todos los mercados. Uso: node precios.mjs <carpeta de salida> <url de las listas publicadas>
// Si un mercado falla, se conserva su última lista publicada y los demás se actualizan igual.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as changomas from './precios-changomas.mjs';
import * as coope from './precios-coope.mjs';
const [out, prev] = process.argv.slice(2), LIMIT = 40 * 6e4;
export const MARKETS = [['changomas', changomas.collect, 5000], ['coope', coope.collect, 1500]];
export async function run(markets, save, last, limit = LIMIT) {
  let ok = 0;
  for (const [id, collect, min] of markets) {
    let t; try {
      const rows = await Promise.race([collect(), new Promise((_, no) => { t = setTimeout(() => no(new Error('tardó demasiado')), limit); })]);
      if (rows.length < min) throw new Error(`solo ${rows.length} productos`);
      save(id, JSON.stringify({ d: new Date().toISOString(), rows })); ok++; console.log(`${id}: ${rows.length} productos`);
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
