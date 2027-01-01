const CACHE='cuentas-v23';
const SHELL=['./','index.html','app.js','compras.js','precios.js','dictado.js','precios.css','style.css','compras.css','firebase-config.js','manifest.webmanifest'];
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
async function ntCheck(){
  const L=await ntJson('list');if(!L||!L.on||!L.items||!L.items.length)return;
  const now=new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate()),sent=(await ntJson('sent'))||{},today=ymd(now);let ch=false;
  for(const it of L.items){const [y,m,d]=it.due.split('-').map(Number),n=Math.round((new Date(y,m-1,d)-t0)/864e5);if(!(L.d||[3,0]).includes(n))continue;
    const key=it.id+'|'+it.due+'|'+n;if(sent[key])continue;sent[key]=today;ch=true;
    await self.registration.showNotification(it.name+(n===0?' vence hoy':n===1?' vence mañana':' vence en '+n+' días'),{body:(it.amt?'$'+Math.round(it.amt).toLocaleString('es-AR')+' · ':'')+'Vence el '+d+'/'+m,tag:key,icon:'icons/icon-192.png',badge:'icons/icon-192.png',data:{id:it.id},actions:[{action:'paid',title:'✓ Pagué'}]});}
  if(ch){for(const k of Object.keys(sent))if(sent[k]<ymd(new Date(now-3*864e5)))delete sent[k];await ntPut('sent',sent)}
}
self.addEventListener('periodicsync',e=>{if(e.tag==='svc-due')e.waitUntil(ntCheck())});
self.addEventListener('message',e=>{if(e.data&&e.data.t==='check')e.waitUntil(ntCheck())});
self.addEventListener('notificationclick',e=>{e.notification.close();const id=(e.notification.data||{}).id||'',u='./?'+(e.action==='paid'?'paid=':'svc=')+encodeURIComponent(id);
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs[0];if(c){c.postMessage({t:e.action==='paid'?'paid':'svc',id});return c.focus()}return self.clients.openWindow(u)}))});
