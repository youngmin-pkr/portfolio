// 인트로: 작업 카드가 휘며 날아와 아치로 늘어서고, 스크롤하면 옆으로 흐르다가 마지막 소개 카드가 커져 화면을 채운다
// - PC: 붙어 있는 화면(.reel__stage) 하나. 카드는 WebGL로 그리고, 같은 자리에 투명한 링크를 겹쳐 클릭과 키보드를 받는다
// - 모바일(900px 이하): 어두운 첫 화면 위로 세로 목록이 물결치듯 올라오고, 끝에서 소개가 커진다
// - 카드를 누르면 js/cover.js가 같은 장면을 화면 전체로 키우며 케이스 스터디로 잇는다 (data-cover = 장면 이름)
// - 카드 추가·순서는 index.html의 .reel__cards. data-ko / data-en = 제목|종류. 썸네일은 cover.js 장면을 캡처한 images/intro (세로 1000×1900, 모바일용 가로 -wide 1400×700)
// - data-tone="pearl"이면 카드에 앞서 글자와 물방울로 채운 첫 화면(.type)이 있다. 스크롤하면 글자가 양옆으로 갈라지고 물방울이 커지며 카드가 날아온다
//   소개의 그림도 꽃 대신 물방울이고, 카드 그림은 images/intro/pearl의 것을 쓴다
// - 언어는 #top의 data-lang(ko | en), 색은 data-tone(css). 바꾼 뒤 reelchange 이벤트를 보내면 다시 그린다
// - 움직임 줄이기, WebGL이 없거나 이미지를 읽을 수 없으면(파일로 직접 열기) 카드 줄과 소개만 평범하게 보인다
(() => {
  const reel = document.getElementById('top'), $ = s => reel.querySelector(s), $$ = s => [...reel.querySelectorAll(s)];
  const stage = $('.reel__stage'), canvas = $('.reel__canvas'), list = $('.reel__cards'), items = [...list.children], imgs = $$('.reel__cards img');
  const nav = $('.reel__nav'), nameEl = $('.reel__name'), [numEl, kindEl] = $$('.reel__sub span'), [barTitle, barNum] = $$('.reel__bar span');
  const dash = $('.reel__dash'), ruler = $('.reel__ruler'), countEl = $('.reel__count'), meBox = $('.reel__me'), me = $('.me'), meText = $('.me__text'), meName = $('.me__name'), art = $('.me__art');
  const type = $('.type'), typeDrop = $('.type__drop'), lines = $$('.type__lines span'), typeFoot = $('.type__foot');
  const pearl = () => reel.dataset.tone === 'pearl';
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
uniform vec2 uRes, uSize, uPos; uniform float uPow, uIntro, uJit;
varying vec2 vUv; varying float vSide;
const float PI = 3.14159265;
void main(){
  vUv = vec2(a.x + .5, .5 - a.y);
  vec3 p = vec3(a * uSize + uPos, 0.);
  float c = cos(p.x / uRes.x * PI), side = 1. - smoothstep(-.15, .75, c);
  vSide = side;
  p.z += c * uIntro * 350. - side * (${BEND}. + abs(uPow) * ${PULL});   // 처음엔 원통처럼 다가오고, 빨리 넘길수록 양끝이 뒤로 꺾인다
  p.y -= side * abs(uPow) * 1.6;
  p.x += sin(p.y * 63.) * sin(uIntro * PI) * uJit;                          // 자리 잡는 동안 가장자리가 잘게 흔들린다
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
    u = Object.fromEntries(['uRes', 'uSize', 'uPos', 'uPow', 'uIntro', 'uJit', 'uRatio', 'uFocus', 'uShade', 'uPad', 'uFade'].map(n => [n, gl.getUniformLocation(prog, n)]));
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
  /* ---------- 소개 카드의 그림: 바탕 그라데이션과 점으로 핀 꽃 (js/flower.js) ---------- */
  // 그림은 색 시안에 따라 점 꽃 또는 물방울. 쓰는 것만 만들고, 바꾸면 캔버스를 바꿔 끼운다
  const arts = {}, sharp = c => { c.width = c.height = 900 * Math.min(devicePixelRatio || 1, 2); return c; };
  let flower = $('.me__flower'), bloom = null, big = null;
  function pickArt() {
    const kind = pearl() ? 'Bubble' : 'Flower';
    if (!arts[kind]) { const el = sharp(Object.keys(arts).length ? flower.cloneNode() : flower); el.removeAttribute('style'); arts[kind] = { el, bloom: window[kind] ? window[kind](el) : null }; }
    if (arts[kind].el !== flower) { flower.replaceWith(arts[kind].el); flower = arts[kind].el; }
    bloom = arts[kind].bloom;
    if (pearl() && !big && window.Bubble) big = Bubble(sharp(typeDrop));
  }
  const petal = { x: 0, y: 0, f: 0, open: 0 };   // petal: 지금 화면에서 꽃의 가운데, 배율, 핀 정도
  const glow = (x, color, r, a) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, color + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, color + '00'); return g; };
  function paintMe() {
    pickArt();
    const css = getComputedStyle(me), [m0, m1, m2, m3] = [0, 1, 2, 3].map(n => css.getPropertyValue('--m' + n).trim());
    let x = art.getContext('2d'), g = x.createLinearGradient(256, 0, 0, 256);
    g.addColorStop(0, m0); g.addColorStop(.8, m1); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    if (bloom) { bloom.color(m2, m3); bloom.draw(petal.open); return; }
    const n = flower.width = flower.height = 900; x = flower.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, n, n); x.translate(450, 450);
    x.fillStyle = glow(x, m2, 440, .4); x.fillRect(-450, -450, 900, 900);
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 8; i++) {
      const len = [330, 235, 140][ring], wide = [120, 98, 70][ring];
      x.save(); x.rotate((i + ring * .5) * Math.PI / 4); x.translate(0, -len * .52); x.scale(wide / len * 1.05, 1);
      const p = x.createRadialGradient(0, len * .45, 0, 0, 0, len * .62);
      p.addColorStop(0, m3 + 'cc'); p.addColorStop(.55, m2 + '88'); p.addColorStop(1, m2 + '0a');
      x.fillStyle = p; x.beginPath(); x.ellipse(0, 0, len * .56, len * .56, 0, 0, 7); x.fill(); x.restore();
    }
    x.fillStyle = glow(x, m3, 90, 1); x.fillRect(-90, -90, 180, 180);
  }
  // 카드 안에서의 자리. 카드 그림(WebGL)과 커지는 화면(DOM)이 같은 값을 쓴다. 가로 카드는 꽃이 오른쪽에 온다
  function spot(w, h) {
    const tall = h > w, s = w * (tall ? .78 : .5) / meName.offsetWidth;
    return { s, x: w * (tall ? .11 : .06), y: h - w * (tall ? .12 : .05) - meName.offsetHeight * s, f: tall ? w * (pearl() ? 1.3 : bloom ? 1.4 : 1.16) : h * 1.15, fx: w * (tall ? .5 : .78), fy: h * (tall ? .36 : .46) };
  }
  // 소개 카드: 커지기 시작할 때 .me와 똑같이 겹치도록 같은 비율로 그린다
  function drawMe() {
    const w = 500, h = w * TALL, t = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = t.getContext('2d'), css = getComputedStyle(meName), at = spot(w, h);
    if (bloom) bloom.draw(0);                       // 그린 바로 그 순간에만 읽을 수 있다
    x.imageSmoothingQuality = 'high'; x.drawImage(art, 0, 0, w, h); x.drawImage(flower, at.fx - at.f / 2, at.fy - at.f / 2, at.f, at.f);
    const size = parseFloat(css.fontSize) * at.s, line = parseFloat(css.lineHeight) * at.s;
    x.fillStyle = css.color; x.font = `${css.fontStyle} ${css.fontWeight} ${size}px ${css.fontFamily}`; x.letterSpacing = (parseFloat(css.letterSpacing) || 0) * at.s + 'px';
    const m = x.measureText('가'), base = (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    meName.innerHTML.split(/<br>/).forEach((row, i) => x.fillText(row.trim(), at.x, at.y + i * line + base));
    upload(cards[last], t, w, h);
  }

  /* ---------- 상태 ---------- */
  let live = false, flat = false, W = 0, H = 0, cw = 0, ch = 0, step = 0, travel = 0, zoom = 0, lead = 0;   // lead: 카드에 앞선 첫 화면의 스크롤 길이. 그동안 pos는 음수다
  let pos = 0, pow = 0, idx = -1, shown = -1, hover = -1, raf = 0, prev = 0, seen = true;
  let t0 = 0, loadAt = 0, loaded = false, phase = 'load', click = null, returnTo = null;   // phase: load → fly → rest

  function layout() {
    const wasLive = live;
    flat = still.matches || (!narrow.matches && gl === false);
    live = !flat && !narrow.matches;
    reel.classList.toggle('is-on', !flat); reel.classList.toggle('is-live', live);
    if (!live) { reel.style.height = ''; items.forEach(el => el.removeAttribute('style')); reel.classList.remove('is-zoom', 'is-loading', 'is-wait'); }
    if (flat) { me.removeAttribute('style'); meText.removeAttribute('style'); [art, flower, meName, typeDrop, typeFoot, ...lines].forEach(b => b.removeAttribute('style')); if (big && pearl()) big.draw(0); return; }
    if (!reel.offsetWidth) return;                  // 케이스 스터디를 보는 중
    W = stage.clientWidth; H = me.offsetHeight;
    if (live) {
      if (!wasLive) imgs.forEach(im => { im.loading = 'eager'; });
      const at = step ? pos / step : 0;
      cw = Math.min(W * .165, H * .26); ch = cw * TALL; step = cw + GAP; travel = (last - START) * step * RATE; zoom = H * 1.3; lead = pearl() ? H * 1.5 : 0;
      if (wasLive && pos > 0 && pos < travel) pos = at * step;
      reel.style.height = lead + travel + zoom + H * 2.3 + 'px';                    // 옆으로 흐르기 + 커지기 + 잠깐 멈춤 + 본문이 덮는 동안
      items.forEach(el => { el.style.width = cw + 'px'; el.style.height = ch + 'px'; });
      dash.style.width = cw * .16 + 'px'; dash.style.marginLeft = -cw * .08 + 'px';
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      if (gl) { sizeGL(); if (loaded) drawMe(); }
      if (!wasLive) pos = goal();
    }
    play();
  }
  const goal = () => clamp(-reel.getBoundingClientRect().top - lead, -lead, travel + zoom);

  /* ---------- 소개가 커진다: 카드 자리(rect)에서 화면 전체로 ---------- */
  function growMe(p, x, y, w, h) {
    const k = smooth(clamp(p / .75)), side = v => (v * (1 - k)).toFixed(1) + 'px', q = smooth(clamp((p - .04) / .76)), at = spot(w, h);
    const put = (el, X, Y, sx, sy, more = '') => { el.style.transform = `translate(${X.toFixed(2)}px, ${Y.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})${more}`; };
    const flip = narrow.matches, left = flip ? 24 : W * .09, top = H * (flip ? .55 : .3), round = pearl(), full = flip ? W * (round ? 1.4 : 1.25) : round ? Math.min(H * 1.22, W * .8) : Math.min(H * 1.06, W * .68);
    me.style.clipPath = k === 1 ? 'none' : `inset(${side(y)} ${side(W - x - w)} ${side(H - y - h)} ${side(x)})`;
    put(art, x * (1 - k), y * (1 - k), mix(w, W, k) / W, mix(h, H, k) / H);
    const f = mix(at.f, full, q) / 900;
    Object.assign(petal, { x: mix(x + at.fx, W * (flip ? .6 : round ? .69 : .745), q), y: mix(y + at.fy, H * (flip ? round ? .36 : .3 : .5), q), f, open: smooth(clamp((q - .15) / .6)) });
    put(flower, petal.x, petal.y, f, f, ' translate(-450px, -450px)');
    put(meName, mix(x + at.x, left, q), mix(y + at.y, top, q), mix(at.s, 1, q), mix(at.s, 1, q));
    nav.classList.toggle('is-on-me', y * (1 - k) < 30);   // 메뉴 글자가 소개 바탕 위에 오면 색을 바꾼다
    const t = smooth(clamp((p - .72) / .28));
    meText.style.opacity = t; put(meText, left, top + meName.offsetHeight + 28 + (1 - t) * 40, 1, 1);
  }
  const setTicks = p => ticks.forEach((el, i) => { el.style.transform = `scaleY(${(Math.max(19, 30 * Math.cos((i / TICKS - p) * Math.PI)) / 30).toFixed(3)})`; });

  /* ---------- 첫 화면(pearl): 물방울과 글자. q = 지나간 정도(0~1), born = 나타난 정도(0~1) ---------- */
  let born = 0;
  function drawType(q, now, dt) {
    const s = smooth(clamp(q / .75)), flip = narrow.matches, c = out(clamp(born)), k = born < 1 && born > 0 ? 1 + Math.sin(born * 9) * (1 - born) * .06 : 1;
    const f = (flip ? Math.min(W * .98, H * .6) : Math.min(H * .78, W * .6)) / Bubble.SIZE / 900 * (.55 + .45 * c) * k * (1 + s * 1.5);
    Object.assign(bead, { x: W * .5, y: H * .5, f });
    typeDrop.style.transform = `translate(${bead.x}px, ${bead.y}px) scale(${f.toFixed(4)}) translate(-450px, -450px)`;
    typeDrop.style.opacity = clamp(born * 3) * (1 - smooth(clamp((q - .15) / .5)));
    lines.forEach((el, i) => {
      const t = out(clamp(born * 1.6 - .25 - i * .16)), side = i % 2 ? 1 : -1;
      el.style.transform = `translate(${(side * s * W * .55).toFixed(1)}px, ${((1 - t) * 60).toFixed(1)}px)`; el.style.opacity = t * (1 - clamp(q / .5));
    });
    typeFoot.style.opacity = clamp(born * 2 - 1) * (1 - clamp(q * 5));
    if (big && q < .7 && born > 0) big.draw(1, now, dt);
    type.style.visibility = q >= .7 ? 'hidden' : '';
  }
  const bead = { x: 0, y: 0, f: 1 };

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
    const flow = clamp(pos, 0, travel), speed = dt ? (flow - clamp(before, 0, travel)) / RATE / dt : 0;
    pow += (clamp(-speed / 11, -MAX, MAX) - pow) * Math.min(1, dt * 5); if (Math.abs(pow) < .02) pow = 0;

    // 로딩 → 날아오기 → 자리 잡기
    let offset = 0, grow = 1, intro = 0;
    if (phase === 'load') {
      const got = imgs.filter(im => im.complete).length / imgs.length;
      loadAt = Math.min(loaded ? 1 : Math.min(got, .95), loadAt + dt / 1.6);
      countEl.textContent = String(Math.round(loadAt * 100)).padStart(3, '0');
      countEl.style.left = loadAt * 390 - 14 + 'px'; setTicks(loadAt);
      grow = 0; intro = 1;
      if (loadAt === 1) { phase = lead ? 'rest' : 'fly'; t0 = now + 350; try { sessionStorage.setItem('intro', '1'); } catch {} }
    }
    if (phase === 'fly') {
      const t = (now - t0) / 1000;
      if (t > 0) reel.classList.remove('is-loading');
      offset = -1.5 * W * (1 - into(clamp(t))); grow = out(clamp(t / 1.8)); intro = 1 - out(clamp((t - 1) / .7));
      if (t > 1.25 && shown < 0) { setTitle(idx < 0 ? START : idx, true); reel.classList.remove('is-wait'); }
      if (t > 2.4) { phase = 'rest'; reel.classList.toggle('is-hint', pos < 4); }
    }
    if (lead && phase === 'rest') {                 // 첫 화면을 지나는 동안에는 시간 대신 스크롤이 카드를 날아오게 한다
      if (now > t0) { reel.classList.remove('is-loading', 'is-wait'); born = Math.min(1, born + dt / 1.5); }
      const q = 1 + pos / lead, t = clamp((q - .3) / .7) * 1.8;
      if (pos < 0) { offset = -1.5 * W * (1 - into(clamp(t))); grow = out(clamp(t / 1.8)); intro = 1 - out(clamp((t - 1) / .7)); }
      reel.classList.toggle('is-lead', pos < 0 && t < 1.45);
      drawType(q, now, dt);
    }
    if (phase === 'rest' && pos > 4) reel.classList.remove('is-hint');

    const along = START * step + flow / RATE, p = clamp((pos - travel) / zoom);
    const quiet = Math.abs(speed) < 30 && phase === 'rest' && !click && pos >= 0;
    idx = clamp(Math.floor((along + cw / 2) / step), 0, last);
    const pick = quiet && hover >= 0 ? hover : idx;
    if (phase === 'rest' || shown >= 0) setTitle(pick);
    if (phase !== 'load') setTicks(along / (last * step));

    // 누른 카드는 제자리에 두고(위에서 js/cover.js의 장면이 커진다) 나머지는 옅어진다
    const cp = click ? clamp((now - click.t) / 400) : 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.useProgram(main.prog); gl.bindVertexArray(main.vao);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uPow, pow); gl.uniform1f(u.uIntro, intro); gl.uniform1f(u.uJit, lead ? 0 : 30);   // 스크롤로 멈출 수 있을 때는 떨지 않는다
    let moving = false;
    cards.forEach((c, i) => {
      const goalLift = quiet && i === pick || i === last && p > 0 ? 20 : 0;
      c.lift = Math.abs(goalLift - c.lift) < .1 ? goalLift : c.lift + (goalLift - c.lift) * Math.min(1, dt * 14);
      if (c.lift !== goalLift) moving = true;
      const x = i * step - along + offset, y = Math.cos(x / W * Math.PI) * H * .1 - H * .11 + c.lift;
      c.x = x; c.y = y;
      if (c.el) {                                    // 링크도 꺾여 보이는 자리에 맞춘다
        const x = c.x - (pos < 0 ? offset : 0), off = Math.abs(x) > W * .8, e = clamp((Math.cos(x / W * Math.PI) + .15) / .9), f = 600 / (600 + BEND * (1 - smooth(e)));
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
    if (p === 0) nav.classList.remove('is-on-me');
    if (p > 0) { const c = cards[last]; growMe(p, W / 2 + c.x - cw / 2, H / 2 - c.y - ch / 2, cw, ch); }
    return phase !== 'rest' || (lead && pos < -lead * .3) || pos !== to || pow !== 0 || moving || (click && cp < 1);
  }

  /* ---------- 모바일 한 장면 ---------- */
  function drawNarrow(now, dt) {
    const vis = cards.slice(0, last), top = list.getBoundingClientRect().top, h = W / 2 - 15, s = h + GAP, bar = 90;
    vis.forEach((c, i) => { const d = clamp((top + GAP + i * s - bar) / s - .6, -4, 4); c.el.style.transform = `translateX(${((1 - Math.cos(d * .6366)) * W / 3).toFixed(1)}px)`; });
    const meTop = meBox.getBoundingClientRect().top, n = clamp(Math.floor((bar + s / 2 - top) / s), 0, vis.length - 1);
    nav.classList.toggle('is-list', top < 150 && meTop > bar + 40);
    reel.classList.toggle('is-paper', top < H * .3);
    if (pearl()) { born = Math.min(1, born + dt / 1.5); drawType(clamp(1 - (top + 10) / H) * .7, now, dt); }
    ruler.classList.toggle('is-off', meTop < H * .6 || (pearl() && top > H * .8));
    barTitle.textContent = vis[n].names[reel.dataset.lang].split('|')[0]; barNum.textContent = `${n + 1}/${vis.length}`;
    setTicks(clamp((H - top) / (meTop - top)));
    if (meTop < H) growMe(clamp((H * .6 - meTop) / (H * 1.1)), 15, 0, W - 30, h);
    nav.classList.toggle('is-on-me', meTop < 24);
    return pearl() && top > 0;
  }

  /* ---------- 반복 ---------- */
  function frame(now) {
    raf = 0;
    if (!seen || flat || document.hidden || !reel.offsetWidth) return;
    const dt = Math.min(now - prev, 50) / 1000; prev = now;
    let more = false;
    if (!live) more = drawNarrow(now, dt); else if (gl) more = drawLive(now, dt);
    if (swayFlower(now, dt) || more) raf = requestAnimationFrame(frame);
  }
  // 소개가 보이는 동안에는 꽃이 천천히 흔들리고 커서에 흩어진다. 본문이 다 덮으면 쉰다
  function swayFlower(now, dt) {
    const on = live ? pos > travel : meBox.getBoundingClientRect().top < H;
    if (!bloom || !on || reel.getBoundingClientRect().bottom < H) return false;
    bloom.draw(petal.open, now, dt);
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
      if (live && el.querySelector(':focus-visible')) jump(reel.offsetTop + lead + Math.max(0, i - START) * step * RATE);
    });
    el.addEventListener('click', e => {
      if (flat || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (dragged || click || (live && phase !== 'rest')) return;
      const b = el.getBoundingClientRect(), href = el.firstElementChild.getAttribute('href');
      hover = -1; click = { i, t: performance.now() }; returnTo = scrollY; play();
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
    if (flat) return;
    if (big && pearl() && type.style.visibility !== 'hidden') { const r = type.getBoundingClientRect(); big.stir((e.clientX - r.left - bead.x) / bead.f + 450, (e.clientY - r.top - bead.y) / bead.f + 450); }
    if (!bloom || petal.open < .5) return;
    const r = me.getBoundingClientRect(); bloom.stir((e.clientX - r.left - petal.x) / petal.f + 450, (e.clientY - r.top - petal.y) / petal.f + 450);
  };
  for (const t of ['pointermove', 'pointerdown']) stage.addEventListener(t, stir, { passive: true });
  for (const t of ['pointerleave', 'pointercancel']) stage.addEventListener(t, () => { for (const b of [bloom, big]) if (b) b.leave(); });
  stage.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') for (const b of [bloom, big]) if (b) b.leave(); });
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
    const fonts = Promise.race([Promise.all([document.fonts.load("300 100px 'Hahmlet'", cards.map(c => c.names.ko).join('') + meName.textContent), document.fonts.load("italic 30px 'Playfair Display'")]).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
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
  if (location.hash && location.hash !== '#top') { phase = 'rest'; born = 1; }
  else { reel.classList.add('is-wait', 'is-loading'); if (visited) loadAt = .8; }
  // 언어와 색 바꾸기
  const ko = new Map($$(':scope [data-en]:not(li)').map(el => [el, el.innerHTML]));
  function dress() {
    const en = reel.dataset.lang === 'en';
    ko.forEach((html, el) => { el.innerHTML = en ? el.dataset.en : html; });
    items.forEach(el => { el.querySelector('span').textContent = el.dataset[reel.dataset.lang].split('|')[0]; });
    const dir = 'images/intro/' + (pearl() ? 'pearl/' : ''), swap = v => v.replace(/images\/intro\/(pearl\/)?/, dir);
    $$('.reel__cards source').forEach(el => { if (swap(el.srcset) !== el.srcset) el.srcset = swap(el.srcset); });
    imgs.forEach((im, i) => {
      const src = im.getAttribute('src'); if (swap(src) === src) return;
      im.src = swap(src); if (gl && loaded) im.decode().then(() => { upload(cards[i], im, im.naturalWidth, im.naturalHeight); play(); }).catch(() => {});
    });
    if (!pearl()) reel.classList.remove('is-lead');
    paintMe(); if (gl && loaded) document.fonts.ready.then(() => { drawMe(); play(); });
    if (shown >= 0) { const i = shown; shown = -1; setTitle(i); }
    play();
  }
  addEventListener('reelchange', () => { dress(); layout(); });
  dress(); layout(); prepare();
})();
