// 소개 화면의 꽃구슬: 꽃잎을 겹겹이 두른 동그란 입체와 그 위의 큰 글자를 한 화면에 그린다
// - 커서가 지나가면 그 자리의 꽃잎이 떨어져 나와 팔랑이고, 겹친 글자도 꽃잎 모양 조각으로 흩날린다
// - 커서가 떠나면 1~3초에 걸쳐 하나씩 제자리로 내려앉는다. 구슬에서 먼 글자는 움직이지 않는다
// - 카드 안에 작게 있을 때(open 0)는 오므린 구슬, 커지면서(open 1) 꽃잎 끝이 벌어진다. open이 0이면 언제나 같은 모습이다
// - 좌표는 모두 캔버스의 CSS 픽셀. WebGL이 없으면 부드러운 공 하나만 그리고(words = false) 글자는 원래 글자가 그대로 보인다
window.Bloom = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  const plain = {
    words: false, text() {}, stir() {}, leave() {},
    resize(w, h) { canvas.width = w; canvas.height = h; },
    draw({ x, y, size }) {
      const c = canvas.getContext('2d'), r = size * .39; if (!c) return;
      const g = c.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(.6, '#F0E9FC'); g.addColorStop(1, '#FADDE3');
      c.clearRect(0, 0, canvas.width, canvas.height); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    },
  };
  if (!gl) return plain;
  const PETALS = 150, RADIUS = .39;                  // 꽃잎 수, 구슬의 반지름 (판 한 변 대비)
  const FLAT = 'attribute vec2 a; uniform float uZ; void main(){ gl_Position = vec4(a, uZ, 1.); }';
  // 바닥 그림자와 꽃잎 사이로 비치는 속
  const GLOW = `
precision highp float;
uniform vec2 uSize; uniform vec3 uBall; uniform float uDpr;
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr, g = (px - uBall.xy) / uBall.z;
  vec2 s = (g - vec2(0., .45)) / vec2(.34, .05); float d = length(g);
  float dark = exp(-dot(s, s)) * .2 + pow(1. - smoothstep(.28, .6, length(g - vec2(0., .03))), 2.) * .2;
  float in1 = 1. - smoothstep(.3, .335, d);
  vec3 core = mix(vec3(.93, .86, .97), vec3(.99, .90, .93), clamp(.5 + g.y * 1.6, 0., 1.));
  gl_FragColor = vec4(vec3(.74, .69, .92) * dark, dark) * (1. - in1) + vec4(core, 1.) * in1;
}`;
  // 꽃잎 한 장: u는 가로(-1~1), v는 밑동(0)에서 끝(1). 구슬 표면을 따라 휘고 끝만 살짝 들린다
  const PETAL_VERT = `
precision highp float;
attribute vec2 a;
uniform mat3 uTurn, uRot; uniform vec4 uShape; uniform vec3 uC, uOff, uBall; uniform vec2 uSize; uniform float uLift, uSeed, uScale;
varying vec3 vN, vD; varying vec2 vA;
vec3 leaf(vec2 p){
  float t = uShape.x + (p.y - .42) * uShape.z, A = uShape.y;
  float w = p.x * uShape.w * sqrt(max(0., 1. - pow(abs(p.y * 2. - 1.), 2.4))) * (.62 + .5 * p.y);
  vec3 d = vec3(sin(t) * cos(A), sin(t) * sin(A), cos(t)), e = vec3(-sin(A), cos(A), 0.);
  float r = .84 + .13 * p.y + uLift * (.03 + .16 * p.y * p.y) - .035 * p.x * p.x * (1. - p.y) + .01 * sin(p.x * 3. + uSeed * 6.) * p.y * (1. - p.x * p.x);
  return normalize(d * cos(w) + e * sin(w)) * r;
}
vec3 place(vec2 p){ return uC + uRot * (uTurn * leaf(p) - uC) * uScale + uOff; }
void main(){
  vec3 p = place(a), x = place(a + vec2(.04, 0.)) - place(a - vec2(.04, 0.)), y = place(a + vec2(0., .02)) - place(a - vec2(0., .02));
  vN = cross(y, x); if (dot(uRot * uTurn * leaf(a), vN) < 0.) vN = -vN;
  vD = normalize(uTurn * leaf(vec2(0., .5))); vA = a;
  float near = 1. / (1.08 - p.z * .08); vec2 px = uBall.xy + vec2(p.x, -p.y) * uBall.z * ${RADIUS} * near;
  gl_Position = vec4(px.x / uSize.x * 2. - 1., 1. - px.y / uSize.y * 2., -p.z * .25, 1.);
}`;
  const PETAL_FRAG = `
precision highp float;
varying vec3 vN, vD; varying vec2 vA; uniform float uSeed;
void main(){
  vec3 n = normalize(vN), l = normalize(vec3(-.45, .75, .7)); float back = step(n.z, -.12); n *= 1. - 2. * back;
  // 빛깔: 왼쪽 라일락, 아래 분홍, 오른쪽 비취, 위 크림. 물방울 때보다 훨씬 옅다
  vec3 c = mix(vec3(.975, .95, .995), vec3(.905, .875, 1.), smoothstep(-.1, .95, -vD.x + vD.y * .1));
  c = mix(c, vec3(.85, .955, .95), smoothstep(.15, 1., vD.x + vD.y * .15));
  c = mix(c, vec3(1., .865, .895), smoothstep(0., .95, -vD.y - vD.x * .1));
  c = mix(c, vec3(1., .955, .90), smoothstep(.35, 1., vD.y) * .9);
  c *= 1. + (uSeed - .5) * .035;
  float v = vA.y, lit = clamp(dot(n, l) * .5 + .5, 0., 1.);
  c *= mix(vec3(.87, .79, .94), vec3(1.), smoothstep(.15, .85, v + abs(vA.x) * .06));      // 밑동은 짙고 끝은 맑다
  c *= mix(vec3(.91, .87, .97), vec3(1.05), lit);
  c *= 1. - .022 * (.5 + .5 * sin(vA.x * 26.)) * (1. - v);                                // 가는 결
  c = mix(c, vec3(1.), smoothstep(.72, 1., v) * .35 + pow(1. - n.z, 3.) * .25);            // 얇은 끝은 빛이 비쳐 하얗다
  c = mix(c, c * vec3(1., .93, .97), back);
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
  const TEXT = `
precision highp float;
uniform sampler2D uText, uHole; uniform vec2 uSize, uGrid; uniform vec3 uInk; uniform float uDpr, uCell, uWords;
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  float a = texture2D(uText, px / uSize).a * (1. - smoothstep(.42, .58, texture2D(uHole, px / uCell / uGrid).a)) * uWords;
  gl_FragColor = vec4(uInk * a, a);
}`;
  // 글자 조각: 제자리에서는 글자의 한 부분이고, 멀어질수록 꽃잎 한 장이 된다
  const BIT_VERT = `
precision highp float;
attribute vec4 aPos; attribute vec4 aMore; uniform vec2 uSize; uniform float uZ;
varying vec2 vAt, vLeaf; varying vec3 vMore;
void main(){ vLeaf = aPos.zw; vAt = aMore.xy; vMore = vec3(aMore.zw, 0.); gl_Position = vec4(aPos.x / uSize.x * 2. - 1., 1. - aPos.y / uSize.y * 2., uZ, 1.); }`;
  const BIT_FRAG = `
precision highp float;
uniform sampler2D uText; uniform vec2 uSize; uniform vec3 uInk; uniform float uWords;
varying vec2 vAt, vLeaf; varying vec3 vMore;
void main(){
  float s = vMore.x, w = sqrt(max(0., 1. - vLeaf.y * vLeaf.y)) * (.8 + .2 * vLeaf.y), leaf = smoothstep(0., .14, w - abs(vLeaf.x));
  float a = mix(texture2D(uText, vAt / uSize).a, 1., s) * leaf * uWords;
  vec3 c = mix(uInk, mix(vec3(.70, .61, .95), vec3(.98, .66, .78), fract(vMore.y)), s * (.8 + .2 * (vLeaf.y * .5 + .5)));
  gl_FragColor = vec4(c * a, a);
}`;
  function program(vert, frag, ...names) {
    const p = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  const glow = program(FLAT, GLOW, 'a'), leaf = program(PETAL_VERT, PETAL_FRAG, 'a'), type = program(FLAT, TEXT, 'a'), bit = program(BIT_VERT, BIT_FRAG, 'aPos', 'aMore');
  if (!glow || !leaf || !type || !bit) return plain;
  const mesh = [], NX = 12, NY = 20, V = j => .5 - .5 * Math.cos(j / NY * Math.PI);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = i / NX * 2 - 1, X = (i + 1) / NX * 2 - 1, y = V(j), Y = V(j + 1); mesh.push(x, y, X, y, x, Y, X, y, X, Y, x, Y); }
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const meshBuf = buffer(mesh), quad = buffer([-1, -1, 3, -1, -1, 3]), bitBuf = buffer();
  const texture = unit => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  };
  texture(0); texture(1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const Z = -1.34 * .25;                            // 글자가 놓이는 깊이. 이보다 앞으로 날아온 꽃잎은 글자를 가린다
  for (const p of [type, bit]) { gl.useProgram(p.p); gl.uniform1i(p.u.uText, 0); gl.uniform1f(p.u.uZ, Z); }
  gl.useProgram(type.p); gl.uniform1i(type.u.uHole, 1);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  /* ---------- 꽃잎과 글자 조각 ---------- */
  const rand = i => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const piece = i => { const a = rand(i) * 6.283, b = rand(i + .3) * .8 - .4, k = Math.sqrt(1 - b * b); return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, on: 0, seed: rand(i + .7), axis: [Math.cos(a) * k, Math.sin(a) * k, b] }; };
  const petals = Array.from({ length: PETALS }, (_, i) => {
    const t = Math.acos(1 - 2 * (i + .35) / PETALS), k = Math.min(1, t / .9), grow = .9 + rand(i + .5) * .22, A = i * 2.39996;
    return { ...piece(i), shape: [t, A, (.52 + .4 * k) * grow, (.24 + .23 * k) * grow], dir: [Math.sin(t) * Math.cos(A), Math.sin(t) * Math.sin(A), Math.cos(t)], home: [0, 0, 0] };
  });
  let W = 0, H = 0, dpr = 1, cell = 16, gw = 1, gh = 1, holes = new Uint8Array(4), bits = [], from = null, spun = [0, 0], cut = 0;
  let at = { x: 0, y: 0, size: 1, open: 0 }, source = null;      // 지금 구슬의 자리, 글자를 그린 캔버스
  // 글자를 칸으로 나눈다. 구슬 가까이에 있고 글자가 지나가는 칸만 조각이 된다
  function split() {
    const R = at.size * RADIUS; cut = at.size; cell = Math.max(9, Math.min(17, at.size / 52)); gw = Math.ceil(W / cell); gh = Math.ceil(H / cell);
    const c = Object.assign(document.createElement('canvas'), { width: gw * 4, height: gh * 4 }), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, W / cell * 4, H / cell * 4);
    const d = x.getImageData(0, 0, gw * 4, gh * 4).data; holes = new Uint8Array(gw * gh); bits = [];
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const hx = (i + .5) * cell, hy = (j + .5) * cell, far = Math.hypot(hx - at.x, hy - at.y) / R; if (far > 1.2) continue;
      let ink = 0; for (let n = 0; n < 16; n++) ink += d[((j * 4 + (n >> 2)) * gw * 4 + i * 4 + (n & 3)) * 4 + 3] / 4080;
      if (ink > .004) bits.push({ ...piece(j * gw + i), hx, hy, k: j * gw + i, near: Math.min(1, (1.2 - far) / .16), ink: Math.min(1, .35 + ink), turn: rand(j * 31 + i) * 6.283 });
    }
  }
  // 한 조각을 띄운다. 속도는 px/s
  function free(b, mx, my, unit, puff) {
    const a = b.seed * 6.283 + b.t * 3, k = (.45 + b.seed * .6) * (b.on ? .3 : 1);   // 이미 떠 있는 조각은 조금만 더 민다
    if (!b.on) { b.vx = b.vy = b.vz = 0; }
    b.on = 1; b.t = Math.min(b.t, .25) * .5;
    b.vx += (mx * k + Math.cos(a) * puff) / unit; b.vy += (my * k + Math.sin(a) * puff - 14) / unit; b.vz += (4 + 50 * b.seed * b.seed) / unit * k;
  }
  function touch(x, y, mx, my, r, puff = 26) {
    const R = at.size * RADIUS;
    for (const p of petals) {
      if (p.home[2] < -.05) continue;
      const px = at.x + (p.home[0] + p.x) * R, py = at.y - (p.home[1] - p.y) * R;
      if (Math.hypot(px - x, py - y) < r * (.75 + p.seed * .45)) free(p, mx, my, R, puff);
    }
    for (const b of bits) if (b.near > b.seed * .9 && Math.hypot(b.hx + b.x - x, b.hy + b.y - y) < r * (.6 + b.seed * .4)) free(b, mx, my, 1, puff);
  }
  // 바람을 타듯 흔들리며 떠돌다가(0.4초쯤) 점점 제자리로 끌려와 내려앉는다
  function fly(b, dt, unit) {
    if (!b.on) return;
    b.t += dt;
    const s = Math.min(1, Math.hypot(b.x, b.y) * unit / 60), e = Math.max(0, Math.min(1, (b.t - .3 - b.seed * .5) / 1.5)), k = 16 * e * e, drag = 1.9 + 1.9 * Math.sqrt(k), w = b.t * (2.6 + b.seed * 2) + b.seed * 9;
    b.vx += (-k * b.x - drag * b.vx + Math.sin(w) * 130 * s * (1 - e) / unit) * dt; b.vy += (-k * b.y - drag * b.vy + (38 + Math.cos(w * 1.3) * 80) * s * (1 - e) / unit) * dt; b.vz += (-(k + 1) * b.z - drag * b.vz) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.t > 1.6 && Math.hypot(b.x, b.y, b.z) * unit < .5) { b.x = b.y = b.z = 0; b.on = Math.max(0, b.on - dt * 5); if (!b.on) b.t = 0; }
  }
  // 멀어진 만큼 뒤집히고, 제자리에 오면 반듯해진다
  function tumble(b, far) {
    const s = Math.min(1, far / 70), a = s * s * (3 - 2 * s) * (1.5 + b.seed * 1.4 + Math.sin(b.t * (3 + b.seed * 2) + b.seed * 9) * .8), c = Math.cos(a), n = Math.sin(a), o = 1 - c, [x, y, z] = b.axis;
    return [c + x * x * o, y * x * o + z * n, z * x * o - y * n, x * y * o - z * n, c + y * y * o, z * y * o + x * n, x * z * o + y * n, y * z * o - x * n, c + z * z * o];
  }
  const fill = () => { gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  const api = {
    words: true,
    // 캔버스 크기 (CSS 픽셀)
    resize(w, h, ratio) {
      if (w === W && h === H && ratio === dpr) return;
      W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); source = null; bits = [];
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(c, ink) {
      source = c; cut = 0;
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const n = ink.match(/[\d.]+/g).map(v => v / 255); for (const p of [type, bit]) { gl.useProgram(p.p); gl.uniform3f(p.u.uInk, n[0], n[1], n[2]); }
    },
    stir(x, y) {
      if (from) {
        const mx = x - from[0], my = y - from[1], n = Math.max(1, Math.ceil(Math.hypot(mx, my) / 20)), k = 7 / n, cap = v => Math.max(-230, Math.min(230, v * k));
        for (let i = 1; i <= n; i++) touch(from[0] + mx * i / n, from[1] + my * i / n, cap(mx), cap(my), at.size * .1);
      } else touch(x, y, 0, 0, at.size * .12, 130);                      // 처음 닿은 자리(휴대폰의 탭)는 꽃잎이 사방으로 인다
      from = [x, y];
    },
    leave() { from = null; },
    // place = { x, y, size, open }: 구슬의 가운데와 판 한 변. words: 글자를 함께 그릴지(0~1)
    draw(place, words = 0, now = 0, dt = 0) {
      if (gl.isContextLost()) { api.words = false; return; }
      at = place; const { x, y, size, open } = place, R = size * RADIUS;
      if (words && source && cut !== size) split();
      const over = from && Math.hypot(from[0] - x, from[1] - y) < R * 1.3;
      for (let i = 0; i < 2; i++) spun[i] += ((over ? (from[i] - [x, y][i]) / R * .22 : 0) - spun[i]) * Math.min(1, dt * 2.5);   // 구슬이 커서 쪽으로 천천히 돌아본다
      const ty = -.32 + Math.sin(now / 3800) * .14 * open + spun[0] * open, tx = .38 + Math.sin(now / 4700) * .09 * open + spun[1] * open;
      const cy = Math.cos(ty), sy = Math.sin(ty), cx = Math.cos(tx), sx = Math.sin(tx), turn = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
      for (const p of petals) { const [a, b, c] = p.dir; p.home = [0, 1, 2].map(i => (turn[i] * a + turn[i + 3] * b + turn[i + 6] * c) * .95); }
      if (from && dt) touch(from[0], from[1], 0, 0, size * .055);        // 커서가 머무는 동안은 그 자리가 계속 흩날린다
      for (const p of petals) fly(p, dt, R); for (const b of bits) fly(b, dt, 1);

      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(glow.p); gl.uniform1f(glow.u.uZ, 0); gl.uniform2f(glow.u.uSize, W, H); gl.uniform3f(glow.u.uBall, x, y, size); gl.uniform1f(glow.u.uDpr, dpr); fill();
      const u = leaf.u; gl.useProgram(leaf.p); gl.enable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(u.uSize, W, H); gl.uniform3f(u.uBall, x, y, size); gl.uniformMatrix3fv(u.uTurn, false, turn);
      for (const p of petals) {
        if (p.home[2] < -.5 && !p.on) continue;
        gl.uniform4fv(u.uShape, p.shape); gl.uniform3fv(u.uC, p.home); gl.uniform3f(u.uOff, p.x * open, -p.y * open, p.z * open); gl.uniform1f(u.uSeed, p.seed);
        const far = Math.hypot(p.x, p.y) * R * open; gl.uniformMatrix3fv(u.uRot, false, tumble(p, far * .7)); gl.uniform1f(u.uScale, 1 - Math.min(1, far / 160) * .35);
        gl.uniform1f(u.uLift, .25 + .75 * open + Math.sin(now / 1500 - p.shape[0] * 2.4) * .22 * open);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 2);
      }
      if (!words || !source) return;
      holes.fill(0); const data = [];
      for (const b of bits) {
        if (!b.on) continue;
        holes[b.k] = b.on * 255;
        const far = Math.hypot(b.x, b.y), m = tumble(b, far), s = Math.min(1, far / 40), c = Math.cos(b.turn), n = Math.sin(b.turn), scale = cell * (1 - s + s * (.95 + .7 * b.ink)), out = [];
        for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const X = (p * 1.05 * c - q * 1.55 * n), Y = (p * 1.05 * n + q * 1.55 * c);
          out.push([b.hx + b.x + (m[0] * X + m[3] * Y) * scale, b.hy + b.y + (m[1] * X + m[4] * Y) * scale, p, q, b.hx + X * cell, b.hy + Y * cell, s, b.seed * .999]);
        }
        for (const i of [0, 1, 2, 1, 3, 2]) data.push(...out[i]);
      }
      gl.depthMask(false);
      gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gw, gh, 0, gl.ALPHA, gl.UNSIGNED_BYTE, holes);
      gl.useProgram(type.p); gl.uniform2f(type.u.uSize, W, H); gl.uniform2f(type.u.uGrid, gw, gh); gl.uniform1f(type.u.uDpr, dpr); gl.uniform1f(type.u.uCell, cell); gl.uniform1f(type.u.uWords, words); fill();
      if (data.length) {
        gl.useProgram(bit.p); gl.uniform2f(bit.u.uSize, W, H); gl.uniform1f(bit.u.uWords, words);
        gl.bindBuffer(gl.ARRAY_BUFFER, bitBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
        gl.drawArrays(gl.TRIANGLES, 0, data.length / 8); gl.disableVertexAttribArray(1);
      }
      gl.depthMask(true);
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 구슬의 지름이 차지하는 비율
