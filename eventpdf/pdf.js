/* Drop : photos (image du navigateur) et PDF, lus avec pdf.js embarqué (Safari n'affiche pas un PDF correctement
   dans une app de l'écran d'accueil, et rien ne doit dépendre du réseau). */
window.EPPdf=(function(){
const base=new URL('vendor/',document.baseURI).href;
let lib=null;
function load(){
  if(!lib)lib=import(base+'pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';return m;}).catch(e=>{lib=null;throw e;});
  return lib;
}
async function open(buf){
  const m=await load();
  // copie : pdf.js transfère le tampon à son worker et le vide
  return m.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false,useWorkerFetch:false,standardFontDataUrl:base+'standard_fonts/'}).promise;
}
async function render(doc,n,width){
  const page=await doc.getPage(n);
  const v1=page.getViewport({scale:1});
  // limite de taille d'image d'iOS (16,7 Mpx) : on reste à 12
  const scale=Math.min(width/v1.width,Math.sqrt(12e6/(v1.width*v1.height)));
  const v=page.getViewport({scale});
  const c=document.createElement('canvas');c.width=Math.max(1,Math.floor(v.width));c.height=Math.max(1,Math.floor(v.height));
  await page.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:v}).promise;
  page.cleanup();
  return c;
}
// une photo est toujours enregistrée en JPEG : on la reconnaît à ses premiers octets
const isImg=buf=>{const b=new Uint8Array(buf,0,Math.min(3,buf.byteLength));return b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF;};
async function draw(blob,max){
  const url=URL.createObjectURL(blob),i=new Image();
  try{i.src=url;await i.decode();
    const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));
    const x=c.getContext('2d',{alpha:false});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);
    return c;
  }finally{URL.revokeObjectURL(url);}
}
// photo choisie : redressée, réduite à 3000 px, en JPEG ; la position GPS et les autres données cachées disparaissent
async function photo(file){
  const c=await draw(file,3000),b=await new Promise(k=>c.toBlob(k,'image/jpeg',.88));c.width=c.height=0;
  if(!b)throw new Error('Photo illisible');
  return new File([b],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
}
// vérifie que le document est lisible et fabrique sa vignette (première page, ou photo réduite)
async function thumb(buf){
  if(isImg(buf)){const c=await draw(new Blob([buf],{type:'image/jpeg'}),640);return c.toDataURL('image/jpeg',.8);}
  const doc=await open(buf);
  try{const c=await render(doc,1,520);const url=c.toDataURL('image/jpeg',.8);c.width=c.height=0;return url;}
  finally{doc.destroy();}
}
return{load,open,render,thumb,isImg,photo,draw};
})();
