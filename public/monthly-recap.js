'use strict';
(()=>{
 const labels={food:'Food &amp; drink',grocery:'Groceries',transport:'Transport',shopping:'Shopping',health:'Health',home:'Home &amp; utilities',other:'Other',uncategorized:'Uncategorized'};
 const defaultCategory=row=>Object.hasOwn(labels,row?.category)?row.category:Object.hasOwn(labels,row?.r?.category)?row.r.category:'uncategorized';
 const localMonth=(d=new Date())=>String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0');
 const validMonth=m=>typeof m==='string'&&/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/.test(m);
 const prevMonth=month=>{
  if(!validMonth(month))return null;
  const [y,m]=month.split('-').map(Number);
  return m===1?(y-1)+'-12':String(y)+'-'+String(m-1).padStart(2,'0');
 };
 const monthName=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
 const displayMonth=m=>monthName.format(new Date(m+'-01T12:00:00Z'));
 const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
 const wholeRupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
 const money=n=>(n%100?rupees:wholeRupees).format(n/100);
 const dayIsValid=(date)=>{
  if(typeof date!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])$/.test(date))return false;
  const [y,m,d]=date.split('-').map(Number);
  return d<=new Date(Date.UTC(y,m,0)).getUTCDate();
 };
 function calculate(records,month,categoryFor=defaultCategory){
  const previousMonth=prevMonth(month);
  if(!previousMonth)return null;
  const current={count:0,total:0},previous={count:0,total:0};
  const categories=Object.fromEntries(Object.keys(labels).map(key=>[key,{key,current:0,previous:0,delta:0}]));
  for(const row of Array.isArray(records)?records:[]){
   const date=row?.r?.date;
   if(!Number.isSafeInteger(row?.own)||row.own<0||!dayIsValid(date))continue;
   const rowMonth=date.slice(0,7);
   const period=rowMonth===month?'current':rowMonth===previousMonth?'previous':null;
   if(!period)continue;
   const destination=period==='current'?current:previous;
   destination.count++;
   destination.total+=row.own;
   const rawKey=categoryFor(row);
   const key=Object.hasOwn(categories,rawKey)?rawKey:'uncategorized';
   categories[key][period]+=row.own;
  }
  const changes=Object.values(categories).map(row=>({...row,delta:row.current-row.previous}))
   .filter(row=>row.delta!==0).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  return {month,previousMonth,current,previous,delta:current.total-previous.total,changes};
 }
 const signed=n=>(n>0?'+':'−')+money(Math.abs(n));
 const countLabel=n=>n===1?'1 saved receipt':n+' saved receipts';
 function comparison(records,month){
  const r=calculate(records,month,window.billfoldSpending?.categoryFor||defaultCategory);
  const {current,previous,delta,changes}=r;
  const currentName=displayMonth(month),previousName=displayMonth(r.previousMonth);
  const stat=(label,value,detail)=>'<div class="recap-stat"><p class="meta">'+label+'</p><strong class="money">'+value+'</strong><p class="meta">'+detail+'</p></div>';
  const totalStat=(label,period)=>stat(label,period.count?money(period.total):'—',period.count?countLabel(period.count):'No saved receipts');
  const isComparable=current.count>0&&previous.count>0;
  const deltaStat=isComparable?stat('Spending change',delta===0?'No change':signed(delta),delta===0?'Same as '+previousName:delta>0?'More than '+previousName:'Less than '+previousName):'';
  const tip=month===localMonth()?'<p class="recap-month-note meta">This month shows spending so far; the previous month includes all its saved receipts.</p>':'';
  let details='';
  if(!current.count&&!previous.count)details='<p class="recap-empty">No receipts are saved for either month. Save a receipt to start seeing your spending here.</p>';
  else if(!isComparable)details='<p class="recap-empty">'+(!previous.count?'No saved receipts for '+previousName:'No saved receipts for '+currentName)+', so there’s no spending comparison yet.</p>';
  else if(!changes.length)details='<section class="component-card recap-highlight"><h2>Category changes</h2><p>No category spending changed between these months.</p></section>';
  else {
   const biggest=changes[0];
   const tied=changes.filter(row=>Math.abs(row.delta)===Math.abs(biggest.delta));
   const headline=tied.length===1?labels[biggest.key]+' '+(biggest.delta>0?'rose':'fell')+' by '+money(Math.abs(biggest.delta))+', from '+money(biggest.previous)+' to '+money(biggest.current)+'.':tied.map(row=>labels[row.key]).join(', ')+' each changed by '+money(Math.abs(biggest.delta))+' in absolute terms.';
   const rows=changes.map(row=>'<li><div class="recap-change"><strong>'+labels[row.key]+'</strong><span class="money" aria-label="'+(row.delta>0?'Increased by ':'Decreased by ')+money(Math.abs(row.delta))+'">'+signed(row.delta)+'</span></div><p class="meta">'+previousName+': '+money(row.previous)+' · '+currentName+': '+money(row.current)+'</p></li>').join('');
   details='<section class="component-card recap-highlight"><h2>Biggest category change'+(tied.length>1?'s':'')+'</h2><p>'+headline+'</p><details><summary>See all category changes</summary><ul class="recap-list">'+rows+'</ul></details></section>';
  }
  return '<div class="recap-stats">'+totalStat(currentName,current)+totalStat(previousName,previous)+deltaStat+'</div>'+tip+details;
 }
 let selectedMonth=null,latestRecords=[];
 function render(records){
  latestRecords=Array.isArray(records)?records:[];
  const month=selectedMonth??localMonth();
  return '<section class="panel recap-page" aria-labelledby="recap-title"><button type="button" class="quiet recap-back" data-tab="history">Back to History</button><h1 id="recap-title" tabindex="-1">Monthly spending recap</h1><p>Compare your share of saved receipts by purchase month. History filters, amounts owed to you, and recurring bills do not affect this recap.</p>'+
   '<div class="component-block recap-panel"><label class="recap-month-label" for="recap-month">Recap month<input id="recap-month" type="month" min="1900-01" max="2199-12" pattern="[0-9]{4}-[0-9]{2}" placeholder="YYYY-MM" value="'+month+'"></label><p id="recap-status" class="meta" role="status"></p><div id="recap-results">'+comparison(latestRecords,month)+'</div></div></section>';
 }
 document.addEventListener('change',event=>{
  if(event.target.id!=='recap-month')return;
  const month=event.target.value;
  const status=document.querySelector('#recap-status');
  if(!validMonth(month)){
   if(status)status.textContent='Choose a month between January 1900 and December 2199.';
   return;
  }
  selectedMonth=month;
  const results=document.querySelector('#recap-results');
  if(results)results.innerHTML=comparison(latestRecords,month);
  if(status)status.textContent='Showing '+displayMonth(month)+' compared with '+displayMonth(prevMonth(month))+'.';
 });
 window.billfoldRecap={render,calculate};
})();
