// Treet ligger kryptert i slekt.bin. Nøkkelen står bak # i lenken og sendes aldri til serveren.
(async()=>{
  const si=t=>{document.getElementById('melding').textContent=t};
  let n=location.hash.match(/[#&]n=(\w+)$/)?.[1],lager;
  try{lager=localStorage}catch{}
  if(!n&&(n=lager?.getItem('slekt')))history.replaceState(null,'',(location.hash.length>1?location.hash+'&':'#')+'n='+n);
  if(!n)return si('Lenken mangler siste del. Be om hele lenken fra den som sendte deg den.');
  let d;
  try{const s=await fetch('slekt.bin',{cache:'no-cache'});if(!s.ok)throw 0;d=await s.arrayBuffer()}
  catch{return si('Treet lastet ikke. Sjekk nettet og prøv igjen.')}
  let html;
  try{
    const k=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n)),'AES-GCM',false,['decrypt']);
    html=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:d.slice(0,12)},k,d.slice(12)));
  }catch{lager?.removeItem('slekt');return si('Lenken er ikke riktig. Be om hele lenken fra den som sendte deg den.')}
  try{lager?.setItem('slekt',n)}catch{}
  document.open();document.write(html);document.close();
})();
