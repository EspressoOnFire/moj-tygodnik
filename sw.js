'use strict';
// An immutable, scoped application shell: never cache articles, imports, or third-party requests.
const VERSION='1.1.1';
const SCOPE=self.registration.scope;
const PREFIX='tygodnik:'+SCOPE+':';
const CACHE=PREFIX+VERSION;
const absolute=p=>new URL(p,SCOPE).href;
const INDEX=absolute('index.html'), SCRIPT=absolute('app.js?v='+VERSION), VERSION_URL=absolute('version.json');
const OPTIONAL=[absolute('manifest.json'),absolute('icon.png')];
const request=p=>new Request(p,{cache:'reload',credentials:'same-origin'});
async function verifiedShell(){
 const [html,js,version]=await Promise.all([INDEX,SCRIPT,VERSION_URL].map(p=>fetch(request(p))));
 if(!html.ok||!js.ok||!version.ok)throw Error('Application files unavailable');
 const [markup,code,info]=await Promise.all([html.clone().text(),js.clone().text(),version.clone().json()]);
 if(info.version!==VERSION||!markup.includes('app.js?v='+VERSION+'"')||!code.includes("const APP_VERSION='"+VERSION+"';"))throw Error('Incomplete deployment');
 return {html,js};
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // Validate everything before writing the new shell. An incomplete release must not replace the old worker.
 const {html,js}=await verifiedShell(),cache=await caches.open(CACHE);
 await Promise.all([cache.put(INDEX,html),cache.put(SCRIPT,js)]);
 // Existing installs supply these; missing optional assets must not prevent offline reading.
 await Promise.all(OPTIONAL.map(async url=>{try{const r=await fetch(request(url));if(r.ok)await cache.put(url,r)}catch{}}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(SCOPE)||u.pathname===new URL(VERSION_URL).pathname)return;
 const path=u.origin+u.pathname;
 const key=req.mode==='navigate'&&(path===SCOPE||path===INDEX)?INDEX:
  u.href===SCRIPT?SCRIPT:OPTIONAL.includes(path)?path:null;
 if(!key)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),hit=await cache.match(key);
  if(hit)return hit;
  if(key===INDEX||key===SCRIPT){
   // If the cache was evicted, don't mix a newer deployment into the currently running worker.
   try{const shell=await verifiedShell();await Promise.all([cache.put(INDEX,shell.html.clone()),cache.put(SCRIPT,shell.js.clone())]);return key===INDEX?shell.html:shell.js}catch{return Response.error()}
  }
  try{return await fetch(req)}catch{return Response.error()}
 })());
});
