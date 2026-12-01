(function(){
  var header=document.querySelector('.site-header');
  var btn=document.querySelector('.menu-btn');
  var wrap=document.getElementById('site-nav');
  if(!header||!btn||!wrap)return;
  document.documentElement.classList.add('js');
  function set(open){
    wrap.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){set(btn.getAttribute('aria-expanded')!=='true');});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){set(false);btn.focus();}
  });
  wrap.addEventListener('click',function(e){if(e.target.tagName==='A')set(false);});
  document.addEventListener('click',function(e){
    if(!header.contains(e.target))set(false);
  });
})();
