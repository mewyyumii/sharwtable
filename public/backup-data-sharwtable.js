'use strict';
(()=>{
 const format='billfold-backup', version=1, maxBytes=12*1024*1024;
 const keys={receipts:'billfold-v1',recurring:'billfold-recurring-v1',budgets:'billfold-budgets-v1',groups:'billfold-saved-groups-v1'};
 const categories=new Set(['food','grocery','transport','shopping','health','home','other','uncategorized']);
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const str=(v,max=128)=>typeof v==='string'&&v.length<=max;
 const name=(v,max)=>str(v,max)&&!!v.trim();
 const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(v);
 const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const month=v=>typeof v==='string'&&/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(v);
 const date=v=>{
  if(typeof v!=='string'||!/^(?:19\d{2}|[2-9]\d{3})-\d{2}-\d{2}$/.test(v))return false;
  const [y,m,d]=v.split('-').map(Number);
  return m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0)).getUTCDate();
 };
 const need=pass=>{if(!pass)throw new Error('This file contains invalid SHARWTABLE data.')};
 const category=v=>categories.has(v)?v:'uncategorized';
 const capped=(v,n,fn)=>{need(Array.isArray(v)&&v.length<=n);return v.map(fn)};
 const unique=(rows,key=row=>row.id)=>{need(new Set(rows.map(key)).size===rows.length);return rows};
 const normalized=v=>v.normalize('NFKC').replace(/\s+/g,' ').trim();
 const folded=v=>normalized(v).toLowerCase();

 function item(v){
  need(object(v)&&name(v.name,75)&&int(v.cost,0,1000000000));
  const qty=v.qty??null;
  need(qty===null||(typeof qty==='number'&&Number.isFinite(qty)&&qty>=.001&&qty<=100000&&Math.abs(qty*1000-Math.round(qty*1000))<.00001));
  const who=v.who??[0];
  need(Array.isArray(who)&&who.length<=8&&who.every(x=>int(x,0,7))&&new Set(who).size===who.length);
  return {name:v.name,qty,cost:v.cost,who};
 }
 function share(v){
  need(object(v)&&name(v.name,30)&&int(v.amount,0,62000000000)&&(v.paid===undefined||typeof v.paid==='boolean'));
  return {name:v.name,amount:v.amount,paid:v.paid===true};
 }
 function receipt(v,strict){
  need(object(v)&&id(v.id)&&object(v.r)&&int(v.own,0,62000000000)&&int(v.owed,0,62000000000));
  const r=v.r;
  need(name(r.merchant,75)&&date(r.date)&&str(r.place??'',75)&&(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time??'')||!r.time));
  need(int(r.tax??0,0,1000000000)&&int(r.discount??0,0,1000000000)&&(r.printed==null||int(r.printed,0,1000000000)));
  const items=capped(r.items,60,item);
  need(items.length>0);
  const out={id:v.id,r:{merchant:r.merchant,place:r.place??'',date:r.date,time:r.time??'',items,tax:r.tax??0,discount:r.discount??0,printed:r.printed??null,category:category(r.category??v.category)},category:category(v.category??r.category),own:v.own,owed:v.owed};
  if(v.shares!==undefined){out.shares=capped(v.shares,7,share);need(out.shares.length>=1)}
  if(strict){
   const full=items.reduce((sum,row)=>sum+row.cost,0)+out.r.tax-out.r.discount;
   need(full>=0&&full===out.own+out.owed&&(out.r.printed===null||full===out.r.printed));
   if(out.shares)need(out.shares.reduce((sum,row)=>sum+row.amount,0)===out.owed);
  }
  return out;
 }
 function bill(v){
  need(object(v)&&id(v.id)&&name(v.name,70)&&int(v.amount,1,100000000)&&date(v.due)&&['weekly','monthly','yearly'].includes(v.frequency)&&['bill','subscription'].includes(v.kind)&&int(v.anchorDay,1,31)&&int(v.anchorMonth,1,12));
  return {id:v.id,name:v.name,amount:v.amount,due:v.due,frequency:v.frequency,kind:v.kind,anchorDay:v.anchorDay,anchorMonth:v.anchorMonth};
 }
 function payment(v){
  need(object(v)&&id(v.id)&&id(v.billId)&&name(v.name,70)&&int(v.amount,1,100000000)&&date(v.due)&&date(v.paid));
  return {id:v.id,billId:v.billId,name:v.name,amount:v.amount,due:v.due,paid:v.paid};
 }
 function group(v){
  need(object(v)&&id(v.id)&&name(v.name,40)&&Array.isArray(v.friends)&&v.friends.length>=1&&v.friends.length<=7&&v.friends.every(n=>name(n,30)));
  const friends=v.friends.map(normalized),distinct=new Set(['you',...friends.map(folded)]);
  need(distinct.size===friends.length+1&&friends.every(n=>name(n,30))&&name(normalized(v.name),40));
  return {id:v.id,name:normalized(v.name),friends};
 }
 function budgets(v){
  need(object(v));return Object.fromEntries(Object.entries(v).map(([m,n])=>{need(month(m)&&int(n,0,1000000000));return [m,n]}));
 }
 function clean(v,strict=false){
  need(object(v)&&object(v.recurring));
  return {
   receipts:unique(capped(v.receipts,25000,row=>receipt(row,strict))),
   recurring:{bills:unique(capped(v.recurring.bills,25000,bill)),payments:unique(capped(v.recurring.payments,50000,payment))},
   budgets:budgets(v.budgets),
   groups:unique(unique(capped(v.groups,50,group)),g=>folded(g.name))
  };
 }
 function snapshot(store){
  return Object.fromEntries(Object.entries(keys).map(([k,v])=>[k,store.getItem(v)]));
 }
 function read(raw){
  const defaults={receipts:[],recurring:{bills:[],payments:[]},budgets:{},groups:[]};
  const parsed=Object.fromEntries(Object.keys(keys).map(k=>[k,raw[k]===null?defaults[k]:JSON.parse(raw[k])]));
  const data=clean(parsed);
  const u=parsed.recurring.undo;
  data.recurring.undo=object(u)&&id(u.id)&&date(u.previous)&&date(u.next)?{id:u.id,previous:u.previous,next:u.next}:null;
  return data;
 }
 function file(data,now=new Date()){return {format,version,exportedAt:now.toISOString(),data:clean(data)}}
 function parse(text){
  let v;
  try{v=JSON.parse(String(text).replace(/^\uFEFF/,''))}catch{throw new Error('This isn’t a readable JSON backup.')}
  if(v?.format!==format)throw new Error('Choose a backup file downloaded from SHARWTABLE.');
  if(v.version!==version)throw new Error('This SHARWTABLE backup version isn’t supported.');
  return clean(v.data,true);
 }
 function plan(current,backup){
  const stats={};
  const merge=(label,local,incoming,options={})=>{
   const ids=new Set(local.map(v=>v.id)), names=new Set(options.named?local.map(v=>folded(v.name)):[]);
   const out=[...local];let added=0,skipped=0,full=0;
   for(const value of incoming){
    const n=options.named?folded(value.name):null;
    if(ids.has(value.id)||n!==null&&names.has(n)){skipped++;continue}
    if(out.length>=(options.max??Infinity)){full++;continue}
    out.push(value);ids.add(value.id);if(n!==null)names.add(n);
    added++;
   }
   stats[label]={added,skipped,full};return out;
  };
  const receipts=merge('Receipts',current.receipts,backup.receipts);
  const bills=merge('Recurring bills',current.recurring.bills,backup.recurring.bills);
  const payments=merge('Bill payments',current.recurring.payments,backup.recurring.payments);
  const groups=merge('Saved groups',current.groups,backup.groups,{named:true,max:50});
  const budgetMap={...current.budgets};let budgetAdded=0,budgetSkipped=0;
  for(const [m,amount] of Object.entries(backup.budgets)){
   if(Object.hasOwn(budgetMap,m)){budgetSkipped++;continue}
   budgetMap[m]=amount;budgetAdded++;
  }
  stats['Monthly budgets']={added:budgetAdded,skipped:budgetSkipped,full:0};
  const data={
   receipts,
   recurring:{bills,payments:payments.sort((a,b)=>b.paid.localeCompare(a.paid)),undo:current.recurring.undo??null},
   budgets:budgetMap,groups
  };
  const changed={receipts:stats.Receipts.added>0,recurring:stats['Recurring bills'].added+stats['Bill payments'].added>0,budgets:budgetAdded>0,groups:stats['Saved groups'].added>0};
  const added=Object.values(stats).reduce((s,r)=>s+r.added,0);
  return {data,stats,changed,added};
 }
 function same(a,b){return Object.keys(keys).every(k=>a[k]===b[k])}
 function apply(store,original,change){
  if(!same(original,snapshot(store)))return 'changed';
  const writes=[];
  try{
   for(const [kind,key] of Object.entries(keys)){
    if(!change.changed[kind])continue;
    if(store.getItem(key)!==original[kind])throw new Error('changed during restore');
    const value=JSON.stringify(change.data[kind]);
    store.setItem(key,value);
    writes.push({kind,key,value});
   }
   return 'saved';
  }catch{
   let rollback=true;
   for(const {kind,key,value} of writes.reverse()){
    try{
     if(store.getItem(key)!==value){rollback=false;continue}
     if(original[kind]===null)store.removeItem(key);else store.setItem(key,original[kind]);
    }catch{rollback=false}
   }
   return rollback?'rolled-back':'partial';
  }
 }
 window.billfoldBackupData={maxBytes,keys,snapshot,read,file,parse,plan,same,apply};
})();
