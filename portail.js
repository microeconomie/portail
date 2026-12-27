/* Portail : connexion unique (Supabase, projet aimeri-unique) puis tuiles vers chaque app.
   Toutes les apps sont servies sous microeconomie.github.io et utilisent la clé de session par défaut
   de supabase-js (sb-<projet>-auth-token) : se connecter ici connecte aussi Sport Track, Aimeri Todo
   et Ideel like, et inversement.
   Accès : table public.app_access (une ligne par compte et par app, plus 'admin' pour l'administrateur).
   L'admin gère les accès depuis la roue crantée de chaque tuile et invite par lien (?invite=jeton),
   valable 14 jours pour une seule personne. */
(function(){
const cfg=window.PORTAIL_SUPABASE,APPS=window.PORTAIL_APPS||[];
const sb=window.supabase.createClient(cfg.url,cfg.anonKey);
const $app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mark=`<div class="mark"><i aria-hidden="true"><b></b><b></b><b></b><b></b></i><h1>Portail</h1></div>`;
const appById=id=>APPS.find(a=>a.id===id);
const fmtDate=d=>d?new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}):'jamais';
const errText=e=>(e&&e.message)||String(e||'Erreur inconnue');

/* ---------- invitation (lien ?invite=…) ---------- */
let invite=new URLSearchParams(location.search).get('invite');
if(invite&&!/^[0-9a-f]{36}$/.test(invite))invite=null;
function clearInvite(){invite=null;history.replaceState(null,'',location.pathname);}

async function inviteApp(){
  const{data,error}=await sb.rpc('invite_app',{p_token:invite});
  return error?null:appById(data);
}

function renderInviteInvalid(){
  $app.innerHTML=`<section class="login">${mark}<p class="lead">Ce lien d'invitation n'est plus valable (déjà utilisé, annulé ou expiré). Demande un nouveau lien à la personne qui te l'a envoyé.</p>
   <form><button type="button" id="back">Aller à la connexion</button></form></section>`;
  document.getElementById('back').addEventListener('click',()=>location.replace(location.pathname));
}

async function renderInviteGuest(mode,err){
  const app=await inviteApp();
  if(!app)return renderInviteInvalid();
  const signup=mode!=='login';
  $app.innerHTML=`<section class="login">${mark}
   <p class="lead">Tu es invité(e) à rejoindre <b>${esc(app.name)}</b>.</p>
   <div class="seg" role="tablist">
     <button type="button" role="tab" data-mode="signup" aria-selected="${signup}">Créer mon compte</button>
     <button type="button" role="tab" data-mode="login" aria-selected="${!signup}">J'ai déjà un compte</button>
   </div>
   <form id="f" novalidate>
    <label>Email<input type="email" id="email" autocomplete="username" required></label>
    <label>Mot de passe<input type="password" id="pwd" autocomplete="${signup?'new-password':'current-password'}" required>${signup?'<small>8 caractères minimum</small>':''}</label>
    ${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
    <button type="submit" id="go">${signup?'Créer mon compte et rejoindre':'Me connecter et rejoindre'}</button>
   </form></section>`;
  $app.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>renderInviteGuest(b.dataset.mode)));
  document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();
    const email=document.getElementById('email').value.trim(),password=document.getElementById('pwd').value;
    if(!email||!password)return renderInviteGuest(mode,'Renseigne ton email et ton mot de passe.');
    if(signup&&password.length<8)return renderInviteGuest(mode,'Le mot de passe doit faire au moins 8 caractères.');
    const b=document.getElementById('go');b.disabled=true;b.textContent='Un instant…';
    joining=true;
    if(signup){
      const{data,error}=await sb.auth.signUp({email,password});
      if(error){joining=false;return renderInviteGuest(mode,/already|registered|exists/i.test(error.message)?'Un compte existe déjà avec cet email : choisis « J\'ai déjà un compte ».':'Création impossible : '+error.message);}
      if(!data.session){joining=false;return renderInviteGuest('login','Compte créé. Confirme ton adresse depuis l\'email reçu, puis reviens sur ce lien pour te connecter.');}
      return redeemAndGo(data.session.user);
    }
    const{data,error}=await sb.auth.signInWithPassword({email,password});
    if(error){joining=false;return renderInviteGuest(mode,/invalid/i.test(error.message)?'Email ou mot de passe incorrect.':'Connexion impossible : '+error.message);}
    redeemAndGo(data.user);
  });
}

async function renderInviteSignedIn(user,err){
  const app=await inviteApp();
  if(!app)return renderInviteInvalid();
  $app.innerHTML=`<section class="login">${mark}
   <p class="lead">Tu es invité(e) à rejoindre <b>${esc(app.name)}</b>.<br>Tu es connecté(e) en tant que <b>${esc(user.email)}</b>.</p>
   <form id="f">
    ${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
    <button type="submit" id="go">Rejoindre ${esc(app.name)} avec ce compte</button>
    <button type="button" class="ghost" id="other">Utiliser un autre compte</button>
   </form></section>`;
  document.getElementById('f').addEventListener('submit',e=>{e.preventDefault();document.getElementById('go').disabled=true;redeemAndGo(user);});
  document.getElementById('other').addEventListener('click',async()=>{await sb.auth.signOut();});
}

async function redeemAndGo(user){
  const{data,error}=await sb.rpc('redeem_invite',{p_token:invite});
  joining=false;
  if(error)return renderInviteSignedIn(user,errText(error));
  const app=appById(data);clearInvite();
  location.replace(app?app.url:location.pathname);
}

/* ---------- connexion ---------- */
function renderLogin(err){
  $app.innerHTML=`<section class="login">${mark}<p class="lead">Connecte-toi pour retrouver toutes tes apps.</p>
   <form id="f" novalidate>
    <label>Email<input type="email" id="email" autocomplete="username" required></label>
    <label>Mot de passe<input type="password" id="pwd" autocomplete="current-password" required></label>
    ${err?`<p class="err" role="alert">${esc(err)}</p>`:''}
    <button type="submit" id="go">Se connecter</button>
   </form></section>`;
  const f=document.getElementById('f');
  f.addEventListener('submit',async e=>{e.preventDefault();
    const email=document.getElementById('email').value.trim(),password=document.getElementById('pwd').value;
    if(!email||!password)return renderLogin('Renseigne ton email et ton mot de passe.');
    const b=document.getElementById('go');b.disabled=true;b.textContent='Connexion…';
    const{error}=await sb.auth.signInWithPassword({email,password});
    if(error)renderLogin(/invalid/i.test(error.message)?'Email ou mot de passe incorrect.':'Connexion impossible : '+error.message);
  });
}

/* ---------- accueil ---------- */
// Apps autorisées pour ce compte (table app_access, lisible seulement pour soi).
async function myAccess(){
  const{data,error}=await sb.from('app_access').select('app');
  return new Set(error?[]:(data||[]).map(r=>r.app));
}

async function renderHome(user){
  const ok=await myAccess();
  if(shown!=='home:'+user.id)return;
  const admin=ok.has('admin');
  const apps=APPS.filter(a=>ok.has(a.id));
  const tile=a=>`<div class="tw">
    <a class="tile" href="${esc(a.url)}" style="--c:${esc(a.color)}">
    <span class="ic"><span class="ms" aria-hidden="true">${esc(a.icon)}</span></span>
    <div><h2>${esc(a.name)}</h2><p>${esc(a.desc)}</p></div>
    <div class="foot"><span class="path">microeconomie.github.io${esc(a.url)}</span>
      <span class="badges">${a.github?'<span class="badge" title="Hébergée sur GitHub Pages">GitHub</span>':''}${a.supabase?'<span class="badge" title="Connexion et données dans Supabase (aimeri-unique)">Supabase</span>':''}</span></div></a>
    ${admin&&a.managed?`<button class="gear" data-gear="${esc(a.id)}" title="Gérer les accès à ${esc(a.name)}" aria-label="Gérer les accès à ${esc(a.name)}"><span class="ms" aria-hidden="true">settings</span></button>`:''}
    </div>`;
  $app.innerHTML=`<header class="top">${mark}<div class="who"><span>${esc(user.email||'')}</span><button class="out" id="out">Se déconnecter</button></div></header>
   <div class="grid">${apps.map(tile).join('')}</div>
   <p class="note">Une seule connexion vaut pour toutes les apps. Se déconnecter ici déconnecte aussi ces apps.</p>
   <dialog id="dlg" class="dlg" aria-labelledby="dlgTitle"></dialog>`;
  document.getElementById('out').addEventListener('click',async()=>{await sb.auth.signOut();});
  $app.querySelectorAll('[data-gear]').forEach(b=>b.addEventListener('click',()=>openAccess(appById(b.dataset.gear),user)));
}

/* ---------- roue crantée : gestion des accès (admin) ---------- */
// Ce que contient chaque app pour une personne (texte de confirmation de « Retirer »)
const UNITS={'aimeri-todo':['tâche','tâches','et ses pièces jointes'],'sport-track':['séance','séances','et tous ses réglages'],'ideel-like':['élément','éléments','(abonnements et budgets) et ses images'],'talks':['thème','thèmes','et sa base Talks'],'eventpdf':['document','documents','(fiches et fichiers)']};
const plural=(n,a)=>{const u=UNITS[a]||['élément','éléments',''];return `${n} ${n>1?u[1]:u[0]}`};

async function openAccess(app,me,flash){
  const dlg=document.getElementById('dlg');
  if(!dlg.open){dlg.innerHTML=`<p class="dlg-load">Chargement…</p>`;dlg.showModal();}
  const[u,i,c]=await Promise.all([sb.rpc('admin_list_users',{p_app:app.id}),sb.rpc('admin_list_invites',{p_app:app.id}),sb.rpc('admin_candidates',{p_app:app.id})]);
  const err=u.error||i.error||c.error;
  const users=u.data||[],invites=i.data||[],cands=c.data||[];
  const active=users.filter(x=>!x.suspended_at).length;
  const row=x=>{
    const self=x.user_id===me.id,susp=!!x.suspended_at;
    return `<li class="${susp?'susp':''}" data-row="${esc(x.user_id)}">
      <div class="pm"><b>${esc(x.email)}</b>
        <small>Connexion : ${esc(fmtDate(x.last_sign_in_at))} · Activité : ${esc(fmtDate(x.last_activity_at))}</small>
        ${susp?`<small class="susp-tag">Suspendu depuis le ${esc(fmtDate(x.suspended_at))} · données conservées</small>`:''}</div>
      ${self?'<span class="tag">toi</span>':`<div class="acts">
        <button class="rm" data-susp="${esc(x.user_id)}" data-on="${susp?'0':'1'}">${susp?'Réactiver':'Suspendre'}</button>
        <button class="rm danger" data-ask="${esc(x.user_id)}">Retirer</button></div>`}
      ${self?'':`<div class="confirm" hidden>
        <p>Retirer <b>${esc(x.email)}</b> supprime définitivement ${x.items>0?`ses <b>${esc(plural(x.items,app.id))}</b> ${esc((UNITS[app.id]||[])[2]||'')}`:'ses données'} dans ${esc(app.name)}. Pour seulement couper l'accès, utilise « Suspendre ».</p>
        <p class="lastnote" hidden>C'est sa dernière app : <b>son compte sera supprimé</b> (identifiant et mot de passe compris).</p>
        <div class="acts"><button class="rm" data-no>Annuler</button><button class="rm danger solid" data-rm="${esc(x.user_id)}" data-email="${esc(x.email)}">Supprimer définitivement</button></div>
      </div>`}
    </li>`};
  dlg.innerHTML=`<header class="dlg-head" style="--c:${esc(app.color)}">
      <span class="ic"><span class="ms" aria-hidden="true">${esc(app.icon)}</span></span>
      <div><h2 id="dlgTitle">${esc(app.name)}</h2><p>Qui a accès à cette app</p></div>
      <button class="x" data-close aria-label="Fermer"><span class="ms" aria-hidden="true">close</span></button>
    </header>
    ${err?`<p class="err" role="alert">${esc(errText(err))}</p>`:''}
    ${flash?`<div class="flash">${flash}</div>`:''}
    <section>
      <h3>Utilisateurs <span class="count">${active}${users.length>active?` + ${users.length-active} suspendu${users.length-active>1?'s':''}`:''}</span></h3>
      <ul class="people">${users.map(row).join('')||'<li class="empty">Personne pour l\'instant.</li>'}</ul>
      <p class="hint">« Connexion » : dernière saisie du mot de passe. « Activité » : dernière utilisation réelle d'une app.</p>
    </section>
    <section>
      <h3>Ajouter quelqu'un</h3>
      <form class="addrow" id="invForm" novalidate>
        <label class="sr" for="invLabel">Pour qui ?</label>
        <input id="invLabel" placeholder="Pour qui ? (prénom ou email)" autocomplete="off" maxlength="80" required>
        <button class="add" id="addInv" type="submit"><span class="ms" aria-hidden="true">link</span>Copier un lien d'invitation</button>
      </form>
      <p class="hint">Le lien sert à une seule personne, 14 jours. Elle crée son identifiant et n'accède qu'à ${esc(app.name)}.</p>
      ${cands.length?`<form class="addrow" id="grantForm">
        <label class="sr" for="grantSel">Compte existant</label>
        <select id="grantSel"><option value="">Ou ajouter un compte existant…</option>${cands.map(x=>`<option value="${esc(x.user_id)}">${esc(x.email)}</option>`).join('')}</select>
        <button class="rm" id="grantBtn" type="submit" disabled>Ajouter</button>
      </form>`:''}
      ${invites.length?`<h3 class="sub">Invitations en attente <span class="count">${invites.length}</span></h3>
      <ul class="people">${invites.map(x=>`<li>
        <div class="pm"><b>${x.label?'Pour '+esc(x.label):'Sans nom'}</b><small>Créé le ${esc(fmtDate(x.created_at))} · valable jusqu'au ${esc(fmtDate(x.expires_at))}</small></div>
        <button class="rm" data-cancel="${esc(x.id)}">Annuler</button></li>`).join('')}</ul>`:''}
    </section>`;
  const reopen=msg=>openAccess(app,me,msg);
  const ok=t=>`<p class="okmsg">${t}</p>`,ko=e=>`<p class="err" role="alert">${esc(errText(e))}</p>`;
  dlg.querySelector('[data-close]').addEventListener('click',()=>dlg.close());
  dlg.onclick=e=>{if(e.target===dlg)dlg.close();};
  // suspendre / réactiver
  dlg.querySelectorAll('[data-susp]').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true;const on=b.dataset.on==='1';
    const{error}=await sb.rpc('admin_set_suspended',{p_app:app.id,p_user:b.dataset.susp,p_suspended:on});
    const em=users.find(x=>x.user_id===b.dataset.susp)?.email||'';
    reopen(error?ko(error):ok(on?`${esc(em)} est suspendu : accès coupé, données conservées.`:`${esc(em)} a de nouveau accès à ${esc(app.name)}.`));
  }));
  // retirer : confirmation puis suppression des fichiers, des données et de l'accès
  dlg.querySelectorAll('[data-ask]').forEach(b=>b.addEventListener('click',async()=>{
    const li=b.closest('li'),conf=li.querySelector('.confirm');
    b.disabled=true;
    const{data}=await sb.rpc('admin_user_apps',{p_user:b.dataset.ask});
    const last=Array.isArray(data)&&data.length===1&&data[0]===app.id;
    conf.querySelector('.lastnote').hidden=!last;
    conf.querySelector('[data-rm]').dataset.last=last?'1':'0';
    b.disabled=false;conf.hidden=false;li.querySelector('.acts').hidden=true;
  }));
  dlg.querySelectorAll('[data-no]').forEach(b=>b.addEventListener('click',()=>{
    const li=b.closest('li');li.querySelector('.confirm').hidden=true;li.querySelector('.acts').hidden=false;
  }));
  dlg.querySelectorAll('[data-rm]').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true;b.textContent='Suppression…';
    const uid=b.dataset.rm,last=b.dataset.last==='1';
    // dernière app : tous les fichiers du compte partent avec lui ; sinon seulement ceux de cette app
    const f=last?await sb.rpc('admin_account_files',{p_user:uid}):await sb.rpc('admin_user_files',{p_app:app.id,p_user:uid});
    if(f.error)return reopen(ko(f.error));
    const byBucket={};(f.data||[]).forEach(x=>(byBucket[x.bucket]=byBucket[x.bucket]||[]).push(x.name));
    for(const[bk,names]of Object.entries(byBucket)){
      for(let k=0;k<names.length;k+=100){
        const{error}=await sb.storage.from(bk).remove(names.slice(k,k+100));
        if(error)return reopen(ko(error));
      }
    }
    const{error}=await sb.rpc('admin_remove_user',{p_app:app.id,p_user:uid});
    reopen(error?ko(error):ok(last?`${esc(b.dataset.email)} a été retiré de ${esc(app.name)} et son compte a été supprimé (c'était sa dernière app).`:`${esc(b.dataset.email)} a été retiré de ${esc(app.name)} et ses données ont été supprimées.`));
  }));
  // invitation nominative
  dlg.querySelector('#invForm').addEventListener('submit',async e=>{e.preventDefault();
    const input=dlg.querySelector('#invLabel'),label=input.value.trim();
    if(!label){input.focus();input.classList.add('need');return;}
    dlg.querySelector('#addInv').disabled=true;
    const{data,error}=await sb.rpc('admin_create_invite',{p_app:app.id,p_label:label});
    if(error)return reopen(ko(error));
    const link=`${location.origin}/portail/?invite=${data}`;
    let copied=false;
    try{await navigator.clipboard.writeText(link);copied=true;}catch(_){}
    reopen(`<div class="linkbox">${ok(`Lien pour ${esc(label)} ${copied?'copié dans le presse-papiers':'créé : sélectionne-le ci-dessous pour le copier'}. Envoie-le à cette personne.`)}
      <input readonly value="${esc(link)}" onclick="this.select()" aria-label="Lien d'invitation"></div>`);
  });
  // ajout direct d'un compte existant
  const gs=dlg.querySelector('#grantSel'),gb=dlg.querySelector('#grantBtn');
  if(gs){
    gs.addEventListener('change',()=>{gb.disabled=!gs.value;});
    dlg.querySelector('#grantForm').addEventListener('submit',async e=>{e.preventDefault();
      if(!gs.value)return;gb.disabled=true;
      const em=gs.options[gs.selectedIndex].text;
      const{error}=await sb.rpc('admin_grant_access',{p_app:app.id,p_user:gs.value});
      reopen(error?ko(error):ok(`${esc(em)} a maintenant accès à ${esc(app.name)}. Envoie-lui l'adresse de l'app.`));
    });
  }
  // annuler une invitation
  dlg.querySelectorAll('[data-cancel]').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true;
    const{error}=await sb.rpc('admin_cancel_invite',{p_id:b.dataset.cancel});
    reopen(error?ko(error):ok('Invitation annulée : ce lien ne fonctionne plus.'));
  }));
}

/* ---------- aiguillage ---------- */
let shown=null,joining=false;
sb.auth.onAuthStateChange((_ev,session)=>{const u=session&&session.user;
  // pas d'appel Supabase attendu dans ce callback : on diffère
  if(invite){
    if(joining)return; // inscription ou connexion depuis le lien : l'accès s'ouvre juste après
    const k='invite:'+(u?u.id:'');if(k===shown)return;shown=k;
    setTimeout(()=>u?renderInviteSignedIn(u):renderInviteGuest('signup'),0);return;
  }
  const k=u?'home:'+u.id:'login';
  if(k===shown)return;shown=k;setTimeout(()=>u?renderHome(u):renderLogin(),0)});
})();
