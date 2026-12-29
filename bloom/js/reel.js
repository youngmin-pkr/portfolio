// 인트로: 작업 카드가 휘며 날아와 아치로 늘어서고, 스크롤하면 옆으로 흐르다가 마지막 소개 카드가 커져 화면을 채운다
// - PC: 붙어 있는 화면(.reel__stage) 하나. 카드는 WebGL로 그리고, 같은 자리에 투명한 링크를 겹쳐 클릭과 키보드를 받는다
// - 모바일(900px 이하): 어두운 첫 화면 위로 세로 목록이 물결치듯 올라오고, 끝에서 소개가 커진다
// - 카드 추가·순서는 index.html의 .reel__cards. data-focus = 잘리는 이미지에서 보일 가로 위치(0~1), is-more = 모바일에서 숨김
// - 움직임 줄이기, WebGL이 없거나 이미지를 읽을 수 없으면(파일로 직접 열기) 카드 줄과 소개만 평범하게 보인다
(() => {
  const reel = document.getElementById('top'), $ = s => reel.querySelector(s), $$ = s => [...reel.querySelectorAll(s)];
  const stage = $('.reel__stage'), canvas = $('.reel__canvas'), list = $('.reel__cards'), items = [...list.children], imgs = $$('.reel__cards img');
  const nav = $('.reel__nav'), nameEl = $('.reel__name'), [numEl, kindEl] = $$('.reel__sub span'), [barTitle, barNum] = $$('.reel__bar span');
  const dash = $('.reel__dash'), ruler = $('.reel__ruler'), countEl = $('.reel__count'), meBox = $('.reel__me'), me = $('.me'), meText = $('.me__text'), letters = $$('.me__name b');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 900px)');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const smooth = v => v * v * (3 - 2 * v), out = v => 1 - (1 - v) ** 2, into = v => v * v * v;
  const START = 2, GAP = 10, TICKS = 57;            // 처음에 가운데 오는 카드(0부터), 카드 사이, 눈금 수
  const cards = items.map((el, i) => ({ el, title: el.dataset.title, kind: el.dataset.kind, focus: +el.dataset.focus, img: imgs[i], lift: 0, ratio: 1 }));
  cards.push({ title: 'About me', kind: 'Park Youngmin', focus: .5, lift: 0, ratio: 1 / 2.4 });   // 마지막은 소개
  const last = cards.length - 1;
  const ticks = Array.from({ length: TICKS }, () => ruler.appendChild(document.createElement('i')));

  /* ---------- WebGL ---------- */
  const VERT = `
precision highp float;
attribute vec2 a;
uniform vec2 uRes, uSize, uPos; uniform float uPow, uIntro, uClick;
varying vec2 vUv;
const float PI = 3.14159265;
void main(){
  vUv = vec2(a.x + .5, .5 - a.y);
  vec3 p = vec3(a * uSize + uPos, 0.);
  float c = cos(p.x / uRes.x * PI), side = 1. - smoothstep(-.2, .8, c), k = sin(uClick * PI);
  p.z += c * uIntro * 350. - side * abs(uPow) * 2.5;                       // 처음엔 원통처럼 다가오고, 빨리 넘기면 양끝이 뒤로 휜다
  p.y -= side * abs(uPow) * 2.5;
  p.x += sin(p.y * 63.) * sin(uIntro * PI) * 30. + uPow * .002 * uRes.x;   // 자리 잡는 동안 가장자리가 잘게 흔들린다
  p.z += (cos(p.x / uRes.x * 3.77) + cos(p.y / uRes.y * 3.77)) * k * 150.; // 누르면 부풀며 커진다
  p.x += sin(p.y * 22.) * k * 24.;
  gl_Position = vec4(p.xy / uRes * 2. * 600., 0., 600. - p.z);
}`;
  const FRAG = `
precision highp float;
uniform sampler2D uTex; uniform vec2 uSize; uniform float uRatio, uFocus;
varying vec2 vUv;
void main(){
  float r = uSize.x / uSize.y; vec2 fit = vec2(min(r / uRatio, 1.), min(uRatio / r, 1.));
  gl_FragColor = texture2D(uTex, vec2(vUv.x * fit.x + (1. - fit.x) * uFocus, vUv.y * fit.y + (1. - fit.y) * .5));
}`;
  const NX = 10, NY = 240;
  let gl = null, u = null;
  function setupGL() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    u = Object.fromEntries(['uRes', 'uSize', 'uPos', 'uPow', 'uIntro', 'uClick', 'uRatio', 'uFocus'].map(n => [n, gl.getUniformLocation(prog, n)]));
    const v = [], ix = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) v.push(i / NX - .5, j / NY - .5);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; ix.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  function upload(c, source, w, h) {
    const k = Math.min(1, 900 / h), t = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    t.getContext('2d').drawImage(source, 0, 0, t.width, t.height);
    c.ratio = w / h; c.tex = c.tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, c.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);   // 다른 곳의 이미지면 여기서 오류가 난다
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
  }
  // 소개 카드: 커지기 시작할 때 .me와 똑같이 겹치도록 같은 비율로 그린다
  function drawMe() {
    const w = 360, h = w * 2.4, t = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = t.getContext('2d'), css = getComputedStyle(me);
    x.fillStyle = css.backgroundColor; x.fillRect(0, 0, w, h);
    x.fillStyle = css.color; x.font = `700 ${w * .62}px ${getComputedStyle(letters[0]).fontFamily}`; x.textAlign = 'center';
    const m = x.measureText('영'), mid = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    letters.forEach((el, i) => x.fillText(el.textContent, w / 2, h / 2 + (i - 1) * h * .28 + mid));
    upload(cards[last], t, w, h);
  }

  /* ---------- 상태 ---------- */
  let live = false, flat = false, W = 0, H = 0, cw = 0, ch = 0, step = 0, travel = 0, zoom = 0, meSize = 0;
  let pos = 0, pow = 0, idx = -1, shown = -1, hover = -1, raf = 0, prev = 0, seen = true;
  let t0 = 0, loadAt = 0, loaded = false, phase = 'load', click = null, returnTo = null;   // phase: load → fly → rest

  function layout() {
    const wasLive = live;
    flat = still.matches || (!narrow.matches && gl === false);
    live = !flat && !narrow.matches;
    reel.classList.toggle('is-on', !flat); reel.classList.toggle('is-live', live);
    if (!live) { reel.style.height = ''; items.forEach(el => el.removeAttribute('style')); reel.classList.remove('is-zoom', 'is-loading', 'is-wait'); }
    if (flat) { me.removeAttribute('style'); meText.removeAttribute('style'); letters.forEach(b => b.removeAttribute('style')); return; }
    if (!reel.offsetWidth) return;                  // 케이스 스터디를 보는 중
    W = stage.clientWidth; H = me.offsetHeight; meSize = parseFloat(getComputedStyle(letters[0]).fontSize);
    if (live) {
      if (!wasLive) imgs.forEach(im => { im.loading = 'eager'; });
      const at = step ? pos / step : 0;
      cw = Math.min(W * .1, H * .178); ch = cw * 2.4; step = cw + GAP; travel = (last - START) * step; zoom = H * 1.3;
      if (wasLive && pos < travel) pos = at * step;
      reel.style.height = travel + zoom + H * 2.3 + 'px';                    // 옆으로 흐르기 + 커지기 + 잠깐 멈춤 + 본문이 덮는 동안
      items.forEach(el => { el.style.width = cw + 'px'; el.style.height = ch + 'px'; });
      dash.style.width = cw * .2 + 'px'; dash.style.marginLeft = -cw * .1 + 'px';
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
      if (!wasLive) pos = goal();
    }
    play();
  }
  const goal = () => clamp(-reel.getBoundingClientRect().top, 0, travel + zoom);

  /* ---------- 소개가 커진다: 카드 자리(rect)에서 화면 전체로 ---------- */
  function growMe(p, x, y, w, h, stacked) {
    const k = smooth(clamp(p / .75)), side = v => (v * (1 - k)).toFixed(1) + 'px';
    me.style.clipPath = k === 1 ? 'none' : `inset(${side(y)} ${side(W - x - w)} ${side(H - y - h)} ${side(x)})`;
    const part = (a, b) => smooth(clamp((p - a) / (b - a))), qx = part(.03, .5), qy = part(.22, .78), q = part(.2, .8), size = w * (stacked ? .62 : .27) / meSize;
    letters.forEach((b, i) => {
      const X = mix(x + w / 2 + (stacked ? 0 : (i - 1) * w * .28), W / 2 + (i - 1) * meSize * 1.02, qx), Y = mix(y + h / 2 + (stacked ? (i - 1) * h * .28 : 0), H * .4, qy);
      b.style.transform = `translate(${X.toFixed(2)}px, ${Y.toFixed(2)}px) scale(${mix(size, 1, q).toFixed(4)})`;
    });
    const t = smooth(clamp((p - .72) / .28));
    meText.style.opacity = t; meText.style.transform = `translateY(${((1 - t) * 40).toFixed(1)}px)`;
  }
  const setTicks = p => ticks.forEach((el, i) => { el.style.transform = `scaleY(${(Math.max(19, 30 * Math.cos((i / TICKS - p) * Math.PI)) / 30).toFixed(3)})`; });

  /* ---------- 제목 ---------- */
  let typing = 0;
  function setTitle(i, fly) {
    if (i === shown && !fly) return;
    shown = i; clearInterval(typing);
    const c = cards[i], text = c.title;
    numEl.textContent = `(${String(i + 1).padStart(2, '0')})`; kindEl.textContent = c.kind;
    if (fly) {                                      // 처음에는 글자가 하나씩 돌며 올라온다
      nameEl.replaceChildren(...[...text].map((ch, n) => {
        const b = document.createElement('b'); b.textContent = ch;
        b.animate([{ opacity: 0, transform: 'translate(-100px, 150px) rotateX(-400deg)' }, { opacity: 1, transform: 'none' }], { duration: 1000, delay: n * 30, easing: 'cubic-bezier(.25, .46, .45, .94)', fill: 'backwards' });
        return b;
      }));
      return;
    }
    let n = 0; const add = Math.max(1, Math.ceil(text.length / 10));
    nameEl.textContent = text.slice(0, add);
    typing = setInterval(() => { n += add; nameEl.textContent = text.slice(0, n + add); if (n + add >= text.length) clearInterval(typing); }, 20);
  }

  /* ---------- PC 한 장면 ---------- */
  function drawLive(now, dt) {
    const to = goal(), before = pos;
    pos = Math.abs(to - pos) < .3 ? to : pos + (to - pos) * (1 - Math.exp(-dt * 5));
    const speed = dt ? (Math.min(pos, travel) - Math.min(before, travel)) / dt : 0;
    pow += (clamp(-speed / 50, -60, 60) - pow) * Math.min(1, dt * 5); if (Math.abs(pow) < .02) pow = 0;

    // 로딩 → 날아오기 → 자리 잡기
    let offset = 0, grow = 1, intro = 0;
    if (phase === 'load') {
      const got = imgs.filter(im => im.complete).length / imgs.length;
      loadAt = Math.min(loaded ? 1 : Math.min(got, .95), loadAt + dt / 1.6);
      countEl.textContent = String(Math.round(loadAt * 100)).padStart(3, '0');
      countEl.style.left = loadAt * 390 - 14 + 'px'; setTicks(loadAt);
      grow = 0; intro = 1;
      if (loadAt === 1) { phase = 'fly'; t0 = now + 350; try { sessionStorage.setItem('intro', '1'); } catch {} }
    }
    if (phase === 'fly') {
      const t = (now - t0) / 1000;
      if (t > 0) reel.classList.remove('is-loading');
      offset = -1.5 * W * (1 - into(clamp(t))); grow = out(clamp(t / 1.8)); intro = 1 - out(clamp((t - 1) / .7));
      if (t > 1.25 && shown < 0) { setTitle(idx < 0 ? START : idx, true); reel.classList.remove('is-wait'); }
      if (t > 2.4) { phase = 'rest'; reel.classList.toggle('is-hint', pos < 4); }
    }
    if (phase === 'rest' && pos > 4) reel.classList.remove('is-hint');

    const along = START * step + Math.min(pos, travel), p = clamp((pos - travel) / zoom);
    const quiet = Math.abs(speed) < 30 && phase === 'rest' && !click;
    idx = clamp(Math.floor((along + cw / 2) / step), 0, last);
    const pick = quiet && hover >= 0 ? hover : idx;
    if (phase === 'rest' || shown >= 0) setTitle(pick);
    if (phase !== 'load') setTicks(along / (last * step));

    // 누른 카드는 화면 전체로 커지고 나머지는 사라진다
    const cp = click ? clamp((now - click.t) / 750) : 0, ce = out(cp);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uPow, pow); gl.uniform1f(u.uIntro, intro);
    let moving = false;
    cards.forEach((c, i) => {
      const goalLift = quiet && i === pick || i === last && p > 0 ? 20 : 0;
      c.lift = Math.abs(goalLift - c.lift) < .1 ? goalLift : c.lift + (goalLift - c.lift) * Math.min(1, dt * 14);
      if (c.lift !== goalLift) moving = true;
      const x = i * step - along + offset, y = Math.cos(x / W * Math.PI) * H * .1 - H * .11 + c.lift;
      c.x = x; c.y = y;
      if (c.el) { const off = Math.abs(x) > W * .7; c.el.style.visibility = off && !c.el.contains(document.activeElement) ? 'hidden' : ''; if (!off) c.el.style.transform = `translate(${(x - cw / 2).toFixed(1)}px, ${(-y - ch / 2).toFixed(1)}px)`; }
      if (!c.tex || Math.abs(x) > W * 1.1 || grow === 0 || (i === last && p > 0)) return;
      const mine = click && click.i === i, s = click && !mine ? grow * (1 - clamp(cp * 5)) : grow;
      if (s <= 0) return;
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.uniform2f(u.uSize, mine ? mix(cw, W, ce) : cw * s, mine ? mix(ch, H, ce) : ch * s);
      gl.uniform2f(u.uPos, mine ? x * (1 - ce) : x, mine ? y * (1 - ce) : y);
      gl.uniform1f(u.uClick, mine ? ce : 0); gl.uniform1f(u.uRatio, c.ratio);
      gl.uniform1f(u.uFocus, clamp(c.focus + clamp(x / W, -.6, .6) * .16));  // 이미지가 카드 안에서 조금 늦게 따라온다
      gl.drawElements(gl.TRIANGLES, NX * NY * 6, gl.UNSIGNED_SHORT, 0);
    });
    const d = cards[pick], line = quiet && p === 0 ? d.lift / 20 : 0;
    dash.style.transform = `translate(${d.x.toFixed(1)}px, ${(-d.y - ch / 2 - 15).toFixed(1)}px) scaleX(${line.toFixed(3)})`;
    reel.classList.toggle('is-zoom', p > 0);
    if (p > 0) { const c = cards[last]; growMe(p, W / 2 + c.x - cw / 2, H / 2 - c.y - ch / 2, cw, ch, true); }
    if (cp === 1 && !click.done) {
      click.done = true; canvas.style.opacity = 0;
      const href = click.href; returnTo = scrollY;
      setTimeout(() => { location.hash = href; click = null; canvas.style.opacity = ''; }, 250);
    }
    return phase !== 'rest' || pos !== to || pow !== 0 || moving || (click && !click.done);
  }

  /* ---------- 모바일 한 장면 ---------- */
  function drawNarrow() {
    const vis = cards.filter(c => c.el && !c.el.classList.contains('is-more')), top = list.getBoundingClientRect().top, h = W / 2 - 15, s = h + GAP, bar = 90;
    vis.forEach((c, i) => { const d = clamp((top + GAP + i * s - bar) / s - .6, -4, 4); c.el.style.transform = `translateX(${((1 - Math.cos(d * .6366)) * W / 3).toFixed(1)}px)`; });
    const meTop = meBox.getBoundingClientRect().top, n = clamp(Math.floor((bar + s / 2 - top) / s), 0, vis.length - 1);
    nav.classList.toggle('is-list', top < 150 && meTop > bar + 40);
    reel.classList.toggle('is-paper', top < H * .3);
    ruler.classList.toggle('is-off', meTop < H * .6);
    barTitle.textContent = vis[n].title; barNum.textContent = `${n + 1}/${vis.length}`;
    setTicks(clamp((H - top) / (meTop - top)));
    if (meTop < H) growMe(clamp((H * .6 - meTop) / (H * 1.1)), 15, 0, W - 30, h, false);
  }

  /* ---------- 반복 ---------- */
  function frame(now) {
    raf = 0;
    if (!seen || flat || document.hidden || !reel.offsetWidth) return;
    const dt = Math.min(now - prev, 50) / 1000; prev = now;
    if (!live) return drawNarrow();
    if (gl && drawLive(now, dt)) raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf) { prev = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  /* ---------- 입력 ---------- */
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  let drag = null, dragged = false;
  items.forEach((el, i) => {
    el.addEventListener('pointerenter', e => { if (live && e.pointerType === 'mouse') { hover = i; play(); } });
    el.addEventListener('pointerleave', () => { hover = -1; play(); });
    el.addEventListener('focusin', () => {
      if (live && el.querySelector(':focus-visible')) jump(reel.offsetTop + Math.max(0, i - START) * step);
    });
    el.addEventListener('click', e => {
      if (!live) return;
      const href = el.firstElementChild.getAttribute('href');
      if (dragged || click) { e.preventDefault(); return; }
      if (!href.startsWith('#case-') || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); hover = -1; click = { i, href, t: performance.now() }; play();
    });
  });
  stage.addEventListener('pointerdown', e => { dragged = false; if (live && e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('.reel__nav')) drag = { x: e.clientX, y: scrollY }; });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const d = drag.x - e.clientX; if (Math.abs(d) > 6) dragged = true;
    if (dragged) jump(drag.y + d * 2);
  });
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { drag = null; });
  addEventListener('scroll', play, { passive: true });
  document.addEventListener('visibilitychange', play);
  // 카드로 들어갔다가 뒤로 오면 보던 카드로 돌아온다
  addEventListener('hashchange', () => { if (!location.hash && returnTo !== null) { const y = returnTo; requestAnimationFrame(() => { jump(y); pos = goal(); play(); }); } });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); }).observe(reel);
  new ResizeObserver(layout).observe(stage);
  still.addEventListener('change', layout); narrow.addEventListener('change', () => { layout(); prepare(); });

  /* ---------- 시작 ---------- */
  let prepared = false;
  async function prepare() {
    if (prepared || !live) return;
    prepared = true;
    if (!setupGL()) { gl = false; return layout(); }
    layout();
    const fonts = Promise.race([Promise.all([document.fonts.load("700 100px 'Noto Serif KR'", '박영민'), document.fonts.load("italic 30px 'Playfair Display'")]).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
    try {
      await Promise.all([...cards.slice(0, last).map(async c => {
        await c.img.decode().catch(() => {});
        if (c.img.naturalWidth) upload(c, c.img, c.img.naturalWidth, c.img.naturalHeight);
      }), fonts.then(drawMe)]);
    } catch { gl = false; return layout(); }
    loaded = true; play();
  }
  canvas.addEventListener('webglcontextlost', () => { gl = false; layout(); });
  // 같은 탭에서 다시 보면 로딩은 건너뛰고 날아오기만, 다른 위치로 바로 들어오면 둘 다 건너뛴다
  let visited = false; try { visited = sessionStorage.getItem('intro') === '1'; } catch {}
  if (location.hash && location.hash !== '#top') phase = 'rest';
  else { reel.classList.add('is-wait', 'is-loading'); if (visited) loadAt = .8; }
  layout(); prepare();
})();
