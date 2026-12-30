// 소개 화면의 띠: 아주 고운 알갱이 이십만 개로 이룬 매끈한 띠 하나와 그 위의 큰 글자
// - 얇은 띠가 겹쳐 감긴 매듭(knot). 스크롤하면 활짝 피어나고(open5, form .5), 띠가 갈라져 굵은 줄 일곱 가닥의 다발로 감긴다(cord, form 1). 질감은 처음부터 끝까지 같다
// - 알갱이는 띠를 따라 쉬지 않고 흐르고 빛도 함께 흘러간다. 띠의 한 구간은 고운 가루로 풀렸다가 다시 이어진다
// - 커서가 지나간 자리는 알갱이가 가볍게 일었다가 가라앉고, 띠 전체가 커서 쪽으로 천천히 기운다. 덩어리는 만들지 않는다
// - 글자는 커서 둘레에서 물결처럼 휘고, 첫 구절과 나머지가 차례로 알갱이로 흩어진다(words)
// - 카드 안에 작게 있을 때(open 0)는 언제나 같은 모습이다
// - 좌표는 모두 캔버스의 CSS 픽셀. WebGL이 없으면 부드러운 공 하나만 그리고(words = false) 글자는 원래 글자가 그대로 보인다
window.Bloom = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: true });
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
  const RADIUS = .385;                              // 띠가 들어가는 공의 반지름 (판 한 변 대비)
  const COMMON = `
precision highp float;
uniform vec2 uSize; uniform float uDpr, uTime, uAct, uOpen;
uniform vec4 uBall;             // xy = 가운데(위가 +), z = 반지름
uniform vec4 uHand;             // xy = 커서, zw = 커서가 쓸고 간 방향
`;
  const BEADS = COMMON + `
attribute vec3 a;               // x = 띠를 따라간 자리(0~1), y = 띠를 가로지른 자리(-1~1), z = 알갱이마다 다른 값
uniform vec3 uTurn; uniform float uBead, uForm;
varying vec3 vN; varying vec3 vC; varying float vGlow; varying float vGrain;
// 도넛 위를 두 바퀴 돌며 감기는 넓은 띠
vec3 knot(float u, float v){
  float q = 3. * u + .25 * sin(uTime * .3), p = 2. * u, a = .40, r = .60 + a * cos(q);
  vec3 er = vec3(cos(p), sin(p), 0.), ep = vec3(-sin(p), cos(p), 0.), n = cos(q) * er + sin(q) * vec3(0., 0., 1.), k = -sin(q) * er + cos(q) * vec3(0., 0., 1.);
  vec3 t = normalize(ep * 2. * r + k * 3. * a), w = cross(t, n);
  float tw = .35 * sin(u * 2. + uTime * .23); w = w * cos(tw) + n * sin(tw);
  return r * er + a * .95 * sin(q) * vec3(0., 0., 1.) + w * v * .30;
}
// 피어난 모습: 띠가 바깥으로 활짝 펼쳐져 다섯 갈래로 겹친다
vec3 open5(float u, float v){
  float q = 5. * u, p = 2. * u, r = .62 + .40 * cos(q), wide = .20 + .10 * cos(q);
  vec3 er = vec3(cos(p), sin(p), 0.), ep = vec3(-sin(p), cos(p), 0.), t = normalize(ep * 2. * r - er * 2.0 * sin(q)), w = vec3(t.y, -t.x, 0.);
  float lift = .34 * cos(q) * cos(q) * sign(cos(q)) + .16 * sin(q);
  return er * r + vec3(0., 0., lift) + (w * .92 + vec3(0., 0., .55 * cos(q + uTime * .4))) * v * wide;
}
// 다듬어진 모습: 띠가 너비대로 갈라져 굵은 줄 여러 가닥이 되고, 가닥이 한 다발로 모여 함께 감긴다
const float CORDS = 7.;
vec3 gView, gOut, gSkin; float gCord;       // 보는 쪽, 다발 바깥쪽, 가닥 겉면의 방향, 몇 번째 가닥
vec3 axis(float u, float turn){
  float p = 2. * u, q = 3. * u + uTime * .06, a = .37, r = .60 + a * cos(q);
  vec3 er = vec3(cos(p), sin(p), 0.), ez = vec3(0., 0., 1.), n = cos(q) * er + sin(q) * ez, k = -sin(q) * er + cos(q) * ez, w = cross(normalize(vec3(-sin(p), cos(p), 0.) * 2. * r + k * 3. * a), n);
  gOut = n * cos(turn) + w * sin(turn);
  return r * er + a * sin(q) * ez + gOut * .16 * (1.2 + .4 * sin(u + 2.));
}
vec3 cord(float u, float v){
  float f = (v + 1.) * .5 * CORDS - gCord, turn = 6.28318 * gCord / CORDS + 2. * u, x = clamp(f * 2. - 1., -1., 1.);
  vec3 next = axis(u + .01, turn + 2. * .01), c = axis(u, turn), t = normalize(next - c), side = normalize(cross(t, gView)), front = cross(side, t);
  gSkin = side * x + front * sqrt(1. - x * x);
  return (c + gSkin * .068) * .82;                      // 뒤쪽 절반은 보이지 않으므로 보는 쪽에만 고르게 놓는다
}
float phase(float a, float b, float u){ return smoothstep(0., 1., clamp((uForm - a) / (b - a) * 1.3 - .15 * (1. + sin(u)), 0., 1.)); }      // 한쪽부터 차례로 바뀐다
vec3 shape(float u, float v){ return mix(mix(knot(u, v), open5(u, v) * 1.12, phase(0., .46, u)), cord(u, v), phase(.54, .96, u)); }
mat3 aim(vec3 v){ float a = cos(v.x), b = sin(v.x), c = cos(v.y), d = sin(v.y), e = cos(v.z), f = sin(v.z); return mat3(a, 0., -b, 0., 1., 0., b, 0., a) * mat3(1., 0., 0., 0., c, -d, 0., d, c) * mat3(e, f, 0., -f, e, 0., 0., 0., 1.); }
void main(){
  float t = uTime, h = a.z, h2 = fract(h * 57.31), h3 = fract(h * 913.7), R = uBall.z;
  float u = 6.28318 * fract(a.x + t * .012), v = a.y;                    // 알갱이가 띠를 따라 흐른다
  mat3 m = aim(uTurn); gView = vec3(0., 0., 1.) * m; gCord = min(floor((v + 1.) * .5 * CORDS), CORDS - 1.);
  vec3 p = shape(u, v), out0 = gOut, skin = gSkin, n = normalize(cross(shape(u + .012, v) - p, shape(u, v + .015) - p)), p0 = p; p = m * p; n = m * n;
  if (n.z < 0.) n = -n;
  n = normalize(mix(n, m * skin, phase(.54, .96, u)));
  // 가루로 풀리는 구간은 띠를 따라 천천히 옮겨 간다. 다듬어지면 조금 가라앉는다
  float done = smoothstep(.55, .95, uForm), burst = smoothstep(.10, .42, uForm) * (1. - smoothstep(.52, .80, uForm));      // done: 다듬어진 정도, burst: 피어나며 꽃가루가 이는 정도
  float loose = smoothstep(.35, 1., cos(u - 2.5 - t * .06)) * (1. - done * .55);
  float spread = loose * (.012 + .05 * h2 * h2 + .42 * pow(h2, 14.)) + burst * (.012 * h2 + .55 * pow(h2, 12.));
  vec2 g = (p.xy * R + uBall.xy - uHand.xy) / (R * .30); float near = exp(-dot(g, g)) * uAct;
  spread += near * (.03 * h2 + .20 * h2 * h2 * h2); p.xy += uHand.zw * near * (.25 + h2);
  p += normalize(n * .8 + vec3(sin(h * 91. + t * .5), cos(h * 57. + t * .4), sin(h * 23. - t * .3))) * spread;
  p *= 1. + .10 * burst;
  float far = 1. / (1. - p.z * .16);                                                                    // 가까운 쪽이 조금 크다
  vec2 at = uBall.xy + p.xy * R * far; gl_Position = vec4(at / uSize * 2. - 1., -p.z * .45, 1.);
  gl_PointSize = uBead * uDpr * far * (1. + .45 * done) * (.9 + .2 * h3) * mix(1., .55, smoothstep(.02, .22, spread));

  /* 빛깔: 진주. 흰빛에 가까운 얼음빛 바탕에 하늘, 옅은 라일락, 살구가 넓게 스친다 */
  vec3 c = p0 * 1.1 + vec3(0., 0., t * .10); c += .7 * sin(c.yzx * 1.4 + vec3(t * .21, 1. - t * .17, 2.)); c += .3 * sin(c.zxy * 2.6 + vec3(4., t * .25, 1.));
  float k1 = sin(c.x * 1.5 + c.y) * .5 + .5, k2 = sin(c.y * 1.6 - c.z * 1.2 + 2.) * .5 + .5;
  vec3 col = mix(vec3(.79, .855, .985), vec3(.88, .85, .985), k1); col = mix(col, vec3(1., .895, .845), smoothstep(.62, .98, k2) * .85);
  col = mix(col, pow(col, vec3(2.3, 1.9, 1.9)), done);                                                     // 소개 옆에서는 바탕에 묻히지 않게 같은 빛깔을 한 단계 짙게
  float hue = gCord * 2.4 + 1. + .8 * sin(u + t * .1);                                                  // 가닥마다 빛깔이 조금씩 다르다
  vec3 line = mix(mix(vec3(.50, .64, .98), vec3(.70, .62, .98), sin(hue) * .5 + .5), vec3(1., .80, .70), smoothstep(.45, .95, sin(hue * 1.7 + 1.))); line = mix(line, vec3(.90, .93, 1.), smoothstep(.55, .95, cos(hue * 1.3)) * .8);
  col = mix(col, line, done * .8);
  vec3 r = reflect(vec3(0., 0., -1.), normalize(n + .05 * sin(c * 2.))); float lit = dot(n, normalize(vec3(-.45, .72, .55)));
  col *= mix(mix(vec3(.69, .69, .90), vec3(.58, .57, .88), done), vec3(1.02), smoothstep(-.35, .75, lit));
  col = mix(col, vec3(.70, .73, .93), .35 * smoothstep(.1, -.9, p.z));                                   // 뒤로 간 띠는 물러나 보인다
  float gloss = smoothstep(.50, .80, dot(r, normalize(vec3(-.45, .75, .45)))) + .8 * smoothstep(.76, .94, dot(r, normalize(vec3(.75, .1, .55)))) + .5 * smoothstep(.80, .96, dot(r, normalize(vec3(.1, -.85, .5)))) + .6 * smoothstep(.80, .97, dot(r, normalize(vec3(.30, .30, .9))));
  col *= mix(vec3(1.), mix(vec3(.62, .60, .86), vec3(1.), smoothstep(-.75, .45, dot(n, m * out0))), done);      // 가닥 사이의 골은 그늘진다
  gloss *= 1. - done * .25;
  float dust = smoothstep(.02, .2, spread); vC = mix(col, vec3(.80, .81, .95), dust * .6); vN = n; vGlow = clamp(gloss, 0., 1.); vGrain = .35 + .65 * smoothstep(.0, .05, spread);
}`, BEAD = `
precision mediump float; varying vec3 vN; varying vec3 vC; varying float vGlow; varying float vGrain;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y; float d = dot(q, q); if (d > 1.) discard;
  float l = dot(vec3(q, sqrt(1. - d)), vec3(-.41, .62, .67));               // 붙어 있을 때는 매끈하고, 풀어질수록 작은 구슬로 보인다
  vec3 c = mix(vC, vec3(1.), vGlow * .80); c *= 1. + vGrain * (.28 * l - .13); gl_FragColor = vec4(min(c, 1.), 1.);
}`;
  // 화면 전체 한 장: 먼저 은은한 그림자, 마지막에 글자
  const SHEET = COMMON + `
uniform sampler2D uText; uniform vec3 uInk; uniform float uPass; uniform vec3 uWords;      // 첫 구절과 나머지가 남은 정도, 둘을 가르는 높이
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 p = gl_FragCoord.xy / uDpr; float R = uBall.z;
  if (uPass < .5) { vec2 g = (p - uBall.xy) / R, s = (g + vec2(0., 1.12)) / vec2(.75, .10); float k = exp(-dot(s, s)) * .16; gl_FragColor = vec4(vec3(.72, .72, .92) * k, k); return; }
  float gone = 1. - (uSize.y - p.y < uWords.z ? uWords.x : uWords.y); vec2 cell = floor(p / 2.); float h = hash(cell), late = clamp(gone * 1.5 - .5 * (1. - p.y / uSize.y), 0., 1.);
  vec2 g = (p - uHand.xy) / (R * .34); float near = exp(-dot(g, g)) * uAct * uOpen;
  vec2 wave = vec2(sin(p.y / R * 11. + uTime * 2.), cos(p.x / R * 10. - uTime * 1.7)) * R * .022 * near + uHand.zw * R * near * .35;
  vec2 at = p - wave + vec2(sin(h * 40.), -.6 - h) * late * late * R * .30 * h, f = wave * .22;           // 사라질 때는 알갱이로 풀려 떠오른다
  vec3 ink = vec3(texture2D(uText, vec2(at.x - f.x, uSize.y - at.y + f.y) / uSize).a, texture2D(uText, vec2(at.x, uSize.y - at.y) / uSize).a, texture2D(uText, vec2(at.x + f.x, uSize.y - at.y - f.y) / uSize).a);
  ink *= late > 0. ? smoothstep(late * 1.15 - .15, late * 1.15, h) * (1. - late * late) : 1.;
  float a = max(ink.r, max(ink.g, ink.b)); gl_FragColor = vec4(uInk * ink + (a - ink) * .95, a);
}`;
  const make = (vs, fs, names) => {
    const prog = gl.createProgram(), u = { prog };
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  };
  const shared = ['uSize', 'uDpr', 'uTime', 'uAct', 'uOpen', 'uBall', 'uHand'];
  const beads = make(BEADS, BEAD, [...shared, 'uTurn', 'uBead', 'uForm']), sheet = make('attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }', SHEET, [...shared, 'uText', 'uInk', 'uWords', 'uPass']);
  if (!beads || !sheet) return plain;
  const quad = gl.createBuffer(), dots = gl.createBuffer(); let count = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  // 알갱이를 띠 위에 고르게 놓는다
  function fill(n) {
    if (Math.abs(n - count) < count * .12) return;
    count = n; const data = new Float32Array(n * 3);
    // 소볼 수열: 띠를 가늘고 길게 늘여도 줄무늬 같은 틈이 생기지 않는다
    const flip = i => { let a = 0, b = 0, d = 1 << 31; for (let k = 1 << 31; i; i >>>= 1, k >>>= 1) { if (i & 1) { a ^= k; b ^= d; } d ^= d >>> 1; } return [(a >>> 0) / 2 ** 32, (b >>> 0) / 2 ** 32]; };
    for (let i = 0; i < n; i++) { const [x, y] = flip(i); data[i * 3] = x; data[i * 3 + 1] = y * 2 - 1; data[i * 3 + 2] = Math.random(); }
    gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  /* ---------- 움직임 ---------- */
  let W = 0, H = 0, dpr = 1, ball = null, from = null, act = 0, clock = 0;
  const hand = [0, 0], sweep = [0, 0], lean = [0, 0], near = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));

  const api = {
    words: true,
    // 캔버스 크기 (CSS 픽셀)
    resize(w, h, ratio) {
      if (w === W && h === H && ratio === dpr) return;
      W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const R = Math.min(w, h) * .45; fill(Math.round(Math.min(2e5, 7 * R * R / 2.4 * Math.min(1, .35 + dpr * .65))));       // 해상도를 낮추면 알갱이도 줄인다
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(c, ink) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const n = ink.match(/[\d.]+/g).map(v => v / 255); gl.useProgram(sheet.prog); gl.uniform3f(sheet.uInk, n[0], n[1], n[2]);
    },
    stir(x, y) {
      const R = ball ? ball.size * RADIUS : 1;
      if (from) { const mx = (x - from[0]) / R, my = (y - from[1]) / R; act = Math.min(1, act + Math.hypot(mx, my) * 1.6); sweep[0] += mx * .5; sweep[1] += my * .5; }
      else { hand[0] = x; hand[1] = y; act = Math.max(act, .45); }
      const far = Math.hypot(...sweep); if (far > .22) { sweep[0] *= .22 / far; sweep[1] *= .22 / far; }
      from = [x, y];
    },
    leave() { from = null; },
    // place = { x, y, size, open, form }: 가운데, 판 한 변, 움직이는 정도, 매듭(0) → 피어남(.5) → 굵은 줄 다발(1). words: 첫 구절과 나머지가 남은 정도(0~1)와 둘을 가르는 높이
    draw(place, words = [0, 0, 0], now = 0, dt = 0) {
      if (gl.isContextLost()) { api.words = false; return; }
      ball = place; const { x, y, size, open, form = 0 } = place, R = size * RADIUS; clock += dt * open; act *= Math.exp(-dt * 1.3);
      for (let i = 0; i < 2; i++) {
        sweep[i] *= Math.exp(-dt * 2.2); if (from) hand[i] = near(hand[i], from[i], 9, dt);
        lean[i] = near(lean[i], from ? Math.max(-1, Math.min(1, (from[i] - [x, y][i]) / R)) * .22 : 0, 2, dt);
      }
      const ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, o = ease(form / .46), e = ease((form - .5) / .5), t = clock;
      const turn = [(-.42 * (1 - o * .55) + Math.sin(t * .26) * .22 * open) * (1 - e) + (.30 + Math.sin(t * .3) * .25) * e + lean[0] * open, (.38 + o * .12 + Math.sin(t * .21) * .16 * open) * (1 - e) + (.86 + Math.sin(t * .24) * .14) * e + lean[1] * open, .35 + t * .05 + o * .9 + e * 1.4];
      const use = p => {
        gl.useProgram(p.prog); gl.uniform2f(p.uSize, W, H); gl.uniform1f(p.uDpr, dpr); gl.uniform1f(p.uTime, t); gl.uniform1f(p.uAct, act); gl.uniform1f(p.uOpen, open);
        gl.uniform4f(p.uBall, x, H - y, R, 0); gl.uniform4f(p.uHand, hand[0], H - hand[1], sweep[0], -sweep[1]);
      };
      const cover = pass => { gl.uniform1f(sheet.uPass, pass); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(sheet); gl.uniform3f(sheet.uWords, ...words); cover(0);
      use(beads); gl.uniform3f(beads.uTurn, ...turn); gl.uniform1f(beads.uForm, form); gl.uniform1f(beads.uBead, R * Math.sqrt(7 / count) * 1.9);
      gl.enable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, count); gl.disable(gl.DEPTH_TEST);
      if (words[0] + words[1] > 0) { use(sheet); cover(1); }
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 띠가 차지하는 비율
