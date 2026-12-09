'use strict';
(()=>{
 const key='billfold-saved-groups-v1', maxGroups=50;
 const clean=value=>typeof value==='string'?value.normalize('NFKC').replace(/\s+/g,' ').trim():'';
 const fold=value=>clean(value).toLocaleLowerCase('en-IN');
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let onApply=()=>{}, selected='', pendingRemoval='';
 const find=(groups,id)=>groups.find(group=>group.id===id);
 function namesFrom(text){return String(text??'').split(/[,\n]/).map(clean).filter(Boolean)}
 function checkFriends(friends){
  if(!Array.isArray(friends)||friends.length<1||friends.length>7)return 'Enter 1 to 7 friends.';
  if(friends.some(name=>!clean(name)||clean(name).length>30))return 'Use a name of up to 30 characters for each friend.';
  if(friends.some(name=>fold(name)==='you'))return 'Leave yourself out. SHARWTABLE already includes you.';
  if(new Set(friends.map(fold)).size!==friends.length)return 'Use a different name for each friend.';
  return '';
 }
 function load(){
  try{
   const raw=JSON.parse(localStorage.getItem(key)||'[]');
   if(!Array.isArray(raw))return [];
   const ids=new Set(),names=new Set(),groups=[];
   for(const row of raw){
    if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(row.id)||
       !clean(row.name)||clean(row.name).length>40||checkFriends(row.friends)||ids.has(row.id)||names.has(fold(row.name)))continue;
    groups.push({id:row.id,name:clean(row.name),friends:row.friends.map(clean)});
    ids.add(row.id);names.add(fold(row.name));
    if(groups.length>=maxGroups)break;
   }
   return groups;
  }catch{return []}
 }
 function save(groups){
  try{localStorage.setItem(key,JSON.stringify(groups));return true}catch{return false}
 }
 function create(name,text){
  const groupName=clean(name),friends=namesFrom(text),groups=load();
  if(!groupName||groupName.length>40)return {error:'Enter a group name of up to 40 characters.'};
  const error=checkFriends(friends);
  if(error)return {error};
  if(groups.some(group=>fold(group.name)===fold(groupName)))return {error:'That group name is already in use.'};
  if(groups.length>=maxGroups)return {error:'Remove a saved group before adding another.'};
  const id=globalThis.crypto?.randomUUID?.()??('group-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  const group={id,name:groupName,friends};
  if(!save([...groups,group]))return {error:'Couldn’t save this group in your browser.'};
  return {group};
 }
 function confirmText(group){
  return '<div class="saved-groups-confirm"><p>Remove <strong>'+esc(group.name)+'</strong>? This won’t change saved splits.</p><div class="actions"><button type="button" class="secondary" id="confirm-remove-group">Remove group</button><button type="button" class="quiet" id="cancel-remove-group">Cancel</button></div></div>';
 }
 function markup(groups){
  const group=find(groups,selected),removal=group&&pendingRemoval===group.id;
  return '<div class="saved-groups-header"><h2 id="saved-groups-title">Saved groups</h2><p class="meta">Reuse the same people on a new split.</p></div>'+
   (groups.length?'<div class="saved-groups-picker"><label for="saved-group-select">Choose a saved group</label><div class="saved-groups-controls"><select id="saved-group-select"><option value="">Choose a group</option>'+groups.map(entry=>'<option value="'+esc(entry.id)+'"'+(entry.id===selected?' selected':'')+'>'+esc(entry.name)+'</option>').join('')+'</select><button type="button" class="secondary" id="apply-saved-group"'+(!group?' disabled':'')+'>Apply group</button><button type="button" class="quiet" id="remove-saved-group"'+(!group?' disabled':'')+'>Remove group</button></div>'+(group?'<p class="meta saved-groups-members">Friends: '+esc(group.friends.join(', '))+'</p>':'')+'</div>':'')+
   (removal?confirmText(group):'')+
   '<details id="new-saved-group"><summary>Add a group</summary><form id="create-saved-group"><div class="fields saved-groups-fields"><label for="saved-group-name">Group name<input id="saved-group-name" name="groupName" required maxlength="40" placeholder="e.g. Roommates"></label><label for="saved-group-friends">Friends (comma-separated)<input id="saved-group-friends" name="friends" required maxlength="260" autocomplete="off" placeholder="e.g. Asha, Ravi" aria-describedby="saved-groups-hint"></label></div><p class="meta" id="saved-groups-hint">Add up to 7 friends. You’re already included.</p><div class="actions"><button type="submit" class="secondary">Save group</button></div></form></details>';
 }
 function render(){
  return '<section id="saved-groups" class="component-block saved-groups" aria-labelledby="saved-groups-title"><div id="saved-groups-body">'+markup(load())+'</div><p id="saved-groups-status" role="status" class="meta"></p></section>';
 }
 function renderPicker(){
  const body=document.querySelector('#saved-groups-body');
  if(body)body.innerHTML=markup(load());
 }
 function tell(message){
  const status=document.querySelector('#saved-groups-status');
  if(status)status.textContent=message;
 }
 document.addEventListener('submit',event=>{
  const form=event.target;
  if(form.id!=='create-saved-group'||!form.closest('#saved-groups'))return;
  event.preventDefault();
  const values=new FormData(form);
  const {error,group}=create(values.get('groupName'),values.get('friends'));
  if(error){tell(error);return}
  selected=group.id;pendingRemoval='';
  renderPicker();tell('Group saved. Choose Apply group to use it on this split.');
  document.querySelector('#apply-saved-group')?.focus();
 });
 document.addEventListener('change',event=>{
  const control=event.target;
  if(control.id!=='saved-group-select'||!control.closest('#saved-groups'))return;
  selected=control.value;pendingRemoval='';
  renderPicker();tell('');
  document.querySelector('#saved-group-select')?.focus();
 });
 document.addEventListener('click',event=>{
  const button=event.target.closest?.('#saved-groups button');
  if(!button)return;
  const groups=load(),group=find(groups,selected);
  if(button.id==='apply-saved-group'&&group){
   pendingRemoval='';onApply([...group.friends],group.name);
   document.querySelector('#apply-saved-group')?.focus({preventScroll:true});
  }else if(button.id==='remove-saved-group'&&group){
   pendingRemoval=group.id;renderPicker();tell('');
   document.querySelector('#cancel-remove-group')?.focus();
  }else if(button.id==='cancel-remove-group'){
   pendingRemoval='';renderPicker();tell('');
   document.querySelector('#remove-saved-group')?.focus();
  }else if(button.id==='confirm-remove-group'&&group&&pendingRemoval===group.id){
   if(!save(groups.filter(entry=>entry.id!==group.id))){tell('Couldn’t remove this group from your browser.');return}
   selected='';pendingRemoval='';renderPicker();tell('Group removed. Saved splits are unchanged.');
   document.querySelector('#saved-group-select, #new-saved-group summary')?.focus();
  }
 });
 window.billfoldGroups={render,configure:callback=>{if(typeof callback==='function')onApply=callback}};
})();
