(function(){
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function set(open){
    nav.classList.toggle('is-open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){set(!nav.classList.contains('is-open'));});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&nav.classList.contains('is-open')){set(false);btn.focus();}
  });
  nav.addEventListener('click',function(e){if(e.target.tagName==='A')set(false);});
  window.matchMedia('(min-width:901px)').addEventListener('change',function(){set(false);});
})();
