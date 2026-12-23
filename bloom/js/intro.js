// 인트로: 꽃잎이 한 장씩 피며 로딩을 표시하고(0→100), 다 핀 꽃이 그대로 첫 화면으로 이어진다
// - 꽃은 커서 쪽으로 기울고 빛도 따라온다. 커서가 지나가면 물결이 인다
// - 물결은 작은 격자(CPU)에서 계산하고, 그리기는 WebGL 한 장으로 끝낸다
// - 색은 CSS 변수(--intro-*), 이름은 #intro의 data-name(latin | hanja)에서 읽는다
// - WebGL이 없으면 CSS로 만든 이름(.intro__name)이 그대로 보인다
(() => {
  const intro = document.getElementById('intro');
  const canvas = intro.querySelector('.intro__canvas');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const NAMES = {
    latin: { chars: ['YOUNGMIN'], font: "700 100px 'IBM Plex Sans KR'" },
    hanja: { chars: ['英', '珉'], font: "700 100px 'Noto Serif KR'" },
  };

  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const FRAG = `
precision highp float;
uniform vec2 uSize; uniform float uDpr, uCell, uFlower, uBend, uSink; uniform vec2 uCenter;
uniform sampler2D uWave, uName, uBloom;
uniform vec3 uBg, uLight, uText, uP0, uP1, uP2, uP3, uP4, uCore;
// 4×4 디더: 색 두 개가 체크무늬로 섞이게 한다
float bayer2(vec2 p){ p = mod(floor(p), 2.); return mod(3. * p.x + 2. * p.y - 4. * p.x * p.y + 4., 4.); }
float bayer4(vec2 p){ return (4. * bayer2(p) + bayer2(floor(p / 2.)) + .5) / 16.; }
vec3 ramp(float k){ return k < .5 ? uP0 : k < 1.5 ? uP1 : k < 2.5 ? uP2 : k < 3.5 ? uP3 : uP4; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 w = texture2D(uWave, px / uSize).rgb * 2. - 1.;
  w -= .0039;
  vec2 q = px + w.xy * uBend;                       // 물결에 굴절된 위치
  float shine = w.x * .55 + w.y * .85;
  vec3 c = mix(uBg, uLight, clamp(shine * 1.5, 0., .55));
  c *= 1. + min(shine, 0.) * .45;
  float name = texture2D(uName, (q - vec2(0., uSink)) / uSize).a;   // uSink: 이름이 아래에서 올라온다
  c = mix(c, uText * (1. + min(shine, 0.) * .2), name);
  // 꽃: 칸 하나 = 도트 하나. 물결에는 살짝만 흔들린다
  vec2 id = floor((px + w.xy * 12. - uCenter) / uCell);
  vec2 rel = (id + .5) * uCell / uFlower;
  vec4 b = texture2D(uBloom, rel + .5);
  if (max(abs(rel.x), abs(rel.y)) < .5 && b.a > .5) {
    float d4 = bayer4(id), t = clamp(b.r / b.a + shine * .35, 0., .999);
    c = b.g / b.a > .5 ? (t < d4 * .8 ? uP1 : uCore) : ramp(floor(t * 4. + d4));
  }
  gl_FragColor = vec4(c, 1.);
}`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  const u = name => gl.getUniformLocation(prog, name);

  function texture(unit, uniform, filter) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [['MIN_FILTER', filter], ['MAG_FILTER', filter], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
    gl.uniform1i(u(uniform), unit);
    return src => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    };
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const setWave = texture(0, 'uWave', gl.LINEAR);
  const setName = texture(1, 'uName', gl.LINEAR);
  const setBloom = texture(2, 'uBloom', gl.NEAREST);

  /* ---------- 물결 ---------- */
  const GRID = 9;                                   // 격자 한 칸(px)
  let W = 0, H = 0, gw = 0, gh = 0, now, prev, bytes;
  function drop(x, y, r, power) {                   // 화면 좌표에 물방울
    const cx = x / GRID, cy = y / GRID;
    for (let j = Math.max(1, Math.floor(cy - r)); j <= Math.min(gh - 2, cy + r); j++)
      for (let i = Math.max(1, Math.floor(cx - r)); i <= Math.min(gw - 2, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / r;
        if (d < 1) now[j * gw + i] -= power * (.5 + .5 * Math.cos(Math.PI * d));
      }
  }
  function step() {
    for (let j = 1; j < gh - 1; j++)
      for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++)
        prev[k] = ((now[k - 1] + now[k + 1] + now[k - gw] + now[k + gw]) * .5 - prev[k]) * .982;
    [now, prev] = [prev, now];
  }
  function uploadWave() {
    for (let j = 1; j < gh - 1; j++)
      for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++) {
        bytes[k * 4] = Math.max(0, Math.min(255, 128 + (now[k + 1] - now[k - 1]) * 127));
        bytes[k * 4 + 1] = Math.max(0, Math.min(255, 128 + (now[k + gw] - now[k - gw]) * 127));
      }
    setWave({ data: bytes, w: gw, h: gh });
  }

  /* ---------- 꽃: 명암(R)과 꽃술(G)만 작은 캔버스에 그린다 ---------- */
  const S = 160, FULL = 128;                        // 캔버스 한 변의 도트 수, 다 핀 꽃의 지름(기울 여유를 둔다)
  const art = Object.assign(document.createElement('canvas'), { width: S, height: S });
  const a = art.getContext('2d');
  const LAYERS = [ // 꽃잎 수, 길이, 너비, 돌린 각도, 밝기, 높이(기울 때 밀리는 양), 피기 시작·끝(로딩 0~1)
    [17, 63, 9, 0, -.04, 0, 0, .56], [17, 55, 9, .185, .03, 3, .46, .68], [15, 46, 8.5, .05, .02, 6, .58, .76],
    [13, 37, 8, .3, .06, 9, .66, .82], [11, 28, 7, .1, .02, 12, .74, .87], [8, 19, 6, .35, -.04, 14, .8, .9],
  ];
  const tone = x => `rgb(${Math.round(255 * Math.max(0, Math.min(1, x)))},0,0)`;
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => v * v * (3 - 2 * v);
  // load: 로딩 0~1, size: 꽃 크기, tx·ty: 기울기(-1~1), lx·ly: 빛의 방향
  function drawBloom(load, size, sway, tx, ty, lx, ly) {
    a.clearRect(0, 0, S, S);
    a.save(); a.translate(S / 2 - tx * 3, S / 2 - ty * 3); a.scale(size, size);
    const tilt = Math.hypot(tx, ty), dir = Math.atan2(ty, tx);
    LAYERS.forEach(([n, len, wid, turn, lift, z, from, to]) => {
      a.save();
      a.translate(tx * z, ty * z);
      a.rotate(dir); a.scale(1 - .14 * Math.min(1, tilt), 1); a.rotate(-dir + sway);
      for (let i = 0; i < n; i++) {
        const t = clamp((load - from - (to - from) * i / n) / .1);
        if (!t) continue;
        const e = 1 + 1.9 * Math.pow(t - 1, 3) + .9 * Math.pow(t - 1, 2);      // 살짝 넘쳤다가 돌아온다
        const ang = turn + i / n * Math.PI * 2, sx = Math.sin(ang + sway), sy = -Math.cos(ang + sway);
        const lit = .2 * (sx * lx + sy * ly) + lift + ((i * 7 + len) % 5 - 2) * .035;
        const L = len * (1 - ((i * 5 + z) % 3) * .035) * (1 - .24 * (sx * tx + sy * ty));   // 커서 쪽 꽃잎은 짧아 보인다
        a.save(); a.rotate(ang - (1 - t) * .5); a.scale(e, e);
        const side = a.createLinearGradient(-wid, 0, wid, 0), g = a.createLinearGradient(0, 0, 0, -L);
        g.addColorStop(.25, tone(.02 + lit * .3)); g.addColorStop(.62, tone(.42 + lit)); g.addColorStop(.9, tone(.74 + lit)); g.addColorStop(1, tone(.86 + lit));
        a.beginPath(); a.moveTo(0, 0);
        a.bezierCurveTo(-wid * .5, -L * .3, -wid * 1.3, -L * .72, -wid * .42, -L * .93);
        a.quadraticCurveTo(-wid * .2, -L, 0, -L * 1.02);
        a.quadraticCurveTo(wid * .2, -L, wid * .42, -L * .93);
        a.bezierCurveTo(wid * 1.3, -L * .72, wid * .5, -L * .3, 0, 0);
        a.fillStyle = g; a.fill();
        side.addColorStop(0, 'rgba(0,0,0,.6)'); side.addColorStop(.35, 'rgba(0,0,0,0)'); side.addColorStop(.7, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,.42)');
        a.fillStyle = side; a.fill();
        a.lineWidth = 1; a.strokeStyle = 'rgba(0,0,0,.45)'; a.stroke();   // 꽃잎 사이 경계
        a.restore();
      }
      a.restore();
    });
    a.translate(tx * 15, ty * 15);
    const g = a.createRadialGradient(1.5, -1.5, 0, 0, 0, 8);
    g.addColorStop(0, 'rgb(255,255,0)'); g.addColorStop(.6, 'rgb(200,255,0)'); g.addColorStop(1, 'rgb(60,255,0)');
    a.fillStyle = g; a.beginPath(); a.arc(0, 0, 8, 0, 7); a.fill();
    a.restore();
    setBloom(art);
  }

  /* ---------- 배치 ---------- */
  let center = [0, 0], flower = 0, sinkMax = 0, dprNow = 1;
  function layout() {
    W = intro.clientWidth; H = intro.clientHeight;
    if (!W || !H) return;                           // 케이스 스터디를 보는 중
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const w2 = Math.ceil(W / GRID) + 1, h2 = Math.ceil(H / GRID) + 1;
    if (w2 !== gw || h2 !== gh) {
      gw = w2; gh = h2;
      now = new Float32Array(gw * gh); prev = new Float32Array(gw * gh);
      bytes = new Uint8Array(gw * gh * 4).fill(128);
      for (let k = 3; k < bytes.length; k += 4) bytes[k] = 255;
    }

    // 이름: 화면 너비에 맞춰 아래에 놓는다
    const pad = Math.max(16, Math.min(W * .028, 40)), foot = 60;
    const t = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    const x = t.getContext('2d'); x.scale(dpr, dpr);
    const kind = NAMES[intro.dataset.name] || NAMES.latin;
    x.font = kind.font; x.fillStyle = '#fff';
    const inkOf = s => { const m = x.measureText(s); return { l: m.actualBoundingBoxLeft, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
    let top;
    if (kind.chars.length === 1) {
      const m = inkOf(kind.chars[0]), k = (W - pad * 2) / m.w;
      x.font = kind.font.replace('100px', 100 * k + 'px');
      x.fillText(kind.chars[0], pad + m.l * k, H - foot - m.d * k);
      top = H - foot - (m.a + m.d) * k;
    } else {
      const [m, n] = kind.chars.map(inkOf);
      const k = Math.min((W - pad * 2) * .47, H * .46) / Math.max(m.w, n.w);
      x.font = kind.font.replace('100px', 100 * k + 'px');
      x.fillText(kind.chars[0], pad + m.l * k, H - foot - m.d * k);
      x.fillText(kind.chars[1], W - pad - n.w * k + n.l * k, H - foot - n.d * k);
      top = H - foot - Math.max(m.a + m.d, n.a + n.d) * k;
    }
    setName(t);

    // 꽃: 위 메뉴 글자와 이름 사이. 이름에 살짝 걸치게
    const wide = kind.chars.length > 1 && W >= 760;
    const room = wide ? H - 100 : top - 72;
    const cell = Math.max(2, Math.round(Math.min(room * (wide ? .92 : 1.02), W * (W < 760 ? .98 : .6)) / FULL * dpr) / dpr);
    flower = cell * S; dprNow = dpr; sinkMax = H - top + 24;
    center = [W / 2, 56 + room * (wide ? .48 : .5)];
    const css = getComputedStyle(intro);
    const rgb = v => { const n = parseInt(css.getPropertyValue(v).trim().slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => c / 255); };
    for (const [n, v] of [['uBg', 'bg'], ['uLight', 'light'], ['uText', 'text'], ['uP0', 'p0'], ['uP1', 'p1'], ['uP2', 'p2'], ['uP3', 'p3'], ['uP4', 'p4'], ['uCore', 'core']]) gl.uniform3fv(u(n), rgb('--intro-' + v));
    gl.uniform2f(u('uSize'), W, H); gl.uniform1f(u('uDpr'), dpr);
    gl.uniform1f(u('uBend'), W < 760 ? 16 : 34); gl.uniform1f(u('uCell'), cell); gl.uniform1f(u('uFlower'), flower);
    draw();
  }

  /* ---------- 움직임 ---------- */
  const count = intro.querySelector('.intro__load');
  const LOAD = 2600, ENTER = 1100;                  // 꽃잎이 다 피는 시간, 첫 화면으로 넘어가는 시간(ms)
  let load = 0, enter = 0, ready = false, last = 0, rest = 0, nextDrop = 0, raf = 0, seen = true;
  const pull = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, on: false };             // 커서를 따라가는 용수철
  const uCenter = u('uCenter'), uSink = u('uSink');
  // 이미 본 뒤거나, 다른 위치로 바로 들어왔거나, 움직임 줄이기면 로딩을 건너뛴다
  let visited = false;
  try { visited = sessionStorage.getItem('intro') === '1'; } catch {}
  if (still.matches || visited || (location.hash && location.hash !== '#intro')) finish();
  function finish() {
    load = enter = 1; intro.classList.add('is-in');
    try { sessionStorage.setItem('intro', '1'); } catch {}
  }

  function draw() {
    const e = ease(enter), snap = v => Math.round(v * dprNow) / dprNow;
    uploadWave();
    gl.uniform2f(uCenter, snap(center[0]), snap(H * .46 + (center[1] - H * .46) * e));
    gl.uniform1f(uSink, (1 - ease(clamp(enter * 1.25 - .25))) * sinkMax);
    const lx = .7 + (pull.x * 1.3 - .7) * Math.min(1, Math.hypot(pull.x, pull.y) * 2), ly = -.7 + (pull.y * 1.3 + .7) * Math.min(1, Math.hypot(pull.x, pull.y) * 2);
    drawBloom(load, .56 + .44 * e, still.matches ? 0 : Math.sin(last / 2600) * .05, pull.x, pull.y, lx, ly);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(t) {
    raf = 0;
    if (!seen || still.matches || document.hidden || !W) return;
    const dt = Math.min(t - last, 50); last = t;
    rest = Math.min(rest + dt, 50);
    while (rest >= 16) { step(); rest -= 16; }
    if (load < 1) {
      load = Math.min(ready ? 1 : .9, load + dt / LOAD);       // 글꼴을 다 받을 때까지는 90에서 기다린다
      count.textContent = String(Math.round(load * 100)).padStart(3, '0');
      if (load === 1) { drop(W / 2, H * .46, 9, 2.4); intro.classList.add('is-in'); nextDrop = t + 2600; }
    } else if (enter < 1) {
      enter = Math.min(1, enter + dt / ENTER);
      if (enter === 1) finish();
    } else if (t > nextDrop) { drop(center[0], center[1], 7, .55); nextDrop = t + 4200; }   // 가만히 있어도 물결이 번진다
    // 커서가 없으면 천천히 고개를 돌린다
    const gx = pull.on ? pull.tx : Math.sin(t / 2300) * .28, gy = pull.on ? pull.ty : Math.cos(t / 3100) * .2;
    const k = dt / 1000;
    pull.vx += ((gx * enter - pull.x) * 70 - pull.vx * 11) * k; pull.vy += ((gy * enter - pull.y) * 70 - pull.vy * 11) * k;
    pull.x += pull.vx * k; pull.y += pull.vy * k;
    draw();
    raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  let from = null;
  function stir(e) {
    if (still.matches || !W) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (from && e.type === 'pointermove') {
      const d = Math.hypot(x - from[0], y - from[1]), n = Math.max(1, Math.ceil(d / 14));
      for (let i = 1; i <= n; i++) drop(from[0] + (x - from[0]) * i / n, from[1] + (y - from[1]) * i / n, 3.6, Math.min(.17, .03 + d * .004));
    } else if (e.type === 'pointerdown') drop(x, y, 5, .9);
    from = [x, y];
    // 화면 가운데에서 멀수록 더 기울되, 1을 넘지 않게
    const dx = (x - center[0]) / Math.min(W * .4, 460), dy = (y - center[1]) / Math.min(H * .5, 460), d = Math.max(1, Math.hypot(dx, dy));
    pull.tx = dx / d; pull.ty = dy / d; pull.on = true;
  }
  intro.addEventListener('pointermove', stir, { passive: true });
  intro.addEventListener('pointerdown', stir, { passive: true });
  for (const type of ['pointerleave', 'pointercancel']) intro.addEventListener(type, () => { from = null; pull.on = false; });

  new ResizeObserver(layout).observe(intro);
  addEventListener('introchange', layout);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); }).observe(intro);
  document.addEventListener('visibilitychange', play);
  still.addEventListener('change', () => { finish(); layout(); play(); });

  layout(); intro.classList.add('is-live'); play();
  const fonts = Promise.all([document.fonts.load(NAMES.latin.font, 'YOUNGMIN'), document.fonts.load(NAMES.hanja.font, '英珉')]).catch(() => {});
  Promise.race([fonts, new Promise(r => setTimeout(r, 4000))]).then(() => { ready = true; layout(); });
  fonts.then(layout);
})();
