'use strict';
(()=>{
 const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
 const money=cents=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2}).format(cents/100);
 const dateText=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')
  ?new Date(date+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
 const amount=cents=>Number.isSafeInteger(cents)&&cents>=0;
 const canPreview=(own,shares)=>amount(own)&&Array.isArray(shares)&&shares.length>=1&&shares.length<=7&&
  shares.every(row=>row&&typeof row.name==='string'&&clean(row.name)&&amount(row.amount));

 function format(merchant,date,own,shares){
  if(!canPreview(own,shares))return '';
  const total=own+shares.reduce((sum,row)=>sum+row.amount,0);
  const debtors=shares.filter(row=>row.amount>0&&row.paid!==true);
  const repaid=shares.filter(row=>row.amount>0&&row.paid===true);
  return [
   ['Bill split: '+(clean(merchant)||'Receipt'),dateText(date)].filter(Boolean).join(' · '),
   'Total paid: '+money(total),'My share: '+money(own),'',
   ...(debtors.length?['Owed to me:',...debtors.map(row=>clean(row.name)+': '+money(row.amount))]:[repaid.length?'No one still owes me anything.':'No one owes me anything.']),
   ...(repaid.length?['','Paid back:',...repaid.map(row=>clean(row.name)+': '+money(row.amount))]:[])
  ].join('\n');
 }
 function open({merchant,date,own,shares}){
  const text=format(merchant,date,own,shares);
  const dialog=document.querySelector('#split-share-dialog');
  if(!text||!dialog||dialog.open)return;
  const preview=dialog.querySelector('textarea'), status=dialog.querySelector('[role="status"]');
  const copy=dialog.querySelector('#copy-share-text'), share=dialog.querySelector('#share-via-device');
  const payload={text};
  preview.value=text;
  status.textContent='';
  try{share.hidden=typeof navigator.share!=='function'||(typeof navigator.canShare==='function'&&!navigator.canShare(payload))}
  catch{share.hidden=true}
  const report=message=>{if(dialog.open&&preview.value===text)status.textContent=message};
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(text);report('Message copied.')}
   catch{if(!dialog.open||preview.value!==text)return;preview.focus();preview.select();report('Text selected. Copy it using your keyboard or device menu.')}
  };
  share.onclick=async()=>{
   if(share.hidden)return;
   try{await navigator.share(payload)}
   catch(error){if(error?.name!=='AbortError')report('Sharing isn’t available here. You can still copy the message.')}
  };
  dialog.showModal();
 }
 window.billfoldSplitShare={canPreview,format,open};
})();
