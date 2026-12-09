/* Portail : connexion unique (Supabase, projet aimeri-unique) puis tuiles vers chaque app.
   Toutes les apps sont servies sous microeconomie.github.io et utilisent la clé de session par défaut
   de supabase-js (sb-<projet>-auth-token) : se connecter ici connecte aussi Sport Track, Aimeri Todo
   et Ideel like, et inversement. */
(function(){
const cfg=window.PORTAIL_SUPABASE,APPS=window.PORTAIL_APPS||[];
const sb=window.supabase.createClient(cfg.url,cfg.anonKey);
const $app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mark=`<div class="mark"><i aria-hidden="true"><b></b><b></b><b></b><b></b></i><h1>Portail</h1></div>`;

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

// Apps autorisées pour ce compte (table app_access, lisible seulement pour soi).
// En cas d'erreur, on n'affiche que les apps ouvertes à tous.
async function allowedApps(){
  const{data,error}=await sb.from('app_access').select('app');
  const ok=new Set(error?[]:(data||[]).map(r=>r.app));
  return APPS.filter(a=>a.open||ok.has(a.id));
}

async function renderHome(user){
  const apps=await allowedApps();
  if(shown!=='home:'+user.id)return;
  const tile=a=>`<a class="tile" href="${esc(a.url)}" style="--c:${esc(a.color)}">
    <span class="ic"><span class="ms" aria-hidden="true">${esc(a.icon)}</span></span>
    <div><h2>${esc(a.name)}</h2><p>${esc(a.desc)}</p></div>
    <div class="foot"><span class="path">microeconomie.github.io${esc(a.url)}</span>
      <span class="badges">${a.github?'<span class="badge" title="Hébergée sur GitHub Pages">GitHub</span>':''}${a.supabase?'<span class="badge" title="Connexion et données dans Supabase (aimeri-unique)">Supabase</span>':''}</span></div></a>`;
  $app.innerHTML=`<header class="top">${mark}<div class="who"><span>${esc(user.email||'')}</span><button class="out" id="out">Se déconnecter</button></div></header>
   <div class="grid">${apps.map(tile).join('')}</div>
   <p class="note">Une seule connexion vaut pour toutes les apps Supabase. Se déconnecter ici déconnecte aussi ces apps.</p>`;
  document.getElementById('out').addEventListener('click',async()=>{await sb.auth.signOut();});
}

let shown=null;
sb.auth.onAuthStateChange((_ev,session)=>{const u=session&&session.user;const k=u?'home:'+u.id:'login';
  if(k===shown)return;shown=k;u?renderHome(u):renderLogin()});
})();
