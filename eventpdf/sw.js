/* Drop : met toute l'app en cache pour qu'elle s'ouvre sans réseau.
   Les PDF, eux, sont dans IndexedDB (store.js).
   À CHAQUE modification d'un fichier de l'app : augmenter VERSION, sinon les appareils gardent l'ancienne. */
importScripts('store.js');
const VERSION='11';
const CACHE='eventpdf-'+VERSION;
// vendor/ocr/ n'y est pas : 5 Mo, utiles seulement pendant un ajout, qui demande du réseau
const FILES=['./','manifest.json','style.css','store.js','pdf.js','avantage.js','lecture.js','devine.js','app.js',
  'vendor/supabase.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs',
  'vendor/fonts/instrument-sans-latin-wght-normal.woff2','vendor/fonts/bricolage-grotesque-latin-wght-normal.woff2',
  'assets/icon-192.png','assets/apple-touch-icon.png',
  ...['FoxitDingbats.pfb','FoxitFixed.pfb','FoxitFixedBold.pfb','FoxitFixedBoldItalic.pfb','FoxitFixedItalic.pfb','FoxitSerif.pfb','FoxitSerifBold.pfb','FoxitSerifBoldItalic.pfb','FoxitSerifItalic.pfb','FoxitSymbol.pfb','LiberationSans-Bold.ttf','LiberationSans-BoldItalic.ttf','LiberationSans-Italic.ttf','LiberationSans-Regular.ttf'].map(f=>'vendor/standard_fonts/'+f)];

self.addEventListener('install',e=>{
  // tout ou rien : si un fichier manque, l'ancienne version reste en place
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  // le cache est partagé avec tout microeconomie.github.io : ne toucher qu'aux nôtres
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('eventpdf-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const hit=r.mode==='navigate'?await c.match('./'):await c.match(r,{ignoreSearch:true});
    return hit||fetch(r);
  })());
});

/* ---------- PDF ajouté depuis un autre appareil ----------
   Le message contient la fiche et un lien temporaire (fonction Supabase eventpdf-push) : on copie le PDF ici,
   app fermée. iOS exige une notification visible à chaque message, sinon il coupe l'autorisation. */
const ping=async m=>{for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))if(c.url.startsWith(self.registration.scope))c.postMessage(m);};
async function receive(m){
  if(!m||m.t!=='doc')return{title:'Drop',body:'Copie automatique activée sur cet appareil.'};
  const d=m.doc,o={title:d.name,tag:d.id,data:{id:d.id}};
  try{
    if(await EPStore.uid()!==m.uid)return{title:'Drop',body:'Connecte-toi pour retrouver tes documents.'};
    if(!d.file_path){ // simple lien : rien à copier
      await EPStore.dropFile(d.id);await EPStore.putDoc(d);await ping({t:'local'});
      return{...o,body:"Lien ajouté. Il faudra du réseau pour l'ouvrir."};
    }
    const had=await EPStore.meta(d.id);
    if(!had||had.path!==d.file_path){
      const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
      try{
        const r=await fetch(m.url,{signal:c.signal});if(!r.ok)throw new Error(r.status);
        const buf=await r.arrayBuffer();
        if(await EPStore.uid()!==m.uid)throw new Error('compte');
        await EPStore.putFile({id:d.id,path:d.file_path,buf,thumb:''}); // aperçu fabriqué à l'ouverture de l'app
      }finally{clearTimeout(t);}
    }
    await EPStore.putDoc(d);await ping({t:'local'});
    return{...o,body:'Copié sur cet appareil, lisible sans réseau.'};
  }catch(_){return{...o,body:'Nouveau document. Ouvre Drop avec du réseau pour le copier ici.'};}
}
self.addEventListener('push',e=>{
  let m=null;try{m=e.data.json();}catch(_){}
  e.waitUntil(receive(m).then(n=>self.registration.showNotification(n.title,{body:n.body,tag:n.tag,data:n.data,icon:'assets/icon-192.png',lang:'fr'})));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();const id=e.notification.data&&e.notification.data.id;
  e.waitUntil((async()=>{
    const c=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(x=>x.url.startsWith(self.registration.scope));
    if(c){await c.focus();if(id)c.postMessage({t:'open',id});}
    else await self.clients.openWindow(self.registration.scope+(id?'?doc='+id:''));
  })());
});
