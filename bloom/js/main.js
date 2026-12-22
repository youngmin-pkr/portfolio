// 1) 인트로: 스크롤 진행도(0~1)에 따라 꽃·옥돌·글이 이어지며 움직인다
(() => {
  const intro = document.getElementById('intro');
  const actor = Object.fromEntries([...intro.querySelectorAll('[data-actor]')].map(e => [e.dataset.actor, e]));
  const text = Object.fromEntries([...intro.querySelectorAll('[data-text]')].map(e => [e.dataset.text, e]));
  const petals = [...actor.flower.querySelectorAll('.petal')];
  const shine = actor.stone.querySelector('.shine');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 720px)');

  const clamp = v => Math.min(Math.max(v, 0), 1);
  const ease = v => v * v * (3 - 2 * v);
  // [진행도, 값...] 목록 사이를 부드럽게 잇는다
  function track(p, keys) {
    if (p <= keys[0][0]) return keys[0].slice(1);
    for (let i = 1; i < keys.length; i++) {
      const [a, ...from] = keys[i - 1], [b, ...to] = keys[i];
      if (p <= b) { const t = ease((p - a) / (b - a)); return from.map((v, k) => v + (to[k] - v) * t); }
    }
    return keys[keys.length - 1].slice(1);
  }
  // 위치(x, y)는 무대 크기 대비 %, s는 배율
  function place(el, [x, y, s, o]) {
    el.style.transform = `translate(${x}vw, ${y}svh) scale(${s})`;
    el.style.opacity = o;
  }

  function render(p) {
    const m = narrow.matches;
    place(actor.seed, track(p, [[0.12, 0, -8, 1, 1], [0.24, 0, -6, 3, 0]]));
    place(actor.flower, track(p, m
      ? [[0.16, 0, -8, .2, 0], [0.34, 0, -12, 1, 1], [0.44, 0, -12, 1, 1], [0.58, -26, -28, .4, 1], [0.70, -26, -28, .4, 1], [0.84, -18, -18, .62, 1]]
      : [[0.16, 0, -8, .2, 0], [0.34, 4, -2, 1, 1], [0.44, 4, -2, 1, 1], [0.58, -22, -18, .36, 1], [0.70, -22, -18, .36, 1], [0.84, -7, -17, .52, 1]]));
    place(actor.stone, track(p, m
      ? [[0.42, 40, 0, .6, 0], [0.60, 0, -8, 1, 1], [0.70, 0, -8, 1, 1], [0.84, 18, -18, .56, 1]]
      : [[0.42, 40, 0, .6, 0], [0.60, 7, -2, 1, 1], [0.70, 7, -2, 1, 1], [0.84, 7, -17, .48, 1]]));

    const open = track(p, [[0.14, 0], [0.36, 1]])[0];
    petals.forEach((el, i) => {
      const t = ease(clamp(open * 1.5 - (i % 5) * 0.1));
      el.style.transform = `rotate(${(1 - t) * -40}deg) scale(${0.12 + t * 0.88})`;
    });
    shine.style.transform = `translateX(${track(p, [[0.54, -340], [0.70, 340]])[0]}px)`;

    const show = {
      seed: [[0.12, 1], [0.20, 0]],
      bloom: [[0.24, 0], [0.32, 1], [0.44, 1], [0.50, 0]],
      polish: [[0.52, 0], [0.60, 1], [0.70, 1], [0.76, 0]],
      name: [[0.78, 0], [0.88, 1]],
    };
    for (const [name, keys] of Object.entries(show)) {
      const o = track(p, keys)[0];
      text[name].style.opacity = o;
      text[name].style.visibility = o > 0.01 ? 'visible' : 'hidden';
      text[name].style.setProperty('--rise', `${(1 - o) * 24}px`);
    }
  }

  function update() {
    if (intro.offsetParent === null) return;            // 케이스 스터디를 보는 중
    if (still.matches) return render(1);                // 움직임 줄이기: 최종 화면만
    const total = intro.offsetHeight - innerHeight;
    render(total > 0 ? clamp(-intro.getBoundingClientRect().top / total) : 1);
  }

  document.documentElement.classList.add('js');
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });
  addEventListener('resize', update);
  still.addEventListener('change', update);
  addEventListener('hashchange', () => requestAnimationFrame(update));
  update();
})();

// 2) 히어로의 英·珉 클릭 반응
document.querySelectorAll('.touch').forEach(btn => {
  btn.addEventListener('click', () => {
    btn.classList.remove('is-play');
    void btn.offsetWidth;                                // 애니메이션 다시 시작
    btn.classList.add('is-play');
  });
});

// 3) 해시로 메인 ↔ 케이스 스터디 전환
(() => {
  const home = [document.getElementById('mainPage'), document.getElementById('home')];
  const cases = [...document.querySelectorAll('.case')];
  const title = document.title;
  function route(first) {
    const active = cases.find(c => '#' + c.id === location.hash);
    const wasCase = cases.some(c => !c.hidden);
    home.forEach(el => { el.hidden = !!active; });
    cases.forEach(c => { c.hidden = c !== active; });
    const heading = active && active.querySelector('h1');
    document.title = active ? `${heading.textContent} · 박영민` : title;
    if (active) {
      scrollTo({ top: 0, behavior: 'instant' });
      if (!first) heading.focus({ preventScroll: true });
    } else if (wasCase && location.hash) {
      const target = document.querySelector(location.hash);
      if (target) target.scrollIntoView({ behavior: 'instant' });
    }
  }
  addEventListener('hashchange', () => route(false));
  route(true);
})();
