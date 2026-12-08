(function(){
var d=document;d.documentElement.classList.add('js');
var btn=d.querySelector('.nav-toggle'),nav=d.getElementById('site-nav');
if(!btn||!nav)return;
function set(o){nav.classList.toggle('open',o);btn.setAttribute('aria-expanded',o?'true':'false');}
btn.addEventListener('click',function(){set(!nav.classList.contains('open'));});
d.addEventListener('keydown',function(e){if(e.key==='Escape'&&nav.classList.contains('open')){set(false);btn.focus();}});
nav.addEventListener('click',function(e){if(e.target.closest('a'))set(false);});
window.addEventListener('resize',function(){if(window.innerWidth>860)set(false);});
})();
