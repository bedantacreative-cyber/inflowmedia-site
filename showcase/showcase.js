/* SHOWCASE: builds the sections and cards from CATEGORIES + VIDEOS (in index.html),
   filters by category (also via the URL, e.g. /showcase#launch), and plays videos
   in a player with previous / next. */
(function () {
  const main = document.getElementById('work');
  const chips = document.getElementById('chips');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const cats = CATEGORIES.filter(c => VIDEOS.some(v => v.cat === c.id));

  /* Header counts */
  const short = VIDEOS.filter(v => v.cat.startsWith('shorts')).length;
  document.getElementById('cnt').innerHTML =
    `<span><b>${VIDEOS.length}</b>videos</span><span><b>${cats.length}</b>categories</span><span><b>${short}</b>short form</span>`;

  /* Sections and cards */
  let order = [];
  cats.forEach((c, ci) => {
    const list = VIDEOS.filter(v => v.cat === c.id);
    const shapes = ['wide', 'tall'].filter(s => list.some(v => v.shape === s));
    const sec = document.createElement('section');
    sec.className = 'cat'; sec.id = c.id; sec.dataset.cat = c.id;
    sec.innerHTML = `<div class="cat-hd"><div><span>${String(ci + 1).padStart(2, '0')} · ${list.length} video${list.length > 1 ? 's' : ''}</span><h2>${esc(c.name)}</h2></div><p>${esc(c.blurb || '')}</p></div>` +
      shapes.map(s => `<div class="grid ${s}">${list.filter(v => v.shape === s).map(v => {
        const i = VIDEOS.indexOf(v);
        return `<button type="button" class="v ${s}" data-i="${i}" aria-label="Play ${esc(v.title)}">` +
          (v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" decoding="async">` : '') +
          `<span class="v-play" aria-hidden="true"></span><span class="v-cap"><b>${esc(v.title)}</b>${v.note ? `<small>${esc(v.note)}</small>` : ''}</span></button>`;
      }).join('')}</div>`).join('');
    main.appendChild(sec);
  });

  /* Category chips */
  const all = [{id: 'all', name: 'All', n: VIDEOS.length}].concat(cats.map(c => ({id: c.id, name: c.name, n: VIDEOS.filter(v => v.cat === c.id).length})));
  chips.innerHTML = all.map(c => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="false">${esc(c.name)} <small>${c.n}</small></button>`).join('');
  function filter(id, scroll) {
    const valid = all.some(c => c.id === id) ? id : 'all';
    chips.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === valid)));
    main.querySelectorAll('.cat').forEach(s => { s.hidden = valid !== 'all' && s.dataset.cat !== valid; });
    order = [...main.querySelectorAll('.cat:not([hidden]) .v')].map(b => +b.dataset.i);
    reveal();
    if (scroll) document.querySelector('.bar').scrollIntoView({behavior: 'smooth'});
  }
  chips.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    history.replaceState(null, '', b.dataset.cat === 'all' ? location.pathname : '#' + b.dataset.cat);
    filter(b.dataset.cat, true);
  });

  /* Cards rise in as they scroll into view */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), {rootMargin: '0px 0px -8% 0px'}) : null;
  function reveal() {
    main.querySelectorAll('.cat:not([hidden]) .v:not(.in)').forEach((v, k) => {
      v.style.transitionDelay = (k % 5) * 60 + 'ms';
      io ? io.observe(v) : v.classList.add('in');
    });
  }

  /* Player */
  const lb = document.getElementById('lb'), box = document.getElementById('lbBox'), frame = document.getElementById('lbFrame'), ttl = document.getElementById('lbTtl');
  let cur = -1, opener = null;
  const url = src => {
    const [p, id] = src.split(':');
    if (p === 'gumlet') return `https://play.gumlet.io/embed/${id}?autoplay=true&preload=true`;
    if (p === 'youtube') return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`;
    return `https://fast.wistia.net/embed/iframe/${id}?autoPlay=true&playerColor=0E1628&doNotTrack=true`;
  };
  function play(i) {
    const v = VIDEOS[i]; cur = i;
    box.className = 'lb-box ' + v.shape;
    frame.src = url(v.src);
    ttl.innerHTML = `${esc(v.title)}${v.note ? `<small>${esc(v.note)}</small>` : ''}`;
    const k = order.indexOf(i);
    document.getElementById('lbPrev').hidden = k <= 0;
    document.getElementById('lbNext').hidden = k < 0 || k >= order.length - 1;
  }
  function open(i, from) {
    opener = from; play(i);
    lb.classList.add('on'); lb.setAttribute('aria-hidden', 'false'); document.body.classList.add('lb-open');
    document.getElementById('lbX').focus({preventScroll: true});
  }
  function close() {
    lb.classList.remove('on'); lb.setAttribute('aria-hidden', 'true'); document.body.classList.remove('lb-open');
    frame.src = 'about:blank'; cur = -1;
    if (opener) opener.focus({preventScroll: true});
  }
  const step = d => { const k = order.indexOf(cur) + d; if (k >= 0 && k < order.length) play(order[k]); };
  main.addEventListener('click', e => { const b = e.target.closest('.v'); if (b) open(+b.dataset.i, b); });
  document.getElementById('lbX').addEventListener('click', close);
  document.getElementById('lbPrev').addEventListener('click', () => step(-1));
  document.getElementById('lbNext').addEventListener('click', () => step(1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  addEventListener('keydown', e => {
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });

  filter(location.hash.slice(1) || 'all', false);
  addEventListener('hashchange', () => filter(location.hash.slice(1) || 'all', false));
})();
