// 1) 히어로의 英·珉 클릭 반응
document.querySelectorAll('.touch').forEach(btn => {
  btn.addEventListener('click', () => {
    btn.classList.remove('is-play');
    void btn.offsetWidth;                                // 애니메이션 다시 시작
    btn.classList.add('is-play');
  });
});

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
