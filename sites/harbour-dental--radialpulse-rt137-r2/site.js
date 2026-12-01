(function () {
  document.documentElement.classList.add('js');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    var close = function (focus) {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      if (focus) toggle.focus();
    };
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) close(true);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) close(false);
    });
  }
  var rows = document.querySelectorAll('[data-days]');
  if (rows.length && window.Intl) {
    try {
      var day = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date()).toLowerCase();
      rows.forEach(function (r) {
        if (r.getAttribute('data-days').split(',').indexOf(day) > -1) r.classList.add('is-today');
      });
    } catch (err) {}
  }
})();
