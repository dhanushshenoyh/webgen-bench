(function(){
  document.documentElement.classList.add('js');
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function set(open){
    nav.classList.toggle('is-open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){set(btn.getAttribute('aria-expanded')!=='true');});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){set(false);btn.focus();}
  });
  nav.addEventListener('click',function(e){if(e.target.closest('a'))set(false);});
  window.matchMedia('(min-width:60.01rem)').addEventListener('change',function(){set(false);});
})();
