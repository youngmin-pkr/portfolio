// 해시로 메인 ↔ 케이스 스터디 전환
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
    if (!active) Cover.refresh();
    if (active) {
      scrollTo({ top: 0, behavior: 'instant' }); Cover.refresh();
      if (!first) heading.focus({ preventScroll: true });
    } else if (wasCase && location.hash) {
      const target = document.querySelector(location.hash);
      if (target) target.scrollIntoView({ behavior: 'instant' });
    }
  }
  addEventListener('hashchange', () => route(false));
  route(true);
})();

// 설계 결정: PC에서는 휴대폰을 오른쪽에 고정하고, 읽고 있는 결정의 화면으로 바꾼다
// 900px 이하, 스크립트가 꺼진 곳에서는 화면이 각 결정 바로 아래에 있다
document.querySelectorAll('.steps').forEach(box => {
  const steps = [...box.querySelectorAll('.step')];
  const media = steps.map(s => s.querySelector('.step__media'));
  const wide = matchMedia('(min-width: 901px)');
  const pin = document.createElement('div');
  pin.className = 'pin';
  pin.innerHTML = '<div class="pin__box"></div>';
  const show = n => media.forEach((m, i) => m.classList.toggle('is-on', i === n));
  const layout = () => {
    box.classList.toggle('is-pinned', wide.matches);
    if (wide.matches) { box.append(pin); pin.firstChild.append(...media); }
    else { steps.forEach((s, i) => s.append(media[i])); pin.remove(); }
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) show(steps.indexOf(e.target)); });
  }, { rootMargin: '-50% 0px -50% 0px' });
  steps.forEach(s => io.observe(s));
  wide.addEventListener('change', layout);
  show(0);
  layout();
});
