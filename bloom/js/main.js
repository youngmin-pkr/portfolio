// 인트로: 스크롤 진행도에 따라 장면 1~4 전환
(() => {
  const intro = document.getElementById('intro');
  const scenes = [...document.querySelectorAll('.scene')];
  const num = document.getElementById('sceneNum');
  const SCENES = scenes.length;
  let current = -1;

  function setScene(i) {
    if (i === current) return;
    current = i;
    scenes.forEach((s, k) => s.classList.toggle('is-active', k === i));
    num.textContent = String(i + 1).padStart(2, '0');
  }

  function onScroll() {
    const rect = intro.getBoundingClientRect();
    const total = intro.offsetHeight - window.innerHeight;
    const progress = Math.min(Math.max(-rect.top / total, 0), 0.9999);
    setScene(Math.floor(progress * SCENES));
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScroll(); ticking = false; });
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
})();
