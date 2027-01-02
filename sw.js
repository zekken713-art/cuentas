const CACHE='cuentas-v46';
const SHELL=['./','index.html','app.js','compras.js','precios.js','dictado.js','tickets.js','ofertas.js','listas.js','ia.js','iconos.js','precios.css','style.css','compras.css','tema.css','firebase-config.js','manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='cuentas-nt').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r)));
});

/* Avisos de vencimiento: la app guarda la lista de servicios por vencer en el cache "cuentas-nt"; acá se avisa según los días elegidos. Todo queda en el celu */
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
async function ntJson(k){const c=await caches.open('cuentas-nt'),r=await c.match(k);return r?r.json():null}
async function ntPut(k,v){const c=await caches.open('cuentas-nt');await c.put(k,new Response(JSON.stringify(v)))}
const PH={svc:['vence hoy','vence mañana','vence en {n} días'],fijo:['vence hoy','vence mañana','vence en {n} días'],ing:['te toca cobrar hoy','te toca cobrar mañana','te toca cobrar en {n} días'],meta:['llega hoy a su fecha objetivo','llega mañana a su fecha objetivo','llega a su fecha objetivo en {n} días'],cump:['es hoy','es mañana','es en {n} días']};
async function ntCheck(){
  const L=await ntJson('list');if(!L||!L.on||!L.items||!L.items.length)return;const cfg=L.cfg||{};
  const now=new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate()),sent=(await ntJson('sent'))||{},today=ymd(now);let ch=false;
  for(const it of L.items){const c=cfg[it.cat]||{on:true,d:[3,0]};if(!c.on)continue;const [y,m,d]=it.due.split('-').map(Number),n=Math.round((new Date(y,m-1,d)-t0)/864e5),base=it.cat+'|'+it.id+'|'+it.due;let key,ph='';
    if(it.plain){if(n!==0)continue;key=base}
    else if(n>=0){const ds=(c.d||[3,0]).filter(x=>x>=n).sort((a,b)=>a-b);if(!ds.length)continue;key=base+'|'+ds[0];ph=(PH[it.cat]||PH.svc)[n===0?0:n===1?1:2].replace('{n}',n)}
    else{const ov=c.ov;if(!ov||!ov.on)continue;const k=-n,st=Math.max(1,ov.s||1),ev=Math.max(1,ov.e||3),tm=Math.max(1,ov.t||3);if(k<st)continue;let j=Math.floor((k-st)/ev);const pre=base+'|ov|';if(j>=tm){if(Object.keys(sent).some(x=>x.startsWith(pre)))continue;j=tm-1}key=pre+j;ph=k===1?'venció ayer':'venció hace '+k+' días'}
    if(sent[key])continue;sent[key]=today;ch=true;
    const o={tag:key,icon:'icons/icon-192.png',badge:'badge-96.png',data:{id:it.id,cat:it.cat}};
    if(it.cat==='svc')o.actions=[{action:'paid',title:'✓ Pagué'}];
    o.body=it.plain?(it.body||''):((it.amt?'$'+Math.round(it.amt).toLocaleString('es-AR')+' · ':'')+'Día '+d+'/'+m);
    await self.registration.showNotification(it.plain?it.name:it.name+' '+ph,o);}
  if(ch){for(const k of Object.keys(sent))if(sent[k]<ymd(new Date(now-70*864e5)))delete sent[k];await ntPut('sent',sent)}
}
self.addEventListener('periodicsync',e=>{if(e.tag==='svc-due')e.waitUntil(ntCheck())});
self.addEventListener('message',e=>{const d=e.data||{};if(d.t==='check')e.waitUntil(ntCheck());if(d.t==='reset')e.waitUntil((async()=>{const s=(await ntJson('sent'))||{};for(const k of Object.keys(s))if(!d.cat||k.startsWith(d.cat+'|'))delete s[k];await ntPut('sent',s)})())});
self.addEventListener('notificationclick',e=>{e.notification.close();const dt=e.notification.data||{},id=dt.id||'',cat=dt.cat||'svc',t=e.action==='paid'?'paid':'go',u='./?'+(t==='paid'?'paid='+encodeURIComponent(id):'go='+cat);
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs[0];if(c){c.postMessage({t,id,cat});return c.focus()}return self.clients.openWindow(u)}))});

/* Aviso que llega del servidor (app cerrada): se muestra igual que el local y se anota como enviado para no repetirlo */
self.addEventListener('push',e=>{let j={};try{j=e.data.json()}catch(x){}const d=j.data||j.notification||j;
  e.waitUntil((async()=>{const o={tag:d.tag||undefined,icon:'icons/icon-192.png',badge:'badge-96.png',body:d.body||'',data:{id:d.id||'',cat:d.cat||'svc'}};
    if(d.cat==='svc'&&d.act==='1')o.actions=[{action:'paid',title:'✓ Pagué'}];
    if(d.tag){const s=(await ntJson('sent'))||{};s[d.tag]=ymd(new Date());await ntPut('sent',s)}
    await self.registration.showNotification(d.title||'Cuentas',o)})())});

/* Cargar con IA: si la app se cerró antes de terminar de enviar, el envío se completa acá. El candado evita mandarlo dos veces (ver ia.js) */
const iaDb=(m,fn)=>new Promise((ok,no)=>{const r=indexedDB.open('cuentas-ia',1);r.onupgradeneeded=()=>r.result.createObjectStore('f',{keyPath:'id'});r.onerror=()=>no(r.error);r.onsuccess=()=>{const d=r.result,t=d.transaction('f',m),q=fn(t.objectStore('f'));t.oncomplete=()=>{d.close();ok(q.result)};t.onerror=()=>{d.close();no(t.error)}}});
const iaUp=id=>navigator.locks.request('ia-'+id,async()=>{const j=await iaDb('readonly',s=>s.get(id));if(!j||j.st!=='send'||!j.body||j.loc)return;
  const r=await fetch(j.url+(j.url.includes('?')?'&':'?')+'s=leer'+(j.t?'&t='+j.t:'')+'&m='+(j.body.startsWith('JVBER')?'pdf':'jpg')+'&id='+j.rid,{method:'POST',body:j.body,credentials:'omit'}).then(x=>x.json());
  if(r.ok)await iaDb('readwrite',s=>s.put({...j,st:'read',body:null,at:Date.now()}));else throw new Error(r.error)});
self.addEventListener('sync',e=>{if(e.tag==='ia')e.waitUntil(iaDb('readonly',s=>s.getAll()).then(L=>Promise.all(L.filter(j=>j.st==='send').map(j=>iaUp(j.id)))))});
