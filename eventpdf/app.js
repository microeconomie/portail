/* Drop (ex EventPDF : l'adresse, la base et les noms internes ont gardé l'ancien nom, pour ne pas casser les
   apps installées) : 30 documents temporaires au plus (PDF, photos, liens), par pages de 6, lisibles sans réseau.
   Principe : on affiche toujours d'abord les copies de l'appareil, puis on synchronise avec Supabase
   (projet aimeri-unique, table ep_documents, bucket privé eventpdf-files). Une absence de réseau ou une
   session expirée ne doit JAMAIS empêcher d'ouvrir un PDF déjà copié. */
(function(){
const URL_SB='https://rwsfkihoudtfobeiumrx.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3c2ZraWhvdWR0Zm9iZWl1bXJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3OTM2NzQsImV4cCI6MjA5MjM2OTY3NH0._psSFL4bQI8nIoWxb1D9Qpfj3eVq56yV-Z3xUB6s9B4';
const TOKEN_KEY='sb-rwsfkihoudtfobeiumrx-auth-token'; // clé par défaut, commune à toutes les apps du portail
const MAX=30,PAGE=6,MAX_SIZE=10485760,BUCKET='eventpdf-files';
const Store=window.EPStore,Pdf=window.EPPdf,W=window.EPWallet,Read=window.EPRead,Guess=window.EPGuess;
// réseau qui traîne (cave, métro) : on abandonne au lieu d'attendre indéfiniment
const sb=window.supabase.createClient(URL_SB,KEY,{global:{fetch:(u,o={})=>{
  const c=new AbortController(),t=setTimeout(()=>c.abort(),String(u).includes('/storage/')?120000:15000);
  if(o.signal)o.signal.addEventListener('abort',()=>c.abort());
  return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t));
}}});
const $=id=>document.getElementById(id);
const $app=$('app'),$sheet=$('sheet'),$viewer=$('viewer'),$toast=$('toast');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

const P={
  ticket:'<path d="M3 9V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5V9a3 3 0 0 0 0 6v2.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500V15a3 3 0 0 0 0-6Z"/><path d="M14 5v2.500M14 10.700v2.600M14 16.500V19"/>',
  gift:'<path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8ZM3 7.500h18V11H3zM12 7.500V20M12 7.500C9 7.500 7.500 6.500 7.500 5S10.500 3 12 7.500ZM12 7.500c3 0 4.500-1 4.500-2.500S13.500 3 12 7.500Z"/>',
  file:'<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',close:'<path d="M6 6l12 12M18 6 6 18"/>',
  share:'<path d="M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9h14v-9h-1"/>',zoom:'<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.200-4.200M11 8.500v5M8.500 11h5"/>',
  calendar:'<rect x="4" y="5.500" width="16" height="14.500" rx="1.500"/><path d="M4 10h16M8 3.500v4M16 3.500v4M9 15l2.200 2.200L15.500 13"/>',
  tag:'<path d="M4 4.500h7.500l8.500 8.500-7 7L4.500 11.500Z"/><path d="M8.300 8.300h.01" stroke-width="3"/>',
  bin:'<path d="M4.5 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10 11v5M14 11v5"/>',
  photo:'<rect x="3.500" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.600"/><path d="m4 17 4.500-4 3 2.500 3.500-4 5 5"/>',
  pin:'<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11Z"/><circle cx="12" cy="10" r="2.300"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  user:'<circle cx="12" cy="8.500" r="3.500"/><path d="M5 20c.8-3.600 3.500-5.500 7-5.500s6.200 1.900 7 5.500"/>',check:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',cloud:'<path d="M7 18.500a4 4 0 0 1-.500-7.970A5.500 5.500 0 0 1 17.200 9.600 4.500 4.500 0 0 1 17 18.500Z"/>'
};
const ico=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
// libellé, icône, libellé du filtre
const TYPES={billet:['Billet','ticket','Billets'],reservation:['Preuve de réservation','calendar','Réservations'],carte_cadeau:['Carte cadeau','gift','Cartes cadeaux'],avoir:["Avoir / bon d'achat",'tag','Avoirs']};
// types qui se passent quelque part : adresse sur la vignette, expiration seulement dans la fiche
const PLACED=['billet','reservation'];
const maps=a=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(a);
const mark=`<div class="mark"><i>${ico('ticket')}</i><h1>Drop</h1></div>`;

let docs=[],trash=[],thumbs={},paths={},uid=null,session=null,online=true,syncing=false,shell=!!(navigator.serviceWorker&&navigator.serviceWorker.controller),screen='',apps=new Set(),filter='';

/* ---------- dates ---------- */
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pISO=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
const daysLeft=s=>{const t=new Date();return Math.round((pISO(s)-new Date(t.getFullYear(),t.getMonth(),t.getDate()))/864e5);};
const fDate=s=>pISO(s).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
// « 18 janv. », avec l'année seulement si la date est loin
const fShort=(s,wd)=>pISO(s).toLocaleDateString('fr-FR',{...(wd?{weekday:'short'}:{}),day:'numeric',month:'short',...(Math.abs(daysLeft(s))>300?{year:'numeric'}:{})});
const fHour=t=>{const[h,m]=t.split(':');return+h+'h'+(m==='00'?'':m);};
function eventLabel(d){const n=daysLeft(d.event_on),s=n===0?"Aujourd'hui":n===1?'Demain':fShort(d.event_on,true);
  return{t:s[0].toUpperCase()+s.slice(1)+(d.event_time?' '+fHour(d.event_time):''),c:n>=0&&n<=3?'soon':''};}
function expiry(s){const n=daysLeft(s);
  if(n<0)return{t:'Expiré',c:'past'};
  if(n===0)return{t:"Aujourd'hui",c:'soon'};
  if(n===1)return{t:'Demain',c:'soon'};
  return{t:n<60?`Dans ${n} jours`:`Dans ${Math.round(n/30.4)} mois`,c:n<=3?'soon':''};
}
// les plus proches d'abord, les expirés à la fin
const sorted=()=>docs.slice().sort((a,b)=>{const x=daysLeft(a.expires_on)<0,y=daysLeft(b.expires_on)<0;return x!==y?(x?1:-1):(a.event_on||a.expires_on).localeCompare(b.event_on||b.expires_on)||(a.event_time||'').localeCompare(b.event_time||'')||a.name.localeCompare(b.name,'fr');});

let toastT;
function toast(m){$toast.textContent=m;$toast.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{$toast.hidden=true;},4200);}
const isNet=e=>!navigator.onLine||/fetch|network|load failed|abort|timed? ?out/i.test((e&&(e.message||e.name))||'');
function errMsg(e){
  if(isNet(e))return'Pas de réseau : réessaie une fois connecté.';
  if(e.code==='P0001')return e.message; // refus expliqué par la base (solde insuffisant…)
  if(/maximum allowed size|too large/i.test(e.message||''))return'Ce fichier dépasse 10 Mo.';
  if(e.code==='42501'||/row-level security/i.test(e.message||''))return"Ton compte n'a pas accès à cette action.";
  return'Enregistrement impossible : '+(e.message||e);
}

/* ---------- copies locales ---------- */
const hasFile=d=>!!d.file_path&&paths[d.id]===d.file_path;
// vraiment lisible sans réseau : PDF copié ici, et app elle-même en cache (sur iPhone : installée)
const ready=d=>hasFile(d)&&shell&&!(isIOS&&!standalone);
async function loadLocal(){
  const l=(await Store.docs())||[],th={},pa={};
  for(const f of await Store.metas()){th[f.id]=f.thumb;pa[f.id]=f.path;}
  docs=l;thumbs=th;paths=pa;
}
// relit les copies : un PDF a pu être reçu en arrière-plan (sw.js), sans aperçu
const noThumb=new Set();
const refreshLocal=()=>lock(async()=>{
  if(!uid)return;
  await loadLocal();if(screen==='home')renderHome();
  for(const d of docs.slice()){
    if(!hasFile(d)||thumbs[d.id]||noThumb.has(d.file_path))continue;
    noThumb.add(d.file_path);
    try{const f=await Store.file(d.id),t=await Pdf.thumb(f.buf);await Store.putMeta({id:d.id,path:f.path,thumb:t});thumbs[d.id]=t;if(screen==='home')renderHome();}catch(_){}
  }
});
async function saveFile(d,buf,thumb){
  await Store.putFile({id:d.id,path:d.file_path,buf,thumb});
  thumbs[d.id]=thumb;paths[d.id]=d.file_path;
}
async function dropFile(id){await Store.dropFile(id);delete thumbs[id];delete paths[id];}
async function forget(id){await Store.remove(id);docs=docs.filter(d=>d.id!==id);delete thumbs[id];delete paths[id];}
async function wipe(){await Store.wipe();docs=[];trash=[];thumbs={};paths={};uid=null;apps=new Set();}

// une opération à la fois : une synchro ne doit pas croiser un ajout ou une suppression
let chain=Promise.resolve();
const lock=fn=>{const p=chain.then(fn);chain=p.catch(()=>{});return p;};

const COLS='id,slot,name,type,event_on,event_time,address,expires_on,file_path,file_size,link_url,created_at,deleted_at,benefit_kind,benefit_unit,benefit_initial,ep_uses(id,amount,note,used_on,created_at)';
let retryT;
function sync(){return lock(async()=>{
  if(!session||!uid)return;
  const who=uid;syncing=true;paintStatus();
  try{
    const acc=await sb.from('app_access').select('app');if(acc.error)throw acc.error;
    if(who!==uid)return;
    apps=new Set(acc.data.map(r=>r.app));
    if(!apps.has('eventpdf')){await wipe();renderDenied();return;}
    const r=await sb.from('ep_documents').select(COLS);if(r.error)throw r.error;
    if(who!==uid)return;
    online=true;keepPush();
    const live=r.data.filter(d=>!d.deleted_at);
    trash=r.data.filter(d=>d.deleted_at&&Date.now()-new Date(d.deleted_at)<KEEP_DAYS*864e5).sort(byDeleted);
    const ids=new Set(live.map(d=>d.id));
    for(const d of docs.slice())if(!ids.has(d.id))await forget(d.id);
    for(const d of live)await Store.putDoc(d);
    docs=live;renderHome();
    for(const d of docs.slice()){
      if(!d.file_path){if(paths[d.id])await dropFile(d.id);continue;}
      if(hasFile(d))continue;
      const f=await sb.storage.from(BUCKET).download(d.file_path);if(f.error)throw f.error;
      const buf=await f.data.arrayBuffer();
      let th='';try{th=await Pdf.thumb(buf);}catch(_){}
      if(who!==uid)return;
      await saveFile(d,buf,th);renderHome();
    }
  }catch(e){if(isNet(e)){online=false;clearTimeout(retryT);if(navigator.onLine)retryT=setTimeout(()=>{if(document.visibilityState==='visible'&&screen==='home')sync();},20000);}else toast('Synchronisation impossible : '+(e.message||e));}
  finally{syncing=false;if(screen==='home')renderHome();}
});}

/* ---------- copie automatique (notifications push) ----------
   Un PDF ajouté ailleurs réveille cet appareil, qui le télécharge aussitôt (sw.js). */
const canPush='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&(!isIOS||standalone);
let pushFail=false,checked='';
const LATER='eventpdf-push-plus-tard';
async function callPush(body){const{data,error}=await sb.functions.invoke('eventpdf-push',{body});if(error)throw error;return data;}
async function currentSub(){try{const r=await navigator.serviceWorker.getRegistration();return r&&r.pushManager?await r.pushManager.getSubscription():null;}catch(_){return null;}}
// abonne l'appareil (ou renouvelle son abonnement) ; l'autorisation doit déjà être donnée
async function subscribe(){
  const reg=await navigator.serviceWorker.ready;
  let s=await reg.pushManager.getSubscription();
  if(!s){
    const{key}=await callPush({action:'key'});
    const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));
    s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
  }
  await callPush({action:'subscribe',sub:s.toJSON()});pushFail=false;return s;
}
async function enablePush(){
  // en premier : iOS n'affiche la demande que dans la foulée du toucher
  const p=await Notification.requestPermission();
  if(p!=='granted'){renderHome();return toast('Autorisation refusée : la copie automatique reste désactivée.');}
  try{const s=await subscribe();const r=await callPush({action:'test',endpoint:s.endpoint});toast(r.sent?'Activé : une notification de test arrive.':"Activé, mais l'envoi de test a échoué.");}
  catch(e){pushFail=true;toast(isNet(e)?'Pas de réseau : réessaie une fois connecté.':'Activation impossible : '+(e.message||e));}
  renderHome();
}
async function pushOff(){
  const s=canPush&&await currentSub();checked='';if(!s)return;
  await callPush({action:'unsubscribe',endpoint:s.endpoint}).catch(()=>{});await s.unsubscribe().catch(()=>{});
}
function keepPush(){ // une fois par lancement : iOS peut changer l'adresse de l'appareil
  if(!canPush||!session||checked===uid||Notification.permission!=='granted')return;
  checked=uid;subscribe().then(()=>{if(screen==='home')renderHome();}).catch(e=>{checked='';pushFail=!isNet(e);});
}
// prévient les autres appareils ; un échec ici n'annule jamais l'ajout
async function announce(id){
  try{const s=canPush&&await Promise.race([currentSub(),new Promise(k=>setTimeout(k,2000))]);const r=await callPush({action:'notify',id,endpoint:s?s.endpoint:null});return r.sent>0;}catch(_){return false;}
}

/* ---------- accueil ---------- */
// l'état de chaque fiche est sur sa pastille ; ici, seulement ce qui concerne l'app entière
function status(){
  if(!online||!navigator.onLine)return'Hors connexion';
  return syncing&&docs.some(d=>d.file_path&&!hasFile(d))?'Copie en cours…':'';
}
function paintStatus(){const el=$('status');if(!el)return;el.className='status';el.textContent=status();}

const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'');}catch(_){return'';}};
// en haut à droite de chaque fiche : coche verte si elle s'ouvre sans réseau, triangle orange sinon
function badge(d){
  const ok=ready(d),t=ok?'Disponible sans réseau':d.link_url?"Lien : réseau nécessaire":'Pas encore disponible sans réseau';
  return`<span class="badge ${ok?'yes':'no'}" title="${t}">${ok?'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="m7 12.500 3.500 3.500L17 9"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path class="tri" d="M12 3 22.500 21h-21Z"/><path d="M12 10v5M12 18v.01"/></svg>'}</span>`;
}
// solde, posé sur l'aperçu : ouvre le suivi (ou la configuration s'il n'y en a pas encore)
function pill(d){
  if(!W.types.includes(d.type))return'';
  if(!W.has(d))return`<button class="pill none" data-setup="${esc(d.id)}" aria-label="Suivre le solde de ${esc(d.name)}"><span>Suivre le solde</span></button>`;
  const r=W.rest(d);
  return`<button class="pill ${r?'':'none'}" data-wallet="${esc(d.id)}" aria-label="Solde de ${esc(d.name)} : ${esc(W.fmt(d,r))} sur ${esc(W.fmt(d,d.benefit_initial))}"><span>${r?'Reste '+esc(W.fmt(d,r)):'Épuisé'}</span><i style="width:${W.pct(d)}%"></i></button>`;
}
function renderHome(){
  screen='home';
  if(filter&&!docs.some(d=>d.type===filter))filter='';
  const all=sorted(),list=filter?all.filter(d=>d.type===filter):all,free=MAX-all.length,past=all.some(d=>daysLeft(d.expires_on)<0);
  const placed=(d,e)=>{const v=d.event_on&&eventLabel(d);
    return `<div class="exp two-l ${e.c==='past'?'past':v?v.c:''}">${v?`<time class="ev" datetime="${esc(d.event_on)}">${esc(v.t)}</time>`:''}${d.address?`<a class="adr" href="${esc(maps(d.address))}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Ouvrir ${esc(d.address)} dans Google Maps">${ico('pin')}<span>${esc(d.address)}</span></a>`:''}</div>`;};
  const card=d=>{const e=expiry(d.expires_on),[tl,ti]=TYPES[d.type]||TYPES.billet;
    return `<article class="card t-${esc(d.type)} ${e.c==='past'?'is-past':''}">
      <div class="thumb">${d.link_url?`<span class="site">${ico('link')}<span>${esc(host(d.link_url))}</span></span>`:thumbs[d.id]?`<img src="${esc(thumbs[d.id])}" alt="" draggable="false">`:ico(ti)}${badge(d)}${pill(d)}</div>
      <div class="stub"><span class="kind">${ico(ti)}${tl}</span><b>${esc(d.name)}</b>
        ${PLACED.includes(d.type)?placed(d,e):`<span class="exp ${e.c}"><span>${esc(e.t)}</span><time datetime="${esc(d.expires_on)}">${esc(fDate(d.expires_on))}</time></span>`}</div>
      ${d.link_url?`<a class="open" data-link href="${esc(d.link_url)}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Ouvrir le lien ${esc(d.name)}, réseau nécessaire"></a>`:`<button class="open" data-open="${esc(d.id)}" aria-label="Ouvrir ${esc(d.name)}, ${ready(d)?'disponible sans réseau':'pas encore disponible sans réseau'}"></button>`}
      <button class="more" data-edit="${esc(d.id)}" aria-label="Modifier ou supprimer ${esc(d.name)}">${ico('more')}</button>
    </article>`;};
  // pages de 6 : la dernière est complétée par des places libres ; si tout est plein, une page vide suit
  const cells=list.map(card),add=Math.min(free,PAGE-cells.length%PAGE);
  for(let i=0;i<add;i++)cells.push(`<button class="card empty" data-add aria-label="Ajouter un PDF, une photo ou un lien">${ico('plus')}${i===0?'<span>Ajouter</span>':''}</button>`);
  const pages=[];for(let i=0;i<cells.length;i+=PAGE)pages.push(`<section class="grid" aria-label="Page ${i/PAGE+1}">${cells.slice(i,i+PAGE).join('')}</section>`);
  const chip=(k,t,n)=>`<button data-filter="${k}" aria-pressed="${filter===k}">${t} <span>${n}</span></button>`;
  const chips=all.length?`<nav class="chips" id="chips" aria-label="Afficher">${chip('','Tous',all.length)}${Object.entries(TYPES).map(([k,v])=>[k,v[2],all.filter(d=>d.type===k).length]).filter(x=>x[2]).map(x=>chip(...x)).join('')}</nav>`:'';
  const y=window.scrollY,cx=$('chips')?$('chips').scrollLeft:0;
  $app.innerHTML=`<header class="top" id="top"><div class="row">${mark}<div class="right">${trash.length?`<button class="round" id="bin" aria-label="Corbeille, ${trash.length} élément${trash.length>1?'s':''}">${ico('bin')}<em>${trash.length}</em></button>`:''}<button class="round" id="acct" aria-label="Mon compte">${ico('user')}</button></div></div>
    <div class="row sub"><span class="count">${all.length} sur ${MAX}</span><p id="status"></p></div>${chips}</header>
    ${!session&&!localStorage.getItem(TOKEN_KEY)?`<div class="banner"><p>Ta session a expiré. Tes documents restent lisibles ici, reconnecte-toi pour les modifier.</p><button class="btn" id="relog">Me reconnecter</button></div>`:''}
    ${isIOS&&!standalone?`<div class="banner"><p><b>Pour l'ouvrir sans réseau :</b> dans Safari, touche Partager puis « Sur l'écran d'accueil », et ouvre Drop depuis cette icône.</p></div>`:''}
    ${canPush&&standalone&&session&&Notification.permission==='default'&&!localStorage.getItem(LATER)?`<div class="banner"><p><b>Copie automatique :</b> un document ajouté depuis ton ordi arrive ici tout seul, même app fermée. Une notification te prévient à chaque fois.</p><div class="two"><button class="btn" id="pLater">Plus tard</button><button class="btn main" id="pOn">Activer</button></div></div>`:''}
    ${pages.join('')}
    ${free<=0?`<p class="note">Tes ${MAX} places sont prises. Supprime ${past?'un document expiré':'un document'} pour en ajouter un autre.</p>`:''}
    ${pages.length>1?`<div class="dots" id="dots" aria-hidden="true">${pages.map(()=>'<i></i>').join('')}</div>`:''}`;
  paintStatus(); // avant la mesure de l'en-tête
  document.documentElement.style.setProperty('--head',$('top').offsetHeight+'px');
  if($('chips'))$('chips').scrollLeft=cx;
  window.scrollTo(0,y);paintDots();
  $app.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;window.scrollTo(0,0);renderHome();const a=$app.querySelector('[aria-pressed=true]');if(a){a.scrollIntoView({inline:'center',block:'nearest'});a.focus({preventScroll:true});}});
  $('acct').onclick=openAccount;
  if($('pOn')){$('pOn').onclick=enablePush;$('pLater').onclick=()=>{localStorage.setItem(LATER,'1');renderHome();};}
  if($('bin'))$('bin').onclick=()=>openTrash();
  if($('relog'))$('relog').onclick=()=>renderLogin();
  $app.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>openForm());
  $app.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openForm(docs.find(d=>d.id===b.dataset.edit)));
  $app.querySelectorAll('[data-setup]').forEach(b=>b.onclick=()=>openForm(docs.find(d=>d.id===b.dataset.setup),true));
  $app.querySelectorAll('[data-wallet]').forEach(b=>b.onclick=()=>openWallet(b.dataset.wallet));
  $app.querySelectorAll('[data-link]').forEach(a=>a.onclick=e=>{if(!navigator.onLine){e.preventDefault();toast('Ce lien a besoin de réseau pour s\'ouvrir.');}});
  $app.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openViewer(docs.find(d=>d.id===b.dataset.open)));
}

// repère de page, à droite
function paintDots(){
  const el=$('dots');if(!el)return;
  const head=$('top').offsetHeight,g=[...$app.querySelectorAll('.grid')],mid=head+(innerHeight-head)/2;
  let n=g.findIndex(x=>x.getBoundingClientRect().bottom>mid);if(n<0)n=g.length-1;
  [...el.children].forEach((x,i)=>{x.className=i===n?'on':'';});
}
window.addEventListener('scroll',paintDots,{passive:true});
window.addEventListener('resize',()=>{if(screen==='home'&&$('top'))document.documentElement.style.setProperty('--head',$('top').offsetHeight+'px');paintDots();});

/* ---------- connexion ---------- */
function renderLogin(err,mail){
  screen='login';
  $app.innerHTML=`<section class="login">${mark}<p>Connecte-toi avec ton compte du Portail.</p>
    <form id="lf" novalidate>
      <label>Email<input type="email" id="email" autocomplete="username" value="${esc(mail||'')}"></label>
      <label>Mot de passe<input type="password" id="pwd" autocomplete="current-password"></label>
      ${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
      <button class="btn main" id="go">Se connecter</button>
      ${docs.length?'<button type="button" class="btn" id="back">Revenir à mes documents</button>':''}
    </form></section>`;
  if($('back'))$('back').onclick=renderHome;
  $('lf').onsubmit=async e=>{e.preventDefault();
    const email=$('email').value.trim(),password=$('pwd').value;
    if(!email||!password)return renderLogin('Renseigne ton email et ton mot de passe.',email);
    $('go').disabled=true;$('go').textContent='Connexion…';
    const{error}=await sb.auth.signInWithPassword({email,password});
    if(error)renderLogin(isNet(error)?'Pas de réseau : la première connexion en a besoin.':/invalid/i.test(error.message)?'Email ou mot de passe incorrect.':'Connexion impossible : '+error.message,email);
  };
}
function renderDenied(){
  screen='denied';
  $app.innerHTML=`<section class="login">${mark}<p>Ce compte n'a pas accès à Drop.</p><button class="btn" id="out">Utiliser un autre compte</button></section>`;
  $('out').onclick=logout;
}
async function logout(){
  await pushOff();
  await sb.auth.signOut({scope:'local'}).catch(()=>{});
  session=null;await lock(wipe);renderLogin();
}

/* ---------- feuilles (formulaire, compte) ---------- */
function showSheet(html){$sheet.innerHTML=html;if(!$sheet.open)$sheet.showModal();$sheet.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$sheet.close());}
$sheet.addEventListener('click',e=>{if(e.target===$sheet&&!$sheet.dataset.busy)$sheet.close();});
$sheet.addEventListener('cancel',e=>{if($sheet.dataset.busy)e.preventDefault();});
const sheetHead=t=>`<header><h2 id="sheetTitle">${t}</h2><button class="round" type="button" data-close aria-label="Fermer">${ico('close')}</button></header>`;

function openAccount(){
  showSheet(`${sheetHead('Mon compte')}
    ${session?`<p class="muted">${esc(session.user.email)}</p>`:''}
    ${apps.size-(apps.has('admin')?1:0)>1?'<a class="btn" href="/portail/">Ouvrir le Portail</a>':''}
    ${!canPush||!session?'':Notification.permission==='denied'?'<p class="muted small">Copie automatique bloquée : autorise les notifications de Drop dans les réglages de cet appareil.</p>':Notification.permission==='granted'&&!pushFail?`<p class="state">${ico('check')}Copie automatique active sur cet appareil</p>`:'<button class="btn" id="push">Activer la copie automatique</button>'}
    <button class="btn danger" id="out">Se déconnecter</button>
    <p class="muted small">Se déconnecter efface les copies de cet appareil. Tes documents restent enregistrés sur ton compte.</p>`);
  if($('push'))$('push').onclick=()=>{$sheet.close();enablePush();};
  $('out').onclick=()=>{$sheet.close();logout();};
}

/* ---------- lien collé ----------
   Le serveur (eventpdf-link) va voir : PDF, on le reçoit et il suit le chemin normal ; sinon la fiche garde le lien. */
function normLink(s){
  s=s.trim();if(!s||/\s/.test(s))return null;
  if(!/^[a-z][a-z\d+.-]*:/i.test(s))s='https://'+s;
  try{const u=new URL(s);return/^https?:$/.test(u.protocol)&&u.hostname.includes('.')&&!u.username&&u.href.length<=2000?u.href:null;}catch(_){return null;}
}
async function lookLink(url){
  try{
    const{data}=await sb.auth.getSession();
    const r=await fetch(URL_SB+'/functions/v1/eventpdf-link',{method:'POST',signal:AbortSignal.timeout(45000),
      headers:{Authorization:'Bearer '+data.session.access_token,apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({url})});
    if(!r.ok)return{kind:'unreachable'};
    if(!/application\/pdf/.test(r.headers.get('content-type')||''))return await r.json();
    let n='document.pdf';try{n=decodeURIComponent(r.headers.get('x-file-name')||n);}catch(_){}
    return{kind:'pdf',file:new File([await r.blob()],n,{type:'application/pdf'})};
  }catch(_){return{kind:'unreachable'};}
}
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo';

const cleanName=n=>n.replace(/\.(pdf|jpe?g|png|heic|heif|webp|gif|avif)$/i,'').replace(/[_]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60);
function openForm(d,setup){
  if(!session)return toast(localStorage.getItem(TOKEN_KEY)?'Pas de réseau : tu peux lire tes documents, pas les modifier.':'Reconnecte-toi pour modifier tes documents.');
  let picked=null,link=null,look=null,autoName='',type=d?d.type:filter||'billet';
  const spent=d?W.used(d):0,kind=d?d.benefit_kind||(setup?'euro':''):'euro';
  showSheet(`${sheetHead(d?'Modifier':'Ajouter')}
    <form id="df" novalidate>
      <fieldset><legend>${d?'Remplacer par':'Que veux-tu ajouter ?'}</legend><div class="src">
        <label><input type="file" id="file" accept="application/pdf,.pdf"><span>${ico('file')}PDF</span></label>
        <label><input type="file" id="photo" accept="image/*"><span>${ico('photo')}Photo</span></label>
        <button type="button" id="linkBtn" aria-controls="lk"><span>${ico('link')}Lien</span></button></div>
        <p class="dnd">ou glisse un fichier ou un lien n'importe où dans la page</p></fieldset>
      <div class="got" id="fileTxt" role="status" hidden></div>
      <p class="auto" id="auto" role="status" hidden></p>
      <label id="lk" hidden>Lien<input id="link" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://…" value="${esc(d&&d.link_url||'')}"></label>
      <p class="linkmsg" id="lmsg" role="status" hidden></p>
      <label>Nom<input id="name" maxlength="60" autocomplete="off" value="${esc(d?d.name:'')}" placeholder="Concert, musée, train…"></label>
      <fieldset id="ty"><legend>Type</legend><div class="picked"><span id="tyv"></span><button type="button" id="tyb" aria-label="Modifier le type">Modifier</button></div><div class="seg">${Object.entries(TYPES).map(([k,[l,i]])=>`<label class="t-${k}"><input type="radio" name="type" value="${k}" ${k===type?'checked':''}><span>${ico(i)}${l}</span></label>`).join('')}</div></fieldset>
      <fieldset class="wallet" id="wl"><legend>Gestion de l'avantage</legend>
        <div class="seg three">${[['','Sans suivi'],['euro','En euros'],['unit','En unités']].map(([k,l])=>`<label><input type="radio" name="kind" value="${k}" ${k===kind?'checked':''} ${spent&&k!==kind?'disabled':''}><span>${l}</span></label>`).join('')}</div>
        <label id="wu">Nom de l'unité<input id="unit" maxlength="24" autocomplete="off" autocapitalize="none" value="${esc(d&&d.benefit_unit||'')}" placeholder="séances, cours, ateliers, talks…"></label>
        <label id="wi"><span id="wit"></span><input id="init" inputmode="decimal" autocomplete="off" value="${d&&d.benefit_initial?esc(String(d.benefit_initial).replace('.',',')):''}"></label>
        ${spent?`<p class="muted small">Déjà utilisé : ${esc(W.fmt(d,spent))}. Pour changer de type de suivi, annule d'abord les déductions.</p>`:''}
      </fieldset>
      ${d&&d.file_path&&(!d.address||!d.event_on&&d.type==='billet')?`<button type="button" class="btn" id="scan">Chercher ce qui manque dans le document</button>`:''}
      <label id="adl">Adresse<input id="adr" maxlength="160" autocomplete="off" value="${esc(d&&d.address||'')}" placeholder="5 rue de la Huchette, 75005 Paris"></label>
      <div class="two when" id="evt"><label>Date de l'événement<input type="date" id="evd" value="${esc(d&&d.event_on||'')}"></label><label>Heure<input type="time" id="evh" value="${esc(d&&d.event_time?d.event_time.slice(0,5):'')}"></label></div>
      <div class="dread" id="dread" role="status" hidden></div>
      <label>Date d'expiration<input type="date" id="exp" value="${esc(d?d.expires_on:'')}"></label>
      <p class="err" id="ferr" role="alert" hidden></p>
      <button class="btn main" id="save">${d?'Enregistrer':'Ajouter'}</button>
    </form>
    ${d?`<div class="del"><button class="btn danger" id="del" type="button">Mettre à la corbeille</button></div>`:''}`);
  const bad=m=>{$('ferr').textContent=m;$('ferr').hidden=!m;};
  const val=n=>$sheet.querySelector(`[name=${n}]:checked`).value;
  const paintWl=()=>{const k=val('kind');const T=val('type');$('evt').hidden=T!=='billet';$('adl').hidden=!PLACED.includes(T);if($('scan'))$('scan').hidden=!PLACED.includes(T);
    $('tyv').className='t-'+T;$('tyv').innerHTML=ico(TYPES[T][1])+TYPES[T][0];$('wl').hidden=!W.types.includes(val('type'));$('wu').hidden=k!=='unit';$('wi').hidden=!k;
    $('wit').textContent=k==='unit'?`Nombre ${/^[aeiouyéèêâîôûh]/i.test($('unit').value.trim()||'unités')?"d'":'de '}${W.unit(2,$('unit').value.trim())} au départ`:'Solde initial en euros';
    $('init').inputMode=k==='unit'?'numeric':'decimal';$('init').placeholder=k==='unit'?'10':'50';};
  $sheet.querySelectorAll('[name=type],[name=kind]').forEach(x=>x.addEventListener('change',()=>{bad('');paintWl();}));
  $('unit').oninput=()=>{bad('');paintWl();};$('init').oninput=()=>bad('');paintWl();
  // type posé (choisi, reconnu ou déjà enregistré) : les autres types ne s'affichent que sur demande
  const fold=on=>$('ty').classList.toggle('folded',on);
  let tap=false;const seg=$sheet.querySelector('#ty .seg');
  seg.onpointerdown=()=>{tap=true;};seg.onkeydown=()=>{tap=false;}; // au clavier, les flèches parcourent la liste sans la refermer
  seg.addEventListener('click',e=>{if(tap&&e.target.name==='type'){tap=false;myType=true;fold(true);$('tyb').focus({preventScroll:true});}});
  $('tyb').onclick=()=>{fold(false);$sheet.querySelector('[name=type]:checked').focus({preventScroll:true});};
  fold(!!d);
  if(setup)$('wl').scrollIntoView({block:'center'});
  // une seule source à la fois ; le bouton choisi reste marqué
  const mode=m=>{[['file','pdf'],['photo','photo']].forEach(([i,k])=>$(i).parentNode.classList.toggle('on',m===k));
    $('linkBtn').classList.toggle('on',m==='link');$('linkBtn').setAttribute('aria-expanded',m==='link');$('lk').hidden=m!=='link';};
  mode(d&&d.link_url?'link':'');
  // nom proposé, jamais imposé : un nom saisi à la main n'est pas remplacé
  const suggest=n=>{const v=$('name').value.trim();if(!v||v===autoName){autoName=n;$('name').value=n;}};
  const say=(m,c)=>{$('lmsg').innerHTML=m;$('lmsg').className='linkmsg '+(c||'');$('lmsg').hidden=!m;};
  const got=(h,u)=>{if(shown)URL.revokeObjectURL(shown);shown=u||null;$('fileTxt').innerHTML=h;$('fileTxt').hidden=!h;};
  let wait,shown=null,conv=null;
  /* date lue sur le document : proposée tant que la date n'a pas été réglée à la main */
  let rd=null,mine=!!d,autoExp='',myType=!!d,autoInit='';
  // nom, type et montant devinés ; rien de ce qui a été rempli à la main n'est touché
  const auto=(h,c)=>{$('auto').innerHTML=h;$('auto').className='auto '+(c||'');$('auto').hidden=!h;};
  const fill=g=>{
    const ok=[];
    if(!d){
      if(g.name){suggest(g.name);if($('name').value===g.name)ok.push('nom');}
      if(g.type&&!myType){$sheet.querySelector(`[name=type][value=${g.type}]`).checked=true;paintWl();fold(true);ok.push('type');}
      if(g.amount&&W.types.includes(val('type'))&&val('kind')==='euro'&&(!$('init').value||$('init').value===autoInit)){autoInit=$('init').value=String(g.amount).replace('.',',');ok.push('solde');}
    }
    autoA=g.address||'';if(putAdr())ok.push('adresse');
    return ok;
  };
  // adresse lue, posée seulement si le champ est vide ou contient encore la précédente proposition
  let autoA='',setA='';
  const putAdr=()=>{const v=$('adr').value.trim();if(v&&v!==setA||!PLACED.includes(val('type')))return false;setA=$('adr').value=autoA;return!!autoA;};
  const dropAdr=()=>{autoA='';if(setA&&$('adr').value===setA)$('adr').value='';setA='';};
  /* billets : la date de l'événement fixe l'expiration à 24 h après, sauf expiration réglée à la main */
  let myEvt=!!d,autoEvt='',endEvt=null;
  if(d&&d.event_on&&d.expires_on===iso(Read.expiry(pISO(d.event_on),'billet')))mine=false;
  const isB=()=>val('type')==='billet';
  const expFromEvt=()=>{if(!mine)autoExp=$('exp').value=$('evd').value?iso(Read.expiry(endEvt||pISO($('evd').value),'billet')):'';};
  const setEvt=x=>{autoEvt=$('evd').value=iso(x.date);$('evh').value=x.time||'';endEvt=x.until||null;expFromEvt();};
  const say2=h=>{$('dread').innerHTML=h;$('dread').hidden=!h;};
  const setExp=x=>{autoExp=$('exp').value=iso(Read.expiry(x,val('type')));mine=false;};
  const paintDate=()=>{
    if(!rd||!rd.hits)return;
    const t=val('type'),gift=Read.GIFT.includes(t),c=Read.choose(rd.hits,t),b=rd.pick||c.best;
    if(isB()){
      if(b&&!myEvt)setEvt(b);
      else if(!b&&!myEvt&&autoEvt){$('evd').value=$('evh').value=autoEvt='';endEvt=null;expFromEvt();}
      else expFromEvt();
      const lu=b&&!myEvt,all=[c.best,...c.others].filter(Boolean),rest=all.filter(x=>!lu||+x.date!==+b.date).slice(0,3);
      say2((lu?`<p>${ico('check')}${b.time?'Événement trouvé (date et heure)':"Date trouvée, sans heure à côté : vérifie que c'est bien l'événement"}.${b.until?` Plusieurs dates : l'expiration suit la dernière, le ${esc(fDate(iso(b.until)))}.`:''}</p>`
        :all.length?'':"<p>Aucune date d'événement trouvée sur le document, indique-la à la main.</p>")
        +(rest.length?`<p>${lu?'Autres dates lues :':'Dates lues sur le document :'}</p><div class="dates">${rest.map(x=>`<button type="button" data-date="${+x.date}" data-time="${x.time||''}">${esc(fDate(iso(x.date)))}${x.time?' '+fHour(x.time):''}</button>`).join('')}</div>`:''));
      $('dread').querySelectorAll('[data-date]').forEach(x=>x.onclick=()=>{rd.pick={date:new Date(+x.dataset.date),time:x.dataset.time||null};myEvt=false;bad('');paintDate();});
      return;
    }
    if(b&&!mine)setExp(b.date);
    else if(!b&&!mine&&autoExp&&$('exp').value===autoExp)autoExp=$('exp').value='';
    const all=[c.best,...c.others].filter(Boolean),on=b&&!mine,rest=all.filter(x=>!on||+x.date!==+b.date).slice(0,3);
    say2((on?`<p>${ico('check')}${c.best&&c.best.calc&&!rd.pick?'Validité calculée depuis la date d\'achat':gift?'Date limite lue sur le document':`Date lue : <b>${esc(fDate(iso(b.date)))}</b>, expiration le lendemain`}.</p>`
      :all.length?'':"<p>Aucune date trouvée sur le document, indique-la à la main.</p>")
      +(rest.length?`<p>${on?'Autres dates lues :':'Dates lues sur le document :'}</p><div class="dates">${rest.map(x=>`<button type="button" data-date="${+x.date}">${esc(fDate(iso(x.date)))}</button>`).join('')}</div>`:''));
    $('dread').querySelectorAll('[data-date]').forEach(x=>x.onclick=()=>{rd.pick={date:new Date(+x.dataset.date)};mine=false;bad('');paintDate();});
  };
  const readDate=(f,search)=>{
    const me=rd={hits:null,pick:null};say2('');auto('Lecture du document…');
    const slow=new Promise((_,ko)=>setTimeout(()=>ko(new Error('trop long')),60000));
    me.done=f.arrayBuffer().then(b=>Promise.race([Read.read(b,()=>{if(rd===me&&$('dread'))auto('Lecture de l\'image, quelques secondes…');}),slow]))
      .then(r=>{if(rd!==me||!$('dread'))return;
        me.hits=r.hits;const ok=fill(Guess.guess(r.lines,r.text,f.name));paintDate();if(isB()?!myEvt&&$('evd').value:!mine&&$('exp').value)ok.push(isB()?'date de l\'événement':'date');
        const l=ok.length>1?ok.slice(0,-1).join(', ')+' et '+ok[ok.length-1]:ok[0];
        auto(d&&!search&&!l?'':l?`${ico('check')}Rempli d'après le document : ${l}. Vérifie avant ${d?"d'enregistrer":"d'ajouter"}.`:search?'Rien trouvé de plus sur ce document.':"Rien de reconnu sur ce document, remplis la fiche à la main.",l?'ok':'');})
      .catch(()=>{if(rd===me&&$('dread')){Read.stop();rd=null;auto("Je n'ai pas pu lire ce document, remplis la fiche à la main.");}});
  };
  // document déjà rangé : on ne cherche que ce qui manque, à partir de la copie de l'appareil
  if($('scan'))$('scan').onclick=async()=>{const b=$('scan');b.disabled=true;
    const f=await Store.file(d.id).catch(()=>null);if(!$('scan'))return;
    if(!f||f.path!==d.file_path){b.disabled=false;return bad("Ce document n'est pas encore copié sur cet appareil.");}
    b.hidden=true;b.id='';if(!$('evd').value){myEvt=false;if(isB())mine=false;}
    const old=$('exp').value;readDate(new File([f.buf],d.name),true);await rd.done;
    if($('exp')&&!$('exp').value){autoExp='';$('exp').value=old;mine=true;}
    if($('auto'))$('auto').scrollIntoView({block:'center'});};
  const noDate=()=>{if(!rd)return;rd=null;Read.stop();say2('');auto('');if(!mine&&$('exp').value===autoExp)$('exp').value='';autoExp='';
    if(!myEvt){$('evd').value=$('evh').value=autoEvt='';endEvt=null;}
    if(autoInit&&$('init').value===autoInit)$('init').value='';autoInit='';dropAdr();};
  $('exp').addEventListener('input',()=>{mine=!!$('exp').value;bad('');paintDate();});
  // date de l'événement changée : l'expiration suit, sauf si elle vient d'être réglée à la main ou avait été personnalisée
  let expTouched=!!(d&&d.event_on&&mine);
  $('exp').addEventListener('input',()=>{expTouched=true;});
  $('evd').addEventListener('input',()=>{myEvt=true;endEvt=null;if(!expTouched)mine=false;bad('');expFromEvt();paintDate();});
  $('evh').addEventListener('input',()=>{myEvt=true;bad('');});
  $sheet.querySelectorAll('[name=type]').forEach(x=>x.addEventListener('change',()=>{myType=true;putAdr();if(isB()&&$('evd').value)expFromEvt();paintDate();}));
  const type0=type;
  const setFile=f=>{picked=f;bad('');
    // autre document : ce qui avait été deviné pour le précédent ne vaut plus
    if($('name').value===autoName){$('name').value='';autoName='';}
    if(autoInit&&$('init').value===autoInit){$('init').value='';autoInit='';}
    if(!myEvt&&autoEvt){$('evd').value=$('evh').value=autoEvt='';endEvt=null;expFromEvt();}
    if(!myType){$sheet.querySelector(`[name=type][value=${type0}]`).checked=true;paintWl();fold(false);}
    dropAdr();
    const img=f.type==='image/jpeg',u=img?URL.createObjectURL(f):null;
    got(`${img?`<img src="${u}" alt="">`:ico('check')}<div><b>${img?'Photo prête':esc(f.name)}</b><small>${size(f.size)}</small></div>`,u);
    // « IMG_1010 » n'est pas un nom utile : on laisse le champ à remplir
    const n=cleanName(f.name);if(!/^(img|image|dsc|dscn|pxl|photo|screenshot|whatsapp|capture|fullsizerender)([ _\-\d(]|$)|^[\da-f -]{12,}$/i.test(n))suggest(n);
    readDate(f);};
  const pickFile=async f=>{
    const pdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf';
    if(!pdf&&!/^image\//.test(f.type)&&!/\.(jpe?g|png|heic|heif|webp|gif|avif)$/i.test(f.name))return bad('Seuls les PDF et les photos sont acceptés.');
    clearTimeout(wait);link=null;look=null;$('link').value='';say('');mode(pdf?'pdf':'photo');bad('');
    if(pdf){conv=null;return setFile(f);}
    picked=null;noDate();got('<div><b>Préparation de la photo…</b></div>');
    const me=conv=Pdf.photo(f).then(j=>{if(conv===me&&$('fileTxt')){conv=null;setFile(j);}}).catch(()=>{if(conv===me&&$('fileTxt')){conv=null;got('');mode('');bad("Cette photo n'est pas lisible ici. Essaie en JPEG ou en PNG, ou depuis ton iPhone.");}});
    return me;};
  ['file','photo'].forEach(i=>{$(i).onchange=()=>{const f=$(i).files[0];if(f)pickFile(f);};$(i).onclick=()=>{$(i).value='';};}); // vidé avant : rechoisir le même fichier doit compter
  $('linkBtn').onclick=()=>{mode('link');if(picked||conv){picked=null;conv=null;got('');noDate();}$('link').focus();};
  const start=()=>{
    clearTimeout(wait);const raw=$('link').value.trim(),url=normLink(raw);
    if(look&&look.url===url&&url)return look.done;
    if(picked||conv){picked=null;conv=null;got('');noDate();}
    link=null;look=null;bad('');
    if(!raw||d&&raw===d.link_url){say('');return;}
    if(!url){say("Ce lien n'est pas valide.",'ko');return;}
    const me=look={url};say('Vérification du lien…');
    return me.done=lookLink(url).then(r=>{
      if(look!==me||!$('lmsg'))return;
      if(r.kind==='pdf'){setFile(r.file);say(`${ico('check')}PDF trouvé, il sera copié pour être lu sans réseau.`,'ok');return;}
      link=url;suggest(cleanName(new DOMParser().parseFromString(r.title||'','text/html').body.textContent||host(url))); // accents écrits &eacute;
      say((r.kind==='big'?'Ce PDF dépasse 10 Mo':r.kind==='page'?"Ce lien ne mène pas à un PDF":'Impossible de vérifier ce lien (site protégé ou injoignable)')+` : seul le lien sera gardé, il faudra du réseau pour l'ouvrir.${d&&d.file_path?' Il remplacera le document actuel.':''}`,'warn');
    });};
  $('link').oninput=()=>{clearTimeout(wait);wait=setTimeout(start,700);};
  $('link').onpaste=()=>setTimeout(start,0);
  // un peu après : sinon le message décale le bouton « Ajouter » pendant le clic, qui se perd
  $('link').onchange=()=>{clearTimeout(wait);wait=setTimeout(start,300);};
  formDrop=x=>{if($sheet.dataset.busy)return;if(x.file)pickFile(x.file);else{mode('link');$('link').value=x.url;start();}};
  const busy=(b,on,t)=>{b.disabled=on;b.textContent=t;if(on)$sheet.dataset.busy='1';else delete $sheet.dataset.busy;};
  $('df').onsubmit=async e=>{e.preventDefault();
    if($('save').disabled)return;
    if(conv){busy($('save'),true,'Préparation de la photo…');await conv;busy($('save'),false,d?'Enregistrer':'Ajouter');if(!picked)return;}
    if(!$('lk').hidden&&$('link').value.trim()){const p=start();if(p&&!picked&&!link){busy($('save'),true,'Vérification du lien…');await p;busy($('save'),false,d?'Enregistrer':'Ajouter');}
      if(!normLink($('link').value))return bad("Ce lien n'est pas valide.");}
    // lecture en cours et fiche incomplète : on attend, puis on laisse vérifier au lieu d'enregistrer d'office
    if(rd&&!rd.hits&&!d&&(!$('exp').value||!$('name').value.trim()||$('name').value.trim()===autoName)){
      busy($('save'),true,'Lecture du document…');await rd.done;busy($('save'),false,'Ajouter');$('auto').scrollIntoView({block:'center'});return;}
    const name=$('name').value.trim(),exp=$('exp').value;type=val('type');
    if(!d&&!picked&&!link)return bad($('lk').hidden?'Choisis un PDF, une photo ou un lien.':'Colle un lien.');
    if(d&&d.link_url&&!picked&&!$('link').value.trim())return bad('Colle un lien, ou choisis un PDF ou une photo.');
    if(picked&&picked.size>MAX_SIZE)return bad('Ce fichier dépasse 10 Mo.');
    if(!name)return bad('Donne-lui un nom.');
    const w={benefit_kind:null,benefit_unit:null,benefit_initial:null},k=W.types.includes(type)?val('kind'):'';
    if(k){
      if(k==='unit'&&!$('unit').value.trim())return bad("Donne un nom à l'unité : séances, cours, ateliers…");
      const n=W.parse($('init').value,k);
      if(!(n>0))return bad(k==='euro'?'Indique le solde initial en euros, ou choisis « Sans suivi ».':'Indique le nombre de départ (un nombre entier), ou choisis « Sans suivi ».');
      if(n<spent)return bad(`Le solde initial ne peut pas être inférieur à ce qui est déjà utilisé (${W.fmt(d,spent)}).`);
      Object.assign(w,{benefit_kind:k,benefit_unit:k==='unit'?$('unit').value.trim().replace(/\s+/g,' '):null,benefit_initial:n});
    }
    const ev={event_on:null,event_time:null};
    if(type==='billet'&&$('evd').value){ev.event_on=$('evd').value;ev.event_time=$('evh').value||null;}
    else if(type==='billet'&&$('evh').value)return bad("Indique la date de l'événement.");
    const address=PLACED.includes(type)&&$('adr').value.trim().replace(/\s+/g,' ')||null;
    if(!exp)return bad("Indique la date d'expiration.");
    if(ev.event_on&&exp<ev.event_on)return bad("L'expiration ne peut pas être avant l'événement.");
    if(!d&&daysLeft(exp)<0)return bad('Cette date est déjà passée.');
    bad('');const b=$('save');busy(b,true,'Enregistrement…');
    try{const id=await lock(()=>save(d,{name,type,...ev,address,expires_on:exp,...w},picked,link));if(filter&&type!==filter)filter='';const pushed=!!(picked||link)&&await announce(id);
      delete $sheet.dataset.busy;$sheet.close();toast((d?'Modifications enregistrées':link?'Lien ajouté':'Ajouté, lisible sans réseau')+(pushed?' et envoyé à tes autres appareils.':'.')+(!mine&&autoExp?` Expiration : ${fDate(exp)}.`:''));}
    catch(x){busy(b,false,d?'Enregistrer':'Ajouter');bad(x.friendly||errMsg(x));}
    renderHome();
  };
  if(d)$('del').onclick=async()=>{const b=$('del');busy(b,true,'Suppression…');
    try{await lock(()=>trashDoc(d));delete $sheet.dataset.busy;$sheet.close();toast('Mis à la corbeille pour 30 jours.');}
    catch(x){busy(b,false,'Mettre à la corbeille');bad(errMsg(x));}
    renderHome();};
}

/* ---------- glisser-déposer (ordi) : un PDF ou un lien, n'importe où dans l'app ---------- */
let formDrop=null;
const dragOk=e=>e.dataTransfer&&[...e.dataTransfer.types].some(t=>t==='Files'||t==='text/uri-list');
const canDrop=()=>session&&!view&&screen==='home'&&(!$sheet.open||!!$('df'));
addEventListener('dragover',e=>{if(!dragOk(e))return;e.preventDefault();const ok=canDrop();e.dataTransfer.dropEffect=ok?'copy':'none';document.body.classList.toggle('drop',!!ok);});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drop');});
addEventListener('drop',e=>{if(!dragOk(e))return;e.preventDefault();document.body.classList.remove('drop');if(!canDrop())return;
  const file=e.dataTransfer.files[0],url=(e.dataTransfer.getData('text/uri-list')||'').split(/\r?\n/).find(l=>l&&l[0]!=='#');
  if(!file&&!url)return;
  if(!$sheet.open){if(docs.length>=MAX)return toast('Tes 30 places sont prises.');openForm();}
  formDrop(file?{file}:{url});});

/* ---------- suivi du solde ---------- */
let useId=null; // même identifiant en cas de nouvel essai : une réponse perdue ne déduit pas deux fois
function openWallet(id,msg,keep){
  const d=docs.find(x=>x.id===id);if(!d||!W.has(d))return $sheet.close();
  const r=W.rest(d),eu=d.benefit_kind==='euro',can=!!session,uses=(d.ep_uses||[]).slice().sort((a,b)=>b.used_on.localeCompare(a.used_on)||b.created_at.localeCompare(a.created_at));
  useId=keep&&useId||crypto.randomUUID();
  showSheet(`${sheetHead(esc(d.name))}
    <div class="bal t-${esc(d.type)}"><span>Reste</span><b>${esc(W.fmt(d,r))}</b><span>sur ${esc(W.fmt(d,d.benefit_initial))}</span><div class="track"><i style="width:${W.pct(d)}%"></i></div></div>
    ${!can?'<p class="muted small">Pas de réseau : tu peux consulter le solde, pas le modifier.</p>':r?`<form id="uf" novalidate>
      ${eu?'<label>Montant dépensé en euros<input id="amt" inputmode="decimal" autocomplete="off" placeholder="12,50"></label>'
        :`<fieldset><legend>À déduire</legend><div class="step"><button type="button" class="btn" id="less" aria-label="Moins">−</button><input id="amt" inputmode="numeric" autocomplete="off" value="1" aria-label="Quantité à déduire"><button type="button" class="btn" id="plus" aria-label="Plus">+</button></div></fieldset>`}
      <div class="two"><label>Date<input type="date" id="uon" value="${iso(new Date())}"></label><label>Note (facultatif)<input id="unote" maxlength="60" autocomplete="off"></label></div>
      <p class="err" id="uerr" role="alert" ${msg?'':'hidden'}>${esc(msg||'')}</p>
      <button class="btn main" id="ugo"></button></form>`:`<p>Cet avantage est entièrement utilisé.</p>${msg?`<p class="err" role="alert">${esc(msg)}</p>`:''}`}
    ${uses.length?`<h3>Historique</h3><ul class="uses">${uses.map(u=>`<li><div><b>− ${esc(W.fmt(d,+u.amount))}</b><small>${esc(fDate(u.used_on))}${u.note?', '+esc(u.note):''}</small></div>${can?`<button class="link" data-undo="${esc(u.id)}" aria-label="Annuler la déduction de ${esc(W.fmt(d,+u.amount))}">Annuler</button>`:''}</li>`).join('')}</ul>`:''}`);
  const lockUi=on=>{$sheet.querySelectorAll('button,input').forEach(x=>{x.disabled=on;});if(on)$sheet.dataset.busy='1';else delete $sheet.dataset.busy;};
  const refresh=()=>{renderHome();paintViewBal();};
  if($('uf')){
    const amt=$('amt'),bad=m=>{$('uerr').textContent=m;$('uerr').hidden=!m;};
    const label=()=>{const n=W.parse(amt.value,d.benefit_kind);$('ugo').textContent=n>0?`Déduire ${W.fmt(d,n)}`:eu?'Déclarer la dépense':'Déduire';
      if(!eu){$('less').disabled=!(n>1);$('plus').disabled=n>=r;}};
    amt.oninput=()=>{bad('');label();};label();
    if(!eu){const go=k=>{const n=W.parse(amt.value,'unit')||0;amt.value=Math.min(r,Math.max(1,n+k));bad('');label();};$('less').onclick=()=>go(-1);$('plus').onclick=()=>go(1);}
    $('uf').onsubmit=async e=>{e.preventDefault();
      const n=W.parse(amt.value,d.benefit_kind),on=$('uon').value,note=$('unote').value.trim()||null;
      if(!(n>0))return bad(eu?'Indique un montant, par exemple 12,50.':'Indique un nombre entier.');
      if(n>r)return bad(`Il ne reste que ${W.fmt(d,r)}.`);
      if(!on)return bad('Indique la date.');
      bad('');lockUi(true);$('ugo').textContent='Enregistrement…';
      try{await lock(()=>addUse(d.id,{id:useId,amount:n,note,used_on:on}));delete $sheet.dataset.busy;refresh();openWallet(id);}
      catch(x){lockUi(false);label();bad(errMsg(x));if(x.code==='P0001')sync();}
    };
  }
  $sheet.querySelectorAll('[data-undo]').forEach(b=>b.onclick=async()=>{lockUi(true);b.textContent='…';let m='';
    try{await lock(()=>dropUse(d.id,b.dataset.undo));}catch(x){m=errMsg(x);}
    delete $sheet.dataset.busy;refresh();openWallet(id,m);});
}
async function putUses(id,fn){const d=docs.find(x=>x.id===id);if(!d)return;const n={...d,ep_uses:fn(d.ep_uses||[])};delete n.used;await Store.putDoc(n);docs=docs.map(x=>x.id===id?n:x);}
async function addUse(doc_id,u){
  const C='id,amount,note,used_on,created_at';
  let r=await sb.from('ep_uses').insert({...u,doc_id}).select(C).single();
  if(r.error&&r.error.code==='23505')r=await sb.from('ep_uses').select(C).eq('id',u.id).single(); // déjà enregistrée au premier essai
  if(r.error)throw r.error;
  await putUses(doc_id,l=>l.filter(x=>x.id!==u.id).concat(r.data));
}
async function dropUse(doc_id,id){
  const r=await sb.from('ep_uses').delete().eq('id',id);if(r.error)throw r.error;
  await putUses(doc_id,l=>l.filter(x=>x.id!==id));
}

/* ---------- corbeille ----------
   30 jours, puis effacement par le serveur (eventpdf-purge). Demande du réseau : pas de copie locale. */
const KEEP_DAYS=30;
const purgeIn=d=>Math.max(0,KEEP_DAYS-Math.floor((Date.now()-new Date(d.deleted_at))/864e5));
function openTrash(msg){
  const full=docs.length>=MAX;
  showSheet(`${sheetHead('Corbeille')}
    <p class="muted small">Chaque document est effacé définitivement 30 jours après sa suppression.</p>
    ${full&&trash.length?'<p class="err">Tes 30 places sont prises : supprime un document pour pouvoir en restaurer un.</p>':''}
    ${msg?`<p class="err" role="alert">${esc(msg)}</p>`:''}
    ${trash.length?`<ul class="trash">${trash.map(d=>{const[tl,ti]=TYPES[d.type]||TYPES.billet,n=purgeIn(d);return `<li class="t-${esc(d.type)}">
      <div class="ti">${ico(ti)}<div><b>${esc(d.name)}</b><small>${tl}, ${daysLeft(d.expires_on)<0?'expiré le':'expire le'} ${esc(fDate(d.expires_on))}</small><small>${n<1?"Effacé aujourd'hui":n===1?'Effacé demain':`Effacé dans ${n} jours`}</small></div></div>
      <div class="two" data-acts="${esc(d.id)}"><button class="btn" data-restore="${esc(d.id)}" ${full?'disabled':''}>Restaurer</button><button class="btn danger" data-ask="${esc(d.id)}">Effacer</button></div></li>`;}).join('')}</ul>`:'<p>La corbeille est vide.</p>'}`);
  const run=async(b,t,fn,done)=>{$sheet.querySelectorAll('.trash button').forEach(x=>{x.disabled=true;});b.textContent=t;$sheet.dataset.busy='1';let m='';
    try{await lock(fn);toast(done);}catch(x){m=x.friendly||errMsg(x);}
    delete $sheet.dataset.busy;renderHome();
    if(!$sheet.open)return;
    if(!m&&!trash.length)$sheet.close();else openTrash(m);};
  $sheet.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{const d=trash.find(x=>x.id===b.dataset.restore);
    run(b,'Restauration…',()=>restoreDoc(d),'Document restauré.').then(()=>{if(docs.some(x=>x.id===d.id)){sync();announce(d.id);}});});
  $sheet.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>{const d=trash.find(x=>x.id===b.dataset.ask),box=b.parentNode;
    box.innerHTML='<button class="btn" data-no>Annuler</button><button class="btn danger solid" data-yes>Effacer pour toujours</button>';
    box.querySelector('[data-no]').onclick=()=>openTrash();
    box.querySelector('[data-yes]').onclick=e=>run(e.currentTarget,'Effacement…',()=>eraseDoc(d),'Document effacé définitivement.');});
}
const friendly=m=>Object.assign(new Error(m),{friendly:m});

async function freeSlot(){
  const cur=await sb.from('ep_documents').select('slot');if(cur.error)throw cur.error;
  const used=new Set(cur.data.map(x=>x.slot)),slot=Array.from({length:MAX},(_,i)=>i+1).find(n=>!used.has(n));
  if(!slot)throw friendly('Tes 30 places sont déjà prises.');
  return slot;
}
async function save(d,meta,file,link){
  let buf=null,th='',path=null;
  if(file){
    buf=await file.arrayBuffer();
    try{th=await Pdf.thumb(buf);}
    catch(e){throw friendly(e&&e.name==='PasswordException'?'Ce PDF est protégé par un mot de passe : enregistre une version sans protection.':"Ce fichier n'est pas lisible.");}
    const [x,m]=Pdf.isImg(buf)?['jpg','image/jpeg']:['pdf','application/pdf'];
    path=`${uid}/${crypto.randomUUID()}.${x}`;
    const up=await sb.storage.from(BUCKET).upload(path,new Blob([buf],{type:m}),{contentType:m});
    if(up.error)throw up.error;
  }
  const row={...meta,...(file?{file_path:path,file_size:buf.byteLength,link_url:null}:link?{link_url:link,file_path:null,file_size:null}:{})};
  let r;
  try{
    if(d){r=await sb.from('ep_documents').update(row).eq('id',d.id).select(COLS).single();}
    else{
      const slot=await freeSlot();
      r=await sb.from('ep_documents').insert({...row,slot}).select(COLS).single();
    }
    if(r.error)throw r.error;
  }catch(e){if(path)await sb.storage.from(BUCKET).remove([path]).catch(()=>{});throw e;}
  await Store.putDoc(r.data);
  docs=docs.filter(x=>x.id!==r.data.id).concat(r.data);
  if(file)await saveFile(r.data,buf,th);else if(link)await dropFile(r.data.id);
  if((file||link)&&d&&d.file_path)await sb.storage.from(BUCKET).remove([d.file_path]).catch(()=>{});
  return r.data.id;
}
const byDeleted=(a,b)=>b.deleted_at.localeCompare(a.deleted_at);
async function trashDoc(d){
  const r=await sb.from('ep_documents').update({deleted_at:new Date().toISOString()}).eq('id',d.id).select(COLS).single();if(r.error)throw r.error;
  await forget(d.id);trash=trash.filter(x=>x.id!==d.id).concat(r.data).sort(byDeleted);
}
async function restoreDoc(d){
  const slot=await freeSlot();
  const r=await sb.from('ep_documents').update({deleted_at:null,slot}).eq('id',d.id).select(COLS).single();if(r.error)throw r.error;
  trash=trash.filter(x=>x.id!==d.id);await Store.putDoc(r.data);docs=docs.filter(x=>x.id!==d.id).concat(r.data);
}
async function eraseDoc(d){
  if(d.file_path){const f=await sb.storage.from(BUCKET).remove([d.file_path]);if(f.error)throw f.error;}
  const r=await sb.from('ep_documents').delete().eq('id',d.id);if(r.error)throw r.error;
  trash=trash.filter(x=>x.id!==d.id);
}

/* ---------- lecture plein écran ---------- */
let view=null,wake=null;
async function keepAwake(){try{wake=await navigator.wakeLock.request('screen');}catch(_){}}
async function openViewer(d){
  const v=view={d,zoom:1,doc:null,io:null};
  $viewer.innerHTML=`<div class="bar"><button class="round" id="vx" aria-label="Fermer">${ico('close')}</button><b>${esc(d.name)}</b><button class="round" id="vz" aria-label="Agrandir">${ico('zoom')}</button><button class="round" id="vs" aria-label="Partager ou enregistrer">${ico('share')}</button></div><div class="pages" id="pages"><p class="loading">Ouverture…</p></div><div class="foot" id="foot" hidden></div>`;paintViewBal();
  $viewer.hidden=false;document.documentElement.classList.add('lock');$app.inert=true;
  history.pushState({v:1},'');keepAwake();$('vx').focus();
  $('vx').onclick=()=>history.back();
  const $p=$('pages');
  try{
    let f=await Store.file(d.id);
    if(!f){ // pas encore copié : on tente le réseau
      const r=await sb.storage.from(BUCKET).download(d.file_path);if(r.error)throw friendly("Ce document n'est pas encore copié sur cet appareil. Ouvre Drop une fois avec du réseau.");
      f={buf:await r.data.arrayBuffer()};
    }
    if(view!==v)return;
    $('vs').onclick=()=>sharePdf(d,f.buf);
    $('vz').onclick=()=>{
      const cx=($p.scrollLeft+$p.clientWidth/2)/$p.scrollWidth,cy=($p.scrollTop+$p.clientHeight/2)/$p.scrollHeight;
      v.zoom=v.zoom>=2.4?1:v.zoom>=1.6?2.4:1.6;$p.style.setProperty('--z',v.zoom);
      $p.scrollLeft=cx*$p.scrollWidth-$p.clientWidth/2;$p.scrollTop=cy*$p.scrollHeight-$p.clientHeight/2;};
    if(Pdf.isImg(f.buf)){
      v.url=URL.createObjectURL(new Blob([f.buf],{type:'image/jpeg'}));
      const i=new Image();i.alt=d.name;i.src=v.url;await i.decode();if(view!==v)return;
      const s=document.createElement('div');s.className='page';s.append(i);$p.replaceChildren(s);return;
    }
    v.doc=await Pdf.open(f.buf);
    if(view!==v){v.doc.destroy();return;}
    $p.innerHTML='';
    const first=(await v.doc.getPage(1)).getViewport({scale:1});
    for(let n=1;n<=v.doc.numPages;n++){const s=document.createElement('div');s.className='page';s.dataset.n=n;s.style.aspectRatio=`${first.width}/${first.height}`;$p.append(s);}
    // rendu à la demande : seules les pages proches de l'écran sont dessinées
    v.io=new IntersectionObserver(es=>es.forEach(async x=>{const s=x.target;
      if(!x.isIntersecting){if(s.firstChild&&v.doc.numPages>6){s.firstChild.width=0;s.innerHTML='';delete s.dataset.on;}return;}
      if(s.dataset.on)return;s.dataset.on='1';
      try{const c=await Pdf.render(v.doc,+s.dataset.n,Math.min(2600,Math.max(1600,$p.clientWidth*devicePixelRatio*1.6)));
        if(view!==v||!s.dataset.on)return;
        s.style.aspectRatio=`${c.width}/${c.height}`;s.replaceChildren(c);}
      catch(e){delete s.dataset.on;if(view===v)s.textContent="Cette page ne s'affiche pas. Utilise le bouton Partager pour l'ouvrir autrement.";}
    }),{root:$p,rootMargin:'100% 0px'});
    $p.querySelectorAll('.page').forEach(s=>v.io.observe(s));
  }catch(e){if(view===v)$p.innerHTML=`<p class="loading">${esc(e.friendly||"Ce document ne s'affiche pas ici. Utilise le bouton Partager pour l'ouvrir autrement.")}</p>`;}
}
// solde sous le PDF : en caisse, on montre la carte puis on déduit
function paintViewBal(){
  if(!view||!$('foot'))return;const d=docs.find(x=>x.id===view.d.id);
  $('foot').hidden=!d||!W.has(d);if($('foot').hidden)return;
  const r=W.rest(d);$('foot').innerHTML=`<span>${r?'Reste <b>'+esc(W.fmt(d,r))+'</b>':'<b>Épuisé</b>'}</span><button id="vd">${r?'Déduire':'Voir le suivi'}</button>`;
  $('vd').onclick=()=>openWallet(d.id);
}
function closeViewer(){
  if(!view)return;const v=view;view=null;
  if(v.io)v.io.disconnect();if(v.doc)v.doc.destroy();if(v.url)URL.revokeObjectURL(v.url);if(wake){wake.release().catch(()=>{});wake=null;}
  $viewer.hidden=true;$viewer.innerHTML='';document.documentElement.classList.remove('lock');$app.inert=false;
}
window.addEventListener('popstate',closeViewer);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&view&&!$sheet.open)history.back();});
async function sharePdf(d,buf){
  const [x,m]=Pdf.isImg(buf)?['jpg','image/jpeg']:['pdf','application/pdf'];
  const file=new File([buf],d.name.replace(/[\\/:*?"<>|]/g,' ').trim()+'.'+x,{type:m});
  if((isIOS||/Android/.test(navigator.userAgent))&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});}catch(_){}return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

/* ---------- démarrage ---------- */
async function onSession(s){
  session=s;
  if(s){
    if(uid!==s.user.id){await lock(async()=>{if(uid)await wipe();uid=s.user.id;await Store.setUid(uid);});}
    if(screen!=='home')renderHome();
    sync();return;
  }
  const token=localStorage.getItem(TOKEN_KEY);
  if(token){ // jeton présent mais non rafraîchi : pas de réseau
    online=false;
    if(uid)renderHome();else{screen='wait';$app.innerHTML=`<section class="login">${mark}<p>Pas de réseau. Ouvre Drop une première fois avec du réseau pour copier tes documents ici.</p></section>`;}
    return;
  }
  // déconnecté. App installée : téléphone personnel, on garde les PDF lisibles.
  // Navigateur (ordi, partagé peut-être) : se déconnecter du Portail efface aussi les copies.
  if(uid&&standalone){if(screen!=='login')renderHome();return;}
  if(uid)await lock(wipe);
  if(screen!=='login')renderLogin();
}
async function resume(){
  await refreshLocal();
  if(!navigator.onLine){online=false;paintStatus();return;}
  if('serviceWorker'in navigator)navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{});
  const{data}=await sb.auth.getSession();
  if(data.session){session=data.session;sync();}else paintStatus();
}

/* nouvelle version publiée : un onglet resté ouvert se recharge seul, dès qu'on n'est pas en train
   de lire un PDF, de remplir un formulaire ou de se connecter */
let stale=false;
function reloadIfStale(){if(stale&&!view&&!$sheet.open&&screen!=='login'){stale=false;location.reload();}}
$sheet.addEventListener('close',()=>{Read.stop();setTimeout(reloadIfStale,4500);});
window.addEventListener('popstate',()=>setTimeout(reloadIfStale,500));

async function offlineShell(){
  if(!('serviceWorker'in navigator))return;
  if(navigator.serviceWorker.controller)navigator.serviceWorker.addEventListener('controllerchange',()=>{stale=true;reloadIfStale();});
  try{
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    shell=!!(await caches.match(new URL('./',document.baseURI).href));
    if(screen==='home')renderHome();
    if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist();
  }catch(_){}
}

(async()=>{
  try{uid=(await Store.uid())||null;}catch(_){}
  if(uid&&(standalone||localStorage.getItem(TOKEN_KEY))){
    online=navigator.onLine;await loadLocal();renderHome();refreshLocal();
    // ouverture depuis une notification : directement le PDF
    const q=new URLSearchParams(location.search).get('doc'),d=q&&docs.find(x=>x.id===q);
    if(q)history.replaceState(null,'','./');
    if(d&&d.file_path)openViewer(d); // un lien s'ouvre d'un toucher, le navigateur l'exige
  }
  if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',async e=>{const m=e.data||{};
    if(m.t==='local')refreshLocal();
    if(m.t==='open'){await refreshLocal();const d=docs.find(x=>x.id===m.id);if(!d||!d.file_path||$sheet.open)return;if(view)closeViewer();openViewer(d);}
  });
  offlineShell();
  let last='';
  sb.auth.onAuthStateChange((ev,s)=>{
    // un simple renouvellement de jeton ne relance pas de synchro
    const k=s?s.user.id:'none';
    if(s&&k===last){session=s;return;}
    last=k;setTimeout(()=>onSession(s),0); // pas d'appel Supabase dans ce callback
  });
  window.addEventListener('online',resume);
  window.addEventListener('offline',()=>{online=false;paintStatus();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;
    if(view)keepAwake();
    if(screen==='home'&&!$sheet.open){if(!view)renderHome();resume();}});
})();
})();
