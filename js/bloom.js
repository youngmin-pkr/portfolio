// 소개 화면의 꽃공: 고운 알갱이 삼십만 개로 이룬 얇은 막이 공처럼 겹겹이 감싼 형태와 그 위의 큰 글자
// - 막은 쉬지 않고 일렁이며 접히고 말린다(veil). 스크롤하면 꽃처럼 벌어졌다가(form .5) 다시 둥글게 다듬어진다(form 1)
// - 알갱이 하나하나가 작은 구슬로 보이고, 접힌 면에 명암이 진다. 한쪽은 늘 고운 가루로 풀려 있다
// - 커서가 지나간 자리는 크게 흐트러졌다가 천천히 가라앉고(marks), 공 전체가 커서 쪽으로 천천히 기운다. 덩어리는 만들지 않는다
// - 글자는 커서가 지나간 자리(첫 구절은 줄 전체, 나머지는 꽃공과 겹치는 곳)에서 같은 알갱이로 흐트러졌다가 돌아오고(loosen), 첫 구절과 나머지가 차례로 알갱이로 흩어진다(words)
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
  const RADIUS = .385;                              // 공의 반지름 (판 한 변 대비)
  const COMMON = `
precision highp float;
uniform vec2 uSize; uniform float uDpr, uTime, uOpen;
uniform vec4 uBall;             // xy = 가운데(위가 +), z = 반지름
uniform vec4 uMark[16];         // 커서가 지나간 자리: xy = 위치(공 반지름 = 1), z = 흐트러진 정도, w = 쓸고 간 방향
`;
  const BEADS = COMMON + `
attribute vec3 a;               // x = 둘레(0~1), y = 높이(-1~1)로 나타낸 공 위의 자리, z = 알갱이마다 다른 값
uniform vec3 uTurn; uniform float uBead, uForm;
varying vec3 vN; varying vec3 vC; varying float vGlow; varying float vGrain;
float ease(float a, float b){ return smoothstep(a, b, uForm); }
// 공을 감싼 얇은 막. 물결을 여러 번 겹쳐 밀면 막이 접히고 말리면서 겹친 자리에 선이 생긴다. layer: 몇 번째 겹
vec3 veil(vec3 d, float layer){
  float t = uTime * 1.7, o = ease(.0, .46) * (1. - ease(.54, .94)), calm = ease(.54, .96), s = layer * 2.1 + calm * 2.4;      // o: 피어난 정도, calm: 다듬어진 정도
  vec3 q = d * (1. - mix(.10, .17, calm) * layer);
  q += .42 * sin(q.yzx * 2.0 + vec3(t * .42 + s, 1.7 - t * .31, 4.1 + t * .23 + s));
  q += mix(.30, .38, calm) * sin(q.zxy * 2.9 + vec3(2.3 - t * .37, t * .45 + s, .6 + t * .29));
  q += mix(.15, .20, calm) * sin(q.yzx * 5.2 + vec3(t * .50, 3.1 + s, 1.2 - t * .44));
  float r = max(length(q), .001), k = r / (r + .42) * 1.42; q *= mix(k, min(k, 1.), mix(.85, .60, calm)) / r;           // 바깥으로 나간 막은 둥근 테두리에 눌려 모인다
  // 피어난 모습: 공이 앞쪽부터 벌어져 다섯 갈래 꽃잎이 세 겹으로 포개진다
  float w = acos(clamp(d.z, -1., 1.)) / 3.14159, g = atan(d.y, d.x), lobe = g * 2.5 + layer * 1.5708, petal = pow(abs(cos(lobe)) + .001, .75);
  float reach = (.16 + 1.12 * petal) * (1. - .23 * layer) * pow(w, .75), wave = sin(g * 4. + layer * 2. + t * .7) * .5 + sin(g * 7. - t * .55 + w * 5.) * .3;
  vec3 f = vec3(cos(g + .22 * w * sin(lobe * 2.)) * reach, sin(g + .22 * w * sin(lobe * 2.)) * reach, .34 * layer - .30 + w * w * (.50 + .30 * layer) - .70 * pow(w, 5.) + .42 * (1. - petal) * w + .10 * wave * w);
  return mix(q, f, o * .88) * (1. + .30 * o);                                                             // 다 펴지 않고 막이 조금 겹쳐 있을 때가 꽃처럼 보인다
}
mat3 aim(vec3 v){ float a = cos(v.x), b = sin(v.x), c = cos(v.y), d = sin(v.y), e = cos(v.z), f = sin(v.z); return mat3(a, 0., -b, 0., 1., 0., b, 0., a) * mat3(1., 0., 0., 0., c, -d, 0., d, c) * mat3(e, f, 0., -f, e, 0., 0., 0., 1.); }
void main(){
  float t = uTime, h = a.z, h2 = fract(h * 57.31), h3 = fract(h * 913.7), h4 = fract(h * 331.9), R = uBall.z;
  float layer = h4 < .56 ? 0. : h4 < .84 ? 1. : 2., p1 = 6.28318 * a.x + t * .05, c1 = sqrt(max(0., 1. - a.y * a.y));
  vec3 d = vec3(c1 * cos(p1), c1 * sin(p1), a.y), e1 = normalize(cross(d, abs(d.z) < .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))), e2 = cross(d, e1);
  mat3 m = aim(uTurn); vec3 p = veil(d, layer), n = normalize(cross(veil(normalize(d + e1 * .02), layer) - p, veil(normalize(d + e2 * .02), layer) - p) + 1e-6), p0 = p; p = m * p; n = m * n;
  if (n.z < 0.) n = -n;
  float done = smoothstep(.55, .95, uForm), burst = smoothstep(.10, .42, uForm) * (1. - smoothstep(.52, .80, uForm));      // done: 다듬어진 정도, burst: 피어나며 꽃가루가 이는 정도
  // 한쪽은 늘 고운 가루로 풀려 있고, 그 자리가 천천히 돌아간다
  float loose = smoothstep(.30, 1., dot(normalize(p0 + 1e-5), vec3(cos(t * .13 + .5), .55 * sin(t * .1 + 1.), sin(t * .13 + .5))));
  float spread = .010 * h2 + loose * (.03 * h2 + .30 * pow(h2, 7.)) * (1. - done * .4) + burst * (.012 * h2 + .55 * pow(h2, 12.));
  // 지나간 자리마다 흐트러진 정도가 따로 남아 천천히 가라앉는다. 알갱이마다 퍼지는 폭과 돌아오는 때가 다르다
  vec2 push = vec2(0.); float near = 0.;
  for (int i = 0; i < 16; i++) { vec4 k = uMark[i]; if (k.z > .002) { vec2 g = p.xy - k.xy; float s = exp(-dot(g, g) / .13) * k.z; near += s; push += s * (g * 1.3 + vec2(cos(k.w), sin(k.w)) * .30); } }
  near = 1. - exp(-near * 1.3); near = pow(near, .75 + 1.1 * h3); p.xy += push / (1. + length(push) * 2.) * near * (.18 + 1.2 * h2 * h2);
  spread += near * (.05 * h2 + .72 * h2 * h2 * h2);
  p += normalize(n * .8 + vec3(sin(h * 91. + t * .5), cos(h * 57. + t * .4), sin(h * 23. - t * .3))) * spread;
  float far = 1. / (1. - p.z * .16);                                                                    // 가까운 쪽이 조금 크다
  vec2 at = uBall.xy + p.xy * R * far; gl_Position = vec4(at / uSize * 2. - 1., -p.z * .45, 1.);
  gl_PointSize = uBead * uDpr * far * (.75 + .5 * h3) * .74;

  /* 빛깔: 얼음빛 바탕에 하늘, 라일락, 살구가 넓게 스친다 */
  vec3 c = p0 * 1.1 + vec3(0., 0., t * .10); c += .7 * sin(c.yzx * 1.4 + vec3(t * .21, 1. - t * .17, 2.));
  float k1 = sin(c.x * 1.5 + c.y) * .5 + .5, k2 = sin(c.y * 1.6 - c.z * 1.2 + 2.) * .5 + .5;
  vec3 col = mix(vec3(.76, .85, 1.), vec3(.87, .82, 1.), k1); col = mix(col, vec3(1., .87, .81), smoothstep(.62, .98, k2) * .9);
  col = mix(col, pow(col, vec3(2., 1.8, 1.4)), done * .8);                                                // 소개 옆에서는 바탕에 묻히지 않게 한 단계 짙게
  float lit = dot(n, normalize(vec3(-.45, .72, .55)));
  float dark = clamp(1. - smoothstep(-.30, .85, lit) + .45 * smoothstep(.92, .55, length(p0)) * (1. - burst * .7), 0., 1.);
  col = mix(col * 1.05, mix(col * vec3(.60, .58, .90), vec3(.44, .46, .87), .55), dark * mix(.72, .95, done));             // 접힌 면의 명암. 그늘은 언제나 맑은 남보라라서 살구빛이 탁해지지 않는다
  col = mix(col, vec3(.60, .62, .93), .50 * smoothstep(.35, -.8, p.z));                                   // 안쪽과 뒤쪽은 깊어 보인다
  vec3 r = reflect(vec3(0., 0., -1.), n); vGlow = clamp(smoothstep(.55, .95, dot(r, normalize(vec3(-.45, .75, .45)))) + .5 * smoothstep(.8, .97, dot(r, normalize(vec3(.75, .1, .55)))), 0., 1.) * .8;
  vC = col * (.90 + .20 * h3); vN = n; vGrain = 1.;
}`, BEAD = `
precision mediump float; varying vec3 vN; varying vec3 vC; varying float vGlow; varying float vGrain;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y; float d = dot(q, q); if (d > 1.) discard;
  float l = dot(vec3(q, sqrt(1. - d)), vec3(-.41, .62, .67));               // 작은 구슬
  vec3 c = mix(vC, vec3(1.), vGlow * .80); c *= 1. + vGrain * (.46 * l - .22); gl_FragColor = vec4(min(c, 1.), 1.);
}`;
  // 글자: 2px 칸마다 알갱이 하나. 커서가 지나간 자리에서 칸이 알갱이로 바뀌어 꽃공과 같은 모양으로 흩어졌다가 제 칸으로 돌아온다
  const LOOSE = COMMON + `
uniform vec3 uInk, uWords;      // uWords: 첫 구절과 나머지가 남은 정도, 둘을 가르는 높이
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
bool first(vec2 p){ return uSize.y - p.y < uWords.z; }
float late(vec2 p){ return clamp((1. - (first(p) ? uWords.x : uWords.y)) * 1.5 - .5 * (1. - p.y / uSize.y), 0., 1.); }      // 넘어가며 사라진 정도
float left(float l, float h){ return l > 0. ? smoothstep(l * 1.15 - .15, l * 1.15, h) * (1. - l * l) : 1.; }
// 칸이 풀린 정도. 첫 구절은 줄 전체, 나머지는 꽃공과 겹치는 곳만 풀린다. 0이면 아직 글자, 0보다 크면 알갱이
float loosen(vec2 cell, out vec2 push){
  vec2 p = cell * 2. + 1., q = (p - uBall.xy) / uBall.z; push = vec2(0.); float near = 0.;
  float over = (first(p) ? 1. : 1. - smoothstep(.86, 1.02, length(q))) * uOpen; if (over <= 0.) return 0.;
  for (int i = 0; i < 16; i++) { vec4 k = uMark[i]; if (k.z > .002) { vec2 g = q - k.xy; float s = exp(-dot(g, g) / .10) * k.z; near += s; push += s * (g * 1.3 + vec2(cos(k.w), sin(k.w)) * .30); } }
  float least = .10 + .55 * hash(cell); return clamp(((1. - exp(-near * 1.5)) * over - least) / (1. - least), 0., 1.);
}
`;
  const GRAINS = LOOSE + `
attribute vec3 a;               // xy = 칸, z = 그 칸에 칠해진 정도
uniform float uBead; varying vec3 vN; varying vec3 vC; varying float vGlow; varying float vGrain;
void main(){
  vec2 push; float go = loosen(a.xy, push), h = hash(a.xy), h2 = fract(h * 57.31), h3 = fract(h * 913.7);
  vec2 way = vec2(sin(h * 91. + uTime * .5), cos(h * 157. + uTime * .4));
  vec2 at = a.xy * 2. + 1. + (push / (1. + length(push) * 2.) * (.18 + 1.2 * h2 * h2) + way * (.05 * h2 + .60 * h2 * h2 * h2)) * go * uBall.z;
  gl_Position = go > 0. ? vec4(at / uSize * 2. - 1., 0., 1.) : vec4(2., 2., 0., 1.);
  gl_PointSize = uDpr * mix(2.9, uBead * (.75 + .5 * h3) * .9, min(1., go * 3.)) * (.6 + .4 * a.z) * left(late(a.xy * 2. + 1.), h);
  vC = mix(uInk, vec3(.30, .30, .62), go * .7 * h3) + .10 * go; vN = vec3(0., 0., 1.); vGlow = 0.; vGrain = min(1., go * 4.);
}`;
  // 화면 전체 한 장: 먼저 은은한 그림자, 마지막에 글자
  const SHEET = LOOSE + `
uniform sampler2D uText; uniform float uPass;
void main(){
  vec2 p = gl_FragCoord.xy / uDpr; float R = uBall.z;
  if (uPass < .5) { vec2 g = (p - uBall.xy) / R, s = (g + vec2(0., 1.12)) / vec2(.75, .10); float k = exp(-dot(s, s)) * .16; gl_FragColor = vec4(vec3(.72, .72, .92) * k, k); return; }
  vec2 cell = floor(p / 2.), push; float h = hash(cell), l = late(p);
  vec2 at = p + vec2(sin(h * 40.), -.6 - h) * l * l * R * .30 * h;                                  // 사라질 때는 알갱이로 풀려 떠오른다
  float a = texture2D(uText, vec2(at.x, uSize.y - at.y) / uSize).a; if (a <= 0.) { gl_FragColor = vec4(0.); return; }
  a *= left(l, h);
  if (loosen(cell, push) > 0.) a = 0.;
  gl_FragColor = vec4(uInk * a, a);
}`;
  const make = (vs, fs, names) => {
    const prog = gl.createProgram(), u = { prog };
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  };
  const shared = ['uSize', 'uDpr', 'uTime', 'uOpen', 'uBall', 'uMark'];
  const beads = make(BEADS, BEAD, [...shared, 'uTurn', 'uBead', 'uForm']), sheet = make('attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }', SHEET, [...shared, 'uText', 'uInk', 'uWords', 'uPass']), grains = make(GRAINS, BEAD, [...shared, 'uInk', 'uWords', 'uBead']);
  if (!beads || !sheet || !grains) return plain;
  const quad = gl.createBuffer(), dots = gl.createBuffer(), cells = gl.createBuffer(); let count = 0, inked = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  // 알갱이를 공 위에 고르게 놓는다
  function fill(n) {
    if (Math.abs(n - count) < count * .12) return;
    count = n; const data = new Float32Array(n * 3);
    // 소볼 수열: 막이 늘어나도 줄무늬 같은 틈이 생기지 않는다
    const flip = i => { let a = 0, b = 0, d = 1 << 31; for (let k = 1 << 31; i; i >>>= 1, k >>>= 1) { if (i & 1) { a ^= k; b ^= d; } d ^= d >>> 1; } return [(a >>> 0) / 2 ** 32, (b >>> 0) / 2 ** 32]; };
    for (let i = 0; i < n; i++) { const [x, y] = flip(i); data[i * 3] = x; data[i * 3 + 1] = y * 2 - 1; data[i * 3 + 2] = Math.random(); }
    gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  /* ---------- 움직임 ---------- */
  let W = 0, H = 0, dpr = 1, ball = null, from = null, clock = 0;
  const marks = Array.from({ length: 16 }, () => ({ x: 0, y: 0, to: 0, now: 0, way: 0 })), seat = new Float32Array(64);      // to: 흐트러질 정도, now: 지금 정도. now가 to를 부드럽게 따라간다
  const lean = [0, 0], near = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-dt * k));

  const api = {
    words: true,
    // 캔버스 크기 (CSS 픽셀)
    resize(w, h, ratio) {
      if (w === W && h === H && ratio === dpr) return;
      W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const R = Math.min(w, h) * .45; fill(Math.round(Math.min(3e5, 7 * R * R / 2.4 * Math.min(1, .35 + dpr * .65))));       // 해상도를 낮추면 알갱이도 줄인다
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(c, ink) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const n = ink.match(/[\d.]+/g).map(v => v / 255); for (const p of [sheet, grains]) { gl.useProgram(p.prog); gl.uniform3f(p.uInk, n[0], n[1], n[2]); }
      // 글자가 칠해진 칸을 모은다 (칸은 왼쪽 아래에서 센다)
      const w = Math.ceil(W / 2), h = Math.ceil(H / 2), t = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = t.getContext('2d', { willReadFrequently: true }), list = [];
      x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, h - H / 2, W / 2, H / 2); const d = x.getImageData(0, 0, w, h).data;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = d[(j * w + i) * 4 + 3] / 255; if (v > .3) list.push(i, h - 1 - j, v); }
      inked = list.length / 3; gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    },
    stir(x, y) {
      const R = ball ? ball.size * RADIUS : 1;
      // 가까운 자국이 있으면 되살리고, 없으면 가장 많이 가라앉은 자국을 옮겨 쓴다. 아직 흐트러져 있는 자국은 옮기지 않는다(그 자리가 확 돌아가지 않게)
      if (ball) {
        const mx = (x - ball.x) / R, my = (ball.y - y) / R, step = from ? Math.hypot(x - from[0], y - from[1]) / R : .15, way = from && step > .002 ? Math.atan2(from[1] - y, x - from[0]) : 0;
        let k = marks[0], gap = 9; for (const m of marks) { const g = m.now > .02 ? Math.hypot(m.x - mx, m.y - my) : 9; if (g < gap) { gap = g; k = m; } }
        if (gap > .26) { const rest = marks.reduce((a, m) => m.now < a.now ? m : a); if (rest.now < .02) { Object.assign(rest, { x: mx, y: my, to: 0, now: 0, way }); k = rest; gap = 0; } }
        if (gap < .5) k.to = Math.min(1, k.to + .10 + step * 1.6);
      }
      from = [x, y];
    },
    leave() { from = null; },
    // place = { x, y, size, open, form }: 가운데, 판 한 변, 움직이는 정도, 감싼 공(0) → 피어남(.5) → 다듬어진 공(1). words: 첫 구절과 나머지가 남은 정도(0~1)와 둘을 가르는 높이
    draw(place, words = [0, 0, 0], now = 0, dt = 0) {
      if (gl.isContextLost()) { api.words = false; return; }
      ball = place; const { x, y, size, open, form = 0, pace = 1 } = place, R = size * RADIUS; clock += dt * open * pace;
      for (let i = 0; i < 2; i++) {
        lean[i] = near(lean[i], from ? Math.max(-1, Math.min(1, (from[i] - [x, y][i]) / R)) * .22 : 0, 2, dt);
      }
      marks.forEach((m, i) => { m.to *= Math.exp(-dt * .55); m.now += (m.to - m.now) * (1 - Math.exp(-dt * 3.2)); if (m.now < .004 && m.to < .02) m.now = m.to = 0; seat.set([m.x, m.y, m.now, m.way], i * 4); });
      const ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, o = ease(form / .46), e = ease((form - .5) / .5), t = clock;
      const turn = [(-.42 + Math.sin(t * .26) * .22 * open) * (1 - o * .8) * (1 - e) + (.30 + Math.sin(t * .3) * .25) * e + lean[0] * open, (.38 + Math.sin(t * .21) * .16 * open) * (1 - o * .7) * (1 - e) + (.86 + Math.sin(t * .24) * .14) * e + lean[1] * open, .35 + t * .05 + o * .9 + e * 1.4];
      const bead = R * Math.sqrt(7 / count) * 1.9, use = p => {
        gl.useProgram(p.prog); gl.uniform2f(p.uSize, W, H); gl.uniform1f(p.uDpr, dpr); gl.uniform1f(p.uTime, t); gl.uniform1f(p.uOpen, open);
        gl.uniform4f(p.uBall, x, H - y, R, 0); gl.uniform4fv(p.uMark, seat);
      };
      const cover = pass => { gl.uniform1f(sheet.uPass, pass); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(sheet); gl.uniform3f(sheet.uWords, ...words); cover(0);
      use(beads); gl.uniform3f(beads.uTurn, ...turn); gl.uniform1f(beads.uForm, form); gl.uniform1f(beads.uBead, bead);
      gl.enable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, count); gl.disable(gl.DEPTH_TEST);
      if (words[0] + words[1] > 0) {
        use(sheet); cover(1);
        if (marks.some(m => m.now > .05)) { use(grains); gl.uniform3f(grains.uWords, ...words); gl.uniform1f(grains.uBead, bead); gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, inked); }
      }
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 공이 차지하는 비율
