// 인트로: 물 위에 뜬 도트 꽃과 큰 이름. 커서가 지나가면 물결이 인다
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
uniform vec2 uSize; uniform float uDpr, uCell, uFlower, uOpen, uBend; uniform vec2 uCenter;
uniform sampler2D uWave, uName, uBloom;
uniform vec3 uBg, uLight, uText, uP0, uP1, uP2, uP3, uP4, uCore;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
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
  float name = texture2D(uName, q / uSize).a;
  c = mix(c, uText * (1. + min(shine, 0.) * .2), name);
  // 꽃: 칸 하나 = 도트 하나. 물결에는 살짝만 흔들린다
  vec2 id = floor((px + w.xy * 12. - uCenter) / uCell);
  vec2 rel = (id + .5) * uCell / uFlower;
  float r = length(rel) * 2., seed = hash(id);
  // 떠오르는 동안 퍼지는 점선 고리
  float ring = uOpen * 1.9, cell = 2. * uCell / uFlower;
  if (uOpen < 1. && (abs(r - ring) < cell * .5 || abs(r - ring * .55) < cell * .5) && seed > .25) c = mix(c, uP2, smoothstep(1., .6, uOpen));
  vec4 b = texture2D(uBloom, rel + .5);
  float up = smoothstep(0., .5, uOpen * 1.7 - r * .7);    // 가운데부터 도트가 하나씩 떠오른다
  if (max(abs(rel.x), abs(rel.y)) < .5 && b.a > .5 && seed * .98 < up) {
    float d4 = bayer4(id), t = clamp(b.r / b.a + shine * .35, 0., .999);
    vec3 col = ramp(floor(t * 4. + d4));
    if (b.g / b.a > .5) col = t < d4 * .8 ? uP1 : uCore;
    c = mix(uP2, col, smoothstep(.45, .85, uOpen + (seed - .5) * .3));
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
  const S = 128;                                    // 꽃 한 변의 도트 수(레이아웃에서 맞춤)
  const art = Object.assign(document.createElement('canvas'), { width: S, height: S });
  const a = art.getContext('2d');
  const LAYERS = [ // 꽃잎 수, 길이, 너비, 돌린 각도, 밝기
    [17, 63, 9, 0, -.04], [17, 55, 9, .185, .03], [15, 46, 8.5, .05, .02], [13, 37, 8, .3, .06], [11, 28, 7, .1, .02], [8, 19, 6, .35, -.04],
  ];
  const tone = x => `rgb(${Math.round(255 * Math.max(0, Math.min(1, x)))},0,0)`;
  function drawBloom(open, sway) {
    a.clearRect(0, 0, S, S);
    a.save(); a.translate(S / 2, S / 2); a.rotate(sway);
    LAYERS.forEach(([n, len, wid, turn, lift], l) => {
      const t = Math.max(0, Math.min(1, open * 1.5 - l * .08));
      const e = .35 + .65 * (1 - Math.pow(1 - t, 3));
      for (let i = 0; i < n; i++) {
        const ang = turn + i / n * Math.PI * 2 - (1 - e) * .8;
        const lit = .16 * Math.cos(ang + sway - 1.1) + lift + ((i * 7 + l * 3) % 5 - 2) * .035;   // 오른쪽 위에서 비추는 빛
        const L = len * (1 - ((i * 5 + l) % 3) * .035);
        a.save(); a.rotate(ang); a.scale(e, e);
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
    });
    const g = a.createRadialGradient(1.5, -1.5, 0, 0, 0, 8);
    g.addColorStop(0, 'rgb(255,255,0)'); g.addColorStop(.6, 'rgb(200,255,0)'); g.addColorStop(1, 'rgb(60,255,0)');
    a.fillStyle = g; a.beginPath(); a.arc(0, 0, 8, 0, 7); a.fill();
    a.restore();
    setBloom(art);
  }

  /* ---------- 배치 ---------- */
  let center = [0, 0], flower = 0;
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
    const cell = Math.max(2, Math.round(Math.min(room * (wide ? .92 : 1.02), W * (W < 760 ? .98 : .6)) / S * dpr) / dpr);
    flower = cell * S;
    center = [W / 2, 56 + room * (wide ? .48 : .5)].map(v => Math.round(v * dpr) / dpr);
    const css = getComputedStyle(intro);
    const rgb = v => { const n = parseInt(css.getPropertyValue(v).trim().slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => c / 255); };
    for (const [n, v] of [['uBg', 'bg'], ['uLight', 'light'], ['uText', 'text'], ['uP0', 'p0'], ['uP1', 'p1'], ['uP2', 'p2'], ['uP3', 'p3'], ['uP4', 'p4'], ['uCore', 'core']]) gl.uniform3fv(u(n), rgb('--intro-' + v));
    gl.uniform2f(u('uSize'), W, H); gl.uniform1f(u('uDpr'), dpr);
    gl.uniform1f(u('uBend'), W < 760 ? 16 : 34); gl.uniform1f(u('uCell'), cell); gl.uniform1f(u('uFlower'), flower); gl.uniform2f(u('uCenter'), ...center);
    draw();
  }

  /* ---------- 움직임 ---------- */
  let open = still.matches ? 1 : 0, start = 0, last = 0, rest = 0, nextDrop = 0, raf = 0, seen = true;
  const uOpen = u('uOpen');
  function draw() { uploadWave(); gl.uniform1f(uOpen, open); drawBloom(open, still.matches ? 0 : Math.sin(last / 2600) * .05); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function frame(t) {
    raf = 0;
    if (!seen || still.matches || document.hidden || !W) return;
    if (!start) { start = t; last = t; nextDrop = t + 500; }
    rest = Math.min(rest + t - last, 50); last = t;
    while (rest >= 16) { step(); rest -= 16; }
    open = Math.min(1, (t - start) / 2400);
    if (t > nextDrop) {                             // 가만히 있어도 꽃에서 물결이 번진다
      drop(center[0], center[1], 7, open < 1 ? .9 : .55);
      nextDrop = t + (open < 1 ? 800 : 4200);
    }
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
  }
  intro.addEventListener('pointermove', stir, { passive: true });
  intro.addEventListener('pointerdown', stir, { passive: true });
  intro.addEventListener('pointerleave', () => { from = null; });

  new ResizeObserver(layout).observe(intro);
  addEventListener('introchange', layout);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); }).observe(intro);
  document.addEventListener('visibilitychange', play);
  still.addEventListener('change', () => { open = 1; layout(); play(); });

  Promise.all([document.fonts.load(NAMES.latin.font, 'YOUNGMIN'), document.fonts.load(NAMES.hanja.font, '英珉')]).catch(() => {}).then(() => {
    layout(); intro.classList.add('is-live'); play();
  });
})();
