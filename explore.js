/* ============================================================
   EXPLORE: pages written onto the 3D sky.
   Hash routes: #explore (services)  #clients  #launch  #founders  #podcast
   Each page sets the scene (sky3d.js): its time of day, the TV channel,
   and the camera glides the computer beside the text.
   ============================================================ */
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ov = document.getElementById('ov');
  if (!ov) return;
  const scroller = ov.querySelector('.ov-scroll');
  const film = document.getElementById('film');
  const filmFrame = film.querySelector('iframe');
  const VIEWS = ['explore', 'clients', 'launch', 'founders', 'podcast'];
  const TAB = {explore: 'services', launch: 'services', founders: 'services', podcast: 'services', clients: 'clients'};
  let current = null, opener = null;
  const HOME = {tod: .16, tv: ['mark', 'views', 'videos', 'clients'], focus: false};
  const SCENE = {
    explore:  {tod: .42, tv: ['launch', 'founders', 'podcast'], focus: true},
    launch:   {tod: .4,  tv: 'launch',   focus: true},
    founders: {tod: .06, tv: 'founders', focus: true},
    podcast:  {tod: .82, tv: 'podcast',  focus: true},
    clients:  {tod: .55, tv: 'clients',  focus: true}
  };
  function sky(d) { window.__skyMode = d; dispatchEvent(new CustomEvent('sky:mode', {detail: d})); }

  function route() {
    const id = location.hash.slice(1);
    const view = VIEWS.includes(id) ? id : null;
    const was = current;
    current = view;
    document.body.classList.toggle('ov-open', !!view);
    ov.setAttribute('aria-hidden', String(!view));
    sky(view ? SCENE[view] : HOME);
    if (!view) {
      closeFilm();
      if (was && opener) opener.focus({preventScroll: true});
      return;
    }
    if (!was) { opener = document.activeElement; scrollTo({top: 0, behavior: 'instant'}); }   // keep the sky behind the glass
    ov.dataset.view = view;
    ov.querySelectorAll('.ov-view').forEach(v => v.classList.toggle('on', v.dataset.view === view));
    ov.querySelectorAll('.ov-tab').forEach(t => t.setAttribute('aria-current', t.dataset.tab === TAB[view] ? 'page' : 'false'));
    if (view !== was) {
      scroller.scrollTop = 0;
      const h = ov.querySelector(`.ov-view[data-view="${view}"] h1, .ov-view[data-view="${view}"] h2`);
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({preventScroll: true}); }
    }
  }
  function close() {
    if (location.hash) history.pushState('', '', location.pathname + location.search);
    route();
  }

  addEventListener('hashchange', route);
  ov.querySelector('.ov-x').addEventListener('click', close);
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (film.classList.contains('on')) closeFilm(); else if (current) close();
  });

  /* Pointing at a service previews it: the sky and the TV follow */
  ov.querySelectorAll('.svc a').forEach(a => {
    const k = a.getAttribute('href').slice(1);
    const on = () => sky({...SCENE[k], focus: true});
    a.addEventListener('mouseenter', on); a.addEventListener('focus', on);
  });
  ov.querySelector('.svc')?.addEventListener('mouseleave', () => { if (current === 'explore') sky(SCENE.explore); });

  /* In-page jumps inside a service page */
  ov.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
    const t = ov.querySelector(`.ov-view.on #${a.dataset.jump}`);
    if (t) { e.preventDefault(); t.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'}); }
  }));

  /* FAQ: one answer open at a time */
  ov.querySelectorAll('.faq').forEach(list => list.addEventListener('toggle', e => {
    if (e.target.open) list.querySelectorAll('details').forEach(d => { if (d !== e.target) d.open = false; });
  }, true));

  /* Film player: loads only when someone asks to watch */
  let filmReturn = null;
  const filmUrl = (p, id) => p === 'gumlet'
    ? `https://play.gumlet.io/embed/${id}?autoplay=true&preload=true`
    : `https://fast.wistia.net/embed/iframe/${id}?autoPlay=true&playerColor=0E1628&doNotTrack=true`;
  document.querySelectorAll('[data-film]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const [p, id] = b.dataset.film.split(':');
    filmReturn = b;
    filmFrame.src = filmUrl(p, id);
    film.querySelector('.film-ttl').textContent = b.dataset.title || '';
    film.classList.add('on'); film.setAttribute('aria-hidden', 'false');
    film.querySelector('.film-x').focus({preventScroll: true});
  }));
  function closeFilm() {
    if (!film.classList.contains('on')) return;
    film.classList.remove('on'); film.setAttribute('aria-hidden', 'true');
    filmFrame.src = 'about:blank';
    if (filmReturn) filmReturn.focus({preventScroll: true});
  }
  film.querySelector('.film-x').addEventListener('click', closeFilm);
  film.addEventListener('click', e => { if (e.target === film) closeFilm(); });

  route();
})();
