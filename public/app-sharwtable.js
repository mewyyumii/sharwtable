'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:n%100?2:0}).format(n/100);
let people=['You'];
const initial=()=>({merchant:'Café Monsoon',place:'Bengaluru',date:'2026-12-05',time:'19:42',items:[{name:'Masala dosa',qty:1,cost:30000,who:[0]},{name:'Paneer rolls',qty:2,cost:36000,who:[1]},{name:'Biryani',qty:1,cost:39000,who:[2]},{name:'Lime sodas',qty:3,cost:15000,who:[0,1,2]}],tax:6000,discount:6000});
const historyKey='billfold-v1';
let history=[],sessionChanges=false;
function latestHistory(){
 if(sessionChanges)return history;
 try{
  const raw=localStorage.getItem(historyKey);
  const stored=raw===null?[]:JSON.parse(raw);
  if(Array.isArray(stored))return stored;
 }catch{}
 return history;
}
function saveHistory(next){
 history=next;
 try{localStorage.setItem(historyKey,JSON.stringify(next));sessionChanges=false;return true}
 catch{sessionChanges=true;return false}
}
history=latestHistory();
let receipt=null, mode='item', tab='scan', saved=false;
let draftId=null,receiptSource='',receiptPhoto='',receiptText='',scanRequest=null,scanCaption='';
const total=r=>r.items.reduce((s,i)=>s+i.cost,0)+r.tax-r.discount;
const cents=x=>Math.round((Number(x)||0)*100);
const day=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',month:'short',day:'numeric',year:'numeric'}):'Date not set';
function allocate(n,weights){
 const sum=weights.reduce((a,b)=>a+b,0); if(!sum)return weights.map((_,j)=>j===0?n:0);
 const out=weights.map(w=>Math.floor(n*w/sum));let rem=n-out.reduce((a,b)=>a+b,0);
 weights.map((w,i)=>[n*w/sum-out[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,rem).forEach(([,i])=>out[i]++);
 return out;
}
function shares(r,m){
 if(m==='personal')return people.map((_,j)=>j===0?total(r):0);if(m==='equal')return allocate(total(r),people.map(()=>1));
 const base=people.map(()=>0);r.items.forEach(i=>allocate(i.cost,weightsFor(i)).forEach((v,j)=>base[j]+=v));
 const adjust=allocate(r.tax-r.discount,base);return base.map((v,i)=>v+adjust[i]);
}
const amountInRange=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
const validReceiptDate=value=>{
 if(typeof value!=='string'||!/^(?:19\d{2}|[2-9]\d{3})-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};
const ready=()=>!!(receipt?.merchant.trim()&&validReceiptDate(receipt.date)&&receipt.items.length&&receipt.items.every(i=>i.name.trim()&&amountInRange(i.cost)&&(i.qty==null||qtyMilli(i)!==null))&&amountInRange(receipt.tax)&&amountInRange(receipt.discount)&&total(receipt)>=0&&(receipt.printed==null||amountInRange(receipt.printed)&&total(receipt)===receipt.printed));
const assigned=()=>mode!=='item'||receipt.items.every(i=>i.who.length>0);
function tell(s){$('#status').textContent=s}
let billEntryScroll=0,billShotRequest=null;
let historyScroll=0,backupPrevious='scan',backupScroll=0;
const historySubview=v=>v==='budget'||v==='recap';
const nameKey=name=>String(name).normalize('NFKC').trim().toLocaleLowerCase('en-IN');
function go(v){
 const previous=tab;
 if(v==='add-bill'&&previous==='scan')billEntryScroll=window.scrollY;
 if(previous==='add-bill'&&v!=='add-bill'){billShotRequest?.abort();billShotRequest=null}
 if(v==='backup'&&previous!=='backup'){backupPrevious=previous;backupScroll=window.scrollY}
 if(previous==='backup'&&v!=='backup')window.billfoldBackup.clear();
 if(previous==='history'&&historySubview(v))historyScroll=window.scrollY;
 if(v==='history'||historySubview(v)){
  history=latestHistory();
  saved=history.some(row=>row?.id===draftId);
 }
 tab=v;tell('');render();
 if(historySubview(v))$(v==='recap'?'#recap-title':'#budget-title')?.focus({preventScroll:true});
 if(v==='add-bill')$('#quick-bill-title')?.focus({preventScroll:true});
 if(v==='backup')$('#backup-title')?.focus({preventScroll:true});
 if(historySubview(previous)&&v==='history'){
  $(previous==='recap'?'#open-recap':'#open-budget')?.focus({preventScroll:true});
  window.scrollTo(0,historyScroll);
 }else if(previous==='add-bill'&&v==='scan'){
  $('#open-bill-entry')?.focus({preventScroll:true});window.scrollTo(0,billEntryScroll);
 }else if(previous!==v)window.scrollTo(0,0);
}
function sumrow(a,b){return '<div class="row"><span>'+a+'</span><strong class="money">'+b+'</strong></div>'}
function setDraft(r,id,provenance,photo='',raw=''){
 if(scanRequest){scanRequest.abort();scanRequest=null}
 if(receiptPhoto&&receiptPhoto!==photo)URL.revokeObjectURL(receiptPhoto);
 receipt=r;draftId=id;if(r)r.category=window.billfoldSpending.categoryFor(history.find(h=>h.id===id)||{id,r});receiptSource=provenance;receiptPhoto=photo;receiptText=raw;scanCaption='';saved=history.some(h=>h.id===id);
 people=provenance==='sample'?['You','Asha','Ravi']:['You'];
 mode=provenance==='sample'?'item':'personal';
}
function newReceiptId(){return globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2)}
function field(label,k,type='text'){
 const value=type==='number'?(receipt[k]===null||receipt[k]===undefined?'':receipt[k]/100):receipt[k];
 return '<label>'+label+'<input data-field="'+k+'" type="'+type+'" '+(type==='number'?'min="0" max="10000000" step=".01" inputmode="decimal" ':'maxlength="75" ')+'value="'+esc(value)+'"></label>';
}
function checkReceipt(){
 if(!receipt)return '';
 if(receipt.printed!==null&&receipt.printed!==undefined){
  let diff=total(receipt)-receipt.printed;
  return diff===0?'<p class="scan-match">Matches printed total · '+money(receipt.printed)+'</p>':'<p class="warning">Items, tax and discount add up to '+money(total(receipt))+', but the printed total is '+money(receipt.printed)+'. Check the difference of '+money(Math.abs(diff))+' before splitting.</p>';
 }
 return receiptSource==='photo'?'<p>Printed total not detected. Enter it to check the sum.</p>':'';
}
function itemEditor(i,j){
 return '<article class="component-card receipt-item-card"><div class="row"><h3>Item '+(j+1)+'</h3><button class="quiet" type="button" data-remove-item="'+j+'" aria-label="Remove item '+(j+1)+'">Remove</button></div><div class="fields receipt-card-fields"><label>Item name<input data-item="'+j+'" data-key="name" maxlength="75" value="'+esc(i.name)+'" aria-label="Name for item '+(j+1)+'"></label><label>Quantity<input data-item="'+j+'" data-key="qty" type="number" inputmode="decimal" min=".001" max="100000" step=".001" placeholder="Not read" value="'+esc(i.qty??'')+'" aria-label="Quantity for item '+(j+1)+'"></label><label>Line total (₹)<input data-item="'+j+'" data-key="cost" type="number" inputmode="decimal" min="0" max="10000000" step=".01" value="'+(i.cost===null?'':i.cost/100)+'" aria-label="Line total for item '+(j+1)+'"></label></div></article>';
}
function billEntry(){
 const due=window.billfoldRecurring?.dueTomorrow().length||0;
 return '<section class="component-block scan-bills-entry" aria-labelledby="scan-bills-heading"><div class="scan-bills-icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M8 3.5v4m8-4v4m-12.5 3h17M8 15h3m4 0h1"/></svg></div><div class="scan-bills-copy"><h2 id="scan-bills-heading">Bills &amp; subscriptions</h2><p>Scan a renewal screenshot or add a recurring bill by hand.</p>'+(due?'<button class="quiet scan-bills-due" data-tab="bills">'+due+(due===1?' bill':' bills')+' due tomorrow</button>':'')+'</div><button type="button" class="primary" id="open-bill-entry" '+(scanRequest?'disabled':'')+'>Add a bill</button></section>';
}
function quickBill(){
 return '<section class="panel ledger-sheet quick-bill-view"><button type="button" class="secondary" id="close-bill-entry">Back to Scan</button><h1 id="quick-bill-title" tabindex="-1">Add a bill or subscription</h1><div class="quick-bill-columns"><section class="component-block bill-shot"><h2>Scan a screenshot</h2><p>Use a renewal screen or notice that shows the price and next charge date. Crop out account details, card numbers and other personal information.</p><div class="actions"><label class="scan-file secondary" id="bill-shot-picker">Choose screenshot<input type="file" id="bill-shot-image" accept="image/jpeg,image/png,image/webp"></label><button type="button" class="secondary" id="cancel-bill-shot" hidden>Cancel scan</button></div><p class="bill-shot-status" id="bill-shot-status" role="status"></p><p class="meta">Scanned on this device. The screenshot isn’t saved.</p></section>'+window.billfoldRecurring.quickForm()+'</div></section>';
}
function scan(){
 const choose='<div class="actions scan-actions"><label class="scan-file '+(receipt?'secondary':'primary')+(scanRequest?' scan-disabled':'')+'">Choose receipt photo<input type="file" id="receipt-image" accept="image/jpeg,image/png,image/webp" '+(scanRequest?'disabled':'')+'></label>'+(scanRequest?'<button class="secondary" id="cancel-receipt-scan">Cancel scan</button>':'<button class="secondary" id="manual-receipt">Enter by hand</button><button class="quiet" id="sample">Load sample receipt</button>')+'</div><p id="scan-progress" role="status">'+esc(scanCaption)+'</p>';
 const photo=receiptPhoto?'<div class="actions"><button class="secondary" id="view-original-receipt">View original</button></div><dialog id="receipt-photo-dialog" class="component-dialog" aria-labelledby="receipt-photo-title"><div class="row"><h2 id="receipt-photo-title">Original receipt</h2><button class="secondary" id="close-original-receipt">Close</button></div><img alt="Original receipt photo" src="'+esc(receiptPhoto)+'"></dialog>':'';
 const picker='<section class="component-block scan-photo-block"><h2>Scan photo</h2><p>Use ordinary purchase receipts in ₹. Don’t include card numbers or medical records. Photos stay in this browser.</p>'+choose+photo+(receiptText?'<details class="receipt-source"><summary>View detected text</summary><pre>'+esc(receiptText)+'</pre></details>':'')+'</section>';
 if(!receipt){
  const start='<label class="scan-file primary intro-primary'+(scanRequest?' scan-disabled':'')+'">Scan a receipt<input type="file" id="receipt-image" accept="image/jpeg,image/png,image/webp" '+(scanRequest?'disabled':'')+'></label>';
  const extra=scanRequest?'<button class="secondary intro-secondary" id="cancel-receipt-scan">Cancel scan</button>':'<button class="secondary intro-secondary" id="sample">Load sample receipt</button>';
  const manual=scanRequest?'':'<section class="component-block intro-alternative"><div><h2>No receipt photo?</h2><p>Enter items, quantities, and the total. Leave out card numbers and medical information.</p></div><button class="secondary intro-manual" id="manual-receipt">Enter by hand</button></section>';
  return '<section class="panel ledger-sheet scan-landing"><div class="billfold-intro"><div class="intro-copy"><h1><span class="intro-phrase">Scan receipts.</span> <span class="intro-phrase">Split bills.</span> <span class="intro-phrase">Track spending.</span></h1><p class="intro-detail">Read items from a receipt photo, see who owes what, and track recurring bills.</p><p class="meta"><strong>No login.</strong> Saved receipts, splits, budgets, and bills stay in this browser. Receipt photos aren’t uploaded.</p><p class="meta scan-safety-note">Use ordinary purchase receipts. Leave out card numbers and medical records.</p><div class="actions intro-actions">'+start+extra+'</div><p id="scan-progress" role="status">'+esc(scanCaption)+'</p></div></div>'+(scanRequest?'':'<div class="scan-landing-options">'+billEntry()+manual+'</div>')+'</section>';
 }
 const details='<section class="component-block"><h2>Receipt details</h2><div class="fields">'+field('Merchant','merchant')+field('Location (optional)','place')+field('Purchase date','date','date')+field('Time (if shown)','time','time')+'<label class="scan-category">Category<select id="receipt-category">'+window.billfoldSpending.categoryOptions(receipt.category)+'</select></label></div></section>';
 const items='<section class="component-block"><h2>Items</h2><p>Line total is for all units on that card. Leave quantity blank if the receipt doesn’t show it.</p><div class="receipt-item-grid">'+receipt.items.map(itemEditor).join('')+(receipt.items.length?'':'<p>No items detected. Add a line for each item you want to track.</p>')+'</div><div class="actions"><button class="secondary" id="add-receipt-item" '+(receipt.items.length>=60?'disabled':'')+'>Add item</button></div></section>';
 const totals='<section class="component-block scan-totals"><h2>Totals</h2><div class="fields">'+field('Tax (₹)','tax','number')+field('Discount (₹)','discount','number')+(receiptSource!=='sample'?field('Printed total (₹, optional)','printed','number'):'')+'</div><div class="row receipt-sum"><strong>Calculated total</strong><strong class="money" id="receipt-computed">'+money(total(receipt))+'</strong></div><div id="receipt-check">'+checkReceipt()+'</div><div class="actions"><button class="primary" id="review">Continue to split</button></div></section>';
 return '<section class="panel ledger-sheet"><h1>Check the details</h1><div class="scan-components"><div class="scan-main-stack">'+picker+details+items+'</div>'+totals+'</div>'+billEntry()+'</section>';
}

function scanStatus(s){scanCaption=s;const el=$('#scan-progress');if(el)el.textContent=s}
async function prepareScanImage(photo,signal){
  const image=new Image();image.src=photo;
  await image.decode();
  if(signal.aborted)return null;
  if(!window.billfoldPhotoCheck.ok(image.naturalWidth,image.naturalHeight))throw new Error('Image exceeds supported dimensions');
  const scale=Math.min(2800/Math.max(image.naturalWidth,image.naturalHeight),Math.max(1,Math.min(2,900/Math.min(image.naturalWidth,image.naturalHeight))));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const prepared=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!prepared)throw new Error('Image preparation failed');
 return prepared;
}
function billShotStatus(message){const status=$('#bill-shot-status');if(status)status.textContent=message}
function billShotBusy(busy){
 const input=$('#bill-shot-image'),cancel=$('#cancel-bill-shot'),submit=$('#quick-bill-form button[type="submit"]');
 if(input)input.disabled=busy;
 if(cancel)cancel.hidden=!busy;
 if(submit)submit.disabled=busy;
 $('#bill-shot-picker')?.classList.toggle('scan-disabled',busy);
}
async function scanBillShot(file){
 if(!file||billShotRequest)return;
 const request=new AbortController();billShotRequest=request;
 billShotBusy(true);billShotStatus('Preparing the on-device scan…');
 let url='';
 try{
  const issue=await window.billfoldPhotoCheck.check(file);
  if(request.signal.aborted)return;
  if(issue){billShotStatus(issue);return}
  url=URL.createObjectURL(file);
  const image=await prepareScanImage(url,request.signal);
  if(!image||request.signal.aborted)return;
  const report=await window.BillfoldScan.scan(image,m=>{
   if(billShotRequest!==request)return;
   if(m.status==='recognizing text')billShotStatus('Reading screenshot… '+Math.round((m.progress||0)*100)+'%');
  },request.signal);
  if(billShotRequest!==request||tab!=='add-bill')return;
  const found=window.billfoldBillIntake.parse(report.text);
  const fields=$('#quick-bill-form').elements;
  let filled=0;
  for(const [k,value] of Object.entries(found))if(value&&fields[k]&&!fields[k].value){fields[k].value=value;filled++}
  billShotStatus(filled?'Draft filled in. Check the details and complete any blanks before saving.':'Couldn’t fill in any blank fields confidently. Enter the details by hand.');
 }catch{
  if(billShotRequest===request)billShotStatus('Couldn’t read this screenshot. Try a clearer PNG or enter the details by hand.');
 }finally{
  if(url)URL.revokeObjectURL(url);
  if(billShotRequest===request){billShotRequest=null;billShotBusy(false);const input=$('#bill-shot-image');if(input)input.value=''}
 }
}
async function startPhoto(file){
 if(!file||scanRequest)return;
 const request=new AbortController();scanRequest=request;scanCaption='Starting on-device scan…';render();
 let photo='';
 try{
  const problem=await window.billfoldPhotoCheck.check(file);
  if(request.signal.aborted)return;
  if(problem){scanRequest=null;scanCaption=problem;render();return}
  photo=URL.createObjectURL(file);
  const prepared=await prepareScanImage(photo,request.signal);
  if(!prepared||request.signal.aborted)return;
  const report=await window.BillfoldScan.scan(prepared,m=>{
   if(scanRequest!==request)return;
   scanStatus(m.status==='recognizing text'?'Reading receipt… '+Math.round((m.progress||0)*100)+'%':'Preparing the on-device scanner…');
  },request.signal);
  if(scanRequest!==request||request.signal.aborted)return;
  const parsed=window.BillfoldScan.parse(report.text);
  scanRequest=null;
  if(parsed.otherCurrency){scanCaption='This receipt appears to use another currency. SHARWTABLE currently tracks ₹ only.';render();return}
  if(!report.text.trim()){scanCaption='No readable text found. Try a sharper photo or enter the receipt by hand.';render();return}
  setDraft(parsed.receipt,newReceiptId(),'photo',photo,report.text.slice(0,14000));photo='';
  scanCaption=report.confidence<65?'Scan complete. Some text was unclear, so check the details carefully.':'Scan complete. Review the details before saving.';
  render();if(tab!=='scan')tell('Your receipt is ready to review in Scan.');
 }catch{
  if(scanRequest===request){scanRequest=null;scanCaption='Couldn’t read this image. Try a clearer JPG or PNG, or enter it by hand.';render()}
 }finally{if(photo)URL.revokeObjectURL(photo)}
}

const qtyText=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:3,useGrouping:false}).format(n);
function qtyMilli(i){
 if(i.qty===null||i.qty===undefined||i.qty==='')return null;
 const n=Number(i.qty),m=Math.round(n*1000);
 return Number.isFinite(n)&&n>=.001&&n<=100000&&Math.abs(n*1000-m)<.00001?m:null;
}
const weightsFor=i=>people.map((_,j)=>i.who.includes(j)?1:0);
function splitAmounts(){
 const {own,shares}=shareSummary();
 return sumrow('Your share',money(own))+sumrow('Still owed to you',money(window.billfoldRepayments.remaining({shares})));
}
function shareSummary(){
 const [own,...others]=shares(receipt,mode);
 const previous=history.find(row=>row.id===draftId)?.shares;
 const distribution=others.map((amount,j)=>({name:people[j+1],amount}));
 return {merchant:receipt.merchant,date:receipt.date,own,shares:window.billfoldRepayments.retain(distribution,previous)};
}
function splitPeople(){const rs=shares(receipt,mode);return people.map((p,j)=>sumrow(esc(p),money(rs[j]))).join('')}
function splitCheck(){
 if(!ready())return 'Check the receipt details in Scan before saving.';
 if(!assigned())return 'Finish assigning each item before saving. The displayed shares are provisional.';
 return '';
}
function splitItemCard(i,j){
 const q=qtyMilli(i),name=esc(i.name||'Unnamed item');
 const who='<div class="chips assignments" role="group" aria-label="Assign '+name+'">'+people.map((p,k)=>'<button class="chip" data-row="'+j+'" data-person="'+k+'" aria-pressed="'+i.who.includes(k)+'">'+'<span class="chip-indicator" aria-hidden="true">✓</span>'+esc(p)+'</button>').join('')+'</div>';
 return '<article class="component-card split-item-card"><div class="row"><h3 class="entry-name">'+name+'</h3><span class="money">'+money(i.cost)+'</span></div><p class="meta">'+(q===null?'Quantity not set':'Qty '+qtyText(q/1000))+'</p>'+who+'</article>';
}
function resizePeople(count){
 if(!receipt||!Number.isInteger(count)||count<1||count>8||count===people.length)return false;
 const next=people.slice(0,count), used=new Set(next.map(nameKey));
 for(let n=1;next.length<count;n++){
  const placeholder='Friend '+n,key=nameKey(placeholder);
  if(!used.has(key)){next.push(placeholder);used.add(key)}
 }
 for(const item of receipt.items)item.who=item.who.filter(i=>i<count);
 people=next;
 if(count===1)mode='personal';
 else if(mode==='personal')mode='equal';
 return true;
}
function peoplePicker(){
 const options=Array.from({length:8},(_,i)=>{
  const n=i+1;return '<option value="'+n+'"'+(n===people.length?' selected':'')+'>'+(n===1?'1 person (just me)':n+' people')+'</option>';
 }).join('');
 return '<div class="component-card split-people-picker"><div><label for="split-count">How many people?</label><p id="split-count-help">'+(mode==='personal'&&people.length>1?'Only you pay in Just me mode.':'Include yourself in the count.')+'</p></div><select id="split-count" aria-describedby="split-count-help">'+options+'</select><p id="split-count-status" class="meta" role="status"></p></div>';
}
function split(){
 if(!receipt)return '<section class="panel ledger-sheet"><h1>Split receipt</h1><div class="component-block"><p>Scan a receipt or enter one by hand first.</p><div class="actions"><button class="primary" data-tab="scan">Go to Scan</button></div></div></section>';
 const items=mode==='item'?'<p class="meta split-assignment-hint">Select who shared each item. Its cost is split equally among those selected.</p><div class="split-item-grid">'+receipt.items.map(splitItemCard).join('')+'</div>':'<p>'+(mode==='equal'?'The full bill is split equally among everyone in this split.':'The full bill counts as your personal spending.')+'</p>';
 return '<section class="panel ledger-sheet"><h1>Split receipt</h1><div class="component-block component-merchant row"><h2>'+esc(receipt.merchant||'Receipt')+'</h2><strong class="money" aria-label="Total paid '+money(total(receipt))+'">'+money(total(receipt))+'</strong></div>'+window.billfoldGroups.render()+'<div class="split-columns"><div class="split-receipt component-block"><h2>Items and assignments</h2>'+peoplePicker()+'<div class="chips mode-tabs" role="group" aria-label="Split type">'+[['item','By item'],['equal','Equal'],['personal','Just me']].map(([k,v])=>'<button class="chip" data-mode="'+k+'" '+(people.length<2&&k!=='personal'?'disabled ':'')+'aria-pressed="'+(mode===k)+'">'+'<span class="chip-indicator" aria-hidden="true">✓</span>'+v+'</button>').join('')+'</div>'+items+'</div><div class="split-totals component-block"><h2>Split totals</h2><div id="split-amounts" class="ledger-summary">'+splitAmounts()+'</div><details class="split-by-person"><summary>See each person’s share</summary><div class="items" id="split-people-list">'+splitPeople()+'</div></details>'+(people.length>1?'<details class="people-settings"><summary>Change friends’ names</summary><form id="split-names"><div class="fields">'+people.slice(1).map((name,j)=>'<label>Friend '+(j+1)+'<input name="friend" maxlength="30" required value="'+esc(name)+'"></label>').join('')+'</div><div class="actions"><button type="submit" class="secondary">Update names</button></div></form></details>':'')+'<p class="warning" id="split-warning" role="status">'+splitCheck()+'</p><div class="actions split-actions"><button class="primary" id="save" '+(!ready()||!assigned()?'disabled':'')+'>'+(saved?'Update in history':'Save split')+'</button><button class="secondary" id="preview-split" '+(!ready()||!assigned()?'disabled':'')+'>Preview &amp; share</button></div></div></div></section>';
}

function hist(){return window.billfoldSpending.render(history)}
function render(){
 document.querySelectorAll('.tab').forEach(b=>{if(b.dataset.tab===(historySubview(tab)?'history':tab==='add-bill'?'scan':tab))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('#view').innerHTML=tab==='scan'?scan():tab==='add-bill'?quickBill():tab==='split'?split():tab==='bills'?window.billfoldRecurring.render():tab==='budget'?window.billfoldBudget.render(history):tab==='recap'?window.billfoldRecap.render(history):tab==='backup'?window.billfoldBackup.render():hist();
}
document.addEventListener('input',e=>{
 const d=e.target.dataset;if(!receipt)return;
 if(d.field)receipt[d.field]=e.target.type==='number'?(d.field==='printed'&&e.target.value===''?null:Math.max(0,cents(e.target.value))):e.target.value;
 else if(d.item!==undefined)receipt.items[d.item][d.key]=d.key==='cost'?(e.target.value===''?null:Math.max(0,cents(e.target.value))):d.key==='qty'?(e.target.value===''?null:Number(e.target.value)):e.target.value;
 else return;
 const pane=$('#receipt-computed');if(pane)pane.textContent=money(total(receipt));
 const check=$('#receipt-check');if(check)check.innerHTML=checkReceipt();
});
document.addEventListener('change',e=>{if(e.target.id==='receipt-image')startPhoto(e.target.files?.[0]);if(e.target.id==='bill-shot-image')scanBillShot(e.target.files?.[0]);if(e.target.id==='receipt-category'&&receipt)receipt.category=e.target.value;
 if(e.target.id==='split-count'&&tab==='split'&&resizePeople(Number(e.target.value))){
  render();$('#split-count')?.focus({preventScroll:true});
  const message=$('#split-count-status');
  if(message)message.textContent=people.length===1?'Just you.':mode==='equal'?'Split equally among '+people.length+' people.':!assigned()?'Choose who shared each unassigned item.':people.length+' people in this split.';
 }
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='split-names')return;e.preventDefault();
 const names=new FormData(e.target).getAll('friend').map(name=>String(name).trim());
 const distinct=new Set(['you',...names.map(nameKey)]);
 if(!names.length||names.some(name=>!name||name.length>30)||distinct.size!==names.length+1){tell('Enter a different name for each friend.');return}
 people=['You',...names];render();const updated=$('#split-names');if(updated){updated.closest('details').open=true;updated.querySelector('button')?.focus({preventScroll:true})}tell('Names updated.');
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab){go(b.dataset.tab);return}
 if(b.id==='open-bill-entry'){if(!scanRequest)go('add-bill');return}
 if(b.id==='close-bill-entry'){go('scan');return}
 if(b.id==='cancel-bill-shot'){
  billShotRequest?.abort();billShotRequest=null;billShotBusy(false);
  const input=$('#bill-shot-image');if(input){input.value='';input.focus()}
  billShotStatus('Scan canceled.');return;
 }
 if(b.id==='backup-back'){go(backupPrevious);window.scrollTo(0,backupScroll);$('#open-backup')?.focus({preventScroll:true});return}
 if(b.id==='view-original-receipt'){$('#receipt-photo-dialog')?.showModal();return}
 if(b.id==='close-original-receipt'){$('#receipt-photo-dialog')?.close();return}
 if(b.id==='sample'){setDraft(initial(),'sample','sample');go('scan');tell('Sample receipt loaded.');return}
 if(b.id==='manual-receipt'){setDraft({merchant:'',place:'',date:'',time:'',items:[{name:'',qty:null,cost:null,who:[0]}],tax:0,discount:0,printed:null},newReceiptId(),'manual');go('scan');$('[data-field="merchant"]')?.focus();return}
 if(b.id==='cancel-receipt-scan'){scanRequest?.abort();scanRequest=null;scanCaption='Scan canceled.';render();return}
 if(b.id==='add-receipt-item'){if(receipt.items.length<60){receipt.items.push({name:'',qty:null,cost:null,who:[0]});render();$('[data-item="'+(receipt.items.length-1)+'"][data-key="name"]')?.focus()}return}
 if(b.dataset.removeItem!==undefined){receipt.items.splice(Number(b.dataset.removeItem),1);render();$('#add-receipt-item')?.focus();return}
 if(b.id==='review'){if(!ready()){scanStatus('Check the merchant, purchase date and total. Enter amounts from ₹0 to ₹1,00,00,000 per field.');return}go('split');return}
 if(b.dataset.mode){mode=b.dataset.mode;render();document.querySelector('[data-mode="'+mode+'"]')?.focus();tell('');return}
 if(b.dataset.row!==undefined){const who=receipt.items[b.dataset.row].who,k=Number(b.dataset.person),j=who.indexOf(k);if(j>=0)who.splice(j,1);else who.push(k);render();document.querySelector('[data-row="'+b.dataset.row+'"][data-person="'+b.dataset.person+'"]')?.focus();tell('');return}
 if(b.id==='save'){
  if(!ready()||!assigned()||!draftId)return;
  const candidate=receipt,id=draftId;
  const possibleDuplicate=window.billfoldDuplicate.find(candidate,latestHistory(),id);
  if(possibleDuplicate&&!await window.billfoldDuplicate.confirm(possibleDuplicate))return;
  if(tab!=='split'||receipt!==candidate||draftId!==id||!ready()||!assigned())return;
  history=latestHistory();
  const {own,shares:distribution}=shareSummary();
  const persisted=saveHistory([{id:draftId,r:JSON.parse(JSON.stringify(receipt)),category:receipt.category,own,owed:distribution.reduce((sum,row)=>sum+row.amount,0),shares:distribution},...history.filter(h=>h?.id!==draftId)]);
  saved=true;
  go('history');tell(persisted?'Saved to your spending history.':'Saved for this session. Browser storage is unavailable.');return;
 }
 if(b.id==='preview-split'){
  if(ready()&&assigned())window.billfoldSplitShare.open(shareSummary());
  return;
 }
 if(b.hasAttribute('data-share-receipt')){
  const savedReceipt=history.find(row=>row.id===b.dataset.shareReceipt);
  if(savedReceipt)window.billfoldSplitShare.open({merchant:savedReceipt.r.merchant,date:savedReceipt.r.date,own:savedReceipt.own,shares:savedReceipt.shares});
  return;
 }
 if(b.id==='reset'){setDraft(null,null,'');go('scan');tell('Current receipt cleared. Saved receipts were kept.')}
});
window.billfoldSpending.configure(()=>history,(id,category)=>{
 history=latestHistory();
 if(!history.some(row=>row?.id===id))return null;
 if(receipt&&draftId===id)receipt.category=category;
 return saveHistory(history.map(row=>row?.id===id?{...row,category}:row));
},ids=>{
 try{
  const latest=latestHistory();
  if(!Array.isArray(latest))return null;
  const remove=new Set(ids),next=latest.filter(row=>!remove.has(row.id));
  localStorage.setItem(historyKey,JSON.stringify(next));
  history=next;sessionChanges=false;saved=history.some(row=>row.id===draftId);
  return latest.length-next.length;
 }catch{return null}
},(id,index)=>{
 try{
  const latest=latestHistory();
  if(!Array.isArray(latest))return null;
  const row=latest.find(entry=>entry.id===id);
  const updated=window.billfoldRepayments.toggle(row?.shares,index);
  if(!updated)return null;
  const next=latest.map(entry=>entry.id===id?{...entry,shares:updated}:entry);
  localStorage.setItem(historyKey,JSON.stringify(next));
  history=next;sessionChanges=false;
  return updated[index].paid;
 }catch{return null}
});
window.billfoldGroups.configure((friends,groupName)=>{
 if(tab!=='split'||!receipt)return;
 const next=['You',...friends];
 const indexByName=new Map(next.map((name,j)=>[nameKey(name),j]));
 for(const item of receipt.items){
  item.who=[...new Set(item.who.map(j=>indexByName.get(nameKey(people[j]))).filter(j=>j!==undefined))];
 }
 people=next;
 render();
 $('#view h1')?.setAttribute('tabindex','-1');
 $('#view h1')?.focus({preventScroll:true});
 tell(groupName+' applied.'+(mode==='personal'?' Choose Equal or By item to share this receipt.':!assigned()?' Select who shared each unassigned item.':''));
});
if(window.billfoldRecurring)window.billfoldRecurring.onQuickSave=()=>{
 go('bills');const title=$('#view h1');title?.setAttribute('tabindex','-1');title?.focus({preventScroll:true});
 tell('Added to Bills.');
};
window.billfoldBackup.configure(()=>{history=latestHistory();saved=history.some(row=>row?.id===draftId)});
render();
