// Siden ligger kryptert i en .bin-fil. Nøkkelen står bak # i lenken og sendes aldri til serveren.
(async()=>{
  const {fil='slekt.bin',lager:navn='slekt'}=document.currentScript.dataset;
  const si=(t,hva)=>{document.getElementById('melding').textContent=t;if(navn=='slekt'&&!lager?.getItem('slekt-ikke-tell'))fetch('/api/slekt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({h:[['lenke',hva]]})}).catch(()=>{})};
  const m=location.hash.match(/^(#.*?&|#)n=(\w+)/);let n=m?.[2],lager,husket;
  // Et punktum eller en strek etter lenken skal ikke ødelegge den
  if(m&&m[0]!=location.hash)history.replaceState(null,'',m[0]);
  try{lager=localStorage;husket=lager.getItem(navn)}catch{}
  globalThis.slektGjensyn=!!husket;
  if(!n&&(n=husket))history.replaceState(null,'',(location.hash.length>1?location.hash+'&':'#')+'n='+n);
  if(!n)return si('Lenken mangler siste del. Be om hele lenken fra den som sendte deg den.','mangler');
  let d;
  // Den pakkede filen er omtrent halvparten så stor. Eldre nettlesere kan ikke pakke ut og får den vanlige
  const pakket=fil=='slekt.bin'&&'DecompressionStream'in globalThis;
  try{const s=await fetch(pakket?'slekt.gz.bin':fil,{cache:'no-cache'});if(!s.ok)throw 0;d=await s.arrayBuffer()}
  catch{return si('Siden lastet ikke. Sjekk nettet og prøv igjen.','nett')}
  let html;
  try{
    const k=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n)),'AES-GCM',false,['decrypt']);
    d=await crypto.subtle.decrypt({name:'AES-GCM',iv:d.slice(0,12)},k,d.slice(12));
    if(pakket)d=await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    html=new TextDecoder().decode(d);
  }catch{if(husket==n)lager?.removeItem(navn);return si('Lenken er ikke riktig. Be om hele lenken fra den som sendte deg den.','feil')}
  try{lager?.setItem(navn,n)}catch{}
  document.open();document.write(html);document.close();
})();
