document.documentElement.classList.add('js');
document.addEventListener('DOMContentLoaded',function(){
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function setOpen(open){
    nav.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){setOpen(!nav.classList.contains('open'));});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&nav.classList.contains('open')){setOpen(false);btn.focus();}
  });
  nav.addEventListener('click',function(e){if(e.target.tagName==='A')setOpen(false);});
  document.addEventListener('click',function(e){
    if(nav.classList.contains('open')&&!nav.contains(e.target)&&!btn.contains(e.target))setOpen(false);
  });
});
