'use strict';
(()=>{
 const model=window.billfoldBackupData;
 const $=s=>document.querySelector(s);
 const number=n=>new Intl.NumberFormat('en-IN').format(n);
 let incoming=null,prepared=null,generation=0,onRestore=()=>{};
 const tell=(text,error=false)=>{
  const note=$('#backup-status');if(!note)return;
  note.textContent=text;note.classList.toggle('warning',error);
 };
 function clear(){
  generation++;incoming=null;prepared=null;
  const pane=$('#backup-preview');if(pane){pane.hidden=true;pane.replaceChildren()}
  const input=$('#backup-file');if(input)input.value='';
 }
 function render(){
  clear();
  return '<section class="panel backup-page" aria-labelledby="backup-title">'+
   '<button type="button" class="quiet backup-back" id="backup-back">Back</button>'+
   '<h1 id="backup-title" tabindex="-1">Backup &amp; restore</h1>'+
   '<p>Move your SHARWTABLE data to another browser or keep a copy before clearing browser data.</p>'+
   '<div class="backup-grid">'+
   '<section class="component-block backup-card"><h2>Download a backup</h2><p>Includes saved receipts, split repayments, recurring bills and their payments, monthly budgets, and saved groups. Photos and unsaved receipts aren’t included.</p><div class="actions"><button type="button" class="primary" id="download-backup">Download backup</button></div><p class="meta">This file isn’t encrypted. Keep it somewhere private.</p></section>'+
   '<section class="component-block backup-card"><h2>Restore from a backup</h2><p>Choose a SHARWTABLE JSON file to preview what will be added. Existing records and budgets won’t be overwritten.</p><label for="backup-file">Backup file<input type="file" id="backup-file" accept=".json,application/json"></label></section></div>'+
   '<div id="backup-preview" class="component-block backup-preview" hidden></div>'+
   '<p id="backup-status" class="backup-status" role="status"></p></section>';
 }
 function showPreview(records){
  const pane=$('#backup-preview');if(!pane)return;
  const raw=model.snapshot(localStorage);
  const change=model.plan(model.read(raw),records);
  prepared={raw,change};
  const lines=Object.entries(change.stats).map(([label,count])=>'<tr><th scope="row">'+label+'</th><td>'+number(count.added)+'</td><td>'+number(count.skipped)+'</td></tr>').join('');
  const groupFull=change.stats['Saved groups'].full;
  pane.innerHTML='<h2 id="backup-review-title" tabindex="-1">Review restore</h2>'+
   '<p>'+ (change.added?'Ready to add '+number(change.added)+' '+(change.added===1?'entry.':'entries.'):'There’s no new data to add.')+' Existing entries stay as they are.</p>'+
   '<table aria-label="Restore preview"><thead><tr><th scope="col">Data</th><th scope="col">To add</th><th scope="col">Already here</th></tr></thead><tbody>'+lines+'</tbody></table>'+
   (groupFull?'<p class="meta">'+number(groupFull)+' '+(groupFull===1?'group won’t':'groups won’t')+' fit because SHARWTABLE can store up to 50 groups.</p>':'')+
   '<div class="actions"><button type="button" class="primary" id="confirm-restore"'+(change.added?'':' disabled')+'>Restore new data</button><button type="button" class="quiet" id="cancel-restore">Cancel</button></div>';
  pane.hidden=false;$('#backup-review-title')?.focus();
 }
 function download(){
  try{
   const backup=model.file(model.read(model.snapshot(localStorage)));
   const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});
   if(blob.size>model.maxBytes){tell('This backup is too large to download as one file.',true);return}
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='sharwtable-backup-'+backup.exportedAt.slice(0,10)+'.json';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   tell('Backup download started.');
  }catch{tell('Couldn’t read your saved data or start the download.',true)}
 }
 document.addEventListener('change',async e=>{
  if(e.target.id!=='backup-file')return;
  const selected=e.target.files?.[0];clear();const attempt=generation;
  if(!selected){tell('');return}
  if(selected.size>model.maxBytes){tell('Choose a SHARWTABLE backup smaller than 12 MB.',true);return}
  tell('Checking the backup…');
  try{
   const content=await selected.text();
   if(attempt!==generation||!$('#backup-preview'))return;
   incoming=model.parse(content);
  }catch(error){if(attempt===generation)tell(error.message||'Couldn’t read this backup.',true);return}
  try{showPreview(incoming);tell('')}
  catch{clear();tell('Couldn’t read your current browser data safely. Nothing was restored.',true)}
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='download-backup'){download();return}
  if(b.id==='cancel-restore'){clear();tell('Restore canceled. Nothing changed.');$('#backup-file')?.focus();return}
  if(b.id!=='confirm-restore'||!incoming||!prepared?.change.added)return;
  try{
   const {raw,change}=prepared;
   const result=model.apply(localStorage,raw,change);
   if(result==='changed'){showPreview(incoming);tell('Your browser data changed. Review the updated preview before restoring.',true);return}
   if(result==='rolled-back'){tell('Couldn’t save the backup. No changes were kept. Check available browser storage.',true);return}
   if(result==='partial'){clear();tell('The restore was interrupted and some data may have been added. Review your existing data before trying again.',true);return}
   clear();onRestore();tell('Restored '+number(change.added)+' '+(change.added===1?'entry.':'entries.')+' Existing data was kept.');$('#backup-file')?.focus();
  }catch{tell('Couldn’t complete the restore. Check browser storage and try again.',true)}
 });
 window.billfoldBackup={render,clear,configure:fn=>{onRestore=fn}};
})();
