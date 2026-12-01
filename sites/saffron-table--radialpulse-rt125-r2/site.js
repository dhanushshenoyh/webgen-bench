(function () {
  var d = document;
  d.documentElement.classList.add('js');
  var b = d.querySelector('.nav-toggle');
  var n = d.getElementById('site-nav');
  if (!b || !n) return;
  function set(open) {
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    n.classList.toggle('open', open);
  }
  b.addEventListener('click', function () {
    set(b.getAttribute('aria-expanded') !== 'true');
  });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && n.classList.contains('open')) {
      set(false);
      b.focus();
    }
  });
  n.addEventListener('click', function (e) {
    if (e.target.closest('a')) set(false);
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 800) set(false);
  });
})();
