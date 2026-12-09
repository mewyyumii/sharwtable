'use strict';
(()=>{
const categories={food:'Food & drink',grocery:'Groceries',transport:'Transport',shopping:'Shopping',health:'Health',home:'Home & utilities',other:'Other',uncategorized:'Uncategorized'};
const periods={all:'All dates',week:'Last 7 days',month:'This month',previous:'Last month'};
const filters={query:'',period:'all',category:'all'};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const amount=n=>Number.isFinite(n)?n:0;
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:n%100?2:0}).format(n/100);
const key=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const valid=c=>Object.hasOwn(categories,c);
const categoryFor=h=>valid(h?.category)?h.category:valid(h?.r?.category)?h.r.category:h?.id==='sample'?'food':'uncategorized';
const options=(choices,selected)=>Object.entries(choices).map(([k,v])=>'<option value="'+k+'"'+(k===selected?' selected':'')+'>'+esc(v)+'</option>').join('');
const categoryOptions=c=>options(categories,valid(c)?c:'uncategorized');
const dateKey=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const localDay=(s)=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Date not recorded';
const full=r=>r.items.reduce((s,i)=>s+amount(i.cost),0)+amount(r.tax)-amount(r.discount);
let read=()=>[],saveCategory=()=>false,removeRecords=()=>null,setRepayment=()=>null;
let selecting=false,pending=null;const chosen=new Set();
function inPeriod(date,period,now){
 if(period==='all')return true;
 if(!date||typeof date!=='string')return false;
 const y=now.getFullYear(),m=now.getMonth(),d=now.getDate();
 if(period==='week')return date>=dateKey(new Date(y,m,d-6))&&date<=dateKey(now);
 if(period==='month')return date>=dateKey(new Date(y,m,1))&&date<dateKey(new Date(y,m+1,1));
 return date>=dateKey(new Date(y,m-1,1))&&date<dateKey(new Date(y,m,1));
}
function matched(records,opt=filters,now=new Date()){
 const terms=key(opt.query).split(' ').filter(Boolean);
 return records.filter(h=>{
  const r=h?.r;
  if(!r||!Array.isArray(r.items)||!inPeriod(r.date,opt.period,now)||opt.category!=='all'&&categoryFor(h)!==opt.category)return false;
  if(!terms.length)return true;
  const corpus=key([r.merchant,r.place,categories[categoryFor(h)],...r.items.map(i=>i.name)].filter(Boolean).join(' '));
  return terms.every(t=>corpus.includes(t));
 }).sort((a,b)=>String(b.r.date||'').localeCompare(String(a.r.date||''))||String(b.r.time||'').localeCompare(String(a.r.time||'')));
}
function grouped(list,makeKey,display){
 const map=new Map();
 for(const h of list){const k=makeKey(h),g=map.get(k)||{label:display(h),spent:0,count:0};g.spent+=amount(h.own);g.count++;map.set(k,g)}
 return [...map.values()].sort((a,b)=>b.spent-a.spent||a.label.localeCompare(b.label));
}
function breakdown(title,rows,sum,kind){
 if(!rows.length)return '';
 const list=rows.map(g=>'<div class="spend-breakdown-row"><div class="row"><span>'+esc(g.label)+'</span><span class="money">'+money(g.spent)+'</span></div>'+(kind==='category'?'<progress aria-label="'+esc(g.label)+' share of your spending" max="100" value="'+(sum>0?Math.min(100,Math.max(0,100*g.spent/sum)):0)+'"></progress>':'')+'</div>');
 return '<section class="spend-breakdown"><h2>'+title+'</h2>'+list.slice(0,6).join('')+(list.length>6?'<details><summary>Show all '+list.length+'</summary>'+list.slice(6).join('')+'</details>':'')+'</section>';
}
const outstanding=h=>window.billfoldRepayments.remaining(h);
function repayments(h){
 const balance=outstanding(h);
 if(!window.billfoldRepayments.known(h.shares))return balance>0?'<p class="meta repayment-legacy">This older split has no per-person repayment details.</p>':'';
 const controls=h.shares.map((row,index)=>{
  if(!row.amount)return '';
  const paid=row.paid===true,label=paid?'Undo paid':'Mark paid';
  return '<div class="repayment-row"><div><strong>'+esc(row.name)+'</strong><div class="meta"><span class="money">'+money(row.amount)+'</span> · '+(paid?'Paid back':'Unpaid')+'</div></div><button type="button" class="secondary" data-repay-receipt="'+esc(h.id)+'" data-repay-index="'+index+'" aria-label="'+esc(paid?'Undo repayment for '+row.name:'Mark '+row.name+' as paid back')+'">'+label+'</button></div>';
 }).join('');
 return controls?'<details class="repayment-block"><summary>Repayments · '+(balance?money(balance)+' still owed':'All paid back')+'</summary><div class="repayment-list">'+controls+'</div></details>':'';
}
function row(h){
 const r=h.r,c=categoryFor(h),tm=[localDay(r.date),r.time,r.place,categories[c]].filter(Boolean).join(' · ');
 const name=r.merchant||'Unnamed merchant';
 const share=window.billfoldSplitShare?.canPreview(h.own,h.shares)?'<button type="button" class="quiet" data-share-receipt="'+esc(h.id)+'" aria-label="'+esc('Preview split for '+name)+'">Preview &amp; share</button>':'';
 const controls=selecting?'<label class="row-check"><input type="checkbox" data-select-receipt="'+esc(h.id)+'" '+(chosen.has(h.id)?'checked':'')+' aria-label="'+esc('Select '+name)+'"> Select</label>':share+'<button type="button" class="quiet danger-action" data-delete-receipt="'+esc(h.id)+'" aria-label="'+esc('Delete '+name)+'">Delete</button>';
 return '<article class="ledger spend-receipt"><div class="row"><div><h3 class="entry-name">'+esc(r.merchant||'Unnamed merchant')+'</h3><div class="meta">'+esc(tm)+'</div></div><div class="spend-amount"><div class="money">'+money(amount(h.own))+'</div><div class="meta">Your share</div></div></div><details><summary>Receipt details and category</summary><div class="items">'+r.items.map(i=>'<div class="row"><span>'+esc(i.name)+(i.qty!=null?' · Qty '+esc(i.qty):'')+'</span><span class="money">'+money(amount(i.cost))+'</span></div>').join('')+'<div class="row"><span>Full bill</span><span class="money">'+money(full(r))+'</span></div><div class="row"><span>Still owed to you</span><span class="money">'+money(outstanding(h))+'</span></div></div><label class="spend-category-label">Receipt category<select data-history-category="'+esc(h.id)+'" aria-label="'+esc('Category for '+(r.merchant||'receipt'))+'">'+categoryOptions(c)+'</select></label></details>'+(selecting?'':repayments(h))+controls+'</article>';
}
function results(records){
 const list=matched(records),spent=list.reduce((s,h)=>s+amount(h.own),0),owed=list.reduce((s,h)=>s+outstanding(h),0);
 const byCategory=grouped(list,categoryFor,h=>categories[categoryFor(h)]);
 const byMerchant=grouped(list,h=>key(h.r.merchant)||'unnamed merchant',h=>h.r.merchant||'Unnamed merchant');
 const matchingIds=new Set(list.map(h=>h.id));
 for(const savedId of chosen){if(!matchingIds.has(savedId))chosen.delete(savedId)}
 const details=list.map(row).join('');
 const empty=records.length?'No receipts match these filters. Try a different date, category, or search.':'No saved receipts yet. Scan one or try the sample, then save the split.';
 return '<div class="statgrid spend-totals component-block"><div class="stat"><div class="meta">Your spending</div><div class="metric green">'+money(spent)+'</div></div><div class="stat"><div class="meta">Still owed to you</div><div class="metric">'+money(owed)+'</div></div><div class="stat"><div class="meta">Receipts</div><div class="metric">'+list.length+'</div></div></div>'
 +'<div class="spend-columns"><section class="spend-list component-block"><h2>Saved receipts</h2>'+deleteTools(records.length)+(list.length?details:'<p>'+empty+'</p>')+'</section>'+(list.length?'<aside class="spend-analysis component-block" aria-label="Spending breakdown">'+breakdown('By category',byCategory,spent,'category')+breakdown('By merchant',byMerchant,spent,'merchant')+'</aside>':'')+'</div>'
 +'<span id="spending-result-count" hidden>'+list.length+'</span>';
}
function render(records){
 return '<section class="panel spend-sheet"><div class="history-heading"><div><h1>Spending history</h1><p>Your share is counted as spending. Money owed from splits stays separate; recurring bill payments are under Bills.</p></div><div class="history-shortcuts"><section class="component-block budget-entry" aria-labelledby="budget-entry-title"><h2 id="budget-entry-title">Monthly budget</h2><button type="button" class="secondary" id="open-budget" data-tab="budget">Open budget</button></section><section class="component-block budget-entry" aria-labelledby="recap-entry-title"><h2 id="recap-entry-title">Monthly recap</h2><button type="button" class="secondary" id="open-recap" data-tab="recap">Open recap</button></section></div></div><div class="fields spend-filters component-block" aria-label="Spending filters"><label>Search receipts<input id="spending-query" type="search" maxlength="100" autocomplete="off" placeholder="Shop, item, or location" value="'+esc(filters.query)+'"></label><label>Date range<select id="spending-period">'+options(periods,filters.period)+'</select></label><label>Category<select id="spending-filter-category">'+options({all:'All categories',...categories},filters.category)+'</select></label><button class="quiet" type="button" id="spending-clear">Clear filters</button></div><div id="spending-announcement" class="spending-announcement" role="status"></div><div id="spending-results">'+results(records)+'</div><div class="actions"><button class="secondary" data-tab="scan">Back to receipt</button><button class="quiet" data-tab="bills">Open Bills</button></div></section>';
}
function deleteTools(recordCount){
 if(!recordCount&&!pending)return '';
 const controls='<div class="actions receipt-delete-tools"><button class="secondary" type="button" id="toggle-receipt-selection" aria-pressed="'+selecting+'">'+(selecting?'Cancel selection':'Select receipts')+'</button>'+(selecting?'<button class="secondary" id="delete-selected-receipts" type="button" '+(chosen.size?'':'disabled')+'>Delete selected ('+chosen.size+')</button>':'')+'<button class="quiet danger-action" type="button" id="clear-all-receipts">Clear all</button></div>';
 if(!pending)return controls;
 const {ids,kind,name}=pending,n=ids.length,label=n===1?'receipt':'receipts';
 return controls+'<section class="component-card delete-confirm" aria-labelledby="delete-receipt-title"><h2 tabindex="-1" id="delete-receipt-title">'+(kind==='all'?'Clear all '+n+' saved '+label+'?':kind==='one'?'Delete this receipt?':'Delete '+n+' selected '+label+'?')+'</h2><p>'+(kind==='all'?'This also removes receipts hidden by your current filters.':kind==='one'?esc(name)+' will be removed from this browser.':'These receipts will be removed from this browser.')+' Recurring bills are not affected.</p>'+(kind==='all'?'<label class="row-check"><input type="checkbox" id="confirm-all-receipts"> I understand this clears all '+n+' saved '+label+'.</label>':'')+'<div class="actions"><button class="primary danger-confirm" type="button" id="confirm-delete-receipts" '+(kind==='all'?'disabled':'')+'>'+(kind==='all'?'Permanently clear '+n:kind==='one'?'Delete receipt':'Delete '+n+' receipts')+'</button><button class="secondary" id="cancel-delete-receipts" type="button">Cancel</button></div></section>';
}
function beginDelete(kind,ids,name=''){
 const actual=new Set(read().map(h=>h.id)), exact=[...new Set(ids)].filter(i=>actual.has(i));
 if(!exact.length)return;
 pending={kind,ids:exact,name};refresh();
 $('#delete-receipt-title')?.focus();
}
function updateSelectionButton(){
 const b=$('#delete-selected-receipts');
 if(b){b.disabled=chosen.size===0;b.textContent='Delete selected ('+chosen.size+')'}
}
function declineDelete(){
 const prior=pending;
 pending=null;refresh('Deletion canceled.');
 if(prior?.kind==='one'){
  const trigger=[...document.querySelectorAll('[data-delete-receipt]')].find(b=>b.dataset.deleteReceipt===prior.ids[0]);
  if(trigger){trigger.focus();return}
 }
 $(prior?.kind==='all'?'#clear-all-receipts':'#delete-selected-receipts')?.focus();
}

function refresh(message=''){
 const el=$('#spending-results');if(!el)return;
 el.innerHTML=results(read());
 const status=$('#spending-announcement');if(status)status.textContent=message||($('#spending-result-count')?.textContent||'0')+' matching receipts.';
}
document.addEventListener('input',e=>{if(e.target.id==='spending-query'){filters.query=e.target.value;pending=null;refresh()}});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.dataset.selectReceipt!==undefined){if(t.checked)chosen.add(t.dataset.selectReceipt);else chosen.delete(t.dataset.selectReceipt);updateSelectionButton();return}
 if(t.id==='confirm-all-receipts'){const b=$('#confirm-delete-receipts');if(b)b.disabled=!t.checked;return}
 if(t.id==='spending-period'){filters.period=Object.hasOwn(periods,t.value)?t.value:'all';pending=null;refresh();return}
 if(t.id==='spending-filter-category'){filters.category=valid(t.value)?t.value:'all';pending=null;refresh();return}
 if(t.dataset.historyCategory!==undefined&&valid(t.value)){
  const id=t.dataset.historyCategory,stored=saveCategory(id,t.value);
  refresh(stored===null?'That receipt was removed in another tab.':stored?'Receipt category updated.':'Category updated for this session only.');
  const updated=[...document.querySelectorAll('[data-history-category]')].find(x=>x.dataset.historyCategory===id);
  if(updated){updated.closest('details').open=true;updated.focus()}else $('#spending-filter-category')?.focus();
 }
});
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.hasAttribute('data-repay-receipt')){
  const id=t.dataset.repayReceipt,index=t.dataset.repayIndex;
  const paid=setRepayment(id,Number(index));
  if(paid===null){
   const note=$('#spending-announcement');if(note)note.textContent='Couldn’t save the repayment. Nothing changed.';
   return;
  }
  refresh(paid?'Repayment marked as paid.':'Repayment marked as unpaid.');
  const updated=[...document.querySelectorAll('[data-repay-receipt]')].find(button=>button.dataset.repayReceipt===id&&button.dataset.repayIndex===index);
  if(updated){updated.closest('details').open=true;updated.focus({preventScroll:true})}
  return;
 }
 if(t.id==='spending-clear'){
  filters.query='';filters.period='all';filters.category='all';pending=null;
  const a=$('#spending-query'),b=$('#spending-period'),c=$('#spending-filter-category');if(a)a.value='';if(b)b.value='all';if(c)c.value='all';refresh('Filters cleared.');return;
 }
 if(t.id==='toggle-receipt-selection'){selecting=!selecting;chosen.clear();pending=null;refresh(selecting?'Select the receipts you want to delete.':'Selection canceled.');$('#toggle-receipt-selection')?.focus();return}
 if(t.dataset.deleteReceipt!==undefined){const h=read().find(x=>x.id===t.dataset.deleteReceipt);if(h)beginDelete('one',[h.id],h.r?.merchant||'This receipt');return}
 if(t.id==='delete-selected-receipts'){beginDelete('selected',[...chosen]);return}
 if(t.id==='clear-all-receipts'){beginDelete('all',read().map(h=>h.id));return}
 if(t.id==='cancel-delete-receipts'){declineDelete();return}
 if(t.id==='confirm-delete-receipts'&&pending){
  if(pending.kind==='all'&&!$('#confirm-all-receipts')?.checked)return;
  const count=removeRecords([...pending.ids]);pending=null;chosen.clear();selecting=false;
  refresh(count===null?'Couldn’t delete receipts from browser storage. They were kept.':count===0?'No receipts were removed.':count===1?'One receipt removed.':count+' receipts removed.');
  ($('#toggle-receipt-selection')||$('#spending-query'))?.focus();
 }
});
window.billfoldSpending={render,categoryFor,categoryOptions,configure:(get,set,del,repay)=>{read=get;saveCategory=set;removeRecords=del;setRepayment=repay;window.billfoldBudget.configure(get)}};
})();
