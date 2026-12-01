(function(){
 document.documentElement.classList.add('js');
 var header=document.querySelector('.site-header');
 var btn=document.querySelector('.menu-btn');
 if(!header||!btn)return;
 var nav=document.getElementById('site-nav');
 function set(open){
 header.classList.toggle('open',open);
 btn.setAttribute('aria-expanded',open?'true':'false');
 }
 btn.addEventListener('click',function(){set(btn.getAttribute('aria-expanded')!=='true');});
 document.addEventListener('keydown',function(e){
 if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){set(false);btn.focus();}
 });
 document.addEventListener('click',function(e){
 if(!header.contains(e.target))set(false);
 });
 nav.addEventListener('click',function(e){if(e.target.closest('a'))set(false);});
})();
