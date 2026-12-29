// DGK Team App - offline support: the app opens without internet (last saved data) and queued photos are sent when the net is back.
const V='dgk-v1', CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
function timeout(p,ms){return new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('slow')),ms);p.then(r=>{clearTimeout(t);res(r)},e=>{clearTimeout(t);rej(e)})})}
async function netFirst(req,ms){ const c=await caches.open(V);
  try{ const r=await timeout(fetch(req,{cache:'no-store'}),ms); if(r&&r.ok) c.put(req,r.clone()); return r; }
  catch(e){ const m=await c.match(req,{ignoreSearch:true}); if(m) return m; if(req.mode==='navigate'){const i=await c.match('index.html'); if(i) return i;} throw e; } }
async function cacheFirst(req){ const c=await caches.open(V); const m=await c.match(req); if(m) return m; const r=await fetch(req); if(r&&(r.ok||r.type==='opaque')) c.put(req,r.clone()); return r; }
self.addEventListener('fetch',e=>{ const r=e.request; if(r.method!=='GET') return; const u=new URL(r.url);
  if(u.origin===location.origin){ e.respondWith(netFirst(r,/data\.json/.test(u.pathname)?15000:8000)); return; }
  if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(cacheFirst(r)); });
// ---- background send of the photo queue (Android Chrome) ----
function idb(name,store){return new Promise((res,rej)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>q.result.createObjectStore(store);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
function all(db,store){return new Promise(res=>{const out=[];const q=db.transaction(store).objectStore(store).openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return res(out);out.push([c.key,c.value]);c.continue()};q.onerror=()=>res(out)})}
function get(db,store,k){return new Promise(res=>{const q=db.transaction(store).objectStore(store).get(k);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})}
function del(db,store,k){return new Promise(res=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(k);tx.oncomplete=res;tx.onerror=res})}
async function flush(){ const cfg=await get(await idb('dgk_cfg','c'),'c','drv'); if(!cfg||!cfg.u) return; const db=await idb('dgk_up','q'); let sent=0;
  for(const [k,it] of await all(db,'q')){ try{ const r=await fetch(cfg.u,{method:'POST',body:JSON.stringify(Object.assign({key:cfg.k},it.p))}); const j=await r.json(); if(j&&j.ok){await del(db,'q',k);sent++;} }catch(e){ break; } }
  const cs=await self.clients.matchAll(); cs.forEach(c=>c.postMessage({t:'sent',n:sent})); }
self.addEventListener('sync',e=>{ if(e.tag==='dgk-up') e.waitUntil(flush()); });
self.addEventListener('message',e=>{ if(e.data==='flush') e.waitUntil(flush()); });
