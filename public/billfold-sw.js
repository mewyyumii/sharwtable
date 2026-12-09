'use strict';
const prefix='billfold-offline-';
const version=prefix+'v2';
const page='/billfold-offline.html';
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const storage=await caches.open(version);
  await storage.add(new Request(page,{cache:'reload'}));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.mode!=='navigate'||req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 // Always fetch the current app first; never cache receipts, backups, or app code.
 event.respondWith(fetch(req).catch(async()=>await (await caches.open(version)).match(page)||Response.error()));
});
