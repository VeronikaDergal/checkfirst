(() => {
  'use strict';
  const source = document.getElementById('source');
  const story = document.getElementById('story');
  const game = document.getElementById('game');
  if (!story || !game) return; // the plain story stays on the page

  const part = (root, name) => root.querySelector(`[data-part="${name}"]`);
  const filled = el => !!el && el.textContent.trim() !== '';
  const stops = [...story.querySelectorAll('[data-stop]')].map(el => ({
    id: el.dataset.stop,
    el, name: el.dataset.name, final: el.hasAttribute('data-final'), done: false, stage: 0, rating: 0,
  }));
  const scored = stops.filter(s => !s.final);
  const track = (name, props) => { if (window.track) window.track(name, props); };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 820px)');
  const live = document.getElementById('live');
  let at = 0.03;      // where the traveller stands, as a share of the path
  let sewn = 0.03;    // how much of the path is drawn
  let here = -1;      // the question the traveller is standing at, if any
  let walk = 0;       // increases to cancel an old walk
  let cleanup = null; // removes the map's layout listener

  // Story text is copied as nodes, so links added to content.html keep working.
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'html') el.innerHTML = v; // only for the drawings below
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    el.append(...kids.filter(k => k != null));
    return el;
  }
  const copy = (el, tag = 'p', attrs) => h(tag, attrs, ...[...el.childNodes].map(n => n.cloneNode(true)));
  const say = text => { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 60); };

  /* ---------- drawings ---------- */
  // Every player shares this body, so all are the same size and build.
  const SKIN = '#f3cdae';
  function person(o) {
    const skin = o.skin || SKIN, arm = o.tee ? skin : o.arms || o.top;
    const limb = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
    const edge = o.edge ? ` stroke="${o.edge}" stroke-width="1" stroke-linejoin="round"` : '';
    return `<svg viewBox="0 0 60 96" aria-hidden="true">${o.back || ''}
      <g class="leg"><path d="M20.500 62h9v26h-8z" fill="${o.legs}"/><path d="M18 87h11.500v5H17c0-3 0-4 1-5z" fill="#2b2a33"/></g>
      <g class="leg b"><path d="M30.500 62h9l-1 26h-8z" fill="${o.legs}"/><path d="M30.500 87H42c1 1 1 2 1 5H30.500z" fill="#2b2a33"/></g>
      <path d="M20 59h20l.5 8H19.500z" fill="${o.legs}"/>
      ${o.edge && !o.tee ? limb('M19.500 42L13 60', o.edge, 9) + limb('M40.500 42L47 60', o.edge, 9) : ''}
      ${limb('M19.500 42L13 60', arm, 7)}${limb('M40.500 42L47 60', arm, 7)}
      ${o.tee && o.edge ? limb('M19.500 42L17.300 49', o.edge, 9) + limb('M40.500 42L42.700 49', o.edge, 9) : ''}
      ${o.tee ? limb('M19.500 42L17.300 49', o.top, 7) + limb('M40.500 42L42.700 49', o.top, 7) : ''}
      <path d="M22 37h16l5 5-2 21H19l-2-21z" fill="${o.top}"${edge}/>${o.front || ''}
      <circle cx="12.500" cy="63" r="3" fill="${skin}"/><circle cx="47.500" cy="63" r="3" fill="${skin}"/>
      <path d="M27 31h6v8q-3 2.500-6 0z" fill="${skin}"/>
      <circle cx="30" cy="23" r="11.500" fill="${skin}"/>${o.face || ''}${o.hair || ''}
      <circle cx="26" cy="25" r="1.300" fill="#2b2a33"/><circle cx="34" cy="25" r="1.300" fill="#2b2a33"/>
      <path d="M27 29.500q3 2.500 6 0" fill="none" stroke="${o.mouth || '#a8502f'}" stroke-width="1.300" stroke-linecap="round"/>${o.over || ''}
    </svg>`;
  }
  const LONG = c => `<path d="M15 22c0-12 7-18 15-18s15 6 15 18c0 10 2 16 4 21H11c2-5 4-11 4-21z" fill="${c}"/>`;
  const FRINGE = c => `<path d="M18 24c0-10 5-15 12-15s12 5 12 15c-3-3-5-6-6-9-4 4-11 6-15 6-1 1-2 2-3 3z" fill="${c}"/>`;
  const MOTANKA = `<path d="M26.300 36.500q.4 3.400 3.700 4.300q3.300-.9 3.700-4.300" fill="none" stroke="#a83f06" stroke-width=".9"/>
    <g transform="translate(11.400 12.700) scale(.62)">
    <path d="M26.300 48.500a3.700 3.700 0 0 1 7.400 0l.4 2.500h-8.200z" fill="#f08a24"/><circle cx="30" cy="48.500" r="2.300" fill="#f5e3c4"/>
    <path d="M27 51h6l2 7.500H25z" fill="#1f4e8c"/><path d="M25.700 55.500h8.600" stroke="#f08a24" stroke-width="1.100"/></g>`;

  /* companions: all face right and share one frame */
  const pet = body => `<svg viewBox="0 0 50 46" aria-hidden="true">${body}</svg>`;
  const legs = (c, paw) => `<g class="leg"><path d="M12 30h5v12h-5z" fill="${c}"/><ellipse cx="15" cy="42" rx="3.800" ry="2.200" fill="${paw}"/></g>
    <g class="leg b"><path d="M27 30h5v12h-5z" fill="${c}"/><ellipse cx="30" cy="42" rx="3.800" ry="2.200" fill="${paw}"/></g>`;
  const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="1.300" fill="#2b2a33"/>`;
  const POODLE = pet(`<g stroke="#8f6a3c" stroke-width="1.400">
    <g class="tail"><path d="M9 24L5 14" stroke-width="3" stroke-linecap="round"/><circle cx="5" cy="11" r="5" fill="#e8cfa2"/></g>
    <g class="leg"><path d="M11 30h5v10h-5z" fill="#dcbd88"/><circle cx="13.500" cy="40" r="4" fill="#e8cfa2"/></g>
    <g class="leg b"><path d="M27 30h5v10h-5z" fill="#dcbd88"/><circle cx="29.500" cy="40" r="4" fill="#e8cfa2"/></g>
    <path d="M13 20q4-3 8-1 4-2 8 0l1-5q-3-8 3-10 5-2 8 2 4 4 1 9-1 7-6 9 1 8-8 9-6 3-12 0-10-1-9-8 1-4 6-5z" fill="#e8cfa2"/></g>
    <path d="M36 15h8a3.500 3.500 0 0 1 0 7h-8z" fill="#f2e0bd" stroke="#8f6a3c" stroke-width="1.200"/>
    <ellipse cx="31" cy="18" rx="4" ry="7" fill="#c79f65" stroke="#8f6a3c"/>${eye(38, 13)}<circle cx="46" cy="17" r="1.800" fill="#2b2a33"/>
    <path d="M28 26q5 3 9 0" fill="none" stroke="#1f4e8c" stroke-width="2.400" stroke-linecap="round"/>`);
  // Original players. Looks only: nothing else about anyone is stored here.
  const JEANS = '#35619e';
  const GLASSES = c => `<g fill="none" stroke="${c}" stroke-width="1.300"><rect x="21.800" y="22" width="7.600" height="5.800" rx="1.800"/><rect x="30.600" y="22" width="7.600" height="5.800" rx="1.800"/><path d="M29.400 24.200h1.200M21.800 23.800l-3.300-1M38.200 23.800l3.300-1"/></g>`;
  const COLLAR = c => `<path d="M26.200 37.200l3.800 4.300-2 1.600-3.600-4.400zM33.800 37.200l-3.800 4.300 2 1.600 3.600-4.400z" fill="${c}"/><path d="M30 42v20" stroke="${c}" stroke-width="1"/>`;
  const PLAYERS = [
    { id: 'oyvind', name: 'Øyvind', svg: person({ top: '#cdbdea', legs: '#2f3a4a',
      hair: '<path d="M18.300 21.500c-1-9.500 4.500-14.500 11.700-14.500s12.700 5 11.700 14.500c-1.200-2.500-2.300-4.600-3-6.800-4.300 2.300-11.200 2.800-16.600.8-1 2.300-2.300 4.300-3.800 6z" fill="#7a5233"/>',
      over: GLASSES('#2b2a33') + COLLAR('#efe8fa') }) },
    { id: 'franz', name: 'Franz', svg: person({ top: '#bcd6ee', legs: '#2f3a4a', mouth: '#f6d9c2',
      face: '<path d="M18.600 22.500c1 2 2 4 4 4.500 4-1 11-1 15 0 2-.5 3-2.500 4-4.500.8 10-4 16.500-11.600 16.500S17.800 32.500 18.600 22.500z" fill="#5d5753"/><path d="M25 35q5 3 10 0" stroke="#a7a19b" stroke-width="1.400" fill="none" stroke-linecap="round"/>',
      over: GLASSES('#6b3a2a') + COLLAR('#eef5fc') + '<path d="M23.500 15.500q4-4.500 9.500-3.500" stroke="#fff" stroke-opacity=".55" stroke-width="1.600" fill="none" stroke-linecap="round"/>' }) },
    { id: 'veronika', name: 'Veronika', pet: POODLE, svg: person({ top: '#fff', edge: '#9a8f78', tee: true, legs: JEANS,
      back: LONG('#e9bf55'), hair: FRINGE('#f2cf6d'), over: MOTANKA }) },
    { id: 'guest', name: 'Guest', svg: person({ top: '#1f6f78', legs: '#3c3a46', skin: '#d9a77f',
      back: '<path d="M14.500 25C14 12 21 5 30 5s16 7 15.500 20c0 7-3 11-6 14h-19c-3-3-6-7-6-14z" fill="#1f6f78"/>',
      front: '<path d="M22 54h16v6H22z" fill="#185860"/>', over: '<path d="M26.500 38v9M33.500 38v9" stroke="#f5ecdd" stroke-width="1.500" stroke-linecap="round"/>' }) },
  ];
  // Until someone chooses, the page shows Veronika and her poodle, as before.
  let player = PLAYERS.find(p => p.id === 'veronika');
  let picked = false; // true once someone has chosen who they are

  // Original cross-stitch motifs. o = purple, b = navy.
  const MOTIF = {
    veredus: ['..bbbb...', '.b....b..', 'b..oo..b.', 'b.o..o.b.', 'b..oo..b.', '.b....b..', '..bbbbo..', '......oo.', '.......oo'],
    odevo: ['.bbbbbbb.', '.b.....b.', '.b.ooo.b.', '.b.....b.', '.b....ob.', '.bo..o.b.', '.b.oo..b.', '.b.....b.', '.bbbbbbb.'],
    built: ['bbbbbbbbb', 'b.......b', 'b..o.o..b', 'b.o...o.b', 'bo.....ob', 'b.o...o.b', 'b..o.o..b', 'b.......b', 'bbbbbbbbb'],
    gaps: ['..bbbbb..', '.b.....b.', '.......b.', '.....bb..', '....b....', '....b....', '.........', '....o....', '.........'],
  };
  function motif(id, grey) {
    let d = { o: '', b: '' };
    (MOTIF[id] || MOTIF.odevo).forEach((row, y) => [...row].forEach((c, x) => {
      if (d[c] !== undefined) d[c] += `M${x * 10 + 2} ${y * 10 + 2}l6 6m0-6l-6 6`;
    }));
    const line = (p, c) => `<path d="${p}" stroke="${grey ? '#8a94a3' : c}" stroke-width="2.800" stroke-linecap="round" fill="none"/>`;
    return `<svg viewBox="0 0 90 90" aria-hidden="true">${line(d.o, '#8b42e6')}${line(d.b, '#1a3a5c')}</svg>`;
  }
  const motifEl = (id, grey) => h('span', { html: motif(id, grey) }).firstChild;
  function pair(cls) {
    return h('div', { class: `${cls}${player.pet ? '' : ' solo'}`, 'aria-hidden': 'true' },
      h('div', { class: 'me', html: player.svg }), player.pet ? h('div', { class: 'dog', html: player.pet }) : null);
  }

  function cheer(el) { el.classList.remove('happy'); void el.offsetWidth; el.classList.add('happy'); }

  /* ---------- landing page ---------- */
  // Original drawing: a knotted thread that works itself loose into a line of stitches.
  const THREAD = `<svg viewBox="0 0 620 84" aria-hidden="true">
    <path class="knot" pathLength="100" d="M8 46C40 8 92 14 88 46S40 78 44 44 112 4 130 40 92 84 84 54 124 8 152 30 148 78 120 66 138 24 178 34 206 50 226 46" fill="none" stroke="#8b42e6" stroke-width="4" stroke-linecap="round"/>
    <path class="loose" d="M246 46C330 34 430 58 606 44" fill="none" stroke="#1a3a5c" stroke-width="4" stroke-linecap="round" stroke-dasharray="20 15"/>
  </svg>`;
  function landingView() {
    const intro = story.querySelector('[data-screen="intro"]');
    const title = h('h1', { tabindex: '-1' }, intro.querySelector('h1').textContent);
    game.replaceChildren(h('div', { class: 'landing' },
      h('div', { class: 'hero' },
        copy(part(intro, 'eyebrow'), 'p', { class: 'eyebrow' }), title,
        copy(part(intro, 'subtitle'), 'p', { class: 'subtitle' }),
        h('div', { class: 'thread', html: THREAD }),
        h('button', { type: 'button', class: 'btn start', onclick: () => { location.hash = '#/who'; } }, 'Start the game'),
        h('a', { class: 'read', href: 'text.html' }, 'Or read it as one page')),
      h('div', { class: 'letter' }, ...[...part(intro, 'letter').children].map(sec => {
        const box = h('section', { class: 'cloth' });
        [...sec.children].forEach(n => box.append(n.tagName === 'H2' ? h('h2', { class: 'lbl' }, n.textContent) : n.cloneNode(true)));
        return box;
      }))));
    return title;
  }

  /* ---------- who's playing? ---------- */
  function castView() {
    const title = h('h1', { tabindex: '-1' }, "Who's playing?");
    const figure = p => h('span', { class: 'art', 'aria-hidden': 'true' }, h('span', { class: 'who', html: p.svg }), p.pet ? h('span', { class: 'dog', html: p.pet }) : null);
    const choose = (p, props) => { player = p; picked = true; track('character_picked', props); location.hash = '#/'; };
    game.replaceChildren(h('div', { class: 'casting' }, title, h('ul', { class: 'cast' }, ...PLAYERS.map(p => {
      const art = figure(p);
      if (p.id !== 'guest') return h('li', {}, h('button', {
        type: 'button', class: 'pick',
        onclick: () => choose(p, { character: p.name }),
        onmouseenter: () => cheer(art), onfocus: () => cheer(art),
      }, art, h('span', {}, p.name)));
      // Anyone else plays as themselves: the name they type is used on the last page and shared with me.
      const input = h('input', { type: 'text', id: 'guest-name', maxlength: '40', autocomplete: 'name', placeholder: 'Your name' });
      return h('li', {}, h('form', { class: 'pick guest', onsubmit: e => {
        e.preventDefault();
        const name = input.value.trim().replace(/\s+/g, ' ');
        if (name && window.trackName) window.trackName(name);
        choose({ ...p, name: name || 'Guest' }, { character: 'Guest', named: !!name });
      } }, art, h('label', { for: 'guest-name', class: 'sr' }, 'Your name'), input,
        h('button', { type: 'submit', class: 'btn' }, 'Play')));
    }))));
    return title;
  }

  /* ---------- map ---------- */
  const LAYOUT = {
    wide: { w: 900, h: 520, d: 'M70 170C110 70 190 70 235 130S370 290 450 250S570 20 630 80S740 270 785 300' },
    tall: { w: 360, h: 1330, d: 'M70 150C150 120 262 130 262 230S98 400 98 510S262 690 262 800S160 1010 102 1080' },
  };
  const share = i => (narrow.matches ? [0.22, 0.47, 0.71, 1] : [0.2, 0.44, 0.73, 1])[i] ?? 1;

  function mapView() {
    const title = h('h1', { tabindex: '-1' }, 'Your interview questions');
    const map = h('div', { class: 'map' });
    const trav = pair('traveller');
    // Until someone has opened a question, the next one pulses gently, and tapping the traveller walks there.
    const hint = stops.some(o => o.seen) ? null : stops[0];
    // The next question not yet finished, after the one the traveller is standing at.
    const upNext = () => { const open = stops.filter((o, i) => !o.done && i !== here); return open.find(o => stops.indexOf(o) > here) || open[0] || null; };
    trav.classList.add('tappable');
    trav.addEventListener('click', () => { const s = upNext(); if (s) go(s); });
    const list = h('div', { role: 'group', 'aria-label': 'Questions' });
    const nodes = stops.map(s => {
      const btn = h('button', { type: 'button', class: `node${s.done ? ' done' : ''}${s === hint ? ' next' : ''}`, onclick: () => go(s) },
        h('span', { class: 'patch', html: motif(s.id) }), h('span', { class: 'bubble' }, part(s.el, 'question').textContent),
        s.done ? h('small', { class: 'asked' }, s.rating ? `Scored ${s.rating}/5` : 'Asked') : null);
      list.append(btn);
      return btn;
    });
    map.append(h('div'), trav, list);

    let path, reveal, box, stand = [];
    function place(f, line = sewn) {
      const len = path.getTotalLength(), p = path.getPointAtLength(len * f);
      trav.style.left = `${(p.x / box.w) * 100}%`;
      trav.style.top = `${(p.y / box.h) * 100}%`;
      reveal.style.strokeDasharray = `${len * Math.max(f, line)} ${len * 2}`;
    }
    // The traveller stops at the spot before each question where it covers the least of any circle or speech bubble.
    function standing(len, i) {
      const m = map.getBoundingClientRect(), px = m.width / box.w;
      const w = trav.offsetWidth / 2, tall = trav.offsetHeight;
      const boxes = [...map.querySelectorAll('.patch, .bubble')].map(el => {
        const r = el.getBoundingClientRect();
        return [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top];
      });
      let best = 0.03, least = Infinity;
      const floor = i ? share(i - 1) : 0.03; // never back past the previous question
      for (let d = len * share(i); d > len * floor; d -= 4) {
        const p = path.getPointAtLength(d), x = p.x * px, y = p.y * px;
        const hit = boxes.reduce((n, [l, t, r, b]) => n + Math.max(0, Math.min(r, x + w) - Math.max(l, x - w)) * Math.max(0, Math.min(b, y) - Math.max(t, y - tall)), 0);
        if (!hit) return d / len;
        if (hit < least) { least = hit; best = d / len; }
      }
      return best;
    }
    function layout() {
      box = narrow.matches ? LAYOUT.tall : LAYOUT.wide;
      map.firstChild.replaceWith(h('div', { html: `<svg viewBox="0 0 ${box.w} ${box.h}" aria-hidden="true">
        <mask id="sewn" maskUnits="userSpaceOnUse" x="0" y="0" width="${box.w}" height="${box.h}"><path d="${box.d}" fill="none" stroke="#fff" stroke-width="24"/></mask>
        <path class="path-faint" d="${box.d}"/><g mask="url(#sewn)"><path class="path-sewn" d="${box.d}"/><path class="path-sewn two" d="${box.d}"/></g></svg>` }));
      const svg = map.querySelector(':scope > div > svg');
      svg.style.cssText = 'display:block;width:100%;height:auto';
      path = svg.querySelector('.path-faint');
      reveal = svg.querySelector('mask path');
      const len = path.getTotalLength();
      nodes.forEach((n, i) => {
        const p = path.getPointAtLength(len * share(i));
        n.style.left = `${(p.x / box.w) * 100}%`;
        n.style.top = `${(p.y / box.h) * 100}%`;
      });
      stand = stops.map((s, i) => standing(len, i));
      if (here >= 0) at = stand[here];
      place(at);
    }
    function go(s) {
      const i = stops.indexOf(s), target = stand[i], from = at, mine = ++walk;
      const lineFrom = sewn, lineTo = Math.max(sewn, share(i));
      const arrive = () => { at = target; here = i; sewn = lineTo; location.hash = `#/${s.id}`; };
      if (calm.matches || Math.abs(target - from) < 0.01) return arrive();
      const start = performance.now(), time = 500 + Math.abs(target - from) * 1600;
      trav.classList.add('walking');
      trav.classList.toggle('left', target < from);
      const tick = now => {
        if (mine !== walk) return;
        const k = Math.min(1, (now - start) / time), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
        place(from + (target - from) * e, lineFrom + (lineTo - lineFrom) * e);
        if (k < 1) requestAnimationFrame(tick); else arrive();
      };
      requestAnimationFrame(tick);
    }
    const left = stops.filter(s => !s.done).length;
    const after = h('div', { class: 'after row' });
    if (!left) after.append(h('a', { class: 'btn', href: '#/end' }, 'See the scoreboard'));

    game.replaceChildren(h('div', { class: 'intro' }, title, h('p', {}, 'Tap a question to walk there.')), map, after);
    layout();
    narrow.addEventListener('change', layout);
    cleanup = () => narrow.removeEventListener('change', layout);
    if (!left) cheer(trav);
    return title;
  }

  /* ---------- a question ---------- */
  function rating(s, onscore) {
    const buttons = [1, 2, 3, 4, 5].map(n => h('button', {
      type: 'button', class: 'rate', 'aria-pressed': s.rating === n ? 'true' : 'false',
      'aria-label': `${n} out of 5${n === 1 ? ', not relevant at all' : n === 5 ? ', extremely relevant' : ''}`,
      onclick: () => {
        s.rating = n;
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === n ? 'true' : 'false'));
        track('answer_rated', { stop: s.name, rating: n, character: player.name });
        onscore();
        say(`Scored ${n} out of 5`);
        // Bring the way back to the map into view, so nobody has to hunt for it.
        const next = game.querySelector('.stop .row');
        if (next) next.scrollIntoView({ block: 'end', behavior: calm.matches ? 'auto' : 'smooth' });
      },
    }, String(n)));
    return h('div', { class: 'scorecard', role: 'group', 'aria-labelledby': 'rate-title', tabindex: '-1' },
      h('p', { class: 'lbl' }, 'Your score'),
      h('h3', { id: 'rate-title' }, 'How relevant is this to the Product Builder role?'),
      h('div', { class: 'scale' }, ...buttons),
      h('div', { class: 'ends', 'aria-hidden': 'true' }, h('span', {}, 'Not relevant at all'), h('span', {}, 'Extremely relevant')));
  }
  function stopView(s) {
    here = stops.indexOf(s); sewn = Math.max(sewn, share(here)); s.seen = true;
    const el = s.el, name = s.name;
    const title = h('h2', { tabindex: '-1' }, part(el, 'question').textContent);
    const us = pair('pair');
    const all = [...part(el, 'answers').children];
    const answers = all.filter(a => !a.hasAttribute('data-ask'));
    const extra = all.find(a => a.hasAttribute('data-ask'));
    const stage = h('div');
    const card = a => {
      const q = a.querySelector('h3');
      const body = [...a.children].filter(n => n !== q).map(n => n.cloneNode(true));
      return h('div', { class: 'cloth answer', tabindex: '-1' }, h('h3', { class: 'lbl' }, q ? q.textContent : 'My answer'), ...body);
    };
    // Steps: 0 the question, 1 the answer, 2 how I'd use it at Checkfirst, 3 the scorecard.
    const last = s.final ? 1 : 2;
    function step(label, cls, to) {
      return h('button', { type: 'button', class: `btn ask ${cls}`, onclick: () => {
        s.stage = to;
        track('question_opened', { stop: name, number: to, question: label });
        if (to === last && !s.done) {
          s.done = true;
          track('stop_completed', { stop: name });
          cheer(us);
        }
        draw(to);
      } }, label);
    }
    function draw(fresh) {
      const out = [];
      if (s.stage >= 1) out.push(...answers.map(card));
      if (s.stage >= 2) out.push(card(extra));
      const score = s.stage >= 3 ? rating(s, () => draw()) : null;
      if (score) out.push(score);
      if (s.stage === 0) out.push(step('See the answer', '', 1));
      else if (s.stage < last) out.push(step(extra.querySelector('h3').textContent, '', 2));
      else if (!s.final && s.stage < 3) out.push(step('Score this answer', 'score', 3));
      if (s.final ? s.stage >= 1 : s.rating) {
        const end = s.final || stops.every(o => o.done);
        out.push(h('div', { class: 'row' },
          end ? h('a', { class: 'btn', href: '#/end' }, 'See the scoreboard') : null,
          h('a', { class: end ? 'btn quiet' : 'btn', href: '#/' }, 'Back to the map')));
      }
      const held = document.activeElement?.classList.contains('rate') ? s.rating : 0;
      stage.replaceChildren(...out);
      if (held && score) score.querySelectorAll('.rate')[held - 1].focus({ preventScroll: true });
      if (!fresh) return;
      const first = fresh === 1 ? out[0] : fresh === 2 ? out[answers.length] : score;
      out.slice(out.indexOf(first)).forEach((n, i) => {
        n.classList.add('reveal');
        n.style.animationDelay = `${i * (fresh === 1 ? 0.9 : 0.35)}s`;
      });
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    }
    draw();
    game.replaceChildren(h('div', { class: 'stop' },
      h('div', { class: 'stop-head' }, h('div', { class: 'asking' }, title), us), stage));
    return title;
  }

  /* ---------- scoreboard and decision ---------- */
  // Reject dodges a mouse or a finger seven times, then stays put. Keyboards and reduced motion get a button that just works.
  function rejectArea() {
    let dodges = 0, swallow = false;
    const btn = h('button', { type: 'button', class: 'btn quiet reject' }, 'Reject');
    const area = h('div', { class: 'arena' }, btn);
    function dodge(e) {
      dodges++;
      track('reject_dodged', { times: dodges });
      const box = area.getBoundingClientRect(), w = btn.offsetWidth, hgt = btn.offsetHeight;
      const px = e.clientX - box.left, py = e.clientY - box.top;
      let best = null;
      for (let i = 0; i < 24; i++) {
        const x = Math.random() * (box.width - w), y = Math.random() * (box.height - hgt);
        const far = Math.hypot(x + w / 2 - px, (y + hgt / 2 - py) * 1.5);
        if (!best || far > best.far) best = { x, y, far };
      }
      btn.style.left = `${best.x}px`; btn.style.top = `${best.y}px`;
      }
    const dodging = () => dodges < 7 && !calm.matches;
    btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && dodging()) dodge(e); });
    btn.addEventListener('pointerdown', e => { swallow = dodging(); if (swallow) { e.preventDefault(); dodge(e); } });
    btn.addEventListener('click', e => {
      if (swallow && e.detail > 0) { swallow = false; return; }
      track('reject_confirmed', { dodged: dodges });
      const end = story.querySelector('[data-screen="closing"]');
      const mail = part(end, 'decide').querySelector('a[href^="mailto:"]').href.slice(7).split('?')[0];
      const msg = h('div', { class: 'caught', tabindex: '-1' }, h('p', {}, 'OK, you got me. Where did I lose you? Tell me by email. Either way, thank you for playing.'), h('div', { class: 'row' }, copyButton(mail, 'quiet')));
      area.replaceChildren(msg); area.classList.add('still');
      msg.focus({ preventScroll: true });
    });
    return area;
  }
  // Email links open nothing for people who use webmail, so the button copies the address and says so.
  const COPY = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6.500" y="6.500" width="10" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M4 13V4.500A1.500 1.500 0 0 1 5.500 3H12" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg>';
  function copyButton(address, cls) {
    const tip = h('span', { class: 'toast', role: 'status' });
    let timer = 0;
    const btn = h('button', { type: 'button', class: `btn copy ${cls}`, onclick: () => {
      const show = text => { tip.textContent = text; tip.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => tip.classList.remove('on'), 4000); };
      if (navigator.clipboard) navigator.clipboard.writeText(address).then(() => show(`Copied: ${address}`), () => show(`My email: ${address}`));
      else show(`My email: ${address}`);
      } }, h('span', { class: 'icon', html: COPY }), 'Copy my email');
    return h('span', { class: 'copy-wrap' }, btn, tip);
  }
  function endView() {
    const end = story.querySelector('[data-screen="closing"]');
    const title = h('h1', { tabindex: '-1' }, picked && player.name !== 'Guest' ? `Thank you for playing, ${player.name}` : 'Thank you for playing');
    const us = pair('pair');
    const rated = scored.filter(s => s.rating), total = rated.reduce((n, s) => n + s.rating, 0);
    const links = [...part(end, 'decide').querySelectorAll('a')].map(a => {
      if (a.href.startsWith('mailto:')) return copyButton(a.href.slice(7).split('?')[0], '');
      const b = a.cloneNode(true); b.className = 'btn quiet'; return b;
    });
    game.replaceChildren(h('div', { class: 'stop' },
      h('div', { class: 'stop-head' }, title, us),
      copy(part(end, 'thanks'), 'p', { class: 'thanks' }),
      h('div', { class: 'cloth' }, h('h2', { class: 'lbl' }, 'Your scores'), h('ul', { class: 'scores' }, ...scored.map(s => h('li', {},
        h('span', { class: 'what' }, part(s.el, 'question').textContent),
        s.rating ? h('b', { class: 'got' }, `${s.rating}/5`)
          : h('a', { class: 'got', href: `#/${s.id}` }, 'Not scored yet')))),
      rated.length ? h('p', { class: 'totals' }, h('span', {}, `Total${rated.length < scored.length ? ` (${rated.length} of ${scored.length} scored)` : ''}`), h('b', { class: 'got' }, `${total}/${scored.length * 5}`)) : null),
      h('h2', { class: 'decision' }, end.querySelector('h2').textContent), copy(part(end, 'invite')),
      h('div', { class: 'row' }, ...links),
      rejectArea(),
      h('div', { class: 'again' }, h('p', {}, 'Want to play as someone else?'), h('button', { type: 'button', class: 'btn quiet', onclick: () => {
        // Everything lives in memory only, so starting over just clears it.
        stops.forEach(o => { o.done = false; o.stage = 0; o.rating = 0; o.seen = false; });
        at = sewn = 0.03; here = -1;
        player = PLAYERS.find(p => p.id === 'veronika'); picked = false;
        location.hash = '#/who';
      } }, 'Play again'))));

    cheer(us);
    return title;
  }

  /* ---------- routing, so the phone's back button works ---------- */
  let first = true;
  function route() {
    walk++;
    if (cleanup) { cleanup(); cleanup = null; }
    const id = location.hash.replace(/^#\/?/, '');
    const s = stops.find(o => o.id === id);
    const title = s ? stopView(s) : id === 'end' ? endView() : id === 'who' ? castView() : location.hash ? mapView() : landingView();
    document.body.classList.toggle('on-landing', !location.hash);
    const back = document.getElementById('back'), home = !s && id !== 'end';
    back.textContent = home ? 'Back to intro' : 'Back to the map';
    back.setAttribute('href', home ? '#' : '#/');
    if (s) track('stop_opened', { stop: s.name });
    else if (id === 'end') track('closing_viewed', { rated: scored.filter(o => o.rating).length });
    else track('page_viewed', { page: id === 'who' ? 'character select' : location.hash ? 'map' : 'intro' });
    if (!first) { scrollTo(0, 0); title.focus({ preventScroll: true }); }
    first = false;
  }
  source.hidden = true;
  game.hidden = false;
  addEventListener('hashchange', route);
  route();
})();
