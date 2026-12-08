(function(){
  document.documentElement.classList.add('js');
  var btn=document.querySelector('.menu-btn');
  var nav=document.getElementById('site-nav');
  if(!btn||!nav)return;
  function close(focus){
    nav.classList.remove('is-open');
    btn.setAttribute('aria-expanded','false');
    if(focus)btn.focus();
  }
  btn.addEventListener('click',function(){
    var open=nav.classList.toggle('is-open');
    btn.setAttribute('aria-expanded',open?'true':'false');
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&nav.classList.contains('is-open'))close(true);
  });
  nav.addEventListener('click',function(e){
    if(e.target.closest('a'))close(false);
  });
})();
