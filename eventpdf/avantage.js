/* EventPDF : « Gestion de l'avantage » des cartes cadeaux et des avoirs. Calculs et textes, sans affichage.
   Solde en euros, ou en unités dont l'utilisateur choisit le nom (séances, cours, talks…). */
window.EPWallet=(function(){
const types=['carte_cadeau','avoir'];
// singulier et pluriel, quel que soit celui qui a été saisi : « séances de piscine » donne « 1 séance de piscine »
const INV=/^(cours|repas|accès|acces|parcours|bus|jus|mois|fois|colis|pass|prix|choix|voix)$/i,STOP=/^(de|du|des|d['’].*|à|au|aux|en|avec|pour|chez|sur)$/i;
const sing=w=>INV.test(w)?w:/(eau|eu|au)x$/i.test(w)||/s$/i.test(w)?w.slice(0,-1):w;
const plur=w=>{const s=sing(w);return INV.test(s)||/[sxz]$/i.test(s)?s:s+(/(eau|eu|au)$/i.test(s)?'x':'s');};
function unit(n,u){let stop=false;return String(u||'unités').split(' ').map(w=>{if(STOP.test(w))stop=true;return stop?w:n<2?sing(w):plur(w);}).join(' ');}
const cents=n=>Math.round(n*100);
const euro=n=>n.toLocaleString('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:cents(n)%100?2:0,maximumFractionDigits:2});
// quantité écrite : « 12,50 € » ou « 3 séances »
const fmt=(d,n)=>d.benefit_kind==='euro'?euro(n):`${n.toLocaleString('fr-FR')} ${unit(n,d.benefit_unit)}`;
const has=d=>!!d.benefit_kind;
// fiche reçue par notification : le total déjà utilisé, sans l'historique (d.used)
const used=d=>d.ep_uses?d.ep_uses.reduce((t,u)=>t+cents(u.amount),0)/100:+d.used||0;
const rest=d=>Math.max(0,cents(d.benefit_initial)-cents(used(d)))/100;
const pct=d=>Math.round(rest(d)/d.benefit_initial*100);
// saisie : « 12,5 », « 12.50 € », « 1 200 » ; NaN si illisible
function parse(s,kind){const t=String(s).replace(/[\s\u00a0\u202f€]/g,'').replace(',','.');
  return(kind==='euro'?/^\d{1,6}(\.\d{1,2})?$/:/^\d{1,6}$/).test(t)?+t:NaN;}
return{types,unit,fmt,has,used,rest,pct,parse};
})();
