'use strict';
(()=>{
const dateOK=s=>/^(?:19\d{2}|[2-9]\d{3})-\d\d-\d\d$/.test(s)&&s<='9998-12-31'&&(()=>{
 const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===s;
})();
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const iso=(y,m,d)=>[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
function readDate(line){
 const yearFirst=line.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
 const dayFirst=line.match(/\b(\d{1,2})\s+([a-z]{3,9})\.?\s+(\d{4})\b/i);
 const monthFirst=line.match(/\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/i);
 const numeric=line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
 const month=s=>months.indexOf(s.slice(0,3).toLowerCase())+1;
 const value=yearFirst?iso(yearFirst[1],+yearFirst[2],+yearFirst[3]):
 dayFirst?iso(dayFirst[3],month(dayFirst[2]),+dayFirst[1]):
 monthFirst?iso(monthFirst[3],month(monthFirst[1]),+monthFirst[2]):
 numeric&&+numeric[1]>12?iso(numeric[3],+numeric[2],+numeric[1]):
 numeric&&+numeric[2]>12?iso(numeric[3],+numeric[1],+numeric[2]):'';
 return dateOK(value)?value:'';
}
function parse(raw){
 const lines=String(raw).slice(0,16000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const dates=new Set(), amounts=new Set(), plans=new Set(), names=new Set();
 const foreign=/(?:[$€£¥]|\b(?:USD|EUR|GBP|AUD|CAD|JPY)\b)/i;
 for(const [i,line] of lines.entries()){
  const dateLabel=/^(?:(?:next\s+)?(?:renewal|billing|payment|charge|due)\s+date|next\s+(?:payment|charge|billing|renewal)|renews?(?:\s+on)?|due\s+on|auto[- ]renews?\s+on)\b/i;
  const datePrefix=dateLabel.exec(line);
  if(datePrefix){
   const tail=line.slice(datePrefix[0].length).replace(/^\s*[:–-]\s*/,'').trim();
   const due=readDate(tail||lines[i+1]||'');if(due)dates.add(due);
  }
  const amountLabel=/^(?:(?:next|renewal|recurring)\s+(?:charge|payment|price|amount)|(?:subscription|plan)\s+(?:price|cost)|(?:amount\s+due|price))\b/i;
  const priceLine=amountLabel.test(line)&&!/[\d₹]/.test(line)?line+' '+(lines[i+1]||''):line;
  if(!foreign.test(priceLine)){
   const rupee=/(?:₹|\bINR\b|\bRs\.?)\s*((?:\d{1,3}(?:,\d{2,3})+,\d{3}|\d{1,3},\d{3}|\d+)(?:\.\d{1,2})?)(?![\d,.])/i;
   const amount=rupee.exec(priceLine);
   // Require renewal context, not a previous transaction, discount, or trial offer.
   if(amount&&(amountLabel.test(line)||/\/\s*(?:mo(?:nth)?|yr|year|wk|week)\b|\bper\s+(?:month|year|week)\b/i.test(priceLine))&&!/\b(?:trial|save|off|discount|paid|was)\b/i.test(priceLine)){
    const n=Number(amount[1].replaceAll(',',''));if(n>0&&n<=1e6)amounts.add(n);
   }
  }
  if(!/\b(?:trial|discount|offer|paid)\b/i.test(line)){
   if(/\bmonthly\b|\/\s*mo(?:nth)?\b|\bper\s+month\b/i.test(line))plans.add('monthly');
   if(/\b(?:annual(?:ly)?|yearly)\b|\/\s*(?:yr|year)\b|\bper\s+year\b/i.test(line))plans.add('yearly');
   if(/\bweekly\b|\/\s*(?:wk|week)\b|\bper\s+week\b/i.test(line))plans.add('weekly');
  }
  const name=/^(?:subscription(?:\s+name)?|service|bill\s+name|provider)\s*:\s*(.{1,70})$/i.exec(line)?.[1];
  if(name&&/[a-z]/i.test(name)&&!/[\d]{4}|[@₹]/.test(name))names.add(name);
 }
 // Multiple values or unclear dates should never be picked silently.
 const only=s=>s.size===1?[...s][0]:'';
 const heading=lines[0]||'';
 const headingName=dates.size===1&&amounts.size===1&&/^[\p{L}][\p{L} &+.'’-]{1,44}$/u.test(heading)
  &&!/\b(?:subscription|billing|payment|manage|plan|receipt|order|account|settings|renewal|details|membership|invoice|active|next|trial|confirmation|thank|cancel)\b/i.test(heading)?heading:'';
 return {name:names.size?only(names):headingName,amount:only(amounts),frequency:only(plans),due:only(dates)};
}
const clean=s=>String(s).replaceAll('\\','\\\\').replace(/[\r\n]+/g,'\\n').replace(/[,;]/g,'\\$&').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'');
function fold(s){
 let line='',size=0;const enc=new TextEncoder();
 for(const c of s){const bytes=enc.encode(c).length;if(size+bytes>75){line+='\r\n ';size=1}line+=c;size+=bytes}
 return line;
}
function calendar(b,review=false,now=new Date()){
 const title=(review?'Review or cancel: ':'Pay: ')+b.name;
 const date=b.due.replaceAll('-','');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SHARWTABLE//Bill reminders//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',
  'UID:'+String(b.id).replace(/[^a-z\d-]/gi,'')+'-'+date+'@billfold','DTSTAMP:'+now.toISOString().replace(/[-:]|\.\d{3}/g,''),
  'DTSTART:'+date+'T090000','DURATION:PT15M','TRANSP:TRANSPARENT','SUMMARY:'+clean(title),
  'DESCRIPTION:'+clean('Expected charge: INR '+(b.amount/100).toFixed(2)+'. This reminder is for the next due date only.'),
  'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-P1D','DESCRIPTION:'+clean(title+' tomorrow'),'END:VALARM','END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
window.billfoldBillIntake={parse,calendar};
})();
