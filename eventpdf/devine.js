/* Drop : devine le type, le nom, le montant et l'adresse d'un document, par des règles simples (ni IA, ni service extérieur).
   lines : lignes du document { t: texte, h: hauteur des lettres, y: position de 0 (haut) à 1 (bas), c: fiabilité OCR sur 100 }
   guess(lines, texte, nomDuFichier) → { type, name, amount, address } ; null quand rien n'est assez sûr */
(function(root){
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’`]/g,"'").replace(/[‐-―]/g,'-').replace(/\s+/g,' ').trim();

/* ---------- type : chaque indice trouvé compte une fois ---------- */
const HINTS={
  carte_cadeau:[[/carte[s -]*cadeaux?|e-?carte cadeau|gift ?card/,9],[/(?:cheque|bon|coffret|pass)[s -]*cadeaux?|gift voucher/,8],[/wonderbox|smartbox/,6],[/beneficiaire|offert[e]? par|de la part de/,2],[/code pin|solde de (?:la|votre) carte|activ(?:er|ation) (?:de )?(?:la|votre) carte/,2]],
  avoir:[[/bons? d'?achats?|credit note|note de credit|store credit/,9],[/\bavoir (?:n[o°. ]|numero|client|commercial|valable|d'un montant|de \d|a valoir|utilisable)|\b(?:votre|cet|un|l') ?avoir\b(?! (?:un|une|le|la|les|des|pris|lu|ete|recu))|bon a valoir/,8],[/bon de reduction|remise de \d/,4],[/retour (?:article|marchandise|produit)|article retourne/,2]],
  reservation:[[/confirmation de (?:votre |la )?reservation|reservation confirmee|booking confirm|votre reservation/,7],[/\b(?:hotel|airbnb|booking\.com|gite|chambre|auberge|camping)\b/,4],[/check.?in|check.?out|\b\d+ nuits?\b|\barrivee\b.{0,80}\bdepart\b/,3],[/\bcouverts?\b|table pour|restaurant|thefork|lafourchette/,4],[/location de|\blocataire\b|prise en charge du vehicule|planity|doctolib|rendez-vous/,4],[/n[o°. ]{0,3} ?(?:de )?reservation|numero de reservation|booking (?:number|reference)/,2]],
  billet:[[/\be-?(?:billet|ticket)s?\b/,6],[/\b(?:billet|ticket)s?\b/,4],[/\b(?:concert|spectacle|theatre|cinema|festival|exposition|musee|opera|match|stade|seance|film|visite guidee)\b/,3],[/\b(?:rang|siege|placement|porte|tribune|balcon|orchestre|fosse|gradin|seat|row)\b/,3],[/\b(?:tgv|ouigo|sncf|eurostar|intercites|thalys|voiture \d+|embarquement|boarding pass|vol [a-z0-9]{2} ?\d{2,4})\b/,6],[/plein tarif|tarif reduit|billet d'entree|droit d'entree|presenter? ce|controle d'acces|ouverture des portes/,3]]
};
function type(text){
  const t=norm(text),s=Object.entries(HINTS).map(([k,l])=>[k,l.reduce((n,[re,p])=>n+(re.test(t)?p:0),0)]).sort((a,b)=>b[1]-a[1]);
  return s[0][1]>=3&&s[0][1]-s[1][1]>=2?s[0][0]:null;
}

/* ---------- montant d'une carte cadeau ou d'un avoir ---------- */
function amount(text){
  const t=norm(text),re=/(?:(\d{1,3}(?: \d{3})+|\d{1,5})(?:[.,](\d{2}))? ?(?:€|euros?\b|eur\b))|(?:(?:€|eur) ?(\d{1,5})(?:[.,](\d{2}))?(?!\d))/g,l=[];let m;
  while((m=re.exec(t))){
    const v=+((m[1]||m[3]).replace(/ /g,'')+'.'+(m[2]||m[4]||'0')),b=t.slice(Math.max(0,m.index-32),m.index);
    if(!(v>0)||v>10000||/minimum|a partir de|des \d*$|frais|livraison|tva|capital|sup\w* a|\bdes ?$/.test(b))continue;
    l.push({v,s:/montant|valeur|solde|credit|avoir|carte|cadeau|bon d'achat/.test(b)?2:1});
  }
  if(!l.length)return null;
  const top=Math.max(...l.map(x=>x.s)),v=new Set(l.filter(x=>x.s===top).map(x=>x.v));
  return v.size===1?[...v][0]:null; // plusieurs montants possibles : on ne choisit pas
}

/* ---------- nom ---------- */
const BRANDS=['Fnac Darty','Fnac','Darty','Amazon','Sephora','Decathlon','Ikea','Zara','H&M','Uniqlo','Nike','Adidas','Apple','Google Play','Netflix','Spotify','PlayStation','Nintendo','Steam','Zalando','Vinted','Asos','Shein','Cultura','Nature & Découvertes','Galeries Lafayette','Printemps','Le Bon Marché','La Redoute','Leroy Merlin','Castorama','Boulanger','Micromania','Carrefour','Auchan','Monoprix','Picard','Nocibé','Marionnaud','Yves Rocher','Rituals','Lush','Aesop','Sézane','Kiabi','Celio','Jules','Petit Bateau','Vertbaudet','Oxybul','King Jouet','La Grande Récré','Lego','Maisons du Monde','Zodio','Truffaut','Jardiland','Go Sport','Intersport','Courir','Foot Locker','Airbnb','Booking','Uber Eats','Uber','Deliveroo','Wonderbox','Smartbox','Kadeos','Illicado','Cadhoc','Tir Groupé','Starbucks','Pathé','UGC','Gibert','Planity','Treatwell','Veja','Levi\'s','Mango','Bershka','Etam','Princesse Tam Tam','Darjeeling','Hema','Sostrene Grene','Bricorama','Back Market','Rakuten','Cdiscount','Veepee'];
const BR=BRANDS.map(b=>[b,new RegExp('(?:^|[^a-z0-9])'+norm(b).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,' ?')+'(?![a-z0-9])')]);
const AMBI=/^(Printemps|Apple|Jules|Courir|Mango|Steam|Etam|Booking|Lush|Hema|Veja|Boulanger|Picard|Nike)$/; // aussi des mots ou des noms courants : seulement écrits en majuscule
// billetteries et mentions : jamais le nom de l'événement
const SELLER=/^(?:www\.)?(?:ticketmaster|fnac spectacles?|france billet|billetreduc|see ?tickets|digitick|weezevent|shotgun|dice|eventbrite|billetweb|helloasso|sncf(?: connect)?|oui\.sncf|trainline|yurplan|infoconcert|theatres? et producteurs.*|tiqets|getyourguide|booking\.com|airbnb|thefork|lafourchette|doctolib|planity|meetup|luma)(?:\.\w+)?$/;
const G="(?:e-?billets?|billets?|e-?tickets?|tickets?|cartes? cadeaux?|gift ?cards?|bons? cadeaux?|cheques? cadeaux?|coffrets? cadeaux?|bons? d'achats?|avoirs?|confirmations?|reservations?|booking|commandes?|factures?|recus?|voucher|invitations?|entrees?|places?|electroniques?|imprimables?|nominatifs?|concerts?|spectacles?|evenements?|seances?|films?|recapitulatif|details?|informations?|client|important|bienvenue|welcome|original|valable|duplicata|qr ?code|mobile|pdf|document|download|scan|confirmee?s?)";
const FILL='(?:votre|vos|mon|ma|mes|ce|cette|le|la|les|de|du|des|d\'|l\'|et|a|pour|your|the|est|sont|a bien ete|n[o°.]*|\\d+|[-:/|,.!#&()])';
const GENERIC=new RegExp('^(?:(?:'+G+'|'+FILL+')(?:\\s+|(?=[-:/|,.!#()])|$|(?<=\')))+$'.replace("|(?<=')",''));
const NOISE=/^(?:merci|bonjour|chere?s? |madame|monsieur|presente[rz]|a presenter|imprime|a imprimer|a conserver|conserve[rz]|veuillez|conditions|cgv|placement libre|plein tarif|tarif reduit|valable|valide |expire|offert[e]? par|emis |achete|service client|siret|sas |sarl |scannez|ce (?:billet|document|bon|ticket)|cet avoir|toute (?:sortie|revente)|aucun|non (?:echangeable|remboursable|cessible)|utilisable|a utiliser|jusqu)/;
// intitulés de champs : rejetés seulement s'ils introduisent une valeur (« Retour : 10/01 »), pas dans un titre (« Retour vers le futur »)
const FIELD=/^(?:date|heure|horaires?|ouverture|lieu|adresse|acces|nom|prenom|titulaire|beneficiaire|commande|reference|ref\.?|dossier|code(?: pin)?|numero|tel\.?|telephone|contact|page|prix|total|montant|valeur|validite|expiration|tarif|rang|siege|porte|places?|salle|voiture|arrivee|depart|aller|retour|chambres?|adultes?|enfants?|table|samedi|dimanche|lundi|mardi|mercredi|jeudi|vendredi|vol|train|tgv(?: inoui)?|ouigo)(?:\s*(?:$|[:\d(])|\s+(?:n[o°.]|le \d|pour \d|[a-z]?\d)|(?:\s[\w']+){0,3}\s*:)/;
const JUNK=/https?:|www\.|@|\.(?:com|fr|net|org)\b|€|\b\d{5}\b|\b(?:rue|avenue|boulevard|bd|quai|cedex)\b|\d{1,2} ?[h:] ?\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{2}|\b\d{1,2}(?:er)? (?:janv|fevr|mars|avr|mai|juin|juil|aout|sept|oct|nov|dec)/;
const LABEL=/^(?:nom (?:de l'evenement|du spectacle)|evenement|spectacle|concert|film|exposition|titre|event|show|etablissement|hotel|restaurant|activite|visite)\s*:\s*/;
const SMALL=new Set("de du des la le les l' d' et a à au aux en sur sous par pour of the and in".split(' '));
const KEEP=new Set(['UGC','PSG','RER','BNF','MK2','DJ','TGV','SNCF','FC','XXL','NBA','OM','OL','H&M','JO','VIP','USA','UK','TV']);
// titre tout en capitales : « CAVEAU DE LA HUCHETTE » devient « Caveau de la Huchette »
function tidy(s){
  s=s.replace(/[|_•·*=~<>«»"“”]+/g,' ').replace(/\s+/g,' ').replace(/^[\s\-:;,.!/']+|[\s\-:;,/']+$/g,'').trim();
  if(/\p{Ll}/u.test(s)||s.replace(/[^\p{L}]/gu,'').length<4)return s;
  return s.split(' ').map((w,i)=>{if(KEEP.has(w))return w;const l=w.toLowerCase();if(i&&SMALL.has(l))return l;
    return l.replace(/(^|[-'’(&/])(\p{L})/gu,(m,a,b,k)=>a+(k&&/['’]/.test(a)&&!/^[ld]$/.test(l.slice(0,k))?b:b.toUpperCase())).replace(/^([LD])(['’])/,(m,a,b)=>(i?a.toLowerCase():a)+b);}).join(' ');
}
const cut=s=>{if(s.length<=60)return s;const k=s.lastIndexOf(' ',60);return s.slice(0,k>30?k:60).replace(/[\s,;:-]+$/,'');};
const letters=s=>(s.match(/\p{L}/gu)||[]).length;
function usable(t){
  const n=norm(t);if(letters(t)<3||n.length>90||(t.match(/\d/g)||[]).length>letters(t))return false;
  return!(GENERIC.test(n)||NOISE.test(n)||FIELD.test(n)||SELLER.test(n)||JUNK.test(n));
}
function title(lines,ty){
  const l=lines.filter(x=>x.t&&(x.c==null||x.c>=55));if(!l.length)return null;
  const top=Math.max(...l.filter(x=>letters(x.t)>=3).map(x=>x.h),1);let best=null;
  for(let i=0;i<l.length;i++){
    let t=l[i].t.trim(),s=0,h=l[i].h,n=norm(t);const lb=n.match(LABEL);
    if(lb&&n.length>lb[0].length+2){t=t.slice(t.indexOf(':')+1).trim();s+=7;n=norm(t);}
    else if(i&&LABEL.test(norm(l[i-1].t).replace(/:?$/,' : '))&&/^[^:]*:?$/.test(l[i-1].t))s+=6;
    // « Billet : Nuit du jazz » : on ne garde que ce qui suit
    const p=t.match(/^([^:–—-]{3,24})\s*[:–—-]\s+(.{4,})$/);if(p&&GENERIC.test(norm(p[1])))t=p[2];
    if(!usable(t))continue;
    // titre sur deux lignes de même taille
    const nx=l[i+1];if(nx&&Math.abs(nx.h-h)<h*.12&&nx.y>l[i].y&&nx.y-l[i].y<.07&&h>top*.6&&usable(nx.t)&&(t+' '+nx.t).length<=60&&!LABEL.test(norm(nx.t)))t+=' '+nx.t.trim();
    n=norm(t);
    s+=h/top*8+(1-l[i].y)*2;
    if(ty==='billet'&&/\b(?:concert|festival|exposition|expo|musee|theatre|opera|match|visite|quartet|orchestre|tour)\b/.test(n))s+=1.5;
    if(ty==='reservation'&&/\b(?:hotel|restaurant|gite|auberge|brasserie|bistrot?|chez|camping|villa|spa|salon)\b/.test(n))s+=5;
    if(n.length>60)s-=3;if(/[.!?]$/.test(t)&&n.split(' ').length>6)s-=4;if(n.split(' ').length>9)s-=3;
    if(!best||s>best.s)best={t,s};
  }
  return best&&best.s>=5?{name:cut(tidy(best.t)),s:best.s}:null;
}
function brand(text){
  const n=norm(text);let b=null;
  for(const[k,re]of BR){const m=re.exec(n);if(!m)continue;
    if(AMBI.test(k)&&!new RegExp('(?:^|[^\\p{L}])(?:'+k+'|'+k.toUpperCase()+')(?![\\p{L}])','u').test(text))continue;
    if(!b||m.index<b.i)b={k,i:m.index};}
  return b&&b.k;
}
// trajet : « Paris Gare de Lyon → Lyon Part Dieu »
function travel(text){
  const n=norm(text),fl=n.match(/\b(?:vol|flight)\s*:?\s*(?:n[o°.]*\s*)?([a-z][a-z0-9]) ?(\d{2,4})\b/);
  const tr=/\b(tgv(?: inoui)?|ouigo|eurostar|intercites|thalys|sncf|flixbus|blablacar)\b/.exec(n);
  if(!fl&&!tr)return null;
  const r=text.match(/(\p{Lu}[\p{L}'’ .-]{2,28}?)\s*(?:→|➔|➜|⟶|->|=>|>)\s*(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)*)/u);
  if(r)return cut(`${fl?'Vol':'Train'} ${tidy(r[1].trim())} → ${tidy(r[2].trim())}`).replace(/^Train(?= .*)/,/flixbus|blablacar/.test(tr&&tr[1]||'')?'Bus':'Train');
  if(fl)return'Vol '+fl[1].toUpperCase()+fl[2];
  const no=n.match(/\b(?:tgv(?: inoui)?|ouigo|eurostar|intercites|thalys|train)\s*(?:n[o°.]*\s*)?(\d{3,5})\b/),k={'tgv':'TGV','tgv inoui':'TGV INOUI',ouigo:'OUIGO',eurostar:'Eurostar',intercites:'Intercités',thalys:'Thalys',sncf:'Train SNCF',flixbus:'FlixBus',blablacar:'BlaBlaCar'}[tr[1]];
  return k+(no?' '+no[1]:'');
}
// un nom de fichier choisi par quelqu'un : au moins deux vrais mots, ni « billet_4587 » ni « IMG_1010 »
function goodFile(f){
  const s=(f||'').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/[_+]+/g,' ').replace(/\s+/g,' ').replace(/ ?\(\d+\)$/,'').trim(),n=norm(s);
  return s.split(/[ -]/).filter(w=>/^\p{L}{3,}$/u.test(w)&&!GENERIC.test(norm(w))).length>=2&&!/^(?:img|image|photo|screenshot|capture|whatsapp|scan)/.test(n)&&(s.match(/\d/g)||[]).length<=s.length/3?cut(s):null;
}
/* ---------- adresse du lieu : « 5 rue de la Huchette, 75005 Paris » ----------
   La rue peut être sur une ligne, le code postal et la ville sur une des deux suivantes.
   Les adresses du vendeur, de l'acheteur ou des mentions légales sont écartées. */
const WAY="(?:rue|r\\.|avenue|av\\.?|boulevard|bld|blvd|bvd|bd\\.?|place|pl\\.|quai|cours|all[ée]es?|impasse|passage|chemin|route|rte|square|sq\\.|esplanade|promenade|parvis|faubourg|fbg|villa|cit[ée]|galerie|port|pont|voie|sentier|mail|rond-point|chauss[ée]e|mont[ée]e)";
const STREET=new RegExp("(?:^|[^\\p{L}\\d])((?:\\d{1,4}(?: ?[-/] ?\\d{1,4})?(?: ?(?:bis|ter|quater|[a-d](?= )))?,? +)"+WAY+"(?![\\p{L}\\d])[ ]*[\\p{L}][^|•\\n]*)",'iu');
const CITY=/(?<![\d.,])(?:F-?)?((?:0[1-9]|[1-8]\d|9[0-8])\d{3})[ ,]+(\p{Lu}[\p{L}'’-]+(?:[ ](?:(?:d[eu]s?|la|le|les|l[èe]s|sur|sous|en|et|aux?|à)[ ]|[dl]['’])*\p{Lu}[\p{L}'’-]+){0,4})/u;
const AFTER=/[ ,]+(?:c[ée]dex|france|t[ée]l|m[ée]tro|m°|rer|bus|tram|parking|acc[èe]s|ouvert|(?:entr[ée]e|salle|rang|si[èe]ge|porte|hall) [a-z\d]{1,2}|le (?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)|siret|rcs)(?![\p{L}]).*$/iu;
const LEGAL=/siege social|siret|siren|\brcs\b|\btva\b|capital de|\bsas\b|\bsarl\b|\bs\.a\b|service client|reclamation|editeur|emetteur|mentions|licences?|mediateur|cnil/;
const BUYER=/factur|acheteur|achete par|client|titulaire|livraison|destinataire|domicile|votre adresse|coordonnees|\b(?:m|mr|mme|mlle|monsieur|madame)\b\.? [a-z]/;
const PLACE=/^(?:adresse(?: (?:du lieu|de l'evenement|du spectacle|de l'etablissement|complete))?|lieu(?: (?:de l'evenement|du spectacle|du concert|de rendez-vous))?|ou|salle|venue|address|location|where)\s*[:]\s*/;
const trimA=s=>s.replace(AFTER,'').replace(/\s*[-–—(]\s*(?:t[ée]l|m[ée]tro|m°).*$/iu,'').replace(/\s+/g,' ').replace(/^[\s,;:.–—-]+|[\s,;:.(–—-]+$/g,'').trim();
function address(lines){
  const l=(lines||[]).filter(x=>x.t&&(x.c==null||x.c>=50)).map(x=>({...x,n:norm(x.t)})),out=[];
  l.forEach((x,i)=>{
    const st=x.t.match(STREET),ct=x.t.match(CITY);let a='',s=0,span=1;
    if(st){
      a=st[1];const c=a.match(CITY);
      if(c){a=trimA(a.slice(0,c.index))+', '+c[1]+' '+trimA(c[2]);s=8;}
      else{
        // la suite de la ligne n'est pas la rue : tarif, horaire, téléphone…
        a=trimA(a.split(/ [-–—] | {2,}|€|\d{1,2} ?[h:] ?\d{2}|\d{2}[ .]\d{2}[ .]\d{2}/)[0]);
        if(/^\d+,? *(?:places?|cours) (?:tarif|plein|assise|debout|adulte|enfant|reservee|numerotee|achetee|restante|a |x )/.test(norm(a)))return;
        s=4;
        for(let k=1;k<=2&&l[i+k];k++){const c2=l[i+k].t.match(CITY);if(c2&&!STREET.test(l[i+k].t)){a+=', '+c2[1]+' '+trimA(c2[2]);s=8;span=k+1;break;}
          if(STREET.test(l[i+k].t))break;}
        // « 5 rue de la Huchette, Paris »
        if(s===4&&/, *\p{Lu}[\p{L}'’ -]+$/u.test(a))s=6;
        // « 2 cours de yoga », « 1 place assise » : trop ambigu sans ville
        if(s===4&&/^\d+\D{0,6} (?:cours|place|port|mail|voie|galerie|villa|route) /.test(norm(a)))s=0;
      }
    }else if(ct&&!(i&&STREET.test(l[i-1].t))&&!(i>1&&STREET.test(l[i-2].t))){
      // pas de rue : « Grand Palais, 75008 Paris », ou le lieu sur la ligne au-dessus
      let b=trimA(x.t.slice(0,ct.index).replace(/^[^:]*:\s*/,''));
      if(b&&!usable(b))b='';else if(!b&&i&&usable(l[i-1].t))b=trimA(l[i-1].t.replace(/^[^:]*:\s*/,''));
      a=(b?b+', ':'')+ct[1]+' '+trimA(ct[2]);s=b?5:1;
    }else{
      const m=x.n.match(PLACE);let v=m&&/^(?:adresse|lieu|venue|address|location|where|ou)/.test(m[0])?x.t.slice(x.t.indexOf(':')+1).trim():'';
      if(m&&v&&letters(v)>=4&&!/@|https?:|www\./i.test(v)){a=trimA(v);s=/^(?:adresse|address)/.test(m[0])?4:2;
        // adresse étrangère ou sans code postal : la ligne donnée telle quelle suffit
      }
    }
    if(!a||letters(a)<4)return;
    const around=[l[i-2],l[i-1],x].filter(Boolean).map(y=>y.n).join(' | '),near=[l[i-1],x].filter(Boolean).map(y=>y.n).join(' | ');
    if(PLACE.test(x.n)||i&&/^(?:adresse|lieu|ou|venue|address|location)\b[^:]{0,25}:?$/.test(l[i-1].n))s+=4;
    if([l[i-1],x].some(y=>y&&LEGAL.test(y.n))||l[i+span]&&/^(?:rcs|siret|siren|n° ?tva|tva)\b/.test(l[i+span].n))s-=7;
    if(BUYER.test(near))s-=6;else if(/factur|acheteur|livraison/.test(around))s-=4;
    s+=(1-(x.y||0))*1.5;
    out.push({a:cutA(tidyA(a)),s});
  });
  const b=out.sort((x,y)=>y.s-x.s)[0];
  return b&&b.s>=3?b.a:null;
}
const cutA=s=>s.length<=160?s:s.slice(0,160).replace(/[\s,]+\S*$/,'');
// « 5 RUE DE LA HUCHETTE, 75005 PARIS » : seulement la partie en capitales est réécrite
const tidyA=s=>s.split(', ').map(p=>/\p{Ll}/u.test(p)?p:tidy(p).replace(/ (Rue|Avenue|Boulevard|Place|Quai|Cours|Impasse|Passage|Chemin|Route|Square|Bis|Ter) /g,m=>m.toLowerCase())).join(', ').replace(/^(\d+),(?= )/,'$1');

function guess(lines,text,file){
  const ty=type(text),am=ty==='carte_cadeau'||ty==='avoir'?amount(text):null;let name=null;
  if(ty==='carte_cadeau'||ty==='avoir'){
    const b=brand(text),k=ty==='avoir'?(/bons? d'?achats?/.test(norm(text))?"Bon d'achat":'Avoir'):'Carte cadeau',t=title(lines,ty);
    name=b?`${k} ${b}`:t?cut(`${k} ${t.name}`):am?`${k} ${am.toLocaleString('fr-FR')} €`:null;
  }else{
    const t=title(lines,ty);name=(ty!=='reservation'&&travel(text))||null;
    if(!name){const f=goodFile(file);name=t&&t.s>=12?t.name:f||(t&&t.name);}
  }
  return{type:ty,name,amount:am,address:address(lines)};
}
const api={guess,address,type,amount,title,tidy,goodFile,generic:s=>GENERIC.test(norm(s))};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.EPGuess=api;
})(typeof self!=='undefined'?self:globalThis);
