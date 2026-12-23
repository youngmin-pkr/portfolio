// 인트로: 3D 꽃을 한 가지 색 점의 밀도(디더)로만 그린다
// - 꽃잎이 한 장씩 피며 로딩을 표시하고(000→100), 다 핀 꽃이 그대로 첫 화면으로 이어진다
// - 꽃은 커서 쪽으로 기울고, 커서 가까운 꽃잎은 밀려난다. 커서가 지나간 자리는 점들이 물결친다
// - 색은 CSS 변수(--intro-*), 이름은 #intro의 data-name(latin | hanja)에서 읽는다
// - WebGL이 없으면 CSS로 만든 이름(.intro__name)이 그대로 보인다
(() => {
  const intro = document.getElementById('intro');
  const canvas = intro.querySelector('.intro__canvas');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const NAMES = {
    latin: { chars: ['YOUNGMIN'], font: "300 100px 'IBM Plex Sans KR'" },
    hanja: { chars: ['英', '珉'], font: "300 100px 'Noto Serif KR'" },
  };
  const SCALE = .62;                                // 그림 판에서 꽃이 차지하는 크기. 기울 여유를 둔다
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => v * v * (3 - 2 * v);

  /* ---------- 셰이더 ---------- */
  // 1) 꽃: 꽃잎 하나는 휘어진 띠. 위치를 세 번 계산해 법선을 구한다
  const FLOWER_VERT = `
precision highp float;
attribute vec2 aUv;       // x: 가로(-1~1), y: 세로(0~1)
attribute vec4 aPetal;    // 각도, 길이, 너비, 순서(0~1)
attribute vec4 aShape;    // 밑동 각도, 휘는 정도, 오목함, 씨앗값
uniform float uLoad, uTime, uSize; uniform vec2 uTurn, uPush; uniform float uPushOn;
varying vec3 vN; varying float vT, vS, vIn; varying vec3 vP;
vec3 place(vec2 uv, float g){
  float s = uv.x, t = uv.y, seed = aShape.w;
  float len = aPetal.y * (.25 + .75 * g);
  float p0 = aShape.x * g, k = aShape.y * g + .001;
  p0 += .035 * sin(uTime * .9 + seed * 6.28) * g;
  float phi = p0 + k * t;
  vec2 arc = len * vec2(cos(p0) - cos(phi), sin(phi) - sin(p0)) / k;       // 반지름, 높이
  float w = aPetal.z * g * (pow(sin(3.1416 * pow(t * .97 + .02, 1.12)), .88) * .96 + .04);
  w *= 1. - .05 * smoothstep(.75, 1., t) * cos(s * 7. + seed * 9.);
  vec2 n = vec2(-cos(phi), sin(phi));
  float up = aShape.z * s * s * w + .018 * t * t * sin(s * 4.2 + seed * 20.) * aPetal.y;   // 오목하게 + 가장자리 물결
  vec2 rz = arc + n * up + vec2(.05, 0.);
  float side = s * w;
  float a = aPetal.x - (1. - g) * .8, c = cos(a), d = sin(a);
  vec3 p = vec3(c * rz.x - d * side, d * rz.x + c * side, rz.y - .22);
  float cy = cos(uTurn.x), sy = sin(uTurn.x), cx = cos(uTurn.y), sx = sin(uTurn.y);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  p = vec3(p.x, cx * p.y - sx * p.z, sx * p.y + cx * p.z);
  vec2 to = p.xy - uPush; float push = uPushOn * exp(-dot(to, to) * 7.);
  p.xy += to * push * .4; p.z -= push * .12;
  return p;
}
void main(){
  float g = clamp((uLoad - aPetal.w * .86) / .14, 0., 1.);
  g = 1. - pow(1. - g, 3.);
  vec3 p = place(aUv, g);
  vec3 q = place(aUv + vec2(.04, 0.), g) - place(aUv - vec2(.04, 0.), g);
  vec3 r = place(aUv + vec2(0., .02), g) - place(aUv - vec2(0., .02), g);
  vN = cross(q, r); vT = aUv.y; vS = aUv.x; vIn = smoothstep(.7, 1., aPetal.w); vP = p;
  float pers = 1. / (1. - p.z * .22);
  gl_Position = g < .01 ? vec4(2., 2., 2., 1.) : vec4(p.xy * uSize * pers, -p.z * .5, 1.);
}`;
  const FLOWER_FRAG = `
precision highp float;
varying vec3 vN; varying float vT, vS, vIn; varying vec3 vP;
uniform vec3 uLight;
void main(){
  vec3 n = normalize(vN); if (n.z < 0.) n = -n;
  vec3 l = normalize(uLight - vP * .6);
  float d = max(dot(n, l) * .75 + .25, 0.);
  float tip = smoothstep(.12, .98, vT);                    // 밑동은 그늘, 끝은 밝게: 꽃잎이 겹친 순서가 보인다
  float edge = 1. - .5 * smoothstep(.72, 1., abs(vS)) * (1. - tip * .6);
  float vein = 1. - .22 * exp(-vS * vS * 60.) * (1. - tip);
  d = mix(d, max(d, .72), vIn);                            // 꽃 한가운데 봉오리는 어둠에 묻히지 않게
  float v = (.05 + .12 * vIn + 1.1 * pow(tip, 1.25)) * pow(d, 1.35) * edge * vein;
  gl_FragColor = vec4(vec3(clamp(v, 0., 1.)), 1.);
}`;
  // 2) 화면: 한 칸에 점 하나. 켜질지 말지는 8×8 디더 문턱값으로 정한다
  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const FRAG = `
precision highp float;
uniform vec2 uSize, uCenter, uCursor; uniform float uDpr, uCell, uBox, uBend, uSink, uInvert, uNear;
uniform sampler2D uWave, uName, uBloom;
uniform vec3 uBg, uDot, uText;
float b2(vec2 p){ p = mod(floor(p), 2.); return mod(3. * p.x + 2. * p.y - 4. * p.x * p.y + 4., 4.); }
float b8(vec2 p){ return (16. * b2(p) + 4. * b2(floor(p / 2.)) + b2(floor(p / 4.)) + .5) / 64.; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 w = texture2D(uWave, px / uSize).rgb * 2. - 1.0039;
  float name = texture2D(uName, (px + w.xy * uBend - vec2(0., uSink)) / uSize).a;   // uSink: 이름이 아래에서 올라온다
  vec3 c = mix(uBg, uText, name);
  // 커서 근처에서는 점이 절반 크기로 촘촘해진다. 경계는 디더로 섞는다
  vec2 big = floor((px - uCenter) / uCell);
  float reach = uNear * (1. - smoothstep(.35, 1., length(uCenter + (big + .5) * uCell - uCursor) / (uBox * .2)));
  float cell = reach > b8(big) ? uCell * .5 : uCell;
  vec2 g = (px - uCenter) / cell, id = floor(g), f = fract(g) - .5;
  vec2 at = uCenter + (id + .5) * cell;
  vec3 wc = texture2D(uWave, at / uSize).rgb * 2. - 1.0039;
  float crest = clamp((wc.x * .6 + wc.y * .8) * 1.5, 0., 1.);
  vec2 uv = (at + wc.xy * 10. - uCenter) / uBox + .5;
  vec4 b = vec4(0.);
  if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) b = texture2D(uBloom, vec2(uv.x, 1. - uv.y));
  float on = 0., size = .5, alpha = 1.;
  if (b.a > .4) {
    float v = clamp(b.r / b.a * (1. + reach * .7) + reach * .1 + crest * .25, 0., 1.);   // 커서가 닿은 곳은 밝아진다
    v = mix(v, .06 + .94 * pow(1. - v, 1.25), uInvert);
    on = step(b8(id), v * 1.02);
    size = mix(.3, .47, v) + (cell < uCell ? .12 : 0.);
    c = uBg;
  } else {
    // 배경: 드문드문 놓인 희미한 점 + 물결 마루
    float grid = cell < uCell ? 0. : step(mod(id.x, 6.), .5) * step(mod(id.y, 6.), .5);
    float v = crest * .8;
    on = max(grid, step(b8(id) + .04, v));
    size = mix(.26, .4, v); alpha = mix(.3, .75, clamp(v * 2., 0., 1.)) * (1. - name);
  }
  float aa = .7 / (cell * uDpr), d = length(f) - size;
  c = mix(c, uDot, on * alpha * (1. - smoothstep(-aa, aa, d)));
  gl_FragColor = vec4(c, 1.);
}`;

  function program(vert, frag) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const at = {}, u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; at[n] = gl.getAttribLocation(p, n); }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, at, u };
  }
  const flowerProg = program(FLOWER_VERT, FLOWER_FRAG), screenProg = program(VERT, FRAG);

  /* ---------- 꽃잎 메시 ---------- */
  const LAYERS = [ // 꽃잎 수, 길이, 너비, 밑동 각도, 휘는 정도, 오목함
    [9, 1.04, .3, 1.3, .22, .22], [9, .93, .29, 1.12, .24, .28], [8, .8, .27, .93, .25, .34], [7, .66, .24, .74, .24, .42],
    [6, .52, .2, .54, .2, .5], [5, .38, .16, .33, .12, .6], [3, .27, .12, .12, 0, .7],
  ];
  const verts = [], index = [], NX = 12, NY = 18;
  const total = LAYERS.reduce((s, l) => s + l[0], 0);
  let order = 0;
  LAYERS.forEach(([n, len, wid, p0, k, cup], l) => {
    for (let i = 0; i < n; i++, order++) {
      const seed = (Math.sin(order * 12.9898) * 43758.5453 % 1 + 1) % 1, base = verts.length / 10;
      const ang = Math.PI / 2 - (i / n + (l % 2) * .5 / n + l * .02) * Math.PI * 2 + (seed - .5) * .09;
      const L = len * (.93 + seed * .12);
      for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++)
        verts.push(x / NX * 2 - 1, y / NY, ang, L, wid, order / (total - 1), p0 + (seed - .5) * .08, k, cup, seed);
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
        const a = base + y * (NX + 1) + x, b = a + NX + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const buffer = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
  const petalBuf = buffer(gl.ARRAY_BUFFER, new Float32Array(verts));
  const quadBuf = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]));
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index));

  /* ---------- 텍스처 ---------- */
  function texture(unit) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.LINEAR);
    for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE);
    return t;
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  texture(0); texture(1);
  const bloomTex = texture(2), fbo = gl.createFramebuffer(), depth = gl.createRenderbuffer();
  gl.useProgram(screenProg.p);
  ['uWave', 'uName', 'uBloom'].forEach((n, i) => gl.uniform1i(screenProg.u[n], i));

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
        prev[k] = ((now[k - 1] + now[k + 1] + now[k - gw] + now[k + gw]) * .5 - prev[k]) * .975;
    [now, prev] = [prev, now];
  }
  function uploadWave() {
    const to8 = v => Math.max(0, Math.min(255, 128 + v * 127));
    for (let j = 1; j < gh - 1; j++)
      for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++) {
        bytes[k * 4] = to8(now[k + 1] - now[k - 1]);
        bytes[k * 4 + 1] = to8(now[k + gw] - now[k - gw]);
      }
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  }

  /* ---------- 배치 ---------- */
  let center = [0, 0], box = 0, res = 0, sinkMax = 0, dpr = 1;
  function layout() {
    W = intro.clientWidth; H = intro.clientHeight;
    if (!W || !H) return;                           // 케이스 스터디를 보는 중
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const w2 = Math.ceil(W / GRID) + 1, h2 = Math.ceil(H / GRID) + 1;
    if (w2 !== gw || h2 !== gh) {
      gw = w2; gh = h2;
      now = new Float32Array(gw * gh); prev = new Float32Array(gw * gh);
      bytes = new Uint8Array(gw * gh * 4).fill(128);
      for (let k = 3; k < bytes.length; k += 4) bytes[k] = 255;
    }

    // 이름: 가늘게, 화면 아래에
    const small = W < 760, pad = Math.max(16, Math.min(W * .028, 40)), foot = small ? 64 : 48;
    const t = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    const x = t.getContext('2d'); x.scale(dpr, dpr);
    const kind = NAMES[intro.dataset.name] || NAMES.latin;
    x.font = kind.font; x.fillStyle = '#fff';
    const inkOf = s => { const m = x.measureText(s); return { l: m.actualBoundingBoxLeft, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
    const ink = kind.chars.map(inkOf), wide = kind.chars.length > 1;
    const k = wide ? Math.min(W * .3, H * .27) / Math.max(...ink.map(m => m.w)) : (W - pad * 2) / ink[0].w;
    x.font = kind.font.replace('100px', 100 * k + 'px');
    kind.chars.forEach((s, i) => x.fillText(s, (i ? W - pad - ink[i].w * k : pad) + ink[i].l * k, H - foot - ink[i].d * k));
    const top = H - foot - Math.max(...ink.map(m => m.a + m.d)) * k;
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);
    sinkMax = H - top + 24;

    // 꽃: 한자는 두 글자 사이에 크게, 영어는 이름 위에 걸치게
    const cell = Math.max(3, Math.round(Math.max(small ? 3 : 4, H / 190) * dpr)) / dpr;
    const free = wide && !small ? H : top + H * .06;
    box = Math.min(free * 1.36, W * (small ? 1.42 : .9));
    center = [W / 2, free * (small ? .52 : .5)];
    const n = Math.min(1024, Math.round(box / cell * 2));   // 점 하나에 2×2 표본
    if (n !== res) {
      res = n;
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, bloomTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomTex, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    const css = getComputedStyle(intro), get = v => css.getPropertyValue('--intro-' + v).trim(), u = screenProg.u;
    const rgb = v => { const c = parseInt(get(v).slice(1), 16); return [c >> 16 & 255, c >> 8 & 255, c & 255].map(c => c / 255); };
    gl.useProgram(screenProg.p);
    gl.uniform3fv(u.uBg, rgb('bg')); gl.uniform3fv(u.uDot, rgb('dot')); gl.uniform3fv(u.uText, rgb('text'));
    gl.uniform1f(u.uInvert, +get('invert') || 0);
    gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uCell, cell);
    gl.uniform1f(u.uBox, box); gl.uniform1f(u.uBend, small ? 14 : 26);
    draw();
  }

  /* ---------- 그리기 ---------- */
  const count = intro.querySelector('.intro__load');
  const LOAD = 2800, ENTER = 1200;                  // 꽃잎이 다 피는 시간, 첫 화면으로 넘어가는 시간(ms)
  let load = 0, enter = 0, ready = false, last = 0, rest = 0, nextDrop = 0, raf = 0, seen = true;
  const pull = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, px: 0, py: 0, cx: 0, cy: 0, near: 0, on: false };   // 커서를 따라가는 용수철
  function finish() {
    load = enter = 1; intro.classList.add('is-in');
    try { sessionStorage.setItem('intro', '1'); } catch {}
  }
  // 이미 본 뒤거나, 다른 위치로 바로 들어왔거나, 움직임 줄이기면 로딩을 건너뛴다
  let visited = false;
  try { visited = sessionStorage.getItem('intro') === '1'; } catch {}
  if (still.matches || visited || (location.hash && location.hash !== '#intro')) finish();

  function attrib(loc, size, stride, offset) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset); }
  function draw() {
    const e = ease(enter), snap = v => Math.round(v * dpr) / dpr;
    uploadWave();
    // 1) 꽃을 작은 화면에
    const f = flowerProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, res, res);
    gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(f.p); gl.bindBuffer(gl.ARRAY_BUFFER, petalBuf);
    attrib(f.at.aUv, 2, 40, 0); attrib(f.at.aPetal, 4, 40, 8); attrib(f.at.aShape, 4, 40, 24);
    gl.uniform1f(f.u.uLoad, load); gl.uniform1f(f.u.uTime, still.matches ? 0 : last / 1000);
    gl.uniform1f(f.u.uSize, (.5 + .5 * e) * SCALE);
    gl.uniform2f(f.u.uTurn, pull.x * .6 + .06, pull.y * .55 + .16);
    gl.uniform2f(f.u.uPush, pull.px, pull.py); gl.uniform1f(f.u.uPushOn, pull.near * e);
    gl.uniform3f(f.u.uLight, .9 + pull.x * 1.6, 1.1 - pull.y * 1.6, 1.3);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    // 2) 점으로 바꿔 화면에
    const s = screenProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(f.at.aUv); gl.disableVertexAttribArray(f.at.aPetal); gl.disableVertexAttribArray(f.at.aShape);
    gl.useProgram(s.p); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); attrib(s.at.a, 2, 0, 0);
    gl.uniform2f(s.u.uCenter, snap(center[0]), snap(H * .46 + (center[1] - H * .46) * e));
    gl.uniform2f(s.u.uCursor, pull.cx, pull.cy); gl.uniform1f(s.u.uNear, pull.near * e);
    gl.uniform1f(s.u.uSink, (1 - ease(clamp(enter * 1.25 - .25))) * sinkMax);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(t) {
    raf = 0;
    if (!seen || still.matches || document.hidden || !W) return;
    const dt = Math.min(t - last, 50), k = dt / 1000; last = t;
    rest = Math.min(rest + dt, 50);
    while (rest >= 16) { step(); rest -= 16; }
    if (load < 1) {
      load = Math.min(ready ? 1 : .9, load + dt / LOAD);       // 글꼴을 다 받을 때까지는 90에서 기다린다
      count.textContent = String(Math.round(load * 100)).padStart(3, '0');
      if (load === 1) { drop(W / 2, H * .46, 9, 2.2); intro.classList.add('is-in'); nextDrop = t + 2600; }
    } else if (enter < 1) {
      enter = Math.min(1, enter + dt / ENTER);
      if (enter === 1) finish();
    } else if (t > nextDrop) { drop(center[0], center[1], 8, .7); nextDrop = t + 5000; }      // 가만히 있어도 물결이 번진다
    // 커서가 없으면 천천히 고개를 돌린다
    const gx = pull.on ? pull.tx : Math.sin(t / 2600) * .35, gy = pull.on ? pull.ty : Math.cos(t / 3400) * .25;
    pull.vx += ((gx * enter - pull.x) * 60 - pull.vx * 11) * k; pull.vy += ((gy * enter - pull.y) * 60 - pull.vy * 11) * k;
    pull.x += pull.vx * k; pull.y += pull.vy * k;
    pull.near += ((pull.on ? 1 : 0) - pull.near) * Math.min(1, k * 5);
    draw();
    raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  /* ---------- 커서 ---------- */
  let from = null;
  function stir(e) {
    if (still.matches || !W) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (from && e.type === 'pointermove') {
      const d = Math.hypot(x - from[0], y - from[1]), n = Math.max(1, Math.ceil(d / 14));
      for (let i = 1; i <= n; i++) drop(from[0] + (x - from[0]) * i / n, from[1] + (y - from[1]) * i / n, 3.6, Math.min(.2, .04 + d * .005));
    } else if (e.type === 'pointerdown') drop(x, y, 5, 1.1);
    from = [x, y];
    const dx = (x - center[0]) / Math.min(W * .4, 460), dy = (y - center[1]) / Math.min(H * .5, 460), d = Math.max(1, Math.hypot(dx, dy));
    pull.tx = dx / d; pull.ty = dy / d; pull.on = true;
    pull.cx = x; pull.cy = y;
    pull.px = (x - center[0]) / (box / 2 * SCALE); pull.py = -(y - center[1]) / (box / 2 * SCALE);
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
