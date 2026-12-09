'use strict';
(()=>{
 const $=s=>document.querySelector(s);
 let promptEvent=null, installedDuringVisit=false;
 const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 if(navigator.standalone===true)document.documentElement.setAttribute('data-ios-home-screen','');
 function update(){
  const trigger=$('#open-install'), install=$('#install-native');
  if(trigger)trigger.hidden=standalone()||installedDuringVisit;
  if(install)install.hidden=!promptEvent||standalone()||installedDuringVisit;
 }
 const color=()=>$('#billfold-theme-color')?.setAttribute('content',document.documentElement.dataset.theme==='dark'?'#1e1410':'#fff5e8');
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;update()});
 window.addEventListener('appinstalled',()=>{
  installedDuringVisit=true;promptEvent=null;update();
  const p=$('#install-status');if(p)p.textContent='SHARWTABLE was added to your device.';
 });
 document.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.id==='open-install'){$('#install-dialog')?.showModal();return}
  if(b.id!=='install-native'||!promptEvent)return;
  const prompt=promptEvent,status=$('#install-status');promptEvent=null;update();
  try{
   await prompt.prompt();
   const choice=await prompt.userChoice;
   if(status&&!installedDuringVisit)status.textContent=choice.outcome==='accepted'?'Install request accepted.':'Nothing was installed. You can use your browser menu to try again.';
  }catch{if(status)status.textContent='Use your browser menu to add SHARWTABLE to your Home Screen.'}
 });
 color();update();
 new MutationObserver(color).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/billfold-sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});
 }
})();
