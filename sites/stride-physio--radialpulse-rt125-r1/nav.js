(function(){
  var header=document.querySelector('.site-header');
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!header||!btn||!nav)return;
  header.classList.add('nav-ready');
  document.body.classList.add('nav-ready');
  function setOpen(open){
    nav.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){setOpen(btn.getAttribute('aria-expanded')!=='true');});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){setOpen(false);btn.focus();}
  });
  nav.addEventListener('click',function(e){if(e.target.tagName==='A')setOpen(false);});
  document.addEventListener('click',function(e){
    if(!header.contains(e.target))setOpen(false);
  });
})();
