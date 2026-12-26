/* EventPDF : lecture des PDF avec pdf.js embarqué (Safari n'affiche pas un PDF correctement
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
// vérifie que le PDF est lisible et fabrique sa vignette (première page)
async function thumb(buf){
  const doc=await open(buf);
  try{const c=await render(doc,1,520);const url=c.toDataURL('image/jpeg',.8);c.width=c.height=0;return url;}
  finally{doc.destroy();}
}
return{load,open,render,thumb};
})();
