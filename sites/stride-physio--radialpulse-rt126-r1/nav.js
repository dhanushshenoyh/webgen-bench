(function(){
  var header=document.querySelector('.site-header');
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!header||!btn||!nav)return;
  header.classList.add('js-nav');
  function close(focus){
    nav.classList.remove('open');
    btn.setAttribute('aria-expanded','false');
    if(focus)btn.focus();
  }
  btn.addEventListener('click',function(){
    var open=nav.classList.toggle('open');
    btn.setAttribute('aria-expanded',open?'true':'false');
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&nav.classList.contains('open')){close(true);}
  });
  document.addEventListener('click',function(e){
    if(nav.classList.contains('open')&&!header.contains(e.target)){close(false);}
  });
  nav.addEventListener('click',function(e){
    if(e.target.tagName==='A'){close(false);}
  });
  window.addEventListener('resize',function(){
    if(window.innerWidth>760){close(false);}
  });
})();
