// 인트로: 꽃잎이 말린 듯한 덩어리를 한 가지 색 점의 밀도(디더)로만 그린다
// - 가운데부터 결이 한 겹씩 풀리며 로딩을 표시하고(000→100), 그대로 첫 화면으로 이어진다
// - 커서가 닿은 곳은 점들이 흩어져 모양이 흐트러지고, 커서가 떠나면 제 모양을 찾는다
// - 스크롤하면 점들이 가운데부터 자라 화면을 본문 배경색으로 채우고, 그대로 다음 화면이 된다
// - 색은 CSS 변수(--intro-*), 이름 배치는 #intro의 data-name(hangul | role | center | vertical)에서 읽는다
// - 이름은 꽃과 같은 빛을 받는 입체 점 글자다. 작은 직무 글자만 읽기 쉽게 평평하게 둔다
// - WebGL이 없으면 CSS로 만든 이름(.intro__name)이 그대로 보인다
(() => {
  const intro = document.getElementById('intro');
  const canvas = intro.querySelector('.intro__canvas');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  const track = intro.parentElement;
  const root = document.documentElement;
  if (!gl) { track.classList.add('is-flat'); root.style.removeProperty('--out'); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const SERIF = "'Noto Serif KR'", SANS = "'IBM Plex Sans KR'";
  const SCALE = .62;                                // 그림 판에서 꽃이 차지하는 크기. 기울 여유를 둔다
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => v * v * (3 - 2 * v);

  /* ---------- 셰이더 ---------- */
  // 1) 덩어리: 공 하나를 꽃잎이 접힌 듯한 주름으로 부풀린다. 꽃잎을 따로 그리지 않는다
  const FLOWER_VERT = `
precision highp float;
attribute vec3 aDir;
uniform float uLoad, uTime, uSize; uniform vec2 uTurn;
varying vec3 vN, vP; varying float vH;
float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z) * 2. - 1.;
}
// 높이: 중심에서 바깥으로 말려 나가는 한 줄기 결. 로딩하는 동안 안쪽부터 한 겹씩 풀린다
float height(vec3 d, out float tone){
  vec3 q = normalize(d + .13 * vec3(noise(d * 1.5 + uTime * .1), noise(d * 1.5 + 7.3), noise(d * 1.5 + 13.1 - uTime * .08)));
  float t = acos(clamp(q.z, -1., 1.)), a = atan(q.y, q.x) / 6.28318;
  float p = a + 4.3 * pow(t / 1.75, .85), x = fract(p), along = floor(p) - a;      // along: 줄기를 따라간 거리(바퀴)
  float lip = pow(x, 1.4) * (1. - smoothstep(.84, 1., x));
  float petal = .3 + .7 * pow(abs(cos(along * 3.14159 * 2.35 + .5)), .7);                          // 한 바퀴에 두세 번 끊겨 꽃잎처럼 보인다
  float n = (floor(uLoad * 9.) + smoothstep(0., .8, fract(uLoad * 9.))) / 9.;
  float g = smoothstep(0., .5, n * 5.9 - along - .5);
  tone = g * mix(.3, 1., petal) * pow(x, 1.5) * (1. - smoothstep(.9, 1., x)) + .05;
  return g * lip * petal * smoothstep(0., .4, t) * (1. - .6 * smoothstep(1.7, 2.6, t)) * .56;
}
vec3 place(vec3 d, out float h){
  float up = height(d, h);
  float r = mix(.4, .78, uLoad) + up * .8 + .1 * noise(d * 1.3 + 3. + uTime * .12);
  vec3 p = d * r * vec3(1.02, .98, .82);
  float cy = cos(uTurn.x), sy = sin(uTurn.x), cx = cos(uTurn.y), sx = sin(uTurn.y);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  p = vec3(p.x, cx * p.y - sx * p.z, sx * p.y + cx * p.z);
  return p;
}
void main(){
  float h, x; vec3 d = normalize(aDir);
  vec3 u = normalize(cross(d, abs(d.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))), w = cross(d, u);
  vec3 p = place(d, h), a = place(normalize(d + u * .014), x), b = place(normalize(d + w * .014), x);
  vN = cross(a - p, b - p); if (dot(vN, p) < 0.) vN = -vN;
  vP = p; vH = h;
  gl_Position = vec4(p.xy * uSize / (1. - p.z * .2), -p.z * .4, 1.);
}`;
  const FLOWER_FRAG = `
precision highp float;
varying vec3 vN, vP; varying float vH;
uniform vec3 uLight;
void main(){
  vec3 n = normalize(vN), l = normalize(uLight - vP * .5);
  float d = clamp(dot(n, l) * .6 + .4, 0., 1.);
  float side = smoothstep(-1.15, .55, dot(vP, normalize(uLight)));                // 빛 반대쪽은 어둠 속으로 사라진다
  float v = pow(vH, 1.1) * pow(d, 1.25) * side * 2.15;
  gl_FragColor = vec4(vec3(clamp(v, 0., 1.)), 1.);
}`;
  // 2) 화면: 한 칸에 점 하나. 켜질지 말지는 8×8 디더 문턱값으로 정한다
  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const FRAG = `
precision highp float;
uniform vec2 uSize, uCenter; uniform float uDpr, uCell, uBox, uBend, uSink, uInvert, uOut, uTime, uFine, uDeep; uniform vec2 uLean; uniform vec4 uArea;
uniform sampler2D uWave, uName, uBloom;
uniform vec3 uBg, uDot, uText, uPage;
float b2(vec2 p){ p = mod(floor(p), 2.); return mod(3. * p.x + 2. * p.y - 4. * p.x * p.y + 4., 4.); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float b8(vec2 p){ return (16. * b2(p) + 4. * b2(floor(p / 2.)) + b2(floor(p / 4.)) + .5) / 64.; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 w = texture2D(uWave, px / uSize).rgb * 2. - 1.0039;
  float flat_ = texture2D(uName, (px + w.xy * uBend * .5 - vec2(0., uSink)) / uSize).g;   // uSink: 이름이 아래에서 올라온다
  vec3 c = uBg;
  vec2 id = floor((px - uCenter) / uCell), f = fract((px - uCenter) / uCell) - .5;
  vec2 at = uCenter + (id + .5) * uCell;
  vec3 wc = texture2D(uWave, at / uSize).rgb * 2. - 1.0039;
  float crest = clamp((wc.x * .6 + wc.y * .8) * 1.5, 0., 1.);
  // 흐트러짐: 점마다 다른 방향으로 엉뚱한 곳을 비춘다. 세기(mess)가 줄면 저절로 제자리를 찾는다
  float mess = texture2D(uWave, at / uSize).b; mess *= mess * (3. - 2. * mess);
  float ang = hash(id) * 6.2832;
  vec2 curl = vec2(sin(at.y * .021 + uTime * .9) + sin(at.x * .013 - uTime * .6), cos(at.x * .019 - uTime * .8) + sin(at.y * .015 + uTime * .5));
  vec2 off = (vec2(cos(ang), sin(ang)) * (.25 + hash(id + 7.) * .9) * .2 + curl * .05) * mess;
  vec2 uv = (at + wc.xy * 10. - uCenter) / uBox + off + .5;
  vec4 b = vec4(0.);
  if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) b = texture2D(uBloom, vec2(uv.x, 1. - uv.y));
  float on = 0., size = .5, alpha = 1.;
  if (b.a > .4) {
    float v = clamp(b.r / b.a * (1. - .3 * mess) + crest * .25, 0., 1.);
    v = mix(v, .06 + .94 * pow(1. - v, 1.25), uInvert);
    on = step(b8(id), v * 1.02);
    size = mix(.3, .47, v);
    c = uBg;
  } else {
    // 배경: 드문드문 놓인 희미한 점 + 물결 마루
    float grid = step(mod(id.x, 6.), .5) * step(mod(id.y, 6.), .5);
    float v = crest * .8;
    on = max(grid, step(b8(id) + .04, v));
    size = mix(.26, .4, v); alpha = mix(.3, .75, clamp(v * 2., 0., 1.)) ; 
  }
  float aa = .7 / (uCell * uDpr), d = length(f) - size;
  c = mix(c, uDot, on * alpha * (1. - smoothstep(-aa, aa, d)));
  // 이름: 두께가 있는 글자를 꽃과 같은 빛으로 비추고, 더 고운 점으로 찍는다
  vec2 local = px - vec2(0., uSink);               // 글자가 있는 네모 안에서만 계산한다
  if (uDeep > 0. && all(greaterThan(local, uArea.xy)) && all(lessThan(local, uArea.zw))) {
    vec2 k = floor(px / uFine), mid = (k + .5) * uFine;
    float m2 = texture2D(uWave, mid / uSize).b; m2 *= m2 * (3. - 2. * m2);
    float turn = hash(k) * 6.2832;
    vec2 q = mid + wc.xy * uBend - vec2(0., uSink) + (vec2(cos(turn), sin(turn)) * (.2 + hash(k + 3.)) * .013 + curl * .004) * uBox * m2;   // 이름은 읽을 수 있을 만큼만 흐트러진다
    vec2 slope = vec2(0.); float halo = 0.;
    for (int i = 0; i < 8; i++) {
      vec2 dir = vec2(cos(float(i) * .7854), sin(float(i) * .7854));
      float a = texture2D(uName, (q + dir * uDeep * .32) / uSize).r;
      slope -= dir * (a + texture2D(uName, (q + dir * uDeep * .16) / uSize).r);
      halo = max(halo, texture2D(uName, (q + dir * uDeep * .5) / uSize).r);
    }
    float face = texture2D(uName, q / uSize).r, side = 0.;
    for (int i = 1; i <= 12; i++) if (side < .5 && texture2D(uName, (q - uLean * uDeep * float(i) / 12.) / uSize).r > .5) side = 1. - float(i) / 16.;
    float v = -1.;
    if (face > .5) v = clamp(.86 + dot(slope / 5., vec2(.62, -.78)) * .8, .46, 1.);
    else if (side > 0.) v = .03 + .15 * side;
    if (v >= 0. || halo > .5) c = uBg;
    if (v >= 0.) {
      float r = mix(.36, .62, v), soft = .7 / (uFine * uDpr);
      c = mix(c, uDot, step(b8(k), v) * (1. - smoothstep(r - soft, r + soft, length((px - mid) / uFine))));
    }
  }
  c = mix(c, uText, flat_);
  // 다음 화면으로: 큼직한 점들이 자라 서로 붙으면서 본문 배경색이 된다. 꽃의 밝은 결부터 번진다
  if (uOut > 0.) {
    float cell3 = uCell * 3.;
    vec2 k = floor((px - uCenter) / cell3), mid = uCenter + (k + .5) * cell3;
    vec2 t = (mid - uCenter) / uBox + .5;
    vec4 m = t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1. ? texture2D(uBloom, vec2(t.x, 1. - t.y)) : vec4(0.);
    float far = length(mid - uCenter) / length(max(uCenter, uSize - uCenter));
    float grow = clamp(uOut * 2.05 - .12 - far * .85 + (m.a > .4 ? m.r / m.a * .34 : 0.) - b8(k) * .08, 0., 1.);
    float r = grow * .78, soft = .7 / (cell3 * uDpr);
    c = mix(c, uPage, step(.02, grow) * (1. - smoothstep(r - soft, r + soft, length((px - mid) / cell3))));
  }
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

  /* ---------- 공 메시 ---------- */
  const verts = [], index = [], NX = 230, NY = 150;
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
    const t = y / NY * Math.PI, a = x / NX * Math.PI * 2;
    verts.push(Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t));
    if (x < NX && y < NY) { const i = y * (NX + 1) + x, j = i + NX + 1; index.push(i, i + 1, j, i + 1, j + 1, j); }
  }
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
  let W = 0, H = 0, gw = 0, gh = 0, now, prev, heat, bytes;
  function drop(x, y, r, power) {                   // 화면 좌표에 물방울
    const cx = x / GRID, cy = y / GRID;
    for (let j = Math.max(1, Math.floor(cy - r)); j <= Math.min(gh - 2, cy + r); j++)
      for (let i = Math.max(1, Math.floor(cx - r)); i <= Math.min(gw - 2, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / r;
        if (d < 1) now[j * gw + i] -= power * (.5 + .5 * Math.cos(Math.PI * d));
      }
  }
  function warm(x, y, r, power) {                   // 커서가 닿은 자리를 흐트러뜨린다
    const cx = x / GRID, cy = y / GRID;
    for (let j = Math.max(1, Math.floor(cy - r)); j <= Math.min(gh - 2, cy + r); j++)
      for (let i = Math.max(1, Math.floor(cx - r)); i <= Math.min(gw - 2, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / r, k = j * gw + i;
        if (d < 1) heat[k] += Math.max(0, power * (1 - d * d) - heat[k]) * .3;
      }
  }
  function step() {
    for (let j = 1; j < gh - 1; j++)
      for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++)
        prev[k] = ((now[k - 1] + now[k + 1] + now[k - gw] + now[k + gw]) * .5 - prev[k]) * .975;
    [now, prev] = [prev, now];
    for (let k = 0; k < heat.length; k++) heat[k] *= .97;       // 떠난 자리는 1~2초에 걸쳐 제 모양을 찾는다
  }
  function uploadWave() {
    const to8 = v => Math.max(0, Math.min(255, 128 + v * 127));
    for (let j = 1; j < gh - 1; j++)
      for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++) {
        bytes[k * 4] = to8(now[k + 1] - now[k - 1]);
        bytes[k * 4 + 1] = to8(now[k + gw] - now[k - gw]);
        bytes[k * 4 + 2] = heat[k] * 255;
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
      now = new Float32Array(gw * gh); prev = new Float32Array(gw * gh); heat = new Float32Array(gw * gh);
      bytes = new Uint8Array(gw * gh * 4).fill(128);
      for (let k = 3; k < bytes.length; k += 4) { bytes[k] = 255; bytes[k - 1] = 0; }
    }

    // 이름과 직무: 빨강 = 입체 글자, 초록 = 평평한 글자
    const small = W < 760, pad = Math.max(16, Math.min(W * .028, 40)), base = H - (small ? 64 : 48), name = intro.dataset.name;
    const t = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    const x = t.getContext('2d'); x.scale(dpr, dpr);
    let top = H, area = [W, H, 0, 0], deep = 0, wide = !small;
    // 한 줄을 아래 끝 y에 맞춰 쓰고 위 끝을 돌려준다. side: 0 왼쪽, 1 오른쪽, 그 밖의 수는 가운데 x
    const put = (str, size, side, y, big, face = big ? SERIF : SANS) => {
      x.font = `${big ? 700 : 400} ${size}px ${face}`; x.fillStyle = big ? '#f00' : '#0f0';
      const m = x.measureText(str), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, up = y - m.actualBoundingBoxDescent - m.actualBoundingBoxAscent;
      const at = side === 0 ? pad + l : side === 1 ? W - pad - r : side - (r - l) / 2;
      x.fillText(str, at, y - m.actualBoundingBoxDescent);
      top = Math.min(top, up); if (big) { deep = Math.max(deep, size * .11); area = [Math.min(area[0], at - l), Math.min(area[1], up), Math.max(area[2], at + r), Math.max(area[3], y)]; }
      return up;
    };
    const ROLE = 'UI/UX Designer';
    if (name === 'role') {
      x.font = `700 100px ${SANS}`; const z = (W - pad * 2) / x.measureText(small ? 'Designer' : ROLE).width * 96; wide = false;
      let y = small ? put('UI/UX', z, 0, put('Designer', z, 0, base, 1, SANS) - z * .2, 1, SANS) : put(ROLE, z, 0, base, 1, SANS);
      put('박영민 Park Youngmin', small ? 20 : Math.max(22, W * .02), 0, y - (small ? 24 : 32));
    } else if (name === 'center') {
      const z = small ? W * .23 : Math.min(W * .11, H * .18); wide = false;
      put('박영민', z, W / 2, put(ROLE, Math.max(20, z * .2), W / 2, base) - z * .24, 1);
    } else if (name === 'vertical') {
      const z = small ? W * .23 : H * .22, r = small ? W * .068 : Math.min(W * .036, H * .06); wide = true;
      let y = base; for (const ch of '민영박') y = put(ch, z, W - pad - z * .48, y, 1) - z * .1;
      put('UI/UX', r, 0, put('Designer', r, 0, base) - r * .3);
      if (small) top = H * .62;
    } else if (small) put('박영민', W * .29, 0, put(ROLE, W * .062, 0, base) - 24, 1);
    else {
      const z = Math.min(W * .125, H * .21), r = Math.min(W * .036, H * .06);
      put('박영민', z, 0, base, 1); put('UI/UX', r, 1, put('Designer', r, 1, base) - r * .3);
    }
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);
    sinkMax = H - top + 24;
    const fine = Math.max(1.5, Math.round((small ? 1.5 : Math.max(2, H / 420)) * dpr) / dpr);

    // 꽃: 이름이 옆에 있으면 화면 가득, 아래에 있으면 그 위에
    const cell = Math.max(3, Math.round(Math.max(small ? 2.4 : 4, small ? 0 : H / 190) * dpr)) / dpr;
    const free = wide && !small ? H : top + H * .06;
    box = Math.min(free * 1.36, W * (small ? 1.24 : .9));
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
    const css = getComputedStyle(intro), get = v => css.getPropertyValue('--' + v).trim(), u = screenProg.u;
    const rgb = v => { const c = parseInt(get(v).slice(1), 16); return [c >> 16 & 255, c >> 8 & 255, c & 255].map(c => c / 255); };
    gl.useProgram(screenProg.p);
    gl.uniform3fv(u.uBg, rgb('intro-bg')); gl.uniform3fv(u.uDot, rgb('intro-dot')); gl.uniform3fv(u.uPage, rgb('bg')); gl.uniform3fv(u.uText, rgb('intro-text'));
    gl.uniform1f(u.uInvert, +get('intro-invert') || 0);
    gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uCell, cell);
    gl.uniform1f(u.uBend, small ? 14 : 26); gl.uniform1f(u.uFine, fine); gl.uniform1f(u.uDeep, deep); const room = deep * 2 + 40; gl.uniform4f(u.uArea, area[0] - room, area[1] - room, area[2] + room, area[3] + room);
    draw();
  }

  /* ---------- 그리기 ---------- */
  const count = intro.querySelector('.intro__load');
  const LOAD = 2800, ENTER = 1200;                  // 꽃잎이 다 피는 시간, 첫 화면으로 넘어가는 시간(ms)
  let load = 0, enter = 0, ready = false, last = 0, rest = 0, nextDrop = 0, raf = 0, seen = true, out = 0;
  const mouse = { x: 0, y: 0, on: false };
  function finish() {
    load = enter = 1; intro.classList.add('is-in');
    try { sessionStorage.setItem('intro', '1'); } catch {}
  }
  // 이미 본 뒤거나, 다른 위치로 바로 들어왔거나, 움직임 줄이기면 로딩을 건너뛴다
  let visited = false;
  try { visited = sessionStorage.getItem('intro') === '1'; } catch {}
  if (still.matches || visited || (location.hash && location.hash !== '#top')) finish();

  function attrib(loc, size, stride, offset) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset); }
  // 스크롤이 전환 구간을 얼마나 지났는지(0~1). 본문이 올라오기 전에 다 채운다
  function leaving() {
    const span = track.offsetHeight - H;
    if (!track.offsetHeight) return 1;              // 케이스 스터디를 보는 중
    return span > 1 ? clamp(-track.getBoundingClientRect().top / span / .8) : 0;
  }
  function setOut(v) {
    out = still.matches ? 0 : v;
    if (still.matches) root.style.removeProperty('--out'); else root.style.setProperty('--out', out.toFixed(3));
    root.classList.toggle('is-fluid', !still.matches);
    root.classList.toggle('is-intro', !still.matches && out < .8);
    root.classList.toggle('is-past', out === 1);       // 다 채워지면 캔버스 대신 같은 색 배경만 남긴다
  }
  function draw() {
    const e = ease(enter), snap = v => Math.round(v * dpr) / dpr;
    uploadWave();
    // 1) 꽃을 작은 화면에
    const f = flowerProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, res, res);
    gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(f.p); gl.bindBuffer(gl.ARRAY_BUFFER, petalBuf);
    attrib(f.at.aDir, 3, 0, 0);
    gl.uniform1f(f.u.uLoad, load); gl.uniform1f(f.u.uTime, still.matches ? 0 : last / 1000);
    gl.uniform1f(f.u.uSize, (.5 + .5 * e) * SCALE);
    gl.uniform2f(f.u.uTurn, Math.sin(last / 2600) * .16 - .25 + out * .5, Math.cos(last / 3400) * .1 + .3 - out * .35);
    gl.uniform3f(f.u.uLight, 1.3, 1.4, 1.15);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    // 2) 점으로 바꿔 화면에
    const s = screenProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(f.at.aDir);
    gl.useProgram(s.p); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); attrib(s.at.a, 2, 0, 0);
    gl.uniform2f(s.u.uCenter, snap(center[0]), snap(H * .46 + (center[1] - H * .46) * e));
    gl.uniform1f(s.u.uTime, still.matches ? 0 : last / 1000);
    const sway = still.matches ? 0 : Math.sin(last / 2600);         // 꽃이 기우는 박자에 맞춰 두께가 보이는 쪽도 바뀐다
    gl.uniform2f(s.u.uLean, -.62 - sway * .3, .7 + Math.cos(last / 3400) * .15);
    gl.uniform1f(s.u.uOut, out); gl.uniform1f(s.u.uBox, box * (1 + .45 * out * out));     // 다가오듯 커진다
    gl.uniform1f(s.u.uSink, (1 - ease(clamp(enter * 1.25 - .25)) + ease(clamp(out * 1.7 - .1))) * sinkMax);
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
    if (mouse.on) warm(mouse.x, mouse.y, box * .24 / GRID, 1);   // 커서가 머무는 동안은 계속 흐트러져 있다
    const goal = leaving();
    setOut(Math.abs(goal - out) < .002 ? goal : out + (goal - out) * Math.min(1, k * 14));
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
      for (let i = 1; i <= n; i++) warm(from[0] + (x - from[0]) * i / n, from[1] + (y - from[1]) * i / n, box * .2 / GRID, .9);
      for (let i = 1; i <= n; i++) drop(from[0] + (x - from[0]) * i / n, from[1] + (y - from[1]) * i / n, 3.6, Math.min(.2, .04 + d * .005));
    } else if (e.type === 'pointerdown') drop(x, y, 5, 1.1);
    from = [x, y];
    mouse.x = x; mouse.y = y; mouse.on = true;
  }
  intro.addEventListener('pointermove', stir, { passive: true });
  intro.addEventListener('pointerdown', stir, { passive: true });
  for (const type of ['pointerleave', 'pointercancel']) intro.addEventListener(type, () => { from = null; mouse.on = false; });

  new ResizeObserver(layout).observe(intro);
  addEventListener('introchange', layout);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) play(); else setOut(1); }).observe(intro);
  document.addEventListener('visibilitychange', play);
  still.addEventListener('change', () => { finish(); setOut(leaving()); layout(); play(); });
  // 키보드로 아직 안 보이는 본문에 들어가면 인트로를 지나가게 한다
  for (const el of document.querySelectorAll('.site-header, main')) el.addEventListener('focusin', () => {
    if (root.classList.contains('is-intro')) scrollTo({ top: track.offsetTop + track.offsetHeight - H });
  });

  setOut(leaving()); layout(); intro.classList.add('is-live'); play();
  const fonts = Promise.all([`700 100px ${SERIF}`, `700 100px ${SANS}`, `400 20px ${SANS}`].map(f => document.fonts.load(f, '박영민 Park Youngmin UI/UX Designer'))).catch(() => {});
  Promise.race([fonts, new Promise(r => setTimeout(r, 4000))]).then(() => { ready = true; layout(); });
  fonts.then(layout);
})();
