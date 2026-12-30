// 소개 화면의 꽃구슬: 꽃잎 결이 감긴 동그란 입체를 점으로 그리고, 그 위의 큰 글자까지 한 화면에서 같이 그린다
// - 커서가 구슬 위를 지나가면 그 자리가 커서를 따라 밀려 휘고, 심하게 흐트러진 곳은 점으로 부서진다. 구슬과 겹친 글자도 똑같이 휘고 부서진다
// - 커서가 떠나면 젤리처럼 출렁이다가 1~2초에 걸쳐 제 모양을 찾는다. 구슬에서 먼 글자는 움직이지 않는다
// - 카드 안에 작게 있을 때(open 0)는 매끈한 구슬, 커지면서(open 1) 점으로 풀린다. open이 0이면 언제나 같은 모습이다
// - 좌표는 모두 캔버스의 CSS 픽셀. WebGL이 없으면 부드러운 공 하나만 그리고(words = false) 글자는 원래 글자가 그대로 보인다
window.Bloom = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  const plain = {
    words: false, text() {}, stir() {}, leave() {},
    resize(w, h) { canvas.width = w; canvas.height = h; },
    draw({ x, y, size }) {
      const c = canvas.getContext('2d'), r = size * .39; if (!c) return;
      const g = c.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(.6, '#E6DBFA'); g.addColorStop(1, '#F6C3CF');
      c.clearRect(0, 0, canvas.width, canvas.height); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    },
  };
  if (!gl) return plain;
  const RES = 1024, GRID = 14, REACH = 64;          // 구슬을 먼저 그려 두는 판, 휘는 정도를 재는 격자(px), 가장 많이 밀리는 거리(px)
  const NOISE = `
float hash3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z) * 2. - 1.;
}`;
  // 1) 구슬: 공의 표면에 가운데에서 바깥으로 말려 나가는 꽃잎 결을 얕게 새긴다. 윤곽은 동그랗게 남는다
  const FORM_VERT = `
precision highp float;
attribute vec3 aDir;
uniform float uTime; uniform vec2 uTurn;
varying vec3 vN, vP; varying float vH;
${NOISE}
float height(vec3 d, out float tone){
  vec3 q = normalize(d + .24 * vec3(noise(d * 1.4 + uTime * .1), noise(d * 1.4 + 7.3), noise(d * 1.4 + 13.1 - uTime * .08)));
  float t = acos(clamp(q.z, -1., 1.)), a = atan(q.y, q.x) / 6.28318;
  float p = 5. * a + 2.3 * pow(t / 1.75, .75), x = fract(p);              // 꽃잎 다섯 장이 비스듬히 겹치며 감긴다
  float lip = pow(x, 1.4) * (1. - smoothstep(.78, 1., x)), petal = .72 + .4 * noise(d * 1.9 + 21.);
  tone = clamp(pow(x, 1.1) * (1. - smoothstep(.9, 1., x)) * mix(.6, 1., petal), 0., 1.);
  tone = mix(.75, tone, smoothstep(2.9, 2.2, t) * smoothstep(0., .3, t));
  return lip * petal * smoothstep(0., .6, t) * (1. - smoothstep(.95, 1.7, t) * .85);
}
vec3 place(vec3 d, out float h){
  float up = height(d, h), r = .92 + up * .17 + .035 * noise(d * 1.3 + 3. + uTime * .12);
  vec3 p = d * r;
  float cy = cos(uTurn.x), sy = sin(uTurn.x), cx = cos(uTurn.y), sx = sin(uTurn.y);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  return vec3(p.x, cx * p.y - sx * p.z, sx * p.y + cx * p.z);
}
void main(){
  float h, x; vec3 d = normalize(aDir);
  vec3 u = normalize(cross(d, abs(d.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))), w = cross(d, u);
  vec3 p = place(d, h), a = place(normalize(d + u * .012), x), b = place(normalize(d + w * .012), x);
  vN = cross(a - p, b - p); if (dot(vN, p) < 0.) vN = -vN;
  vP = p; vH = h;
  gl_Position = vec4(p.xy * .8 / (1.06 - p.z * .1), -p.z * .4, 1.);
}`;
  const FORM_FRAG = `
precision highp float;
varying vec3 vN, vP; varying float vH;
void main(){
  vec3 n = normalize(vN), d = normalize(vP), m = normalize(mix(d, n, .55)), l = normalize(vec3(-.55, .8, .75));
  // 물방울의 빛깔: 왼쪽 라일락, 아래 분홍, 오른쪽 비취, 위 크림
  vec3 c = mix(vec3(.955, .90, .985), vec3(.80, .75, 1.), smoothstep(-.05, .95, -m.x + m.y * .1));
  c = mix(c, vec3(.66, .91, .90), smoothstep(.15, 1., m.x + m.y * .15));
  c = mix(c, vec3(1., .70, .77), smoothstep(.05, .95, -m.y - m.x * .1));
  c = mix(c, vec3(1., .86, .74), smoothstep(.35, 1., m.y) * .8);
  float lit = clamp(dot(n, l) * .6 + .42, 0., 1.), fold = smoothstep(.0, .62, vH), rim = pow(1. - clamp(n.z, 0., 1.), 3.);
  c *= mix(vec3(.89, .83, .98), vec3(1.), fold);                                  // 꽃잎 사이 골은 짙은 라일락
  c *= mix(vec3(.86, .80, .95), vec3(1.07), lit);
  c = mix(c, vec3(1.), smoothstep(.55, 1., vH) * lit * .55);                      // 꽃잎 끝은 빛이 비쳐 하얗다
  c += rim * vec3(.16, .14, .2);
  vec3 r = reflect(vec3(0., 0., -1.), normalize(mix(n, d, .4)));
  c = mix(c, vec3(1.), pow(max(dot(r, l), 0.), 9.) * .75 + pow(max(dot(r, normalize(vec3(.75, -.5, .45))), 0.), 22.) * .5);
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
  // 2) 화면: 구슬을 점으로 바꾸고 글자를 얹는다. uField = 밀린 거리(xy)와 흐트러진 정도(z)
  const VIEW_FRAG = `
precision highp float;
uniform sampler2D uForm, uField, uText; uniform vec2 uSize; uniform vec3 uBall, uInk; uniform float uDpr, uCell, uOpen, uTime, uWords;
float b2(vec2 p){ p = mod(floor(p), 2.); return mod(3. * p.x + 2. * p.y - 4. * p.x * p.y + 4., 4.); }
float b4(vec2 p){ return (4. * b2(p) + b2(floor(p / 2.)) + .5) / 16.; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 form(vec2 px){ vec2 uv = (px - uBall.xy) / uBall.z + .5; return uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1. ? vec4(0.) : texture2D(uForm, vec2(uv.x, 1. - uv.y)); }
vec3 field(vec2 px){ vec3 f = texture2D(uField, px / uSize).xyz; return vec3((f.xy * 255. - 128.) / 127. * ${REACH}., f.z * f.z * (3. - 2. * f.z)); }
// 점마다 다른 방향으로 엉뚱한 곳을 비춘다. 흐트러진 정도가 줄면 저절로 제자리를 찾는다
vec2 stray(vec2 id, vec2 at){
  float a = hash(id) * 6.2832;
  return vec2(cos(a), sin(a)) * (.2 + hash(id + 7.) * .9) + .3 * vec2(sin(at.y * .021 + uTime * .9) + sin(at.x * .013 - uTime * .6), cos(at.x * .019 - uTime * .8) + sin(at.y * .015 + uTime * .5));
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 f = field(px); vec4 col = vec4(0.);
  vec2 g = (px - uBall.xy) / uBall.z;
  // 바닥 그림자
  vec2 s = (g - vec2(0., .44)) / vec2(.36, .055); float dark = exp(-dot(s, s)) * .34 + pow(1. - smoothstep(.3, .62, length(g - vec2(0., .03))), 2.) * .22;
  col = vec4(vec3(.66, .60, .90) * dark, dark);
  if (abs(g.x) < .75 && abs(g.y) < .75) {
    vec4 body = form(px - f.xy); body *= mix(1., .36 * (1. - f.z), uOpen);
    col = body + col * (1. - body.a);
    vec2 id = floor(px / uCell), at = (id + .5) * uCell; vec3 k = field(at);
    vec4 b = form(at - k.xy + stray(id, at) * uBall.z * .12 * k.z);
    b.rgb /= max(b.a, .01); float light = dot(b.rgb, vec3(.3, .5, .2)), r = mix(.52, .27, smoothstep(.62, .97, light)) + (b4(id) - .5) * .12;
    r *= 1. - .22 * k.z; float aa = .7 / (uCell * uDpr), a = b.a * uOpen * (1. - smoothstep(r - aa, r + aa, length(px / uCell - id - .5)));
    vec3 tint = mix(vec3(light), b.rgb, 1.3) * .95;
    col = vec4(clamp(tint, 0., 1.) * a, a) + col * (1. - a);
  }
  if (uWords > 0.) {
    // 글자: 조금 밀린 곳은 휘기만 하고(가장자리에 옅은 색 번짐), 많이 흐트러진 곳은 점으로 부서진다
    vec3 ink = vec3(texture2D(uText, (px - f.xy) / uSize).a, texture2D(uText, (px - f.xy * 1.1) / uSize).a, texture2D(uText, (px - f.xy * 1.2) / uSize).a);
    if (f.z > .01) {
      float cell = uCell * .8; vec2 id = floor(px / cell), at = (id + .5) * cell; vec3 k = field(at);
      float t = texture2D(uText, (at - k.xy + stray(id + 3., at) * uBall.z * .085 * k.z) / uSize).a, r = mix(.76, .36, smoothstep(.05, .7, k.z)), aa = .7 / (cell * uDpr);
      ink = mix(ink, vec3(smoothstep(.3, .7, t) * (1. - smoothstep(r - aa, r + aa, length(px / cell - id - .5)))), smoothstep(.02, .12, f.z));
    }
    ink *= uWords; float a = max(ink.r, max(ink.g, ink.b));
    col = vec4(uInk * ink + col.rgb * (1. - ink) + (a - ink) * (1. - col.a) * .9, a + col.a * (1. - a));
  }
  gl_FragColor = col;
}`;
  function program(vert, frag, name) {
    const p = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, name); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  const shape = program(FORM_VERT, FORM_FRAG, 'aDir'), view = program('attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }', VIEW_FRAG, 'a');
  if (!shape || !view) return plain;
  const verts = [], index = [], NX = 240, NY = 160;
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
    const t = y / NY * Math.PI, a = x / NX * Math.PI * 2;
    verts.push(Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t));
    if (x < NX && y < NY) { const i = y * (NX + 1) + x, j = i + NX + 1; index.push(i, i + 1, j, i + 1, j + 1, j); }
  }
  const buffer = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
  const ball = buffer(gl.ARRAY_BUFFER, new Float32Array(verts)), quad = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]));
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index)); gl.enableVertexAttribArray(0);
  const texture = unit => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
    return t;
  };
  const formTex = texture(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, RES, RES, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fbo = gl.createFramebuffer(), depth = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, formTex, 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, RES, RES);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  texture(1); texture(2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.useProgram(view.p); ['uForm', 'uField', 'uText'].forEach((n, i) => gl.uniform1i(view.u[n], i));

  /* ---------- 휘고 흐트러지는 정도 ---------- */
  let W = 0, H = 0, dpr = 1, gw = 0, gh = 0, dx, dy, vx, vy, heat, bytes, rest = 0, from = null, spun = [0, 0];
  let at = { x: 0, y: 0, size: 1, open: 0 };        // 지금 구슬의 자리
  const RADIUS = .39;                               // 구슬의 반지름 (판 한 변 대비)
  // (x, y) 둘레를 (mx, my)만큼 끌고 흐트러뜨린다. 구슬에서 먼 곳은 건드리지 않는다
  function touch(x, y, mx, my, r, power) {
    const R = at.size * RADIUS;
    for (let j = Math.max(1, Math.floor((y - r) / GRID)); j <= Math.min(gh - 2, (y + r) / GRID); j++)
      for (let i = Math.max(1, Math.floor((x - r) / GRID)); i <= Math.min(gw - 2, (x + r) / GRID); i++) {
        const px = (i + .5) * GRID, py = (j + .5) * GRID, d = Math.hypot(px - x, py - y) / r; if (d >= 1) continue;
        const near = Math.max(0, Math.min(1, (1.28 - Math.hypot(px - at.x, py - at.y) / R) / .22)), k = j * gw + i, f = (1 - d * d) * near;
        vx[k] += mx * f; vy[k] += my * f;
        const hot = power * Math.max(0, 1 - d * d * 2.9) * near; if (hot > heat[k]) heat[k] += (hot - heat[k]) * .3;
      }
  }
  function step() {
    const h = .016;
    for (let j = 1; j < gh - 1; j++) for (let i = 1, k = j * gw + 1; i < gw - 1; i++, k++) {
      if (!dx[k] && !dy[k] && !vx[k] && !vy[k] && !heat[k] && !dx[k - 1] && !dx[k + 1] && !dx[k - gw] && !dx[k + gw]) continue;
      vx[k] += (-90 * dx[k] - 7 * vx[k] + 260 * ((dx[k - 1] + dx[k + 1] + dx[k - gw] + dx[k + gw]) / 4 - dx[k])) * h;
      vy[k] += (-90 * dy[k] - 7 * vy[k] + 260 * ((dy[k - 1] + dy[k + 1] + dy[k - gw] + dy[k + gw]) / 4 - dy[k])) * h;
    }
    const lim = v => Math.abs(v) < .02 ? 0 : Math.max(-REACH, Math.min(REACH, v));
    for (let k = 0; k < dx.length; k++) { dx[k] = lim(dx[k] + vx[k] * h); dy[k] = lim(dy[k] + vy[k] * h); if (!dx[k] && Math.abs(vx[k]) < .5) vx[k] = 0; if (!dy[k] && Math.abs(vy[k]) < .5) vy[k] = 0; heat[k] = heat[k] < .004 ? 0 : heat[k] * .968; }
  }
  const api = {
    words: true,
    // 캔버스 크기 (CSS 픽셀)
    resize(w, h, ratio) {
      if (w === W && h === H && ratio === dpr) return;
      W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      gw = Math.ceil(w / GRID) + 1; gh = Math.ceil(h / GRID) + 1;
      [dx, dy, vx, vy, heat] = Array.from({ length: 5 }, () => new Float32Array(gw * gh)); bytes = new Uint8Array(gw * gh * 4);
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(source, ink) {
      gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const c = ink.match(/[\d.]+/g).map(Number); gl.useProgram(view.p); gl.uniform3f(view.u.uInk, c[0] / 255, c[1] / 255, c[2] / 255);
    },
    stir(x, y) {
      if (from) {
        const mx = x - from[0], my = y - from[1], d = Math.hypot(mx, my), n = Math.max(1, Math.ceil(d / 16)), r = at.size * .25;
        for (let i = 1; i <= n; i++) touch(from[0] + mx * i / n, from[1] + my * i / n, mx / n * 9, my / n * 9, r, Math.min(1, .45 + d / 40));
      }
      from = [x, y];
    },
    leave() { from = null; },
    // place = { x, y, size, open }: 구슬의 가운데와 판 한 변. words: 글자를 함께 그릴지(0~1)
    draw(place, words = 0, now = 0, dt = 0) {
      if (gl.isContextLost()) { api.words = false; return; }
      at = place; const { x, y, size, open } = place;
      if (from && dt) touch(from[0], from[1], 0, 0, size * .15, .8);     // 커서가 머무는 동안은 계속 흐트러져 있다
      for (rest = Math.min(rest + dt * 1000, 50); rest >= 16; rest -= 16) step();
      const R = size * RADIUS, over = from && Math.hypot(from[0] - x, from[1] - y) < R * 1.6;
      for (let i = 0; i < 2; i++) spun[i] += ((over ? (from[i] - [x, y][i]) / R * .3 : 0) - spun[i]) * Math.min(1, dt * 3);   // 구슬이 커서 쪽으로 천천히 돌아본다
      const to8 = v => Math.round(128 + v / REACH * 127);
      for (let k = 0; k < heat.length; k++) { bytes[k * 4] = to8(dx[k] * open); bytes[k * 4 + 1] = to8(dy[k] * open); bytes[k * 4 + 2] = heat[k] * open * 255; }
      gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, RES, RES); gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shape.p); gl.bindBuffer(gl.ARRAY_BUFFER, ball); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.uniform1f(shape.u.uTime, Math.sin(now / 5200) * 4 * open);
      gl.uniform2f(shape.u.uTurn, -.3 + Math.sin(now / 2600) * .16 * open + spun[0] * open, .42 + Math.sin(now / 3400) * .1 * open + spun[1] * open);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST);
      const u = view.u; gl.useProgram(view.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uCell, Math.max(3.2, Math.min(5.5, size / 185)));
      gl.uniform3f(u.uBall, x, y, size); gl.uniform1f(u.uOpen, open); gl.uniform1f(u.uTime, now / 1000); gl.uniform1f(u.uWords, words);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 구슬의 지름이 차지하는 비율
