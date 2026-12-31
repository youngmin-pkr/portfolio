// 인트로: 작업 카드가 휘며 날아와 아치로 늘어서고, 스크롤하면 옆으로 흐르다가 마지막 소개 카드가 커져 화면을 채운다
// - PC: 붙어 있는 화면(.reel__stage) 하나. 카드는 WebGL로 그리고, 같은 자리에 투명한 링크를 겹쳐 클릭과 키보드를 받는다
// - 모바일(900px 이하): 첫 화면 위로 세로 목록이 물결치듯 올라오고, 끝에서 소개가 커진다
// - 카드를 누르면 js/cover.js가 같은 장면을 화면 전체로 키우며 케이스 스터디로 잇는다 (data-cover = 장면 이름)
// - 카드 추가·순서는 index.html의 .reel__cards. data-ko / data-en = 제목|종류. 썸네일은 cover.js 장면을 캡처한 images/intro (세로 1000×1900, 모바일용 가로 -wide 1400×700)
// - 소개는 큰 글자 + 알갱이 막으로 된 꽃공(js/bloom.js). 더 스크롤하면 글자는 알갱이로 사라지고 꽃공은 활짝 피었다가 둥글게 다듬어지며 본문의 소개(#about) 옆으로 내려간다
// - 언어는 #top의 data-lang(ko | en). 바꾼 뒤 reelchange 이벤트를 보내면 다시 그린다
// - 움직임 줄이기, WebGL이 없거나 이미지를 읽을 수 없으면(파일로 직접 열기) 카드 줄과 소개만 평범하게 보인다
(() => {
  const reel = document.getElementById('top'), $ = s => reel.querySelector(s), $$ = s => [...reel.querySelectorAll(s)];
  const stage = $('.reel__stage'), canvas = $('.reel__canvas'), list = $('.reel__cards'), items = [...list.children], imgs = $$('.reel__cards img');
  const nav = $('.reel__nav'), nameEl = $('.reel__name'), [numEl, kindEl] = $$('.reel__sub span'), [barTitle, barNum] = $$('.reel__bar span');
  const dash = $('.reel__dash'), ruler = $('.reel__ruler'), countEl = $('.reel__count'), meBox = $('.reel__me'), me = $('.me'), art = $('.me__art'), words = $$('.me__lines b'), meFoot = $('.me__foot');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 900px)');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const smooth = v => v * v * (3 - 2 * v), out = v => 1 - (1 - v) ** 2, into = v => v * v * v;
  const START = 2, GAP = 12, TICKS = 57, TALL = 1.9, RATE = 2;   // 처음에 가운데 오는 카드(0부터), 카드 사이, 눈금 수, 카드 비율, 카드 1px에 필요한 스크롤
  const BEND = 45, PULL = 4.2, MAX = 80;            // 양끝이 뒤로 꺾이는 정도: 가만히 있을 때, 넘기는 속도에 따라, 속도 한도
  const cards = items.map((el, i) => ({ el, names: el.dataset, focus: .5, img: imgs[i], lift: 0, ratio: 1 }));
  cards.push({ names: { ko: '박영민, UI/UX 디자이너|소개', en: 'Park Youngmin|About me' }, focus: .5, lift: 0, ratio: 1 / TALL });   // 마지막은 소개
  const last = cards.length - 1;
  const ticks = Array.from({ length: TICKS }, () => ruler.appendChild(document.createElement('i')));

  /* ---------- WebGL ---------- */
  const VERT = `
precision highp float;
attribute vec2 a;
uniform vec2 uRes, uSize, uPos; uniform float uPow, uIntro;
varying vec2 vUv; varying float vSide;
const float PI = 3.14159265;
void main(){
  vUv = vec2(a.x + .5, .5 - a.y);
  vec3 p = vec3(a * uSize + uPos, 0.);
  float c = cos(p.x / uRes.x * PI), side = 1. - smoothstep(-.15, .75, c);
  vSide = side;
  p.z += c * uIntro * 350. - side * (${BEND}. + abs(uPow) * ${PULL});   // 처음엔 원통처럼 다가오고, 빨리 넘길수록 양끝이 뒤로 꺾인다
  p.y -= side * abs(uPow) * 1.6;
  p.x += sin(p.y * 63.) * sin(uIntro * PI) * 30.;                          // 자리 잡는 동안 가장자리가 잘게 흔들린다
  gl_Position = vec4(p.xy / uRes * 2. * 600., 0., 600. - p.z);
}`;
  const FRAG = `
precision highp float;
uniform sampler2D uTex; uniform vec2 uSize; uniform float uRatio, uFocus, uShade, uPad, uFade;
varying vec2 vUv; varying float vSide;
void main(){
  if (uShade > 0.) {                                 // 그림자: 카드 밖으로 부드럽게 옅어진다
    vec2 q = abs(vUv - .5) * uSize - uSize * .5 + uPad;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
    float a = uShade * pow(1. - smoothstep(-uPad * .7, uPad, d), 1.6);
    gl_FragColor = vec4(vec3(.09, .04, .05) * a, a); return;
  }
  float r = uSize.x / uSize.y; vec2 fit = vec2(min(r / uRatio, 1.), min(uRatio / r, 1.));
  gl_FragColor = texture2D(uTex, vec2(vUv.x * fit.x + (1. - fit.x) * uFocus, vUv.y * fit.y + (1. - fit.y) * .5));
  gl_FragColor.rgb *= 1. - vSide * .3;                // 꺾여 돌아간 면은 어두워진다
  gl_FragColor *= uFade;
}`;
  // 다 그린 화면을 옮기며 양끝을 당긴다. 화면 밖으로 밀린 만큼 끝 줄이 길게 늘어나 빨려 들어가는 것처럼 보인다
  const POST = `
precision highp float;
uniform sampler2D uTex; uniform float uPow;
varying vec2 vUv;
void main(){
  float u = vUv.x * 2. - 1., e = smoothstep(.35, 1., abs(u));
  gl_FragColor = texture2D(uTex, vec2(vUv.x - uPow * .0016 - sign(u) * e * e * abs(uPow) * .002, vUv.y));
}`;
  const QUAD = 'attribute vec2 a; varying vec2 vUv; void main(){ vUv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';
  const NX = 24, NY = 240;
  let gl = null, u = null, post = null, main = null, quad = null, ms = null, flatFbo = null, screenTex = null;
  function compile(vert, frag) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog);
    return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
  }
  function setupGL() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) return false;
    const prog = compile(VERT, FRAG), last2 = compile(QUAD, POST);
    if (!prog || !last2) return false;
    main = { prog, vao: gl.createVertexArray() }; quad = { prog: last2, vao: gl.createVertexArray() }; post = gl.getUniformLocation(last2, 'uPow');
    ms = gl.createFramebuffer(); flatFbo = gl.createFramebuffer(); screenTex = gl.createTexture(); ms.color = gl.createRenderbuffer();
    gl.bindVertexArray(quad.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(main.vao); gl.useProgram(prog);
    u = Object.fromEntries(['uRes', 'uSize', 'uPos', 'uPow', 'uIntro', 'uRatio', 'uFocus', 'uShade', 'uPad', 'uFade'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const v = [], ix = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) v.push(i / NX - .5, j / NY - .5);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * (NX + 1) + i; ix.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  function sizeGL() {
    const w = canvas.width, h = canvas.height;
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.color);
    gl.bindTexture(gl.TEXTURE_2D, screenTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); edges(gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flatFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, screenTex, 0);
    gl.viewport(0, 0, w, h);
  }
  const edges = min => { for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v); };
  function upload(c, source, w, h) {
    const k = Math.min(1, 1300 / h), t = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    t.getContext('2d').drawImage(source, 0, 0, t.width, t.height);
    c.ratio = w / h; c.tex = c.tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, c.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);   // 다른 곳의 이미지면 여기서 오류가 난다
    gl.generateMipmap(gl.TEXTURE_2D);
    edges(gl.LINEAR_MIPMAP_LINEAR);
  }
  /* ---------- 소개 카드의 그림: 바탕 그라데이션과 꽃공 (js/bloom.js) ---------- */
  const flower = $('.me__flower'), bloom = Bloom(flower), ball = { x: 0, y: 0, size: 1, open: 0, form: 0 };   // ball: 지금 화면에서 꽃공의 가운데, 크기, 움직이는 정도, 고리로 풀린 정도
  let settled = false, inked = false;               // settled: 글자가 제자리에 다 왔다(그때부터 꽃공과 한 화면에 그려 같이 휜다), inked: 그릴 글자가 준비됐다
  function paintMe() {
    const css = getComputedStyle(me), x = art.getContext('2d'), g = x.createLinearGradient(256, 0, 0, 256);
    g.addColorStop(0, css.getPropertyValue('--m0').trim()); g.addColorStop(.8, css.getPropertyValue('--m1').trim()); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  }
  // 꽃공의 가운데와 크기. 카드 그림(WebGL)과 커지는 화면(DOM)이 같은 값을 쓴다
  const spot = (w, h) => ({ size: (h > w ? Math.min(w * .98, h * .6) : Math.min(h * .84, w * .56)) / Bloom.SIZE, x: w * .5, y: h * .5 });
  // 큰 글자의 자리: 세로 칸이면 다섯 줄, 가로 칸이면 세 줄. 낱말마다 [왼쪽, 위, 크기]
  function setWords(w, h) {
    const tall = h > w, size = tall ? Math.min(w * .184, h * .106) : Math.min(w * .096, h * .19), k = size / 200, wide = words.map(el => el.offsetWidth * k), row = size * 1.2, gap = size * .24;
    const m = w * (tall ? .055 : .1), y = tall ? [0, 1, 2, 3, 4].map(i => h * .5 + (i - 2.5) * row * .95 + (Math.floor(i / 2) - .8) * gap) : [0, 0, 1, 1, 2].map(i => h * (.25 + i * .255) - row / 2);
    const x = tall ? [m, m, w - m - Math.max(wide[2], wide[3]), w - m - Math.max(wide[2], wide[3]), m] : [m, m + wide[0] + gap, w - m - wide[3] - gap - wide[2], w - m - wide[3], m + w * .068];
    return words.map((_, i) => [x[i], y[i], k]);
  }
  const split = () => { const p = setWords(W, H); return (p[1][1] + p[2][1] + 240 * p[1][2]) / 2; };      // 첫 구절과 나머지 사이의 높이
  function writeWords(x, w, h) {
    const css = getComputedStyle(words[0]); x.fillStyle = css.color;
    setWords(w, h).forEach(([X, Y, k], i) => {
      const size = 200 * k, line = size * 1.2; x.font = `${css.fontWeight} ${size}px ${css.fontFamily}`; x.letterSpacing = parseFloat(css.letterSpacing) * k + 'px';
      const m = x.measureText('가'); x.fillText(words[i].textContent, X, Y + (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    });
  }
  const paper = (w, h, k = 1) => { const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); return [c, x]; };
  // 소개 카드: 커지기 시작할 때 .me와 똑같이 겹치도록 같은 비율로 그린다
  function drawMe() {
    const w = 500, h = w * TALL, [t, x] = paper(w, h), at = spot(w, h), box = Math.min(W, H), r = at.size * 1.25, k = flower.width / W;
    bloom.draw({ x: W / 2, y: H / 2, size: box / 1.25, open: 0 });          // 그린 바로 그 순간에만 읽을 수 있다
    x.imageSmoothingQuality = 'high'; x.drawImage(art, 0, 0, w, h);
    x.drawImage(flower, (W - box) / 2 * k, (H - box) / 2 * k, box * k, box * k, at.x - r / 2, at.y - r / 2, r, r);
    writeWords(x, w, h); upload(cards[last], t, w, h);
  }
  // 캔버스를 화면에 맞춘다. 너무 큰 화면에서는 해상도를 조금 낮춘다
  let sharp = 4e6, lag = 0;                          // sharp: 꽃공 캔버스의 최대 픽셀 수. 그리기가 버거운 기기에서는 한 단계씩 줄인다
  function fitBloom(w, h) { bloom.resize(w, h, Math.min(devicePixelRatio || 1, 2, Math.sqrt(sharp / (w * h)))); inked = false; }
  function drawBloom(now, dt) {
    if (settled && dt) { lag += (dt - lag) * .04; if (lag > .026 && sharp > 1.2e6) { sharp = Math.min(sharp, W * H * 4) / 1.7; lag = .012; fitBloom(W, H); } }
    if (settled && !inked && bloom.words) { const [t, x] = paper(W, H, flower.width / W); writeWords(x, W, H); bloom.text(t, getComputedStyle(words[0]).color); inked = true; }
    const both = settled && bloom.words; me.classList.toggle('is-drawn', both);
    bloom.draw(ball, both ? [...say, split()] : undefined, now, dt);
  }

  /* ---------- 소개로 넘어가기: 큰 글자의 뜻 그대로 간다. 화면은 멈춰 있고
     1) 피우고: 막이 활짝 피어나고, 그사이 글자가 위에서부터 꽃가루처럼 흩어진다. 다 피었을 때는 글자가 없다
     2) 다듬고: 꽃이 둥글게 다듬어지며 #about 옆으로 내려간다 ---------- */
  const about = document.getElementById('about'), seat = about.querySelector('.profile__bloom'), header = document.querySelector('.site-header');
  const LEAVE = 2.1, MEET = 1.6, CALM = .14;          // CALM: 소개 옆에 자리 잡은 뒤의 빠르기. LEAVE, MEET: 넘어가는 길이, 본문이 화면 아래에서 들어오기 시작하는 때 (화면 높이 대비)
  let say = [1, 1], low = 0, begin = 0;              // say: 첫 구절과 나머지가 남은 정도, low: 넘어간 정도(0~1), begin: 큰 글자가 다 펼쳐진 스크롤 위치
  const rise = () => parseFloat(getComputedStyle(about).scrollMarginTop);      // 메뉴로 왔을 때 #about이 멈추는 높이
  // 꽃공이 머무는 자리: 소개의 이름 바로 위
  function rest() {
    const a = about.getBoundingClientRect(), p = seat.getBoundingClientRect(), d = Math.min(p.width, p.height);      // d: 꽃공의 지름. 위 끝은 오른쪽 카드의 위 끝에 맞춘다
    return { x: p.left + d / 2 - me.getBoundingClientRect().left, y: rise() + p.top - a.top + d * .52, size: d * .95 / Bloom.SIZE };
  }
  function goDown(dt) {
    const to = settled ? clamp((scrollY - begin - H * .06) / (H * LEAVE)) : 0; low = dt ? low + (to - low) * (1 - Math.exp(-dt * 9)) : to; if (Math.abs(to - low) < .0005) low = to;
    const met = clamp((scrollY - begin - H * MEET) / (H * .2));                                                     // 한 번에 건너뛰어도 소개 글이 들어오면 큰 글자는 남지 않는다
    say = [[.02, .18], [.12, .20]].map(([at, long]) => 1 - smooth(clamp(Math.max((low - at) / long, met))));
    words.forEach((el, i) => { el.style.opacity = say[i < 2 ? 0 : 1]; });
    if (low === 0 && !met) { ball.form = 0; ball.pace = 1; return; }
    meFoot.style.opacity = 1 - smooth(clamp(low / .15));
    const a = spot(W, H), b = rest(), k = smooth(clamp((low - .56) / .40)), dip = Math.sin(k * Math.PI) * H * .08;      // 다 핀 다음, 다듬어지면서 아래로 가라앉았다가 자리로 간다
    Object.assign(ball, { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) + dip, size: mix(a.size, b.size, k), form: clamp((low - .04) / .92), pace: mix(1, CALM, k) });
  }
  // 인트로의 끝과 본문의 소개가 겹치는 길이: 소개가 제자리에 올 때까지 꽃공이 화면에 머물다가 이름과 함께 올라간다
  function overlap() {
    const main = document.querySelector('main'), tail = H + header.offsetHeight + about.getBoundingClientRect().top - main.getBoundingClientRect().top - rise();
    reel.style.marginBottom = -tail + 'px'; return tail + H * (1 + MEET);
  }
  function swapNav() {
    const wait = !flat && reel.offsetWidth > 0 && header.getBoundingClientRect().top > 1;
    header.classList.toggle('is-wait', wait); reel.classList.toggle('is-past', !flat && !wait);
  }

  /* ---------- 상태 ---------- */
  let live = false, flat = false, W = 0, H = 0, cw = 0, ch = 0, step = 0, travel = 0, zoom = 0;
  let pos = 0, pow = 0, idx = -1, shown = -1, hover = -1, raf = 0, prev = 0, seen = true;
  let t0 = 0, loadAt = 0, loaded = false, phase = 'load', click = null, returnTo = null, from = -1;   // phase: load → fly → rest

  function layout() {
    const wasLive = live;
    flat = still.matches || (!narrow.matches && gl === false);
    live = !flat && !narrow.matches;
    reel.classList.toggle('is-on', !flat); about.classList.toggle('is-flat', flat); reel.classList.toggle('is-live', live);
    if (!live) { reel.style.height = ''; items.forEach(el => el.removeAttribute('style')); reel.classList.remove('is-zoom', 'is-loading', 'is-wait'); }
    if (live || flat) meBox.style.height = '';
    if (flat) { [me, art, meFoot, ...words].forEach(b => b.removeAttribute('style')); reel.style.marginBottom = ''; reel.classList.remove('is-full'); settled = false; low = 0; say = [1, 1]; swapNav(); W = me.clientWidth; H = me.offsetHeight; if (W) { fitBloom(W, H); Object.assign(ball, spot(W, H), { open: 1, form: 0 }); drawBloom(0, 0); } return; }
    if (!reel.offsetWidth) return;                  // 케이스 스터디를 보는 중
    W = stage.clientWidth; H = me.offsetHeight; fitBloom(W, H);
    if (live) {
      if (!wasLive) imgs.forEach(im => { im.loading = 'eager'; });
      const at = step ? pos / step : 0;
      cw = Math.min(W * .165, H * .26); ch = cw * TALL; step = cw + GAP; travel = (last - START) * step * RATE; zoom = H * 1.3;
      if (wasLive && pos < travel) pos = at * step;
      begin = travel + zoom; reel.style.height = begin + overlap() + 'px';     // 옆으로 흐르기 + 커지기 + 소개로 넘어가 함께 머무는 동안
      items.forEach(el => { el.style.width = cw + 'px'; el.style.height = ch + 'px'; });
      dash.style.width = cw * .16 + 'px'; dash.style.marginLeft = -cw * .08 + 'px';
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      if (gl) { sizeGL(); if (loaded) drawMe(); }
      if (!wasLive) pos = goal();
    } else { meBox.style.height = H * .5 + overlap() + 'px'; begin = meBox.getBoundingClientRect().top + scrollY + H * .5; }
    swapNav();
    play();
  }
  const goal = () => clamp(-reel.getBoundingClientRect().top, 0, travel + zoom);

  /* ---------- 소개가 커진다: 카드 자리(rect)에서 화면 전체로 ---------- */
  function growMe(p, x, y, w, h) {
    const k = smooth(clamp(p / .75)), side = v => (v * (1 - k)).toFixed(1) + 'px', q = smooth(clamp((p - .04) / .76)), at = spot(w, h);
    const put = (el, X, Y, sx, sy, more = '') => { el.style.transform = `translate(${X.toFixed(2)}px, ${Y.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})${more}`; };
    me.style.clipPath = k === 1 ? 'none' : `inset(${side(y)} ${side(W - x - w)} ${side(H - y - h)} ${side(x)})`;
    put(art, x * (1 - k), y * (1 - k), mix(w, W, k) / W, mix(h, H, k) / H);
    // 낱말이 카드 안의 자리에서 화면을 채우는 자리로 저마다 옮겨 간다
    const end = spot(W, H), a = setWords(w, h), b = setWords(W, H);
    Object.assign(ball, { x: mix(x + at.x, end.x, q), y: mix(y + at.y, end.y, q), size: mix(at.size, end.size, q), open: smooth(clamp((q - .3) / .7)) });
    // 줄의 둘째 낱말은 첫 낱말에 붙어 다닌다. 겹치지 않게 두 줄 → 한 줄이면 옆으로 비킨 다음 올라오고, 한 줄 → 두 줄이면 내려간 다음 옆으로 온다
    const join = h > w, turn = join ? .5 : .32, early = v => smooth(clamp(v / turn)), late = v => smooth(clamp((v - turn) / .5));
    words.forEach((el, i) => {
      const n = i % 2 ? i - 1 : i, t = smooth(clamp((p - .04 - n * .015) / .72)), s = mix(a[n][2], b[n][2], t), gap = (c, j) => (c[i][j] - c[n][j]) / c[n][2] * s;
      put(el, mix(x + a[n][0], b[n][0], t) + mix(gap(a, 0), gap(b, 0), (join ? early : late)(t)), mix(y + a[n][1], b[n][1], t) + mix(gap(a, 1), gap(b, 1), (join ? late : early)(t)) + (n / 2 - 1) * Math.sin(t * Math.PI) * 110 * s, s, s);   // 옮기는 동안에는 줄 사이를 벌린다
    });
    reel.classList.toggle('is-full', p >= 1); settled = p >= .83; if (!settled) bloom.leave();
    meFoot.style.opacity = smooth(clamp((p - .74) / .2));
    nav.classList.toggle('is-on-me', y * (1 - k) < 30);   // 메뉴 글자가 소개 바탕 위에 오면 색을 바꾼다
  }
  const setTicks = p => ticks.forEach((el, i) => { el.style.transform = `scaleY(${(Math.max(19, 30 * Math.cos((i / TICKS - p) * Math.PI)) / 30).toFixed(3)})`; });

  /* ---------- 제목 ---------- */
  let typing = 0;
  function setTitle(i, fly) {
    if (i === shown && !fly) return;
    shown = i; clearInterval(typing);
    const c = cards[i], [text, kind] = c.names[reel.dataset.lang].split('|');
    numEl.textContent = `(${String(i + 1).padStart(2, '0')})`; kindEl.textContent = kind;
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
    const speed = dt ? (Math.min(pos, travel) - Math.min(before, travel)) / RATE / dt : 0;
    pow += (clamp(-speed / 11, -MAX, MAX) - pow) * Math.min(1, dt * 5); if (Math.abs(pow) < .02) pow = 0;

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

    const along = START * step + Math.min(pos, travel) / RATE, p = clamp((pos - travel) / zoom);
    const quiet = Math.abs(speed) < 30 && phase === 'rest' && !click;
    idx = clamp(Math.floor((along + cw / 2) / step), 0, last);
    const pick = quiet && hover >= 0 ? hover : idx;
    if (phase === 'rest' || shown >= 0) setTitle(pick);
    if (phase !== 'load') setTicks(along / (last * step));

    // 누른 카드는 제자리에 두고(위에서 js/cover.js의 장면이 커진다) 나머지는 옅어진다
    const cp = click ? clamp((now - click.t) / 400) : 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.useProgram(main.prog); gl.bindVertexArray(main.vao);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uPow, pow); gl.uniform1f(u.uIntro, intro);
    let moving = false;
    cards.forEach((c, i) => {
      const goalLift = quiet && i === pick || i === last && p > 0 ? 20 : 0;
      c.lift = Math.abs(goalLift - c.lift) < .1 ? goalLift : c.lift + (goalLift - c.lift) * Math.min(1, dt * 14);
      if (c.lift !== goalLift) moving = true;
      const x = i * step - along + offset, y = Math.cos(x / W * Math.PI) * H * .1 - H * .11 + c.lift;
      c.x = x; c.y = y;
      if (c.el) {                                    // 링크도 꺾여 보이는 자리에 맞춘다
        const off = Math.abs(x) > W * .8, e = clamp((Math.cos(x / W * Math.PI) + .15) / .9), f = 600 / (600 + BEND * (1 - smooth(e)));
        c.el.style.visibility = off && !c.el.contains(document.activeElement) ? 'hidden' : '';
        if (!off) c.el.style.transform = `translate(${(x * f - cw / 2).toFixed(1)}px, ${(-y * f - ch / 2).toFixed(1)}px) scale(${f.toFixed(3)})`;
      }
      c.show = c.tex && Math.abs(x) <= W * 1.3 && grow > 0;
    });
    const size = (w, h, x, y) => { gl.uniform2f(u.uSize, w, h); gl.uniform2f(u.uPos, x, y); gl.drawElements(gl.TRIANGLES, NX * NY * 6, gl.UNSIGNED_SHORT, 0); };
    // 그림자를 모두 먼저 깐다: 넓고 옅은 것 + 바닥에 가까운 것. 떠오른 카드는 더 멀리 떨어진다
    cards.forEach((c, i) => {
      if (!c.show) return;
      const k = grow * (i === last ? 1 - clamp(p * 6) : 1) * (click ? 1 - cp : 1), up = c.lift / 20, w = cw * grow, h = ch * grow; if (k <= 0) return;
      for (const [pad, drop, dark] of [[cw * .3, ch * (.075 + up * .035), .34 + up * .08], [cw * .07, ch * .014, .3]]) {
        gl.uniform1f(u.uShade, dark * k); gl.uniform1f(u.uPad, pad); size(w + pad * 2, h + pad * 2, c.x + drop * .25, c.y - drop);
      }
    });
    gl.uniform1f(u.uShade, 0);
    cards.forEach((c, i) => {
      if (!c.show || (i === last && p > 0)) return;
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.uniform1f(u.uFade, click && click.i !== i ? 1 - cp : 1); gl.uniform1f(u.uRatio, c.ratio);
      gl.uniform1f(u.uFocus, clamp(c.focus + clamp(c.x / W, -.6, .6) * .16));  // 이미지가 카드 안에서 조금 늦게 따라온다
      size(cw * grow, ch * grow, c.x, c.y);
    });
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flatFbo);
    gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(quad.prog); gl.bindVertexArray(quad.vao); gl.bindTexture(gl.TEXTURE_2D, screenTex);
    gl.uniform1f(post, pow); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const d = cards[pick], line = quiet && p === 0 ? d.lift / 20 : 0;
    dash.style.transform = `translate(${d.x.toFixed(1)}px, ${(-d.y - ch / 2 - 15).toFixed(1)}px) scaleX(${line.toFixed(3)})`;
    reel.classList.toggle('is-zoom', p > 0);
    if (p === 0) { nav.classList.remove('is-on-me'); reel.classList.remove('is-full'); settled = false; }
    if (p > 0) { const c = cards[last]; growMe(p, W / 2 + c.x - cw / 2, H / 2 - c.y - ch / 2, cw, ch); }
    return phase !== 'rest' || pos !== to || pow !== 0 || moving || (click && cp < 1);
  }

  /* ---------- 모바일 한 장면 ---------- */
  function drawNarrow() {
    const vis = cards.slice(0, last), top = list.getBoundingClientRect().top, h = W / 2 - 15, s = h + GAP, bar = 90;
    vis.forEach((c, i) => { const d = clamp((top + GAP + i * s - bar) / s - .6, -4, 4); c.el.style.transform = `translateX(${((1 - Math.cos(d * .6366)) * W / 3).toFixed(1)}px)`; });
    const meTop = meBox.getBoundingClientRect().top, n = clamp(Math.floor((bar + s / 2 - top) / s), 0, vis.length - 1);
    nav.classList.toggle('is-list', top < 150 && meTop > bar + 40);
    reel.classList.toggle('is-paper', top < H * .3);
    ruler.classList.toggle('is-off', meTop < H * .6);
    barTitle.textContent = vis[n].names[reel.dataset.lang].split('|')[0]; barNum.textContent = `${n + 1}/${vis.length}`;
    setTicks(clamp((H - top) / (meTop - top)));
    if (meTop < H) growMe(clamp((H * .6 - meTop) / (H * 1.1)), 15, 0, W - 30, h); else { reel.classList.remove('is-full'); settled = false; }
    nav.classList.toggle('is-on-me', meTop < 24);
  }

  /* ---------- 반복 ---------- */
  function frame(now) {
    raf = 0;
    if (!seen || flat || document.hidden || !reel.offsetWidth) return;
    const dt = Math.min(now - prev, 50) / 1000; prev = now;
    let more = false;
    if (live && scrollY > begin + H * MEET) { pos = goal(); if (loaded) phase = 'rest'; }
    if (!live) drawNarrow(); else if (gl) more = drawLive(now, dt);
    if (swayFlower(now, dt) || more) raf = requestAnimationFrame(frame);
  }
  // 소개가 보이는 동안에는 꽃공이 흐르고 커서를 따라 인다. 화면 밖으로 나가면 쉰다
  function swayFlower(now, dt) {
    const on = live ? pos > travel : meBox.getBoundingClientRect().top < H;
    if (!on || reel.getBoundingClientRect().bottom < 0) { low = 0; return false; }
    goDown(dt);
    drawBloom(now, dt);
    return true;
  }
  const play = () => { if (!raf) { prev = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  /* ---------- 입력 ---------- */
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  let drag = null, dragged = false;
  items.forEach((el, i) => {
    el.addEventListener('pointerenter', e => { if (live && e.pointerType === 'mouse') { hover = i; play(); } });
    el.addEventListener('pointerleave', () => { hover = -1; play(); });
    el.addEventListener('focusin', () => {
      if (live && el.querySelector(':focus-visible')) jump(reel.offsetTop + Math.max(0, i - START) * step * RATE);
    });
    el.addEventListener('click', e => {
      if (flat || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (dragged || click || (live && phase !== 'rest')) return;
      const b = el.getBoundingClientRect(), href = el.firstElementChild.getAttribute('href');
      hover = -1; click = { i, t: performance.now() }; returnTo = scrollY; from = i; play();
      Cover.go(el.dataset.cover, { x: b.left, y: b.top, w: b.width, h: b.height }, href).finally(() => { click = null; play(); });
    });
  });
  stage.addEventListener('pointerdown', e => { dragged = false; if (live && e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('.reel__nav')) drag = { x: e.clientX, y: scrollY }; });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const d = drag.x - e.clientX; if (Math.abs(d) > 6) dragged = true;
    if (dragged) jump(drag.y + d * RATE);
  });
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { drag = null; });
  const stir = e => {
    if (flat || !settled) return;
    const r = me.getBoundingClientRect(); if (r.bottom > 0) bloom.stir(e.clientX - r.left, e.clientY - r.top);
  };
  for (const t of ['pointermove', 'pointerdown']) addEventListener(t, stir, { passive: true });      // 본문의 소개가 위에 있어도 꽃공은 커서를 따라 인다
  document.documentElement.addEventListener('pointerleave', () => bloom.leave()); addEventListener('pointercancel', () => bloom.leave());
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') bloom.leave(); });
  addEventListener('scroll', () => { swapNav(); play(); }, { passive: true });
  document.addEventListener('visibilitychange', play);
  // 카드로 들어갔다가 뒤로 오면 보던 카드로 돌아온다
  addEventListener('hashchange', () => { if (!location.hash && returnTo !== null) { const y = returnTo; requestAnimationFrame(() => { jump(y); pos = goal(); play(); }); } });
  // 케이스 스터디에서 위로 올려 돌아올 때: 보던 자리로, 다른 길로 들어왔으면 그 작업 카드가 보이는 자리로 간다
  Cover.cards = { open(key) {
    const i = items.findIndex(el => el.dataset.cover === key), b = items[i].getBoundingClientRect();
    jump(from === i && returnTo !== null ? returnTo : live ? reel.offsetTop + Math.max(0, i - START) * step * RATE : scrollY + b.top - (innerHeight - b.height) / 2);
    if (live) { pos = goal(); if (loaded) phase = 'rest'; } seen = true; play(); return items[i];
  } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); }).observe(reel);
  const sizes = new ResizeObserver(layout); sizes.observe(stage); sizes.observe(about);
  still.addEventListener('change', layout); narrow.addEventListener('change', () => { layout(); prepare(); });

  /* ---------- 시작 ---------- */
  let prepared = false;
  async function prepare() {
    if (prepared || !live) return;
    prepared = true;
    if (!setupGL()) { gl = false; return layout(); }
    layout();
    const fonts = Promise.race([Promise.all([document.fonts.load("300 100px 'Hahmlet'", cards.map(c => c.names.ko).join('')), document.fonts.load("italic 30px 'Playfair Display'"), document.fonts.load("400 200px 'IBM Plex Sans KR'", words.map(el => el.textContent).join(''))]).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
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
  // 언어 바꾸기
  const ko = new Map($$(':scope [data-en]:not(li)').map(el => [el, el.innerHTML]));
  function dress() {
    const en = reel.dataset.lang === 'en';
    ko.forEach((html, el) => { el.innerHTML = en ? el.dataset.en : html; });
    items.forEach(el => { el.querySelector('span').textContent = el.dataset[reel.dataset.lang].split('|')[0]; });
    paintMe(); inked = false; if (gl && loaded) document.fonts.ready.then(() => { drawMe(); play(); });
    if (shown >= 0) { const i = shown; shown = -1; setTitle(i); }
    play();
  }
  addEventListener('reelchange', () => { dress(); layout(); });
  document.fonts.addEventListener('loadingdone', () => { inked = false; play(); });
  dress(); layout(); prepare();
})();
