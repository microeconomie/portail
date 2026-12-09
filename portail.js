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
async function openAccess(app,me,flash){
  const dlg=document.getElementById('dlg');
  if(!dlg.open){dlg.innerHTML=`<p class="dlg-load">Chargement…</p>`;dlg.showModal();}
  const[u,i]=await Promise.all([sb.rpc('admin_app_users',{p_app:app.id}),sb.rpc('admin_app_invites',{p_app:app.id})]);
  const err=u.error||i.error;
  const users=u.data||[],invites=i.data||[];
  dlg.innerHTML=`<header class="dlg-head" style="--c:${esc(app.color)}">
      <span class="ic"><span class="ms" aria-hidden="true">${esc(app.icon)}</span></span>
      <div><h2 id="dlgTitle">${esc(app.name)}</h2><p>Qui a accès à cette app</p></div>
      <button class="x" data-close aria-label="Fermer"><span class="ms" aria-hidden="true">close</span></button>
    </header>
    ${err?`<p class="err" role="alert">${esc(errText(err))}</p>`:''}
    <section>
      <h3>Utilisateurs <span class="count">${users.length}</span></h3>
      <ul class="people">${users.map(x=>`<li>
        <div class="pm"><b>${esc(x.email)}</b><small>Dernière connexion : ${esc(fmtDate(x.last_sign_in_at))}</small></div>
        ${x.user_id===me.id?'<span class="tag">toi</span>':`<button class="rm" data-rm="${esc(x.user_id)}" data-email="${esc(x.email)}">Retirer</button>`}
      </li>`).join('')||'<li class="empty">Personne pour l\'instant.</li>'}</ul>
    </section>
    <section>
      <h3>Invitations en attente <span class="count">${invites.length}</span></h3>
      ${invites.length?`<ul class="people">${invites.map(x=>`<li>
        <div class="pm"><b>Lien créé le ${esc(fmtDate(x.created_at))}</b><small>Valable jusqu'au ${esc(fmtDate(x.expires_at))}</small></div>
        <button class="rm" data-cancel="${esc(x.id)}">Annuler</button></li>`).join('')}</ul>`:''}
      <button class="add" id="addInv"><span class="ms" aria-hidden="true">link</span>Ajouter : copier un lien d'invitation</button>
      <p class="hint">Chaque lien sert à une seule personne et reste valable 14 jours. Elle crée son identifiant et n'accède qu'à ${esc(app.name)}.</p>
      ${flash||''}
    </section>`;
  dlg.querySelector('[data-close]').addEventListener('click',()=>dlg.close());
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();},{once:true});
  dlg.querySelectorAll('[data-rm]').forEach(b=>b.addEventListener('click',async()=>{
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Confirmer ?';b.classList.add('armed');return;}
    b.disabled=true;
    const{error}=await sb.rpc('admin_revoke_access',{p_app:app.id,p_user:b.dataset.rm});
    openAccess(app,me,error?`<p class="err" role="alert">${esc(errText(error))}</p>`:`<p class="okmsg">${esc(b.dataset.email)} n'a plus accès à ${esc(app.name)}.</p>`);
  }));
  dlg.querySelectorAll('[data-cancel]').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true;
    const{error}=await sb.rpc('admin_cancel_invite',{p_id:b.dataset.cancel});
    openAccess(app,me,error?`<p class="err" role="alert">${esc(errText(error))}</p>`:'<p class="okmsg">Invitation annulée : ce lien ne fonctionne plus.</p>');
  }));
  dlg.querySelector('#addInv').addEventListener('click',async e=>{
    e.currentTarget.disabled=true;
    const{data,error}=await sb.rpc('admin_create_invite',{p_app:app.id});
    if(error)return openAccess(app,me,`<p class="err" role="alert">${esc(errText(error))}</p>`);
    const link=`${location.origin}/portail/?invite=${data}`;
    let copied=false;
    try{await navigator.clipboard.writeText(link);copied=true;}catch(_){}
    openAccess(app,me,`<div class="linkbox"><p class="okmsg">${copied?'Lien copié dans le presse-papiers.':'Copie automatique impossible : sélectionne le lien ci-dessous.'} Envoie-le à la personne.</p>
      <input readonly value="${esc(link)}" onclick="this.select()" aria-label="Lien d'invitation"></div>`);
  });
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
