(function(){
  document.documentElement.classList.add('js');
  function init(){
    var btn=document.querySelector('.nav-toggle');
    var nav=document.getElementById('site-nav');
    if(!btn||!nav)return;
    function set(open){
      nav.classList.toggle('open',open);
      btn.setAttribute('aria-expanded',open?'true':'false');
    }
    btn.addEventListener('click',function(){set(!nav.classList.contains('open'));});
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&nav.classList.contains('open')){set(false);btn.focus();}
    });
    nav.addEventListener('click',function(e){if(e.target.tagName==='A')set(false);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
