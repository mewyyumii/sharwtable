'use strict';
(()=>{
 const validAmount=a=>Number.isSafeInteger(a)&&a>=0;
 const known=rows=>Array.isArray(rows)&&rows.length>=1&&rows.length<=7&&rows.every(row=>row&&typeof row.name==='string'&&row.name.trim()&&validAmount(row.amount));
 function remaining(record){
  if(!known(record?.shares))return validAmount(record?.owed)?record.owed:0;
  return record.shares.reduce((sum,row)=>sum+(row.paid===true?0:row.amount),0);
 }
 function toggle(rows,index){
  if(!known(rows)||!Number.isInteger(index)||!rows[index]?.amount)return null;
  return rows.map((row,i)=>i===index?{...row,paid:row.paid!==true}:row);
 }
 function retain(next,previous){
  return next.map((row,i)=>{
   const old=known(previous)?previous[i]:null;
   return {...row,paid:row.amount>0&&old?.name===row.name&&old.amount===row.amount&&old.paid===true};
  });
 }
 window.billfoldRepayments={known,remaining,toggle,retain};
})();
