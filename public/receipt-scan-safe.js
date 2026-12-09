'use strict';
(()=>{
const root = new URL('vendor/ocr/',document.baseURI);
let library;
function load(){
 if(window.Tesseract?.createWorker)return Promise.resolve(window.Tesseract);
 if(!library)library=new Promise((ok,bad)=>{
  const s=document.createElement('script');s.src=new URL('tesseract.min.js',root);
  s.onload=()=>window.Tesseract?.createWorker?ok(window.Tesseract):bad(new Error('OCR library not available'));
  s.onerror=()=>{s.remove();bad(new Error('Could not load the scanning engine'))};document.head.append(s);
 }).catch(e=>{library=null;throw e});
 return library;
}
const iso=(y,m,d)=>{
 if(y<100)y+=2000;
 if(y<1900||y>2199||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())return '';
 return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
};
const dateIn=s=>{
 let m=s.match(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/);
 if(m)return iso(+m[1],+m[2],+m[3]);
 m=s.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/);
 if(m)return iso(+m[3],+m[2],+m[1]);
 m=s.match(/\b(\d{1,2})[\s-]+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,\s-]+(\d{4}|\d{2})\b/i);
 if(m)return iso(+m[3],['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].slice(0,3).toLowerCase())+1,+m[1]);
 return '';
};
const timeIn=s=>{
 const m=s.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:\s*([ap])\.?m\.?)?\b/i);
 if(!m||m[3]&&(+m[1]>12||+m[1]===0))return '';
 const hour=m[3]?+m[1]%12+(m[3].toLowerCase()==='p'?12:0):+m[1];
 return String(hour).padStart(2,'0')+':'+m[2];
};
const amountIn=(line)=>{
 const m=line.match(/(?:^|[\s:=|])(?:₹\s*|INR\s*|Rs\.?\s*)?(-?\d[\d,]*(?:\s*\.\s*\d{1,2})?)\s*(?:\/-|₹|INR|Rs\.?)?\s*$/i);
 if(!m)return null;
 const n=Number(m[1].replace(/[\s,]/g,''));
 if(!Number.isFinite(n)||Math.abs(n)>10000000)return null;
 return {value:Math.round(n*100),label:line.slice(0,m.index).trim().replace(/[\s:=|]+$/,'')};
};
const header=/^(?:tax\s+invoice|gst\s+invoice|invoice\b|receipt\b|bill\b|date\b|time\b|gst(?:in)?\b|fssai\b|ph(?:one)?\b|tel\b|mob(?:ile)?\b|www\b|https?\b|address\b|cashier\b|customer\b|table\b|order\b|token\b|terminal\b|duplicate\b|original\b|item\b|description\b|qty\b|payment\b|balance\b)/i;
const after=/^(?:thank\b|visit\b|payment\b|cash\b|upi\b|card\b|change\b|balance\b|round(?:ing)?\b|txn\b|tender\b|amount\s+paid\b|you\s+saved\b|savings\b)/i;
const subtotal=/^(?:sub[\s-]*total|net\s+amount|taxable\s+(?:amount|value)|item\s+total|gross\s+amount|total\s+(?:items|qty|quantity))\b/i;
const sumLabel=[/^(?:grand\s*total|net\s+payable|amount\s+(?:due|payable)|total\s+payable|total\s+due|total\s+amount\s+due)\b/i,/^(?:total(?:\s+(?:incl(?:uding)?\.?\s+tax|amount|paid))?|bill\s+total|amount\s+paid)\s*[.:]*$/i];
const summaryTax=/^(?:total\s+(?:gst|tax(?:es)?)|tax\s+total|gst\s+total|total\s+tax\s+amount)\b/i;
const taxLabel=/^(?:(?:c|s|i|ut)?gst|tax(?:es)?|vat|cess)\b/i;
const discountLabel=/^(?:total\s+discount|discount|coupon|promo(?:tion)?|offer)\b/i;
const signedSavingsLabel=/^(?:(?:member(?:ship)?|loyalty|instant)\s+savings?|savings?)\s*[:.]?$/i;
const qtyHeading=/\b(?:qty|quantity|q‘ty|q'ty)\b/i;
const itemHeading=/\b(?:item|description|product|particulars)\b/i;
const quantityValue=s=>{
 const value=Number(s);
 return Number.isFinite(value)&&value>0&&value<=100000?value:null;
};
function itemFields(label,columns){
 let name=label.trim(),qty=null;
 const lead=name.match(/^(\d{1,6}(?:\.\d{1,3})?)\s*[×xX]\s+(.+)$/);
 const tail=name.match(/^(.+?)\s+[×xX]\s*(\d{1,6}(?:\.\d{1,3})?)$/);
 if(lead){qty=quantityValue(lead[1]);name=lead[2]}
 else if(tail){qty=quantityValue(tail[2]);name=tail[1]}
 else if(columns?.qtyFirst){
  const q=name.match(/^(\d{1,6}(?:\.\d{1,3})?)\s+(.+)$/);
  if(q){
   const item=columns.hasRate?q[2].match(/^(.+?)\s+(?:(?:₹|Rs\.?|INR)\s*)?\d[\d,]*(?:\s*\.\s*\d{1,2})?$/i)?.[1]:q[2];
   if(item&&/[A-Za-z]{2}/.test(item)&&quantityValue(q[1])!==null){qty=quantityValue(q[1]);name=item}
  }
 }else if(columns?.hasRate){
  const q=name.match(/^(.+?)\s+(\d{1,6}(?:\.\d{1,3})?)\s+(?:(?:₹|Rs\.?|INR)\s*)?\d[\d,]*(?:\.\d{1,2})?$/i);
  if(q){qty=quantityValue(q[2]);name=q[1]}
 }else if(columns){
  const q=name.match(/^(.+?)\s+(\d{1,6}(?:\.\d{1,3})?)$/);
  if(q){qty=quantityValue(q[2]);name=q[1]}
 }
 return {name:name.replace(/^\s*\d+[.)]\s+/,'').replace(/\s{2,}/g,' ').trim(),qty};
}
function parse(text){
 const lines=String(text||'').normalize('NFKC').replace(/\uFF0E/g,'.').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,250);
 const otherCurrency=/(?:[$€£]|\b(?:USD|EUR|GBP|CAD|AUD|AED|SGD)\b)\s*\d|\d\s*\b(?:USD|EUR|GBP|CAD|AUD|AED|SGD)\b/i.test(lines.join('\n'));
 const top=lines.slice(0,15), date=[...top.filter(l=>/\bdate\b/i.test(l)),...top,...lines].map(dateIn).find(Boolean)||'';
 const time=[...top.filter(l=>/\b(?:date|time)\b/i.test(l)),...top].map(timeIn).find(Boolean)||'';
 let merchant='';
 for(const s of top.slice(0,8)){
  if(header.test(s)||dateIn(s)||!/[A-Za-z]{2}/.test(s)||s.length>65||/@/.test(s)||/^(?:no[.:]?\s*)?\d/.test(s)||amountIn(s))continue;
  merchant=s.slice(0,65);break;
 }
 const items=[];let printed=null,totalRank=0,stopItems=false,taxTotal=null,taxParts=0,discount=0,discountTotal=null,columns=null;
 for(const s of lines){
  const qtyColumn=s.search(qtyHeading),itemColumn=s.search(itemHeading);
  if(qtyColumn>=0&&(itemColumn>=0||/\b(?:amount|rate|price|total)\b/i.test(s))){
   columns={qtyFirst:itemColumn>qtyColumn,hasRate:/\b(?:rate|unit\s*price|price\s*per)\b/i.test(s)};
   continue;
  }
  const a=amountIn(s);if(!a)continue;
  const rawLabel=a.label, label=rawLabel.replace(/^[^A-Za-z]+/,''), k=a.value;
  if(!label)continue;
  const summaryLabel=label.replace(/\s*[([]\s*(?:INR|₹|Rs\.?)\s*[)\]]\s*$/i,'').trim();
  const rank=sumLabel[0].test(summaryLabel)?2:sumLabel[1].test(summaryLabel)?1:0;
  if(rank&&k>=0){if(rank>=totalRank){printed=k;totalRank=rank}stopItems=true;continue}
  if(subtotal.test(label)){stopItems=true;continue}
  if(summaryTax.test(label)){taxTotal=Math.abs(k);continue}
  if(taxLabel.test(label)){taxParts+=Math.abs(k);continue}
  if(discountLabel.test(label)){if(/^total/i.test(label))discountTotal=Math.abs(k);else discount+=Math.abs(k);continue}
  // Apply explicitly negative savings before the final total, not footer savings notices.
  if(k<0&&totalRank===0&&signedSavingsLabel.test(label)){discount-=k;continue}
  if(signedSavingsLabel.test(label))continue;
  if(stopItems||header.test(label)||after.test(label)||dateIn(s)||label===merchant||k<0||items.length>=60)continue;
  const {name,qty}=itemFields(rawLabel,columns);
  if(!/[A-Za-z]{2}/.test(name))continue;
  items.push({name:name.slice(0,75),qty,cost:k,who:[0]});
 }
 return {receipt:{merchant,place:'',date,time,items,tax:taxTotal??taxParts,discount:discountTotal??discount,printed},otherCurrency};
}
async function scan(file,onProgress,signal){
 let worker,closed=false,terminated=false,rejectLimit,timer;
 const stop=()=>{
  closed=true;
  if(worker&&!terminated){terminated=true;Promise.resolve().then(()=>worker.terminate()).catch(()=>{})}
 };
 const aborted=()=>{stop();rejectLimit(new DOMException('Aborted','AbortError'))};
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const limit=new Promise((_,reject)=>{
  rejectLimit=reject;
  timer=setTimeout(()=>{stop();reject(new Error('Scan timed out'))},90000);
  signal?.addEventListener('abort',aborted,{once:true});
 });
 try{
  const run=(async()=>{
   try{
    const tess=await load();
    if(closed)throw new DOMException('Aborted','AbortError');
    worker=await tess.createWorker('eng',1,{
     workerPath:new URL('worker.min.js',root).href,
     corePath:new URL('core/',root).href,
     langPath:new URL('lang/',root).href,
     workerBlobURL:false,logger:m=>{if(!closed)onProgress?.(m)}
    });
    if(closed)throw new DOMException('Aborted','AbortError');
    await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
    if(closed)throw new DOMException('Aborted','AbortError');
    const {data}=await worker.recognize(file);
    return {text:data.text||'',confidence:data.confidence};
   }finally{stop()}
  })();
  return await Promise.race([run,limit]);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',aborted);stop()}
}
window.BillfoldScan={parse,scan};
})();
