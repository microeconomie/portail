/* Drop : lit le document à l'import et y cherche la date d'expiration. Tout se passe sur l'appareil.
   read(buf)        texte, lignes (avec la taille des lettres, pour devine.js) et dates ; OCR pour une photo ou un PDF scanné
   find(texte)      toutes les dates lues, avec ce qui les entoure
   choose(dates,type) la plus vraisemblable selon la catégorie, et les autres possibles
   expiry(date,type)  billets et réservations : le lendemain ; cartes cadeaux et avoirs : le jour même */
(function(root){
const GIFT=['carte_cadeau','avoir'],DAY=864e5;
const mid=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
const add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const expiry=(d,type)=>GIFT.includes(type)?mid(d):add(d,1);
const MON=['janv(?:ier)?|jan(?:uary)?','fevr?(?:ier)?|feb(?:ruary)?','mars|mar(?:ch)?','avr(?:il)?|apr(?:il)?','mai|may','juin|june?','juil(?:let)?|july?','aout|aug(?:ust)?','sept?(?:embre|ember)?','oct(?:obre|ober)?','nov(?:embre|ember)?','dec(?:embre|ember)?'];
const M='('+MON.join('|')+')(?![a-z])',monthOf=s=>MON.findIndex(m=>new RegExp('^(?:'+m+')$').test(s));
const WD=/(?:^|[^a-z])(dim(?:anche)?|lun(?:di)?|mar(?:di)?|mer(?:credi)?|jeu(?:di)?|ven(?:dredi)?|sam(?:edi)?|sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)[\s.,]*(?:le\s*)?$/;
const WDN={dim:0,lun:1,mar:2,mer:3,jeu:4,ven:5,sam:6,sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6};
// ce qui annonce une fin de validité, et ce qui annonce une date sans intérêt
const EXP=/valable|valide|validite|expir|jusqu|utilisable|utiliser avant|date limite|avant le|au plus tard|echeance|valid until|valid thru|use by|best before/g;
const BAD=/achat|achete|commande|emis|emission|edite|edition|imprim|factur|paye|paiement|naissance|\bnee? le|genere|reserve le|reservation (?:effectuee|faite|du)|effectue|transaction|\border|issued|purchase|printed|rembours|annul|en vente|mise a jour|cree le|envoye|recu le|document du|date of birth/g;
const LABEL=/\bdate|seance|depart|aller|retour|representation|ouverture|check.?out|spectacle|concert|visite|evenement|arrivee|entree/;
// « 18h », « 20h30 », « 20 h 30 », « 19:45 », « 8:00 pm » → « 20:30 » ; null sinon
const HOUR=/(?:^|[^\d:.])([01]?\d|2[0-3]) ?(?:h(?:eures?)?(?: ?([0-5]\d))?|:([0-5]\d)(?::\d\d)?)(?![a-z\d]) ?(am|pm)?/;
function hour(s){const m=HOUR.exec(s);if(!m)return null;let h=+m[1];if(m[4]==='pm'&&h<12)h+=12;if(m[4]==='am'&&h===12)h=0;return String(h).padStart(2,'0')+':'+(m[2]||m[3]||'00');}
// une limite (« jusqu'au 5 à 18h ») n'est pas un événement
const UNTIL=/jusqu|avant le|au plus tard|expir|date limite|until|echeance|a compter|a partir du/;
const last=(re,s)=>{let i=-1,m;re.lastIndex=0;while((m=re.exec(s)))i=m.index;return i;};

function find(raw,now=new Date()){
  const today=mid(now),Y=today.getFullYear();
  const t=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’`]/g,"'").replace(/[‐-―]/g,'-').replace(/\s+/g,' ');
  const hits=[],make=(y,m,d)=>{const x=new Date(y,m,d);return m>=0&&m<12&&x.getMonth()===m&&x.getDate()===d&&y>=Y-100&&y<=Y+10?x:null;};
  const year=s=>s.length===4?+s:2000+ +s;
  const put=(i,len,date,o)=>{if(date&&!hits.some(h=>i<h.end&&i+len>h.i))hits.push({i,end:i+len,date,...o});};
  const scan=(re,fn)=>{let m;re.lastIndex=0;while((m=re.exec(t))){const r=fn(m);if(r)put(m.index,m[0].length,r.date,r);}};
  const weekday=i=>{const m=t.slice(Math.max(0,i-14),i).match(WD);return m?WDN[m[1].slice(0,3)]:null;};
  // année absente : celle qui tombe le bon jour de la semaine, sinon la plus proche
  const guess=(m,d,wd)=>{const l=[Y-1,Y,Y+1,Y+2].map(y=>make(y,m,d)).filter(x=>x&&x-today>=-60*DAY);return(wd!=null&&l.find(x=>x.getDay()===wd))||l[0]||null;};
  const edge=(m,re)=>!re.test(t.slice(Math.max(0,m.index-2),m.index));
  // 2027-01-16
  scan(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g,m=>({date:make(+m[1],m[2]-1,+m[3]),y:1}));
  // 16/01/2027, 16.01.27 (pas un numéro de téléphone)
  scan(/(\d{1,2}) ?([/.-]) ?(\d{1,2}) ?\2 ?(20\d\d|19\d\d|\d\d)(?!\d| ?[/.-] ?\d)/g,m=>{if(!edge(m,/\d$|\d[/.-]$/))return;
    const a=+m[1],b=+m[3],y=year(m[4]);return{date:make(y,b-1,a)||make(y,a-1,b),y:1};});
  // 16 janvier 2027, 1er fév. 27, sam. 16 janv
  scan(new RegExp('(\\d{1,2}) ?(?:er|st|nd|rd|th)?[ .,/-]*(?:of )?'+M+"[ .,/-]*(20\\d\\d|19\\d\\d|'?\\d\\d(?! ?(?:h|:|e|€|[a-z%.,]?\\d)))?",'g'),m=>{if(!edge(m,/\d$/))return;
    const mo=monthOf(m[2]),d=+m[1];let y=m[3]?year(m[3].replace("'",'')):null;if(y&&m[3].length<4&&(y<Y-1||y>Y+8))y=null;
    return y?{date:make(y,mo,d),y:1}:{date:guess(mo,d,weekday(m.index)),y:0};});
  // January 16, 2027
  scan(new RegExp(M+'[ .]*(\\d{1,2})(?:st|nd|rd|th)?,? (20\\d\\d)','g'),m=>({date:make(+m[3],monthOf(m[1]),+m[2]),y:1}));
  // ven. 16/01 (sans année, seulement après un jour de la semaine)
  scan(/(\d{1,2})[/.](\d{1,2})(?![\d/.])/g,m=>{const wd=weekday(m.index);return wd==null?null:{date:guess(m[2]-1,+m[1],wd),y:0};});
  hits.sort((a,b)=>a.i-b.i);
  hits.forEach((h,k)=>{
    const from=k?hits[k-1].end:0,before=t.slice(Math.max(from,h.i-60),h.i);
    const e=last(EXP,before),b=last(BAD,before);
    h.exp=e>=0&&e>b;h.bad=b>=0&&b>e;h.wd=weekday(h.i)!=null;
    // date accolée à une heure (juste après, sinon juste avant) : c'est un événement
    h.time=hour(t.slice(h.end,Math.min(k+1<hits.length?hits[k+1].i:t.length,h.end+36)))||(k&&hits[k-1].time?null:hour(before.length>24?before.slice(-24).replace(/^\S+/,''):before));
    h.hour=!!h.time&&!h.bad&&!UNTIL.test(before);
    h.label=LABEL.test(before.slice(-30));h.to=/\b(au|to|until|-) ?(?:[a-z]{3,9}\.? )?$/.test(before);
  });
  // « 12/2027 » ou « décembre 2027 » après une mention de validité : fin du mois
  const month=(re,f)=>{let m;while((m=re.exec(t))){const i=m.index;if(hits.some(h=>i<h.end&&i+m[0].length>h.i))continue;
    const bf=t.slice(Math.max(0,i-45),i);if(/\d ?[/.-]?$/.test(bf)||last(EXP,bf)<0||last(BAD,bf)>last(EXP,bf))continue;
    const[y,mo]=f(m);if(mo>=0&&mo<12&&y<=Y+10)hits.push({i,end:i+m[0].length,date:new Date(y,mo+1,0),y:1,exp:true});}};
  month(/(\d{1,2}) ?[/.-] ?(20\d\d)(?!\d)/g,m=>[+m[2],m[1]-1]);
  month(new RegExp(M+'[ .]*(20\\d\\d)(?!\\d)','g'),m=>[+m[2],monthOf(m[1])]);
  // « valable 12 mois » : durée à compter de l'achat ou de l'émission
  const du=t.match(/(?:valable|valide|validite|valid)[^.]{0,40}?\b(\d{1,2}|un|deux|trois|six|one|two) ?(ans?|annees?|mois|years?|months?)\b/);
  if(du){const n={un:1,one:1,deux:2,two:2,trois:3,six:6}[du[1]]||+du[1],mo=/^m/.test(du[2])?n:n*12;
    const s=hits.filter(h=>h.bad&&h.y&&h.date<=today).sort((a,b)=>b.date-a.date)[0];
    if(s&&mo&&mo<=120){const x=new Date(s.date.getFullYear(),s.date.getMonth()+mo,1),end=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();
      x.setDate(Math.min(s.date.getDate(),end));hits.push({i:-1,end:-1,date:x,y:1,calc:true});}}
  return hits;
}
function score(h,gift){
  if(h.calc)return gift?4:-20;
  let s=h.y?1:0;if(h.bad)s-=10;
  if(gift){if(h.exp)s+=6;}
  else{if(h.exp)s+=1;if(h.wd)s+=3;if(h.hour)s+=8;if(h.label)s+=2;if(h.to)s+=2;}
  return s;
}
// à égalité, la plus tardive : pour un aller-retour ou un séjour, mieux vaut ne pas expirer trop tôt
function choose(hits,type,now=new Date()){
  const today=mid(now),gift=GIFT.includes(type),by=new Map();
  for(const h of hits){
    if(expiry(h.date,type)<today)continue;
    const k=+h.date,s=score(h,gift),o=by.get(k);
    if(h.hour&&o&&!o.time)o.time=h.time;
    if(o){o.s=Math.max(o.s,s)+(s>0&&o.n<3?1:0);o.n++;o.calc=o.calc&&h.calc;}else by.set(k,{date:h.date,s,n:1,calc:!!h.calc,time:h.hour?h.time:null});
  }
  const l=[...by.values()].filter(x=>x.s>-5).sort((a,b)=>b.s-a.s||b.date-a.date);
  // billet avec plusieurs dates et heures (aller-retour) : l'événement est la première, l'expiration suit la dernière
  const ev=type==='billet'?l.filter(x=>x.time&&l[0].time&&x.s>=l[0].s-3).sort((a,b)=>a.date-b.date):[];
  if(ev.length>1)return{best:{...ev[0],until:ev[ev.length-1].date},others:l.filter(x=>x!==ev[0]).slice(0,3)};
  return{best:l[0]&&l[0].s>=1?l[0]:null,others:(l[0]&&l[0].s>=1?l.slice(1):l).slice(0,3)};
}

/* ---------- texte du document ---------- */
let worker=null,cancel=null;
function loadLib(base){return root.Tesseract?Promise.resolve():new Promise((ok,ko)=>{const s=document.createElement('script');s.src=base+'tesseract.min.js';s.onload=ok;s.onerror=()=>{s.remove();ko(new Error('OCR indisponible'));};document.head.append(s);});}
async function ocr(canvas){
  const base=new URL('vendor/ocr/',document.baseURI).href;
  stop();
  let off=false;const cut=new Promise((_,ko)=>{cancel=()=>{off=true;ko(new Error('lecture arrêtée'));};});cut.catch(()=>{});
  const alive=()=>{if(off)throw new Error('lecture arrêtée');};
  // image préparée d'avance : rien ne doit partir vers un moteur arrêté entre-temps
  const H=canvas.height,img=new Uint8Array(await(await new Promise(k=>canvas.toBlob(k,'image/png'))).arrayBuffer());canvas.width=canvas.height=0;alive();
  await loadLib(base);alive();
  // chargé seulement ici, à l'import : le moteur et le français pèsent environ 5 Mo
  const w=await root.Tesseract.createWorker('fra',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-simd-lstm.wasm.js',langPath:base,workerBlobURL:false,errorHandler:()=>{}});
  if(off){w.terminate();alive();}
  worker=w;
  try{
    const d=(await Promise.race([w.recognize(img,{},{text:true,blocks:true}),cut])).data,lines=[];
    for(const b of d.blocks||[])for(const p of b.paragraphs)for(const l of p.lines){
      // hauteur médiane des mots : celle de la ligne entière est faussée quand la photo penche
      const h=l.words.map(x=>x.bbox.y1-x.bbox.y0).sort((a,b)=>a-b);
      lines.push({t:l.text.replace(/\s+/g,' ').trim(),h:h[h.length>>1]||0,y:l.bbox.y0/H,c:l.confidence});
    }
    return{text:d.text||'',lines};
  }
  finally{if(worker===w){worker=null;cancel=null;w.terminate();}}
}
function stop(){if(cancel){cancel();cancel=null;}if(worker){const w=worker;worker=null;w.terminate();}}
async function pdfText(doc){
  let text='';const lines=[];
  for(let n=1;n<=Math.min(3,doc.numPages);n++){
    const p=await doc.getPage(n),[,y0,,y1]=p.view,c=await p.getTextContent();let cur=null;
    for(const i of c.items){
      text+=(i.str||'')+(i.hasEOL?'\n':' ');
      if(n>1||!i.str||!i.str.trim())continue;
      const h=Math.hypot(i.transform[2],i.transform[3]),x=i.transform[4],y=i.transform[5];
      // même ligne : même hauteur, même taille, et pas de grand vide entre les deux morceaux
      if(cur&&Math.abs(cur.by-y)<h*.4&&Math.abs(cur.h-h)<h*.3&&x-cur.x2<h*2.5&&x>=cur.x2-h)cur.t+=(x-cur.x2>h*.15&&!/\s$/.test(cur.t)?' ':'')+i.str;
      else{cur={t:i.str,h,by:y,y:Math.min(1,Math.max(0,(y1-y)/(y1-y0)))};lines.push(cur);}
      cur.x2=x+i.width;
    }
    text+='\n';
  }
  return{text,lines:lines.map(l=>({...l,t:l.t.replace(/\s+/g,' ').trim()})).sort((a,b)=>a.y-b.y)};
}
async function read(buf,onOcr){
  const P=root.EPPdf,done=r=>({...r,hits:find(r.text)});
  if(P.isImg(buf)){onOcr();return done(await ocr(await P.draw(new Blob([buf],{type:'image/jpeg'}),2200)));}
  const doc=await P.open(buf);
  try{
    const r=done(await pdfText(doc)),rich=r.text.replace(/\s/g,'').length>40;if(rich&&r.hits.length)return r;
    onOcr(); // PDF scanné, ou date dessinée dans une image
    const o=await ocr(await P.render(doc,1,1800)).catch(e=>{if(rich)return null;throw e;});
    return!o?r:done(rich?{text:r.text+'\n'+o.text,lines:r.lines}:o);
  }finally{doc.destroy();}
}
const api={find,choose,expiry,read,stop,GIFT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.EPRead=api;
})(typeof self!=='undefined'?self:globalThis);
