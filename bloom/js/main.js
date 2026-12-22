// 1) 인트로: 문장 → 작은 英·珉이 커지며 뜻풀이로 이어진다
(() => {
  const intro = document.getElementById('intro');
  const say = intro.querySelector('.say');
  const means = intro.querySelector('.means');
  const pairs = ['bloom', 'polish'].map(k => ({
    from: intro.querySelector(`[data-from="${k}"]`),
    to: intro.querySelector(`[data-to="${k}"]`),
  }));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = v => Math.min(Math.max(v, 0), 1);
  const range = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };

  function update() {
    if (intro.offsetParent === null) return;            // 케이스 스터디를 보는 중
    const moving = !still.matches;                      // 움직임 줄이기: 두 화면을 위아래로 그대로
    intro.classList.toggle('is-motion', moving);
    pairs.forEach(({ from, to }) => { to.style.transform = ''; from.style.opacity = ''; });
    if (!moving) { say.style.cssText = means.style.cssText = ''; return; }

    const p = clamp(-intro.getBoundingClientRect().top / (intro.offsetHeight - innerHeight));
    const out = range(p, 0.18, 0.40);                   // 문장이 사라짐
    const fly = range(p, 0.22, 0.62);                   // 한자가 커지며 이동
    const rest = range(p, 0.52, 0.72);                  // 뜻풀이가 나타남

    say.style.opacity = 1 - out;
    say.style.visibility = out < 1 ? 'visible' : 'hidden';
    means.style.setProperty('--rest', rest);
    means.style.visibility = p > 0.2 ? 'visible' : 'hidden';

    pairs.forEach(({ from, to }) => {
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const scale = a.width / b.width + (1 - a.width / b.width) * fly;
      to.style.transform = `translate(${(a.left - b.left) * (1 - fly)}px, ${(a.top - b.top) * (1 - fly)}px) scale(${scale})`;
      to.style.opacity = p > 0.22 ? 1 : 0;
      from.style.opacity = p > 0.22 ? 0 : 1;
    });
  }

  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });
  addEventListener('resize', update);
  still.addEventListener('change', update);
  addEventListener('hashchange', () => requestAnimationFrame(update));
  document.fonts.ready.then(update);
  update();
})();

// 2) 해시로 메인 ↔ 케이스 스터디 전환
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
