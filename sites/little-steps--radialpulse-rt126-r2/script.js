(function(){
  document.documentElement.classList.add('js');
  var btn=document.querySelector('.nav-toggle');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function setOpen(open){
    nav.classList.toggle('is-open',open);
    btn.setAttribute('aria-expanded',open?'true':'false');
  }
  btn.addEventListener('click',function(){setOpen(btn.getAttribute('aria-expanded')!=='true');});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&btn.getAttribute('aria-expanded')==='true'){setOpen(false);btn.focus();}
  });
  document.addEventListener('click',function(e){
    if(btn.getAttribute('aria-expanded')==='true'&&!nav.contains(e.target)&&!btn.contains(e.target)){setOpen(false);}
  });
  var mq=window.matchMedia('(min-width:821px)');
  var onChange=function(){if(mq.matches)setOpen(false);};
  if(mq.addEventListener)mq.addEventListener('change',onChange);
})();
