'use strict';
(()=>{
const KEY='billfold-recurring-v1', F={weekly:'Weekly',monthly:'Monthly',yearly:'Yearly'}, K={bill:'Bill',subscription:'Subscription'};
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+Math.random().toString(36).slice(2));
const pad=n=>String(n).padStart(2,'0');
const iso=(y,m,d)=>y+'-'+pad(m)+'-'+pad(d);
const dateParts=s=>s.split('-').map(Number);
const getDays=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const isDate=s=>typeof s==='string'&&/^(19[0-9]{2}|[2-9][0-9]{3})-\d{2}-\d{2}$/.test(s)&&(()=>{const [y,m,d]=dateParts(s);return m>=1&&m<=12&&d>=1&&d<=getDays(y,m)})();
const today=()=>{let n=new Date();return iso(n.getFullYear(),n.getMonth()+1,n.getDate())};
function plusDays(s,n){const [y,m,d]=dateParts(s),v=new Date(Date.UTC(y,m-1,d+n));return iso(v.getUTCFullYear(),v.getUTCMonth()+1,v.getUTCDate())}
function nextDue(b){
 const [y,m]=dateParts(b.due);
 if(b.frequency==='weekly')return plusDays(b.due,7);
 if(b.frequency==='yearly')return iso(y+1,b.anchorMonth,Math.min(b.anchorDay,getDays(y+1,b.anchorMonth)));
 const yr=m===12?y+1:y, mo=m===12?1:m+1;
 return iso(yr,mo,Math.min(b.anchorDay,getDays(yr,mo)));
}
const dateLabel=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100);
const validAmount=n=>Number.isInteger(n)&&n>0&&n<=100000000;
const validBill=b=>b&&typeof b.id==='string'&&typeof b.name==='string'&&isDate(b.due)&&Object.hasOwn(F,b.frequency)&&Object.hasOwn(K,b.kind)&&validAmount(b.amount)&&Number.isInteger(b.anchorDay)&&b.anchorDay>=1&&b.anchorDay<=31&&Number.isInteger(b.anchorMonth)&&b.anchorMonth>=1&&b.anchorMonth<=12;
const validPaid=p=>p&&typeof p.id==='string'&&typeof p.billId==='string'&&typeof p.name==='string'&&isDate(p.due)&&isDate(p.paid)&&validAmount(p.amount);
const emptyState=()=>({bills:[],payments:[],undo:null});
let state=emptyState(), canSave=true, edit=null, editVersion=null, removing=null;
function sync(){
 if(!canSave)return;
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||'null');
  state=raw&&typeof raw==='object'?{
   bills:Array.isArray(raw.bills)?raw.bills.filter(validBill):[],
   payments:Array.isArray(raw.payments)?raw.payments.filter(validPaid):[],
   undo:raw.undo&&typeof raw.undo.id==='string'&&isDate(raw.undo.previous)&&isDate(raw.undo.next)?raw.undo:null
  }:emptyState();
 }catch{canSave=false}
}
sync();
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));canSave=true}catch{canSave=false}}
const billBy=i=>state.bills.find(b=>b.id===i);
const ov=(opts,current)=>Object.entries(opts).map(([value,name])=>'<option value="'+value+'"'+(current===value?' selected':'')+'>'+name+'</option>').join('');
const button=(action,key,txt,klass='secondary',label='',due='')=>'<button type="button" class="'+klass+'" data-rec="'+action+'" data-bill="'+esc(key)+'"'+(due?' data-due="'+esc(due)+'"':'')+(label?' aria-label="'+esc(label)+'"':'')+'>'+txt+'</button>';
function billRow(b,t){
 const status=b.due<t?'Overdue':b.due===t?'Due today':b.due===plusDays(t,1)?'Due tomorrow':'Upcoming';
 const base='<div class="bill-entry"><div class="bill-entry-head"><div><h3>'+esc(b.name)+'</h3><div class="meta">'+K[b.kind]+' · '+F[b.frequency]+'</div></div><span class="money bill-money">'+money(b.amount)+'</span></div><div class="bill-entry-date"><span class="bill-status '+(b.due<=plusDays(t,1)?'bill-urgent':'')+'">'+status+'</span><span>Next due <time datetime="'+esc(b.due)+'">'+dateLabel(b.due)+'</time></span></div>';
 if(removing===b.id)return base+'<p>Remove this schedule? Saved payments stay in your history.</p><div class="actions bill-actions">'+button('confirm-remove',b.id,'Remove schedule','primary')+button('cancel-remove',b.id,'Keep bill')+'</div></div>';
 return base+'<div class="actions bill-actions">'+button('paid',b.id,'Mark paid','secondary','Mark '+b.name+' paid',b.due)+button('edit',b.id,'Edit','quiet','Edit '+b.name)+button('remove',b.id,'Remove','quiet','Remove '+b.name)+'</div>'+(b.due>t?'<details class="bill-reminder"><summary>Calendar reminder</summary><p>Import the downloaded file in your calendar and check that the one-day alert is enabled. It covers this due date only.</p><div class="actions">'+button('calendar-pay',b.id,'Remind me to pay','secondary','',b.due)+(b.kind==='subscription'?button('calendar-review',b.id,'Remind me to review or cancel','secondary','',b.due):'')+'</div></details>':'')+'</div>';
}
function form(b,t,quick=false){
 const status='<div class="bill-status-line" id="bill-form-status" role="status"></div>';
 return '<div class="bill-form-section'+(quick?' component-block':'')+'"><h2>'+(b?'Edit bill':quick?'Confirm bill details':'Add a bill')+'</h2><form id="'+(quick?'quick-bill-form':'bill-form')+'" autocomplete="off"><div class="fields bill-fields">'
 +'<label for="bf-bill-name">Name<input id="bf-bill-name" name="name" required maxlength="70" placeholder="e.g. Wi-Fi or Spotify" value="'+esc(b?.name)+'"></label>'
 +'<label for="bf-bill-amount">Amount (₹)<input id="bf-bill-amount" name="amount" required min="0.01" max="1000000" step="0.01" type="number" inputmode="decimal" value="'+(b?b.amount/100:'')+'"></label>'
 +'<label for="bf-bill-kind">Type<select id="bf-bill-kind" name="kind">'+ov(K,b?.kind||(quick?'subscription':'bill'))+'</select></label>'
 +'<label for="bf-bill-freq">Repeats<select id="bf-bill-freq" name="frequency" required>'+(quick?'<option value="">Choose a frequency</option>':'')+ov(F,b?.frequency||(quick?'':'monthly'))+'</select></label>'
 +'<label for="bf-bill-date">Next due date<input id="bf-bill-date" name="due" required type="date" min="1900-01-01" max="9998-12-31" value="'+esc(b?.due||(quick?'':t))+'"></label>'
 +'</div><div class="actions"><button class="primary" type="submit">'+(b?'Save changes':quick?'Save to Bills':'Add bill')+'</button>'+(b?button('cancel-edit','','Cancel'):'')+'</div>'+status+'</form></div>';
}
function dueTomorrow(t=today()){
 sync();return state.bills.filter(b=>b.due===plusDays(t,1));
}
function render(){
 const t=today(), soon=plusDays(t,6), upcoming=state.bills.filter(b=>b.due>=t&&b.due<=soon), overdue=state.bills.filter(b=>b.due<t);
 const b=billBy(edit), items=[...state.bills].sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));
 const lastUndo=state.undo&&state.payments[0]?.id===state.undo.id&&billBy(state.payments[0].billId)?.due===state.undo.next&&isDate(state.undo.previous);
 return '<section class="panel ledger-sheet bills-sheet"><h1>Recurring bills</h1><p>Track what’s due and record payments. Marking a bill paid moves it to the next due date.</p><div class="statgrid bills-stats"><div class="stat"><div class="meta">Tracked</div><div class="metric">'+items.length+'</div></div><div class="stat"><div class="meta">Due next 7 days</div><div class="metric">'+money(upcoming.reduce((s,b)=>s+b.amount,0))+'</div></div><div class="stat"><div class="meta">Overdue</div><div class="metric">'+money(overdue.reduce((s,b)=>s+b.amount,0))+'</div></div></div>'
 +'<div class="bill-columns">'+form(b,t)
 +'<div class="bill-review"><section class="bills-list" aria-label="Scheduled bills"><h2>Payment schedule</h2>'+(items.length?items.map(b=>billRow(b,t)).join(''):'<p>No recurring bills yet. Add one above to get started.</p>')+'</section>'
 +'<section class="bills-list" aria-label="Bill payment history"><h2>Bill payment history</h2>'+(state.payments.length?state.payments.map(p=>'<div class="ledger row"><div><div class="entry-name">'+esc(p.name)+'</div><div class="meta">Paid '+dateLabel(p.paid)+' · Due '+dateLabel(p.due)+'</div></div><span class="money bill-money">'+money(p.amount)+'</span></div>').join(''):'<p>Payments you mark as paid will appear here.</p>')
 +(lastUndo?'<div class="actions">'+button('undo',state.undo.id,'Undo last payment')+'</div>':'')+'</section></div></div>'
 +'<p class="bill-privacy'+(!canSave?' warning':'')+'">'+(canSave?'Saved in this browser only. No automatic payments, cancellations, or SHARWTABLE push notifications. Calendar reminders are optional.':'Browser storage is unavailable. Changes stay in this session only.')+'</p></section>';
}
function tell(s){const status=$('#status');if(status)status.textContent=s}
function redraw(message,focus){
 const view=$('#view');if(!view||!$('.tab[data-tab="bills"][aria-current="page"]'))return;
 view.innerHTML=render();tell(message||'');if(focus)$(focus)?.focus();
}
document.addEventListener('submit',e=>{
 const quick=e.target.id==='quick-bill-form';
 if(!quick&&e.target.id!=='bill-form')return;e.preventDefault();
 const f=new FormData(e.target), name=String(f.get('name')||'').trim(), amount=Math.round(Number(f.get('amount'))*100), due=f.get('due'),kind=f.get('kind'),frequency=f.get('frequency');
 if(!name||name.length>70||!validAmount(amount)||!isDate(due)||due>'9998-12-31'||!Object.hasOwn(F,frequency)||!Object.hasOwn(K,kind)){
  $('#bill-form-status').textContent='Enter a name, an amount above ₹0, a frequency, and a valid due date.';return;
 }
 sync();
 const old=quick?null:billBy(edit);
 if(!quick&&edit&&(!old||JSON.stringify(old)!==editVersion)){
  edit=null;editVersion=null;redraw('This schedule changed in another tab. Reopen it to edit.');return;
 }
 const keep=old&&old.due===due&&old.frequency===frequency;
 const [,mo,dy]=dateParts(due);
 const b={id:old?.id||id(),name,amount,due,kind,frequency,anchorDay:keep?old.anchorDay:dy,anchorMonth:keep?old.anchorMonth:mo};
 if(old){state.bills=state.bills.map(v=>v.id===old.id?b:v);if(!keep&&state.payments[0]?.billId===old.id)state.undo=null}else state.bills.push(b);
 edit=null;editVersion=null;removing=null;save();
 if(quick){
  if(!canSave){state.bills=state.bills.filter(row=>row.id!==b.id);$('#bill-form-status').textContent='Could not save this bill. Check your browser storage and try again.';}
  else window.billfoldRecurring.onQuickSave?.();
  return;
 }
 redraw(old?'Bill updated.':'Recurring bill added.','#bf-bill-name');
});
document.addEventListener('click',e=>{
 const el=e.target.closest('button[data-rec]');if(!el)return;
 sync();
 const action=el.dataset.rec,b=billBy(el.dataset.bill);
 if((action==='calendar-pay'||action==='calendar-review')&&b){
  if(b.due!==el.dataset.due){redraw('The due date changed. Check it before downloading a new calendar reminder.');return}
  if(b.due<=today()){redraw('This due date has passed or is today. No one-day reminder was downloaded.');return}
  if(!window.billfoldBillIntake)return;
  const url=URL.createObjectURL(new Blob([window.billfoldBillIntake.calendar(b,action==='calendar-review')],{type:'text/calendar;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='sharwtable-reminder.ics';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  tell('Open the downloaded file in your calendar to enable the alert.');return;
 }
 if(action==='edit'&&b){edit=b.id;editVersion=JSON.stringify(b);removing=null;redraw('','#bf-bill-name');return}
 if(action==='cancel-edit'){edit=null;editVersion=null;redraw('','#bf-bill-name');return}
 if(['edit','remove','confirm-remove','paid'].includes(action)&&!b){removing=null;redraw('This schedule was removed in another tab.','#bf-bill-name');return}
 if(action==='remove'&&b){removing=b.id;redraw('', '[data-rec="cancel-remove"]');return}
 if(action==='cancel-remove'){removing=null;redraw();return}
 if(action==='confirm-remove'&&b){state.bills=state.bills.filter(v=>v.id!==b.id);if(edit===b.id){edit=null;editVersion=null}removing=null;save();redraw('Schedule removed. Past payments were kept.','#bf-bill-name');return}
 if(action==='paid'&&b){
  if(b.due!==el.dataset.due){redraw('The due date changed in another tab. Check it before recording another payment.');return}
  const next=nextDue(b);if(!isDate(next)){tell('The next due date is out of range. Edit the schedule first.');return}
  const previous=b.due,p={id:id(),billId:b.id,name:b.name,amount:b.amount,due:previous,paid:today()};
  state.payments.unshift(p);state.undo={id:p.id,previous,next};b.due=next;removing=null;save();redraw('Recorded as paid. Next due '+dateLabel(next)+'.');return;
 }
 if(action==='undo'){
  const p=state.payments[0],u=state.undo,row=p&&billBy(p.billId);
  if(!u||!row||p.id!==u.id||p.id!==el.dataset.bill||row.due!==u.next||!isDate(u.previous)){redraw('The most recent payment changed in another tab.');return}
  row.due=u.previous;state.payments.shift();state.undo=null;save();redraw('Last payment undone.');
 }
});
window.billfoldRecurring={render:()=>{sync();return render()},quickForm:()=>form(null,today(),true),dueTomorrow};
})();

