// 프로젝트: 꽃처럼 흩어진 점들이 모여 작업 화면이 된다(Bloom → Polish)
// - 스크롤이 진행을 정한다: 점(꽃) → 1번 화면 → 다시 피었다가 → 2번 화면. 다 모이면 실제 화면으로 바뀐다
// - 점은 .project__thumb 안의 휴대폰 목업(.phone)을 읽는다. 어두운 곳일수록 큰 점. 이미지를 바꾸면 저절로 그 이미지가 된다
// - 움직임 줄이기, 낮은 화면이면 평범한 목록으로 둔다
(() => {
  const list = document.querySelector('.projects'), items = [...list.querySelectorAll('.project')];
  const thumbs = items.map(el => el.querySelector('.project__thumb')), bodies = items.map(el => el.querySelector('.project__body'));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const track = document.createElement('div'); track.className = 'stage-track';
  list.before(track); track.append(list);
  const canvas = document.createElement('canvas'); canvas.className = 'stage__dots'; canvas.setAttribute('aria-hidden', 'true');
  const label = document.createElement('p'); label.className = 'stage__count mono'; label.setAttribute('aria-hidden', 'true');
  list.append(canvas, label);
  const x = canvas.getContext('2d'), n = items.length;
  const clamp = v => Math.max(0, Math.min(1, v)), smooth = v => v * v * (3 - 2 * v);
  let on = false, W = 0, H = 0, step = 9, dots = [], g = 0, raf = 0, seen = false, last = 0, ink = '#101011';

  /* 화면 하나를 점 격자의 밝기로 읽는다 */
  function tones(thumb, cols, rows) {
    const c = Object.assign(document.createElement('canvas'), { width: cols, height: rows }), q = c.getContext('2d', { willReadFrequently: true });
    const base = thumb.getBoundingClientRect(), k = cols / base.width;
    q.fillStyle = '#fff'; q.fillRect(0, 0, cols, rows);
    const box = el => { const r = el.getBoundingClientRect(); return [(r.left - base.left) * k, (r.top - base.top) * k, r.width * k, r.height * k]; };
    const fill = (el, color, round) => { const a = box(el); q.fillStyle = color; q.beginPath(); if (q.roundRect) q.roundRect(...a, a[2] * round); else q.rect(...a); q.fill(); };
    const phones = [...thumb.querySelectorAll('.phone')].sort((a, b) => a.offsetWidth - b.offsetWidth);   // 앞에 있는 큰 휴대폰을 마지막에
    for (const el of phones) {
      fill(el.querySelector('.phone__body'), '#000', .15); fill(el.querySelector('.phone__screen'), '#e6e6e6', .12);
      const im = el.querySelector('img'); if (im && im.complete && im.naturalWidth) q.drawImage(im, ...box(im));
    }
    try { const d = q.getImageData(0, 0, cols, rows).data; return i => 1 - (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; } catch { return () => .5; }
  }

  function layout() {
    on = !still.matches && innerHeight >= 600;
    list.classList.toggle('is-stage', on); track.style.height = on ? (n * 120 + 60) + 'svh' : '';
    if (!on) { for (const el of [...thumbs, ...bodies, ...items]) el.removeAttribute('style'); return; }
    const t = thumbs[0], r = t.getBoundingClientRect(), p = list.getBoundingClientRect();
    if (!r.width) return;                           // 케이스 스터디를 보는 중
    W = t.offsetWidth; H = t.offsetHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    Object.assign(canvas.style, { left: r.left - p.left + 'px', top: r.top - p.top + 'px', width: W + 'px', height: H + 'px' });
    Object.assign(label.style, { left: r.left - p.left + 'px', top: r.top - p.top + 'px' });
    canvas.width = W * dpr; canvas.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink = getComputedStyle(list).getPropertyValue('--ink').trim();
    step = W < 500 ? 6 : 9;
    const cols = Math.floor(W / step), rows = Math.floor(H / step), maps = thumbs.map(el => tones(el, cols, rows)), R = Math.min(W, H) * .47;
    dots = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const px = (i + .5) * W / cols, py = (j + .5) * H / rows, dx = px - W / 2, dy = py - H / 2, d = Math.hypot(dx, dy);
      dots.push({ dx, dy, d, a: Math.atan2(dy, dx), far: d / Math.hypot(W, H) * 2, in: d / R, rnd: Math.random(), rnd2: Math.random() * 6.283, tone: maps.map(m => Math.sqrt(m(j * cols + i))) });
    }
    draw(performance.now());
  }

  /* 꽃: 말린 결이 천천히 돈다 */
  const petal = (p, t) => {
    const wob = 1 + .07 * Math.sin(p.a * 3 + t * .3);
    if (p.in > wob) return 0;
    const fold = .5 + .5 * Math.sin(p.a * 2 - Math.sqrt(p.in) * 11 + t * .35), light = .72 + .28 * Math.cos(p.a + .8);
    return (.16 + .84 * fold * fold) * light * (p.in > wob - .06 ? 1.15 : 1);
  };

  // 0 = 꽃, 1 = 1번 화면, 2 = 2번 화면 …
  function goal() {
    const r = track.getBoundingClientRect(), vh = innerHeight;
    if (!r.height) return g;
    const s = clamp((vh * .45 - r.top) / (r.height - vh * .55)) * n, i = Math.min(n - 1, Math.floor(s));
    return i + clamp((s - i - .04) / .56);
  }

  function draw(now) {
    const t = now / 1000, i = Math.min(n - 1, Math.floor(g)), f = g - i;       // i번째 모양에서 i+1번째 모양으로
    const near = Math.max(0, Math.round(g) - 1), sharp = g < .5 ? 0 : smooth(clamp(1 - Math.abs(g - Math.round(g)) / .07));
    items.forEach((el, k) => {
      const mine = k === near, off = g - (k + 1), show = mine ? smooth(clamp(1 - Math.abs(k === 0 && off < 0 ? off * .9 : off) * 2.1)) : 0;
      el.style.zIndex = mine ? 1 : 0; el.style.pointerEvents = mine && show > .5 ? '' : 'none';
      bodies[k].style.opacity = show; bodies[k].style.transform = `translateY(${(-off * 90).toFixed(1)}px)`;
      thumbs[k].style.opacity = mine ? sharp : 0;
    });
    label.textContent = `0${near + 1} / 0${n}`;
    x.clearRect(0, 0, W, H);
    canvas.style.opacity = 1 - sharp;
    if (sharp === 1) return;
    x.fillStyle = ink; x.beginPath();
    const max = step * .56, cx = W / 2, cy = H / 2;
    for (const p of dots) {
      const q = smooth(clamp(f * 1.32 - p.far * .2 - p.rnd * .12)), mid = i === 0 ? 1 - q : 4 * q * (1 - q);   // 가운데부터 모인다
      const from = i === 0 ? 0 : p.tone[i - 1], bloom = mid > .01 ? petal(p, t) : 0;
      const v = (from * (1 - q) + p.tone[i] * q) * (1 - mid) + bloom * mid;   // 화면 → 꽃 → 화면
      const r = v * max; if (r < .35) continue;
      const air = 4 * mid * (1 - mid), turn = air * 1.1 * (1 - Math.min(1, p.far)), jump = air * step * (.6 + p.rnd * 4);
      const c = Math.cos(turn), s = Math.sin(turn);
      const X = cx + p.dx * c - p.dy * s + Math.cos(p.rnd2) * jump, Y = cy + p.dx * s + p.dy * c + Math.sin(p.rnd2) * jump;
      x.moveTo(X + r, Y); x.arc(X, Y, r, 0, 6.2832);
    }
    x.fill();
  }

  function frame(now) {
    raf = 0; if (!seen || !on || document.hidden || !track.offsetHeight) return;
    const k = Math.min(now - last, 50) / 1000, to = goal(); last = now;
    g = Math.abs(to - g) < .001 ? to : g + (to - g) * Math.min(1, k * 9);
    draw(now);
    if (g !== to || g % 1 || g === 0) raf = requestAnimationFrame(frame);       // 다 모여 멈추면 쉰다
  }
  const play = () => { if (!raf && seen && on) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  new ResizeObserver(() => { layout(); play(); }).observe(track.parentElement);
  addEventListener('resize', layout); still.addEventListener('change', layout);
  addEventListener('scroll', play, { passive: true }); document.addEventListener('visibilitychange', play);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); }).observe(track);
  list.addEventListener('load', layout, true);      // 이미지가 늦게 오면 다시 읽는다
  // 키보드로 들어온 프로젝트를 보여준다
  items.forEach((el, k) => el.addEventListener('focusin', () => {
    if (on && Math.round(g) !== k + 1) { const h = track.offsetHeight, vh = innerHeight; scrollTo({ top: track.getBoundingClientRect().top + scrollY - vh * .45 + (k + .8) / n * (h - vh * .55) }); }
  }));
  layout();
})();
