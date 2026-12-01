(function(){
  document.documentElement.classList.add('js');
  var btn=document.querySelector('.nav-toggle');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function setOpen(o){
    nav.classList.toggle('is-open',o);
    btn.setAttribute('aria-expanded',o?'true':'false');
  }
  btn.addEventListener('click',function(){setOpen(btn.getAttribute('aria-expanded')!=='true');});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){setOpen(false);btn.focus();}
  });
  nav.addEventListener('click',function(e){if(e.target.tagName==='A')setOpen(false);});
})();
