'use strict';
(()=>{
 const key='billfold-budgets-v1';
 const max=1000000000;
 const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:v%100?2:0,maximumFractionDigits:2}).format(v/100);
 const localMonth=(d=new Date())=>String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0');
 const validMonth=m=>typeof m==='string'&&/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/.test(m);
 const validLimit=n=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 function parseLimit(raw){
  if(typeof raw!=='string'||!/^(?:\d+|\d*\.\d{1,2}|\d+\.\d{0,2})$/.test(raw.trim()))return null;
  const n=Math.round(Number(raw)*100);
  return validLimit(n)?n:null;
 }
 const monthName=m=>new Date(m+'-01T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
 function spentForMonth(records,m){
  if(!validMonth(m)||!Array.isArray(records))return 0;
  return records.reduce((sum,row)=>typeof row?.r?.date==='string'&&row.r.date.startsWith(m+'-')&&Number.isSafeInteger(row.own)&&row.own>=0?sum+row.own:sum,0);
 }
 function totals(records,m,limit){
  const spent=spentForMonth(records,m);
  const left=validLimit(limit)?limit-spent:null;
  return {spent,left,percent:left===null?null:limit===0?(spent?100:0):Math.min(100,Math.round(spent/limit*100))};
 }
 function readLimits(){
  try{
   const raw=JSON.parse(localStorage.getItem(key)||'{}');
   return Object.fromEntries(Object.entries(raw||{}).filter(([m,n])=>validMonth(m)&&validLimit(n)));
  }catch{return {}}
 }
 let selectedMonth=null;
 let readRecords=()=>[];
 const $=s=>document.querySelector(s);
 function summary(records,month,limit){
  const {spent,left,percent}=totals(records,month,limit);
  const balanceLabel=left===null?'Budget left':left<0?'Over budget':'Budget left';
  const stat=(label,value,extra='')=>'<div class="budget-stat"><div class="meta">'+label+'</div><strong class="money '+extra+'">'+value+'</strong></div>';
  return '<h3>'+monthName(month)+'</h3><div class="budget-stats">'+stat('Your spending',money(spent))+stat('Budget limit',left===null?'Not set':money(limit))+stat(balanceLabel,left===null?'—':money(Math.abs(left)),left!==null&&left<0?'warning':'')+'</div>'+
   (left===null?'<p class="meta">Set a limit to see how much you have left.</p>':'<progress max="100" value="'+percent+'" aria-label="Monthly budget used"></progress>');
 }
 function render(records){
  const month=selectedMonth??localMonth(),limit=readLimits()[month]??null;
  return '<section class="panel budget-page" aria-labelledby="budget-title"><button type="button" class="quiet budget-back" data-tab="history">Back to History</button><h1 id="budget-title" tabindex="-1">Monthly budget</h1><p>Counts your share of saved receipts for the selected month. Recurring bills are tracked separately.</p><div class="component-block budget-panel">'+
   '<form id="budget-form" class="fields budget-form"><label for="budget-month">Budget month<input id="budget-month" type="month" min="1900-01" max="2199-12" pattern="[0-9]{4}-[0-9]{2}" placeholder="YYYY-MM" required value="'+month+'"></label>'+
   '<label for="budget-limit">Monthly limit (₹)<input id="budget-limit" type="number" inputmode="decimal" min="0" max="10000000" step=".01" required value="'+(limit===null?'':limit/100)+'"></label>'+
   '<button type="submit" class="primary">Save budget</button><button type="button" class="quiet" id="budget-remove" '+(limit===null?'hidden':'')+'>Remove budget</button></form>'+
   '<div id="budget-summary" class="component-card budget-summary">'+summary(records,month,limit)+'</div><p id="budget-status" class="budget-status" role="status"></p></div></section>';
 }
 function refresh(records,syncControls=false){
  const el=$('#budget-summary');if(!el)return;
  const month=selectedMonth??localMonth(),limit=readLimits()[month]??null;
  el.innerHTML=summary(records,month,limit);
  if(syncControls){$('#budget-limit').value=limit===null?'':limit/100;$('#budget-remove').hidden=limit===null}
 }
 const tell=msg=>{const el=$('#budget-status');if(el)el.textContent=msg};
 function save(month,limit){
  const values=readLimits();
  if(limit===null)delete values[month];else values[month]=limit;
  try{localStorage.setItem(key,JSON.stringify(values));return true}catch{return false}
 }
 document.addEventListener('change',e=>{
  if(e.target.id!=='budget-month'||!validMonth(e.target.value))return;
  selectedMonth=e.target.value;refresh(readRecords(),true);tell('');
 });
 document.addEventListener('submit',e=>{
  if(e.target.id!=='budget-form')return;
  e.preventDefault();
  const month=$('#budget-month').value,value=parseLimit($('#budget-limit').value);
  if(!validMonth(month)||value===null){tell('Choose a month and enter a valid rupee amount.');return}
  if(!save(month,value)){tell('This browser couldn’t save your budget.');return}
  selectedMonth=month;refresh(readRecords(),true);tell('Budget saved for '+monthName(month)+'.');
 });
 document.addEventListener('click',e=>{
  if(e.target.closest('#budget-remove')===null)return;
  const month=selectedMonth??localMonth();
  if(!save(month,null)){tell('This browser couldn’t remove your budget.');return}
  refresh(readRecords(),true);$('#budget-limit').focus();tell('Budget removed for '+monthName(month)+'.');
 });
 window.billfoldBudget={render,refresh,configure:get=>{readRecords=get},totals,parseLimit,validMonth,localMonth};
})();
