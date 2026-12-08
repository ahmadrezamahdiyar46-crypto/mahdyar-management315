const CACHE="mahdyar-shell-v49";const FILES=["./","./index.html","./style.css?v=27","./app.js?v=47","./manifest.webmanifest?v=30","./pwa-icons/icon-192.png","./mahdyar-logo.svg?v=19","./pwa-icons/icon-192.png","./pwa-icons/icon-512.png"];self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});self.addEventListener("push",e=>{
 let payload={};
 try{payload=e.data?e.data.json():{}}catch(_){payload={body:e.data?e.data.text():""}}
 const title=payload.title||"اعلان مهدیار";
 const options={
  body:payload.body||"یک اعلان جدید در سامانه مهدیار دارید.",
  icon:"./pwa-icons/icon-192.png",
  badge:"./pwa-icons/icon-192.png",
  tag:payload.tag||"mahdyar-push",
  data:{url:payload.url||"./"}
 };
 e.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 const target=e.notification.data&&e.notification.data.url?e.notification.data.url:"./";
 e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  for(const client of list){if("focus" in client){client.navigate(target);return client.focus()}}
  return clients.openWindow?clients.openWindow(target):undefined;
 }));
});
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(x=>x.put(e.request,copy));return r}).catch(()=>caches.match("./index.html"))))});