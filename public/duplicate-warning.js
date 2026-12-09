'use strict';
(()=>{
 const merchantKey=value=>typeof value==='string'
  ?value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim():'';
 function validDate(value){
  if(typeof value!=='string'||!(/^\d{4}-\d{2}-\d{2}$/).test(value))return false;
  const day=new Date(value+'T00:00:00Z');
  return !Number.isNaN(+day)&&day.toISOString().slice(0,10)===value;
 }
 const nonnegativeCents=n=>Number.isSafeInteger(n)&&n>=0;
 function fullTotal(r){
  if(!Array.isArray(r?.items)||r.items.length===0||!nonnegativeCents(r.tax)||!nonnegativeCents(r.discount))return null;
  let total=r.tax-r.discount;
  for(const item of r.items){
   if(!nonnegativeCents(item?.cost))return null;
   total+=item.cost;
   if(!Number.isSafeInteger(total))return null;
  }
  return nonnegativeCents(total)?total:null;
 }
 function find(receipt,history,currentId){
  const merchant=merchantKey(receipt?.merchant), date=receipt?.date,total=fullTotal(receipt);
  if(!merchant||!validDate(date)||total===null||!Array.isArray(history))return null;
  return history.find(h=>h&&typeof h.id==='string'&&h.id&&h.id!==currentId&&h.r?.date===date&&
   merchantKey(h.r.merchant)===merchant&&fullTotal(h.r)===total)||null;
 }
 const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:n%100?2:0}).format(n/100);
 const localDay=s=>validDate(s)?new Date(s+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
 let active=false;
 function confirm(match){
  const r=match?.r,total=fullTotal(r);
  if(active||!r||total===null)return Promise.resolve(false);
  return new Promise(resolve=>{
   const dialog=document.createElement('dialog');
   dialog.className='component-dialog duplicate-dialog';
   dialog.setAttribute('aria-labelledby','duplicate-warning-title');
   dialog.setAttribute('aria-describedby','duplicate-warning-description');
   const heading=document.createElement('h2');
   heading.id='duplicate-warning-title';
   heading.textContent='Possible duplicate';
   const description=document.createElement('p');
   description.id='duplicate-warning-description';
   description.textContent='A saved receipt has the same merchant, date and total. Keep both only if they’re different purchases.';
   const fold=document.createElement('div');
   fold.className='component-card duplicate-match';
   const merchant=document.createElement('strong');
   merchant.textContent=(typeof r.merchant==='string'&&r.merchant.trim())||'Saved receipt';
   const meta=document.createElement('span');
   meta.className='meta';
   meta.textContent=[localDay(r.date),typeof r.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time)?r.time:'',money(total)].filter(Boolean).join(' · ');
   fold.append(merchant,meta);
   const actions=document.createElement('div');
   actions.className='actions';
   const back=document.createElement('button');
   back.type='button';
   back.className='primary';
   back.autofocus=true;
   back.textContent='Back';
   const keep=document.createElement('button');
   keep.type='button';
   keep.className='secondary';
   keep.textContent='Keep both';
   actions.append(back,keep);
   dialog.append(heading,description,fold,actions);
   let done=false;
   function finish(result){
    if(done)return;
    done=true;
    active=false;
    if(dialog.open)dialog.close();
    dialog.remove();
    resolve(result);
   }
   back.addEventListener('click',()=>finish(false));
   keep.addEventListener('click',()=>finish(true));
   dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false)});
   dialog.addEventListener('close',()=>finish(false));
   document.body.append(dialog);
   active=true;
   try{dialog.showModal()}catch{finish(false)}
  });
 }
 window.billfoldDuplicate={find,confirm};
})();
