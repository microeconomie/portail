/* EventPDF : copies locales (IndexedDB), lisibles sans réseau.
   docs  : fiche de chaque PDF (nom, type, date…)
   files : le PDF lui-même (ArrayBuffer, plus fiable que Blob dans Safari) et sa vignette
   kv    : uid = compte propriétaire des copies */
/* aussi chargé par sw.js, où window n'existe pas */
self.EPStore=(function(){
let dbp=null;
function open(){
  if(dbp)return dbp;
  dbp=new Promise((ok,ko)=>{
    const r=indexedDB.open('eventpdf',1);
    r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('docs',{keyPath:'id'});d.createObjectStore('files',{keyPath:'id'});d.createObjectStore('kv');};
    r.onsuccess=()=>{const d=r.result;d.onclose=()=>{dbp=null;};d.onversionchange=()=>{d.close();dbp=null;};ok(d);};
    r.onerror=()=>{dbp=null;ko(r.error);};
  });
  return dbp;
}
async function tx(stores,mode,fn){
  const run=async()=>{const d=await open();return new Promise((ok,ko)=>{
    const t=d.transaction(stores,mode);const q=fn(t);
    t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>ko(t.error);t.onabort=()=>ko(t.error||new Error('Stockage interrompu'));
  });};
  try{return await run();}
  catch(e){ // iOS peut fermer la base quand l'app reste longtemps en arrière-plan
    if(e&&e.name==='InvalidStateError'){dbp=null;return run();}
    throw e;
  }
}
return{
  uid:()=>tx(['kv'],'readonly',t=>t.objectStore('kv').get('uid')),
  setUid:u=>tx(['kv'],'readwrite',t=>{t.objectStore('kv').put(u,'uid');}),
  docs:()=>tx(['docs'],'readonly',t=>t.objectStore('docs').getAll()),
  file:id=>tx(['files'],'readonly',t=>t.objectStore('files').get(id)),
  putDoc:d=>tx(['docs'],'readwrite',t=>{t.objectStore('docs').put(d);}),
  putFile:f=>tx(['files'],'readwrite',t=>{t.objectStore('files').put(f);}),
  remove:id=>tx(['docs','files'],'readwrite',t=>{t.objectStore('docs').delete(id);t.objectStore('files').delete(id);}),
  wipe:()=>tx(['docs','files','kv'],'readwrite',t=>{['docs','files','kv'].forEach(s=>t.objectStore(s).clear());})
};
})();
