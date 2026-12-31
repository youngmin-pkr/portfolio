// 작업마다 하나씩 있는 표지 장면: 뒤에 큰 이름, 가운데 비스듬한 휴대폰, 둘레에 소품
// - 같은 장면을 세 곳에서 쓴다: 인트로 카드 그림(images/intro/*.webp, tools/intro-thumbs.js로 캡처) → 카드를 누르면 커지는 화면 → 케이스 스터디 맨 위
//   그래서 카드에서 케이스 스터디까지 끊기지 않고 이어진다. 장면을 고치면 카드 그림도 다시 캡처한다
// - 케이스 스터디에서 스크롤하면 휴대폰이 정면으로 돌아와 .case__hero의 [data-main] 자리에, 큰 이름은 제목(.case__name) 자리에 앉는다
// - 케이스 스터디가 없는 작업(#work-…)은 화면을 채웠다가 그 작업의 이미지 자리로 줄어든다
// - 움직임 줄이기, 높이 560px 미만이면 표지 없이 .case__hero만 보인다
window.Cover = (() => {
  // props: [파일, 세로 화면 x, y, 크기(너비 대비), 가로 화면 x, y, 크기(높이 대비), 기울기, 휴대폰 앞이면 1]
  const SCENES = {
    moodi: { name: 'MOODI', img: 'moodi/emotion-select', ink: '#FFFFFF', bg: 'radial-gradient(70% 60% at 50% 55%, #CDB8F8, transparent), linear-gradient(165deg, #6A4BB8, #8C6CD8 55%, #B79BEA)',
      props: [['love', .14, .4, .3, .16, .24, .24, -14], ['sad', .9, .36, .26, .84, .2, .2, 12], ['calm', .1, .78, .34, .24, .82, .27, 10, 1], ['angry', .92, .66, .26, .92, .72, .24, 14], ['happy', .82, .9, .46, .72, .84, .36, -8, 1]] },
    meets: { name: 'meets', img: 'meets/candidates', cls: 'phone--meets', ink: '#FFFFFF', bg: 'radial-gradient(70% 55% at 60% 40%, #5B9BFF, transparent), linear-gradient(170deg, #1F5BE0, #2A66E8 50%, #123CA8)',
      props: [['ticket-a', .13, .42, .44, .2, .27, .4, -16], ['ticket-b', .88, .82, .5, .79, .78, .44, 12, 1]] },
    samala: { name: '사말아?', img: 'samala/home', cls: 'phone--samala', ink: '#FFFFFF', bg: 'radial-gradient(60% 50% at 50% 60%, #8FD6F7, transparent), linear-gradient(180deg, #1B5FC4, #3E97E2 55%, #1E63C9)',
      props: [['heart', .13, .37, .24, .17, .2, .19, -8], ['bubble', .9, .34, .16, .87, .17, .13, 0], ['bubble', .1, .62, .13, .07, .78, .11, 0], ['bag', .82, .83, .52, .75, .76, .46, 10, 1], ['heart', .14, .88, .2, .28, .85, .17, 10, 1]] },
    ntck: { name: '국립극단', img: 'ntck/m-main', cls: 'phone--ntck', font: "700 200px 'Noto Serif KR'", ink: '#F4E9DC', bg: 'conic-gradient(from 160deg at 50% -8%, transparent, rgb(255 236 205 / .5) 12deg 28deg, transparent 40deg), linear-gradient(90deg, #3B060C, transparent 30%, transparent 70%, #3B060C), linear-gradient(180deg, #14090D, #2A1218 70%, #12080A)',
      props: [['seats', .5, .93, 1.7, .5, .92, 2.05, 0, 1]] },
    hue: { name: 'HUE', img: 'works/hue-m', cls: 'phone--hue', font: "500 200px 'Noto Serif KR'", ink: '#1B1917', bg: 'radial-gradient(70% 55% at 45% 40%, #EFEBE7, transparent), linear-gradient(160deg, #D8D2CC, #B5ADA5)',
      props: [['cloth', .5, .5, 1.5, .5, .5, 1.9, 0], ['citrus', .13, .46, .34, .2, .3, .3, -10], ['wood', .9, .5, .3, .84, .32, .27, 12], ['pepper', .84, .86, .38, .74, .8, .33, -7, 1]] },
    aqua: { name: 'AQUA<br>VEIL', img: 'works/aquaveil-m', cls: 'phone--aqua', font: "500 200px 'Noto Serif KR'", ink: '#0B4A72', bg: 'linear-gradient(180deg, rgb(230 247 253 / .72), rgb(120 200 230 / .35)), url(images/intro/props/water.webp) 50% / cover',
      props: [['drop', .12, .42, .16, .14, .2, .14, 0], ['drop', .9, .52, .11, .9, .3, .1, 0], ['ampoule', .82, .8, .4, .74, .66, .5, 12, 1], ['drop', .14, .87, .22, .22, .82, .18, 0, 1]] },
  };
  const CASES = { 'case-moodi': 'moodi', 'case-dongheng': 'meets', 'case-samala': 'samala', 'case-ntck': 'ntck' };
  const PHONE = 300, DEPTH = 30, SLICES = 12;       // 휴대폰의 원래 너비, 두께, 두께를 이루는 겹 수
  const TILT = [16, 28, -19];                       // 비스듬히 선 각도 (x, y, z)
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const smooth = v => v * v * (3 - 2 * v), span = (p, a, b) => smooth(clamp((p - a) / (b - a)));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const div = (cls, html = '') => Object.assign(document.createElement('div'), { className: cls, innerHTML: html });

  /* ---------- 장면 만들기 ---------- */
  function scene(key) {
    const c = SCENES[key], el = div('cv');
    el.setAttribute('aria-hidden', 'true');
    const prop = p => `<img class="cv__prop cv__prop--${p[0]}" src="images/intro/props/${p[0]}.webp" alt="" draggable="false">`;
    el.innerHTML = `<div class="cv__bg"></div><p class="cv__name">${c.name}</p>${c.props.filter(p => !p[8]).map(prop).join('')}
      <div class="cv__phone"><i class="cv__shadow"></i>${Array.from({ length: SLICES }, (_, i) => `<i class="cv__slice" style="transform:translateZ(${(-DEPTH * (SLICES - i) / SLICES).toFixed(1)}px)"></i>`).join('')}
        <div class="phone ${c.cls || ''}"><div class="phone__body"><div class="phone__screen"><img src="images/${c.img}.webp" width="780" height="1580" alt="" draggable="false"></div></div><i class="cv__glare"></i></div></div>
      ${c.props.filter(p => p[8]).map(prop).join('')}`;
    const s = { c, el, bg: el.children[0], name: el.children[1], phone: el.querySelector('.cv__phone'), glare: el.querySelector('.cv__glare') };
    s.bg.style.background = c.bg; s.name.style.color = c.ink; if (c.font) s.name.style.font = c.font.replace('200px', '200px/.92');
    s.props = [...c.props.filter(p => !p[8]), ...c.props.filter(p => p[8])].map((at, i) => ({ at, el: el.querySelectorAll('.cv__prop')[i] }));
    return s;
  }
  // 장면을 (x, y, w, h) 칸에 놓는다. 세로 칸과 가로 칸의 배치를 비율에 따라 섞으므로, 카드가 커지는 동안에도 자연스럽게 바뀐다
  // p = 0 비스듬한 표지 → 1 케이스 스터디 첫 화면(to = { phone, name }의 자리), sway = 커지는 동안 휴대폰이 흔들리는 정도
  function place(s, x, y, w, h, p = 0, to = null, sway = 0) {
    const k = smooth(clamp((w / h - .75) / .7)), nw = s.nw || (s.nw = s.name.offsetWidth), nh = s.nh || (s.nh = s.name.offsetHeight), ph = s.ph || (s.ph = s.phone.offsetHeight);
    const put = (el, t) => { el.style.transform = t; };
    s.bg.style.width = w + 'px'; s.bg.style.height = h + 'px'; put(s.bg, `translate(${x}px, ${y}px)`); s.bg.style.opacity = 1 - span(p, .2, .7);

    let X = x + w * .5, Y = y + h * mix(.6, .53, k), sc = mix(w * .63, h * .4, k) / PHONE;
    const a = span(p, 0, .9), r = TILT.map((v, i) => v * (1 - a) + (i === 1 ? sway * 26 : 0));
    if (to) { X = mix(X, to.phone.x + to.phone.w / 2, a); Y = mix(Y, to.phone.y + to.phone.h / 2, a); sc = mix(sc, to.phone.w / PHONE, a); }
    put(s.phone, `translate(${X.toFixed(2)}px, ${Y.toFixed(2)}px) scale(${sc.toFixed(4)}) perspective(1500px) rotateX(${r[0].toFixed(2)}deg) rotateY(${r[1].toFixed(2)}deg) rotateZ(${r[2].toFixed(2)}deg) translate(-150px, ${-ph / 2}px)`);
    s.glare.style.opacity = 1 - a;

    const n = span(p, .08, .85); let ns = mix(Math.min(w * .94 / nw, h * .26 / nh), Math.min(w * .95 / nw, h * .86 / nh), k), nx = x + w / 2, ny = y + h * mix(.17, .5, k);
    if (to) { ns = mix(ns, to.name.size / 200, n); nx = mix(nx, to.name.x, n); ny = mix(ny, to.name.y, n); }
    put(s.name, `translate(${nx.toFixed(2)}px, ${ny.toFixed(2)}px) scale(${ns.toFixed(4)}) translate(-50%, -50%)`);
    s.name.style.color = p ? `color-mix(in srgb, var(--ink) ${(span(p, .3, .7) * 100).toFixed(1)}%, ${s.c.ink})` : s.c.ink;

    const out = clamp(p / .7) ** 2;                 // 소품은 바깥으로 흩어진다
    s.props.forEach(({ at, el }) => {
      const px = mix(at[1], at[4], k), py = mix(at[2], at[5], k), size = mix(w * at[3], h * at[6], k) / 400;
      put(el, `translate(${(x + w * (px + (px - .5) * out * 1.4)).toFixed(2)}px, ${(y + h * (py + (py - .5) * out * 1.4)).toFixed(2)}px) scale(${size.toFixed(4)}) rotate(${(at[7] * (1 + out * 2)).toFixed(2)}deg) translate(-50%, -50%)`);
      el.style.opacity = 1 - span(p, .2, .6);
    });
  }

  /* ---------- 케이스 스터디 맨 위 ---------- */
  const header = document.querySelector('.site-header'), covers = [];
  const fits = () => !still.matches && innerHeight >= 560;
  for (const [id, key] of Object.entries(CASES)) {
    const art = document.getElementById(id), hero = art.querySelector('.case__hero'), track = div('cover-track'), box = div('cover');
    hero.querySelector('.case__intro').prepend(art.querySelector('.back'));
    hero.before(track); track.append(box); box.append(hero);
    const main = hero.querySelector('[data-main]');
    covers.push({ key, art, hero, track, box, main, name: hero.querySelector('.case__name'), sides: [...main.parentElement.children].filter(el => el !== main), texts: [...hero.querySelectorAll('.case__intro > :not(h1), .case__title > :not(.case__name)')], foot: null, s: null, at: 0 });
  }
  // 맨 아래: 다음 작업의 표지. 더 내리면 화면을 채우고, 그대로 다음 케이스 스터디의 맨 위가 된다 (읽기 도구와 키보드는 위의 '다음 프로젝트' 단추를 쓴다)
  covers.forEach(c => {
    const href = c.art.querySelector('.case__nav .btn--dark').getAttribute('href'), key = CASES[href.slice(1)], track = div('next-track', `<div class="next"><p class="next__label"><span>다음 작업</span><strong>${SCENES[key].name}</strong></p><a class="next__link" tabindex="-1"></a></div>`);
    track.setAttribute('aria-hidden', 'true'); c.art.append(track);
    const box = track.firstChild, link = box.querySelector('a'); link.href = href;
    c.next = { href, key, track, box, link, label: box.querySelector('p'), s: null, at: 0, rect: null };
    link.addEventListener('click', e => { if (!fits() || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (!busy) onward(c.next, 700); });
  });
  const nextGoal = n => { const b = n.track.getBoundingClientRect(), run = b.height - innerHeight; return run > 0 ? clamp((-b.top / run - .12) / .8) : 0; };
  function drawNext(n) {
    const b = n.box.getBoundingClientRect(), W = b.width, H = b.height, k = smooth(n.at), small = W < 720;
    if (b.top > innerHeight * 1.5) return;
    if (!n.s) { n.s = scene(n.key); n.link.append(n.s.el); document.fonts.ready.then(() => { n.s.nw = n.s.nh = 0; play(); }); }
    const w = mix(small ? W - 40 : W * .56, W, k), h = mix(H * (small ? .46 : .56), H, k), x = (W - w) / 2, y = mix(H * .3, 0, k);
    n.link.style.clipPath = `inset(${y.toFixed(1)}px ${x.toFixed(1)}px ${(H - y - h).toFixed(1)}px round ${(24 * (1 - k)).toFixed(1)}px)`;
    place(n.s, x, y, w, h, 0, null, Math.sin(k * Math.PI) * .6);
    n.label.style.opacity = 1 - span(n.at, .05, .4); n.rect = { x, y: y + b.top, w, h };
    if (n.at > .8) { header.classList.add('is-cover'); header.style.setProperty('--cover-ink', n.s.c.ink); }
  }
  async function onward(n, ms) { const h = hold(1); try { await go(n.key, n.rect, n.href, ms); h.y = 0; scrollTo({ top: 0, behavior: 'instant' }); } finally { h.free(); } }
  let by = '';                                      // 마지막으로 스크롤한 방법. 휠이나 손가락으로 끝까지 내렸을 때만 저절로 넘어간다
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(t, e => { if (t !== 'pointerdown' || e.pointerType === 'mouse') by = t; }, { passive: true });
  const now = () => covers.find(c => !c.art.hidden);
  let raf = 0, prev = 0;
  function measure(c) {
    const on = fits(), root = document.documentElement;
    c.track.classList.toggle('is-on', on); c.next.track.hidden = !on;
    root.style.setProperty('--vw', root.clientWidth + 'px'); root.style.setProperty('--head', header.offsetHeight + 'px');
    if (!on) { [...c.sides, ...c.texts].forEach(el => { el.style.transform = el.style.opacity = ''; }); header.classList.remove('is-cover'); return; }
    if (!c.s) {
      c.s = scene(c.key); c.foot = div('cover__foot', `<span>${c.art.querySelector('.meta dd').textContent}</span><span>스크롤 <i>↓</i></span>`);
      c.foot.setAttribute('aria-hidden', 'true'); c.box.prepend(c.s.el); c.box.append(c.foot);
    }
    const o = c.box.getBoundingClientRect(), a = c.main.getBoundingClientRect(), b = c.name.getBoundingClientRect();
    c.W = o.width; c.H = o.height; c.run = c.track.offsetHeight - o.height;
    c.to = { phone: { x: a.left - o.left, y: a.top - o.top, w: a.width, h: a.height }, name: { x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height / 2, size: parseFloat(getComputedStyle(c.name).fontSize) } };
    c.mid = a.left - o.left + a.width / 2; c.offs = c.sides.map(el => c.mid - (el.offsetLeft + el.offsetWidth / 2 - c.main.offsetLeft - c.main.offsetWidth / 2 + c.mid));
  }
  function draw(c) {
    const p = c.at;
    place(c.s, 0, 0, c.W, c.H, p, c.to);
    header.classList.toggle('is-cover', p < .72); header.style.setProperty('--cover-ink', c.s.name.style.color);
    c.foot.style.opacity = 1 - span(p, 0, .15);
    const q = span(p, .62, 1);                      // 양옆 화면은 가운데 휴대폰 뒤에서 벌어져 나온다
    c.sides.forEach((el, i) => { el.style.transform = `translateX(${(c.offs[i] * (1 - q) * .8).toFixed(1)}px)`; el.style.opacity = clamp(q * 5); });
    c.texts.forEach((el, i) => { const t = span(p, .66 + i * .03, .86 + i * .03); el.style.opacity = t; el.style.transform = `translateY(${((1 - t) * 32).toFixed(1)}px)`; el.style.pointerEvents = t < .5 ? 'none' : ''; });
  }
  const goal = c => c.run > 0 ? clamp(-c.track.getBoundingClientRect().top / c.run) : 0;
  function frame(t) {
    raf = 0; const c = now(); if (!c || !c.track.classList.contains('is-on')) return;
    const to = goal(c), dt = Math.min(t - prev, 50) / 1000; prev = t;
    c.at = Math.abs(to - c.at) < .0008 ? to : c.at + (to - c.at) * (1 - Math.exp(-dt * 9));
    draw(c);
    const n = c.next, end = nextGoal(n); n.at = Math.abs(end - n.at) < .002 ? end : n.at + (end - n.at) * (1 - Math.exp(-dt * 9)); drawNext(n);
    if (n.at === 1 && !busy && (by === 'wheel' || by === 'touchmove')) return onward(n, 0);
    if (c.at !== to || n.at !== end) raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf && now()) { prev = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  function refresh() {                              // 케이스 스터디를 열었거나 화면 크기가 바뀌었을 때
    const c = now(); if (!c) { header.classList.remove('is-cover'); return; }
    measure(c); if (c.track.classList.contains('is-on')) { c.at = goal(c); draw(c); c.next.at = nextGoal(c.next); drawNext(c.next); }
  }
  addEventListener('scroll', play, { passive: true });
  addEventListener('resize', refresh); still.addEventListener('change', refresh);
  document.fonts.ready.then(() => { covers.forEach(c => { if (c.s) c.s.nw = c.s.nh = 0; }); refresh(); });

  /* ---------- 카드에서 들어가기 ---------- */
  const tick = (ms, step) => new Promise(done => { const t0 = performance.now(); (function f() { const t = clamp((performance.now() - t0) / ms); step(t); t < 1 ? requestAnimationFrame(f) : done(); })(); });
  const frames = n => new Promise(r => { (function f() { n-- ? requestAnimationFrame(f) : r(); })(); });
  // 카드 자리(r)에서 화면 전체로 커진 뒤 href로 간다
  async function go(key, r, href, ms = 950) {
    const fly = div('cv-fly'), s = scene(key); fly.append(s.el); document.body.append(fly);
    const W = document.documentElement.clientWidth, H = fly.offsetHeight;
    const cut = (x, y, w, h) => { fly.style.clipPath = `inset(${y}px ${W - x - w}px ${H - y - h}px ${x}px)`; };
    const move = (from, to, k, sway) => { const v = ['x', 'y', 'w', 'h'].map(n => mix(from[n], to[n], k)); cut(...v); place(s, ...v, 0, null, sway); };
    const full = { x: 0, y: 0, w: W, h: H };
    move(r, full, 0, 0);
    await Promise.all([Promise.race([Promise.all([...s.el.querySelectorAll('img')].map(im => im.decode().catch(() => {}))), new Promise(d => setTimeout(d, 600))]), document.fonts.load(s.c.font || "700 200px 'IBM Plex Sans KR'", s.c.name)]);
    s.nw = s.nh = 0;
    if (ms) await tick(ms, t => { fly.style.opacity = clamp(t * 7); const k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; move(r, full, k, Math.sin(k * Math.PI)); });
    const target = document.querySelector(href);
    if (href.startsWith('#case-')) {
      const turned = new Promise(d => addEventListener('hashchange', d, { once: true }));
      location.hash = href; await turned; refresh(); header.classList.add('is-in'); await frames(2);
      if (!fits()) await tick(300, t => { fly.style.opacity = 1 - t; });
      setTimeout(() => header.classList.remove('is-in'), 700);
    } else {                                        // 작업 이미지 자리로 줄어든다
      try { history.pushState(null, '', href); } catch {}
      const img = target.querySelector('img'), b0 = img.getBoundingClientRect();
      scrollTo({ top: scrollY + b0.top - Math.max(100, (H - b0.height) / 2), behavior: 'instant' });
      img.loading = 'eager'; await img.decode().catch(() => {});
      const b = img.getBoundingClientRect(), to = { x: b.left, y: b.top, w: b.width, h: b.height };
      await tick(900, t => { move(full, to, 1 - (1 - t) ** 3, 0); fly.style.opacity = 1 - span(t, .55, 1); });
      target.tabIndex = -1; target.focus({ preventScroll: true }); visit = { key, y: scrollY, img };
    }
    fly.remove();
  }
  /* ---------- 화면을 바꾸는 동안 남은 스크롤 관성이 새 화면을 밀지 않게 잡아 둔다 ---------- */
  // way: 관성의 방향(-1 위, 1 아래). 다 바뀐 뒤에는 그 방향의 관성만 잠깐 막고, 반대로 굴리거나 새로 굴리거나 손가락을 대면 곧바로 놓는다
  let busy = false;
  function hold(way) {
    const h = { y: null }; let done = false, at = performance.now(), size = 0; const rest = way < 0 ? 140 : 340;      // rest: 이만큼 쉬었다가 굴리면 새로 굴린 것. 다음 작업으로 넘어갈 때는 계속 내리던 중이라 길게 잡는다
    const drop = () => { for (const t of ['wheel', 'touchmove']) removeEventListener(t, stop); removeEventListener('scroll', pin); removeEventListener('touchstart', touch); busy = false; };
    const stop = e => {
      const t = performance.now(), d = Math.abs(e.deltaY || 0), fresh = t - at > rest || way < 0 && d >= 12 && d > size * 1.3;
      if (done && e.type === 'wheel' && (e.deltaY * way < 0 || fresh)) return drop();
      at = t; size = d; if (e.cancelable) e.preventDefault();
    };
    const touch = () => { if (done) drop(); };
    const pin = () => { if (h.y !== null && Math.abs(scrollY - h.y) > 1) scrollTo({ top: h.y, behavior: 'instant' }); };
    busy = true; for (const t of ['wheel', 'touchmove']) addEventListener(t, stop, { passive: false });
    addEventListener('scroll', pin); addEventListener('touchstart', touch, { passive: true });
    h.free = () => {
      const t0 = performance.now(); done = true;
      (function wait() { if (!busy) return; const t = performance.now(); if (t - at < rest && t - t0 < (way < 0 ? 700 : 1300)) return setTimeout(wait, 40); drop(); })();
    };
    return h;
  }

  /* ---------- 카드로 돌아가기: 들어온 자리(케이스 스터디 맨 위, 랜딩 이미지)에서 위로 올리면 표지가 보던 카드 자리로 줄어든다 ---------- */
  let visit = null;                                 // 카드에서 바로 온 랜딩: { key, y, img }. 읽으러 내려가면 잊는다
  const place0 = () => { const c = now(); return c ? { key: c.key, y: 0 } : visit; };
  async function back(v) {
    if (busy || !v || !api.cards) return;
    const h = hold(-1), flying = fits(), fly = div('cv-fly'), s = flying && scene(v.key), W = document.documentElement.clientWidth;
    try {
      let a = { left: 0, top: 0, width: W, height: 0 }, H = 0;
      const put = (b, k, sway) => { const n = [mix(a.left, b.left, k), mix(a.top, b.top, k), mix(a.width, b.width, k), mix(a.height, b.height, k)]; fly.style.clipPath = `inset(${n[1]}px ${W - n[0] - n[2]}px ${H - n[1] - n[3]}px ${n[0]}px)`; place(s, ...n, 0, null, sway); };
      if (flying) {
        fly.append(s.el); document.body.append(fly); H = fly.offsetHeight; a = v.img ? v.img.getBoundingClientRect() : { ...a, height: H }; put(a, 0, 0);
        await Promise.race([Promise.all([...s.el.querySelectorAll('img')].map(im => im.decode().catch(() => {}))), new Promise(d => setTimeout(d, 400))]);
      }
      visit = null;
      if (location.hash !== '#top') { const turned = new Promise(d => { addEventListener('hashchange', d, { once: true }); setTimeout(d, 600); }); location.hash = '#top'; await turned; }
      await frames(2);
      const el = api.cards.open(v.key); h.y = scrollY; await frames(3);
      if (flying) { const b = el.getBoundingClientRect(); await tick(900, t => { const k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; put(b, k, Math.sin(k * Math.PI)); fly.style.opacity = 1 - span(t, .86, 1); }); }
      el.querySelector('a').focus({ preventScroll: true });
    } finally { fly.remove(); h.free(); }
  }
  // 들어온 자리에서 새로 시작한 '위로'만 센다. 읽다가 한 번에 올라온 스크롤의 관성으로는 돌아가지 않는다
  // 새로 시작했다고 보는 때: 잠깐 쉬었다가 굴림 / 관성이 줄다가 다시 세짐(트랙패드를 또 쓸어 올림) / 맨 위에 닿고도 같은 세기로 계속 굴림(마우스 휠)
  let pull = 0, times = 0, last = 0, size = 0, since = 0, armed = false;
  const reset = () => { pull = times = since = 0; armed = false; };
  addEventListener('wheel', e => {
    const v = place0(), t = performance.now(), d = -e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? innerHeight : 1), gap = t - last, was = size;
    last = t; size = d; if (!v || busy || e.ctrlKey || !d) return;
    if (d < 0 || (!armed && scrollY > v.y + 1)) return reset();
    if (!since) since = t; if (gap > 1500) pull = times = 0;
    if (gap > 140) { armed = true; times++; }
    else if (t - since > 200 && d >= 12 && d > was * 1.3 || t - since > 350 && d >= 50 && d >= was * .97) armed = true;
    if (armed && (pull += d) > 40 || times > 1) { reset(); back(v); }
  }, { passive: true });
  let startY = null;
  addEventListener('touchstart', e => { const v = place0(); startY = v && !busy && scrollY <= v.y + 1 && e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', e => { if (startY === null) return; if (e.touches.length > 1 || e.touches[0].clientY < startY - 10) startY = null; else if (e.touches[0].clientY - startY > 70) { startY = null; back(place0()); } }, { passive: true });
  addEventListener('keydown', e => { if (['ArrowUp', 'PageUp'].includes(e.key) && !e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey && now() && scrollY <= 0) back(place0()); });
  addEventListener('scroll', () => { if (visit && !busy && (scrollY > visit.y + 120 || scrollY < visit.y - 300)) visit = null; }, { passive: true });
  addEventListener('hashchange', () => { visit = null; });

  // 누르기 전에 장면에 쓰는 이미지를 미리 받아 둔다
  const warm = () => { if (!still.matches) Object.values(SCENES).forEach(c => [c.img, ...c.props.map(p => 'intro/props/' + p[0])].forEach(f => { new Image().src = `images/${f}.webp`; })); };
  addEventListener('load', () => setTimeout(warm, 2500));
  const api = { scene, place, go, refresh, keys: Object.keys(SCENES), cards: null };      // cards: 카드 줄을 여는 방법 (reel.js가 넣는다)
  return api;
})();
