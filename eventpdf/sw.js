/* EventPDF : met toute l'app en cache pour qu'elle s'ouvre sans réseau.
   Les PDF, eux, sont dans IndexedDB (store.js).
   À CHAQUE modification d'un fichier de l'app : augmenter VERSION, sinon les appareils gardent l'ancienne. */
const VERSION='1';
const CACHE='eventpdf-'+VERSION;
const FILES=['./','manifest.json','style.css','store.js','pdf.js','app.js',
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
