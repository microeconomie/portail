/* EventPDF : copies locales (IndexedDB), lisibles sans réseau.
   docs  : fiche de chaque PDF (nom, type, date…)
   files : le PDF lui-même (ArrayBuffer, plus fiable que Blob dans Safari)
   meta  : chemin et vignette de chaque copie, pour afficher la grille sans relire les PDF
   kv    : uid = compte propriétaire des copies */
/* aussi chargé par sw.js, où window n'existe pas */
self.EPStore=(function(){
let dbp=null;
function open(){
  if(dbp)return dbp;
  dbp=new Promise((ok,ko)=>{
    const r=indexedDB.open('eventpdf',2);
    r.onupgradeneeded=e=>{const d=r.result;
      if(e.oldVersion<1){d.createObjectStore('docs',{keyPath:'id'});d.createObjectStore('files',{keyPath:'id'});d.createObjectStore('kv');}
      const m=d.createObjectStore('meta',{keyPath:'id'});
      // version 1 : la vignette était rangée avec le PDF
      if(e.oldVersion===1)r.transaction.objectStore('files').openCursor().onsuccess=x=>{const c=x.target.result;if(c){m.put({id:c.value.id,path:c.value.path,thumb:c.value.thumb||''});c.continue();}};
    };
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
  metas:()=>tx(['meta'],'readonly',t=>t.objectStore('meta').getAll()),
  meta:id=>tx(['meta'],'readonly',t=>t.objectStore('meta').get(id)),
  putMeta:m=>tx(['meta'],'readwrite',t=>{t.objectStore('meta').put(m);}),
  putFile:({id,path,buf,thumb})=>tx(['files','meta'],'readwrite',t=>{t.objectStore('files').put({id,path,buf});t.objectStore('meta').put({id,path,thumb});}),
  dropFile:id=>tx(['files','meta'],'readwrite',t=>{['files','meta'].forEach(s=>t.objectStore(s).delete(id));}),
  remove:id=>tx(['docs','files','meta'],'readwrite',t=>{['docs','files','meta'].forEach(s=>t.objectStore(s).delete(id));}),
  wipe:()=>tx(['docs','files','meta','kv'],'readwrite',t=>{['docs','files','meta','kv'].forEach(s=>t.objectStore(s).clear());})
};
})();
