'use strict';
(()=>{
 const key='billfold-theme', root=document.documentElement;
 function valid(value){return value==='light'||value==='dark'}
 let current='light';
 try{const saved=localStorage.getItem(key);if(valid(saved))current=saved}catch{}
 function show(theme,save){
  if(!valid(theme))return;
  current=theme;root.dataset.theme=theme;
  document.querySelectorAll('[data-color-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.colorChoice===theme)));
  if(save)try{localStorage.setItem(key,theme)}catch{}
 }
 show(current,false);
 document.addEventListener('DOMContentLoaded',()=>{
  show(current,false);
  document.querySelectorAll('[data-color-choice]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.colorChoice,true)));
 });
})();
