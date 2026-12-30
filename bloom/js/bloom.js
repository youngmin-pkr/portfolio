// 소개 화면의 꽃구슬: 아주 고운 알갱이 십몇만 개가 빽빽이 붙어 이룬, 비틀린 주름이 감긴 덩어리와 그 위의 큰 글자
// - 꽃인 듯 꽃이 아닌 형태. 꽃잎이나 꽃술을 따로 그리지 않고, 주름 몇 줄이 한 점으로 감겨 들어가는 모양만 둔다(shape)
// - 알갱이는 표면을 따라 쉬지 않고 흐르고, 빛깔과 윤기도 함께 흘러간다. 한쪽 가장자리는 가루처럼 풀렸다가 다시 붙는다
// - 커서가 지나가면 그 자리가 끌려가고, 밖으로 나가면 한 부분이 늘어지다 톡 떨어져 커서를 따라다닌다. 다시 닿으면 붙는다
// - 겹친 글자는 유리 속처럼 휘고 가장자리에 색이 번진다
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
  const RADIUS = .385, N = 4;                       // 덩어리의 반지름 (판 한 변 대비), 덩어리 수 (본체 + 떨어지는 조각 셋)
  const COMMON = `
precision highp float;
uniform vec2 uSize; uniform float uDpr, uTime, uAct, uOpen;
uniform vec4 uBlob[${N}];       // xy = 가운데(위가 +), z = 반지름, w = 도는 각도
uniform vec4 uPull;             // xy = 커서, zw = 그 자리가 끌려간 거리
`;
  const BEADS = COMMON + `
attribute vec4 a;               // x = 위도(cos), y = 경도, z = 알갱이마다 다른 값, w = 몇 번째 덩어리인지
uniform vec4 uTurn[${N}];       // xy = 바라보는 방향, z = 본체와 이어진 정도
uniform vec4 uWave; uniform float uBead;
varying vec3 vN; varying vec3 vC; varying float vGlow;
// 비틀린 주름이 감긴 덩어리. th = 극에서 잰 각, ph = 둘레 각
vec3 shape(float th, float ph){
  float t = uTime, s = sin(th);
  float w = ph + 2.0 * th - .3 * th * th + t * .05 + .40 * sin(ph + th * 2.1 + t * .35) + .16 * sin(2. * ph - th * 1.7 - t * .27);
  float f = cos(w * 5.) * .5 + .5, g = cos(w * 3. - th * 3.4 + t * .22) * .5 + .5;
  f = sqrt(f + .015); g = sqrt(g + .03);                                   // 골은 접힌 듯 좁고 등은 둥글다
  float open = smoothstep(.02, .85, th) * smoothstep(3.14, 1.9, th);
  float r = .74 + open * (.24 * f + .13 * g) - .30 * exp(-th * th * 7.) + .03 * sin(3. * th + ph + t * .6);
  return .94 * r * vec3(s * cos(ph), s * sin(ph), cos(th));
}
mat3 aim(vec2 v){ float a = cos(v.x), b = sin(v.x), c = cos(v.y), d = sin(v.y); return mat3(a, 0., -b, 0., 1., 0., b, 0., a) * mat3(1., 0., 0., 0., c, -d, 0., d, c); }
void main(){
  int id = int(a.w + .5); vec4 b = uBlob[0]; vec4 turn = uTurn[0]; bool body = id == 0;
  if (id == 1) { b = uBlob[1]; turn = uTurn[1]; } if (id == 2) { b = uBlob[2]; turn = uTurn[2]; } if (id == 3) { b = uBlob[3]; turn = uTurn[3]; }
  if (b.z < 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
  float R0 = uBlob[0].z, t = uTime, h = a.z, h2 = fract(h * 57.31), h3 = fract(h * 913.7);
  // 알갱이는 위도마다 조금씩 다른 빠르기로 표면을 따라 흐른다
  float th = clamp(acos(a.x), .03, 3.11), ph = a.y + b.w + t * (.10 + .05 * sin(th * 3.));
  vec3 p = shape(th, ph), q = shape(th + .02, ph) - p, u = shape(th, ph + .02) - p, n = normalize(cross(q, u)), p0 = p;
  mat3 m = aim(turn.xy); p = m * p; n = m * n;
  // 가루로 풀어지는 쪽: 천천히 자리를 옮긴다
  vec3 side = normalize(vec3(-.8 + .3 * sin(t * .19), .45 * cos(t * .23), .1));
  float loose = smoothstep(.30, 1.15, dot(p, side) + .28 * sin(p0.x * 4. + t * .5) * sin(p0.y * 3.7 - t * .4)) * (body ? 1. : .5);
  float spread = loose * (.02 + .10 * h2 * h2 + .75 * pow(h2, 16.));
  if (body) {
    // 윤곽이 물처럼 출렁인다
    float an = atan(p.y, p.x); p.xy *= 1. + dot(uWave, vec4(cos(2. * an), sin(2. * an), cos(3. * an), sin(3. * an)));
    vec2 g = (p.xy * R0 + b.xy - uPull.xy) / (R0 * .55); float near = exp(-dot(g, g));
    p.xy += uPull.zw / R0 * near; spread += uAct * near * .16 * h2 * h2;
    // 떨어지려는 조각 쪽으로 길게 늘어진다
    for (int i = 1; i < ${N}; i++) {
      vec2 d = (uBlob[i].xy - b.xy) / R0; float l = length(d); if (uTurn[i].z < .01 || l < .7) continue;
      float k = max(0., dot(normalize(p), vec3(d / l, 0.))), wd = uTurn[i].z * pow(k, 6. + 10. * (1. - uBlob[i].z / R0)) * smoothstep(.7, 1.1, l);
      p.xy += d / l * max(0., l - .92) * wd; p.xy -= (p.xy - d / l * dot(p.xy, d / l)) * wd * .45; p.z *= 1. - wd * .5; spread += wd * wd * .10 * h2 * h2 * l;
    }
  }
  vec3 fly = normalize(n + .7 * vec3(sin(h * 91. + t * .7), cos(h * 57. + t * .6), sin(h * 23. - t * .5)));
  p += fly * spread * (1. + .25 * sin(t * .9 + h * 40.)) * (body ? 1. : 1.4);
  vec2 at = b.xy + p.xy * b.z; gl_Position = vec4(at / uSize * 2. - 1., -p.z * b.z / R0 * .45, 1.);
  gl_PointSize = uBead * uDpr * (.86 + .28 * h3) * (1. + .10 * p.z) * mix(1., .62, smoothstep(.04, .4, spread));

  /* 빛깔: 진주처럼 흐르는 라일락, 하늘, 비취, 장미, 살구 */
  vec3 c = p0 * 1.5 + vec3(0., 0., t * .16); c += .75 * sin(c.yzx * 1.7 + vec3(t * .31, 1. - t * .24, 2.)); c += .45 * sin(c.zxy * 2.9 + vec3(4., t * .37, 1. - t * .2));
  float k1 = sin(c.x * 1.6 + c.y) * .5 + .5, k2 = sin(c.y * 1.9 - c.z * 1.3 + 2.) * .5 + .5, k3 = sin(c.z * 2.1 + c.x * 1.2 + 4.) * .5 + .5;
  vec3 col = mix(vec3(.80, .83, 1.), vec3(.875, .80, .985), k1);
  col = mix(col, vec3(1., .895, .84), smoothstep(.52, .92, k2) * .95);
  col = mix(col, vec3(1., .845, .90), smoothstep(.60, .95, k3) * .8);
  col = mix(col, vec3(.80, .95, .935), smoothstep(.62, 1., k1 * (1. - k2) * 1.5) * .8);
  // 액체 금속 같은 윤기: 휘어 흐르는 빛 띠가 비친다
  vec3 r = reflect(vec3(0., 0., -1.), normalize(n + .10 * sin(c * 2.3))); 
  float lit = clamp(dot(n, normalize(vec3(-.45, .75, .6))) * .5 + .5, 0., 1.);
  float gloss = smoothstep(.56, .80, dot(r, normalize(vec3(-.5, .72, .45)))) + .75 * smoothstep(.80, .95, dot(r, normalize(vec3(.75, -.25, .55)))) + .5 * smoothstep(.72, .95, sin(r.y * 5. + r.x * 2. + c.z * .8)) * smoothstep(-.2, .5, n.z);
  col *= mix(vec3(.72, .67, .90), vec3(1.05), smoothstep(.12, .86, lit));
  col *= mix(vec3(.74, .67, .90), vec3(1.), smoothstep(.55, .95, length(p0)));    // 주름 골은 짙다
  col = mix(col, vec3(.80, .79, 1.), .45 * pow(1. - max(n.z, 0.), 3.));
  col *= .93 + .14 * h3; vC = mix(col, vec3(.86, .83, .98), .5 * smoothstep(.04, .3, spread)); vN = n; vGlow = clamp(gloss * 1.25, 0., 1.) * (.78 + .22 * h2);
}`, BEAD = `
precision mediump float; varying vec3 vN; varying vec3 vC; varying float vGlow;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y; float d = dot(q, q); if (d > 1.) discard;
  vec3 s = vec3(q, sqrt(1. - d)); float l = dot(s, vec3(-.41, .62, .67));                // 알갱이 하나하나도 작은 구슬이다
  vec3 c = vC * (.80 + .28 * l) ; c = mix(c, vec3(1.), vGlow * smoothstep(-.1, .55, l)); c += .30 * smoothstep(.86, 1., l) * (.4 + vGlow);
  gl_FragColor = vec4(min(c, 1.), 1.);
}`;
  // 화면 전체 한 장: 먼저 바닥 그림자, 마지막에 글자
  const SHEET = COMMON + `
uniform sampler2D uText; uniform vec3 uInk; uniform float uWords, uPass;
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
void main(){
  vec2 p = gl_FragCoord.xy / uDpr; float R0 = uBlob[0].z;
  if (uPass < .5) {
    vec2 g = (p - uBlob[0].xy) / R0, s = (g + vec2(0., 1.16)) / vec2(.85, .12), w = g / 1.22;
    float k = exp(-dot(s, s)) * .20 + .16 * exp(-dot(w, w) * dot(w, w)); gl_FragColor = vec4(vec3(.76, .71, .93) * k, k); return;
  }
  vec2 g = (p - uPull.xy) / (R0 * .62), v = p - uPull.zw * exp(-dot(g, g)), lens = vec2(0.); float d = 1e5, small = 0., sum = 0.;
  for (int i = 0; i < ${N}; i++) {
    vec4 b = uBlob[i]; if (b.z < 1.) continue; vec2 o = (v - b.xy) / b.z; float l = length(o), di = (l - 1.) * b.z, w = min(exp(-di / (R0 * .06)), 1e6);
    d = i == 0 ? di : smin(d, di, min(R0 * .3, b.z * .95)); sum += w; if (i > 0) small += w;
    lens += w * (o * b.z * (i == 0 ? .035 : .22) * max(0., 1. - l * l) + o / max(l, .01) * b.z * (i == 0 ? 0. : .09 * smoothstep(.55, 1., l)));
  }
  sum = max(sum, 1e-6); small /= sum; lens /= sum; float in1 = smoothstep(0., R0 * .03, -d) * uOpen;
  vec2 k = (p - uPull.xy) / (R0 * .5); float hot = uAct * exp(-dot(k, k));
  vec2 stir = vec2(sin(p.y / R0 * 9. + uTime * 1.6), cos(p.x / R0 * 8. - uTime * 1.3)) * R0 * .045 * hot;      // 커서가 헤집은 자리는 물결친다
  vec2 at = p - (lens + stir) * in1 - uPull.zw * exp(-dot(g, g)) * .8 * uOpen, f = (lens * (.05 + .16 * small) + stir * .22 + uPull.zw * exp(-dot(g, g)) * .05) * in1;
  vec3 ink = vec3(texture2D(uText, vec2(at.x - f.x, uSize.y - at.y + f.y) / uSize).a, texture2D(uText, vec2(at.x, uSize.y - at.y) / uSize).a, texture2D(uText, vec2(at.x + f.x, uSize.y - at.y - f.y) / uSize).a) * uWords;
  float a = max(ink.r, max(ink.g, ink.b)); gl_FragColor = vec4(uInk * ink + (a - ink) * .95, a);
}`;
  const make = (vs, fs, names) => {
    const prog = gl.createProgram(), u = { prog };
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  };
  const shared = ['uSize', 'uDpr', 'uTime', 'uAct', 'uOpen', 'uBlob', 'uPull'];
  const beads = make(BEADS, BEAD, [...shared, 'uTurn', 'uWave', 'uBead']), sheet = make('attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }', SHEET, [...shared, 'uText', 'uInk', 'uWords', 'uPass']);
  if (!beads || !sheet) return plain;
  const quad = gl.createBuffer(), dots = gl.createBuffer(); let count = 0, main = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  // 알갱이를 구 위에 고르게 놓는다. 떨어지는 조각도 본체와 같은 촘촘함으로
  function fill(n) {
    if (Math.abs(n - main) < main * .12) return;
    main = n; const sets = [n, ...drops.map(d => Math.round(n * d.full * d.full * 1.1))], data = new Float32Array(sets.reduce((s, v) => s + v) * 4); let o = 0;
    sets.forEach((m, id) => { for (let i = 0; i < m; i++, o += 4) { data[o] = 1 - 2 * (i + .5) / m; data[o + 1] = i * 2.399963 % 6.283185; data[o + 2] = Math.random(); data[o + 3] = id; } });
    count = o / 4; gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  /* ---------- 움직임 (본체 반지름을 1로 본 좌표, 아래가 +) ---------- */
  let W = 0, H = 0, dpr = 1, at = { x: 0, y: 0, size: 1, open: 0 }, from = null, act = 0, rest = 0, left = 0, clock = 0;
  const wave = [0, 0, 0, 0], waveV = [0, 0, 0, 0], tilt = [0, 0];
  const pull = { x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0 };
  const drops = [[.36, 150, 17], [.17, 60, 11], [.10, 34, 8.5]].map(([r, k, c]) => ({ full: r, k, c, r: 0, x: 0, y: 0, vx: 0, vy: 0, spin: r * 9, tx: 0, ty: 0, tie: 0 }));
  function step(h) {
    const out = from && [(from[0] - at.x) / (at.size * RADIUS), (from[1] - at.y) / (at.size * RADIUS)];
    act *= Math.exp(-h * 1.5); left += h;
    // 끌려간 자리는 젤리처럼 되튕긴다
    pull.vx += (-95 * pull.dx - 5.5 * pull.vx) * h; pull.vy += (-95 * pull.dy - 5.5 * pull.vy) * h; pull.dx += pull.vx * h; pull.dy += pull.vy * h;
    const far = Math.hypot(pull.dx, pull.dy); if (far > .3) { pull.dx *= .3 / far; pull.dy *= .3 / far; }
    for (let i = 0; i < 4; i++) { const k = i < 2 ? 42 : 80; waveV[i] += (-k * wave[i] - 2.4 * waveV[i]) * h; wave[i] = Math.max(-.12, Math.min(.12, wave[i] + waveV[i] * h)); }
    // 떨어지는 꽃: 첫째는 커서를, 나머지는 앞의 꽃을 따라간다. 커서가 없으면 구슬로 돌아가 녹아든다
    drops.forEach((d, i) => {
      const lead = i ? drops[i - 1] : null, live = out && left > .02, to = live ? (i ? [lead.x, lead.y] : out) : [d.x * .2, d.y * .2];
      const k = live ? d.k : 26, c = live ? d.c : 7;
      if (d.r < .002 && live) { const a = Math.hypot(...out) || 1, q = Math.min(1, .55 / a); d.x = out[0] * q; d.y = out[1] * q; d.vx = d.vy = 0; }
      d.vx += (k * (to[0] - d.x) - c * d.vx) * h; d.vy += (k * (to[1] - d.y) - c * d.vy) * h; d.x += d.vx * h; d.y += d.vy * h;
      const rho = Math.hypot(d.x, d.y), want = live ? d.full : rho > .75 ? d.full : 0;
      const before = d.rho || 0; d.rho = rho; d.r += (want - d.r) * Math.min(1, h * (want ? 7 : 5));
      d.spin += (d.vx * .5 - .15) * h; d.tx += (Math.max(-.7, Math.min(.7, d.vx * .14)) - d.tx) * h * 5; d.ty += (Math.max(-.7, Math.min(.7, -d.vy * .14)) - d.ty) * h * 5;
      d.tie += ((rho < 1 + d.full * 1.35 && d.r > .01 ? 1 : 0) - d.tie) * Math.min(1, h * 11);      // 멀어지면 이어진 목이 끊어진다
      // 떨어지거나 다시 붙는 순간 구슬이 크게 출렁인다
      const gap = 1 + d.full * .75; if ((before - gap) * (rho - gap) < 0 && d.r > d.full * .5) kick(d.x, d.y, (rho > before ? -1 : 1) * d.full * 1.9);
    });
  }
  function kick(x, y, p) { const a = Math.atan2(-y, x); [Math.cos(2 * a), Math.sin(2 * a), Math.cos(3 * a), Math.sin(3 * a)].forEach((v, i) => { waveV[i] -= v * p * (i < 2 ? .8 : .55); }); }

  const api = {
    words: true,
    // 캔버스 크기 (CSS 픽셀)
    resize(w, h, ratio) {
      if (w === W && h === H && ratio === dpr) return;
      W = w; H = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const R = Math.min(w, h) * .45; fill(Math.round(Math.min(17e4, 12.57 * R * R / 3.6 * Math.min(1, .35 + dpr * .65))));       // 해상도를 낮추면 알갱이도 줄인다
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(c, ink) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const n = ink.match(/[\d.]+/g).map(v => v / 255); gl.useProgram(sheet.prog); gl.uniform3f(sheet.uInk, n[0], n[1], n[2]);
    },
    stir(x, y) {
      const R = at.size * RADIUS, X = (x - at.x) / R, Y = (y - at.y) / R;
      if (from) {
        const mx = (x - from[0]) / R, my = (y - from[1]) / R, near = Math.max(0, Math.min(1, (1.35 - Math.hypot(X, Y)) / .3)), cap = v => Math.max(-.5, Math.min(.5, v));
        pull.vx += cap(mx) * 9 * near; pull.vy += cap(my) * 9 * near; act = Math.min(1, act + Math.hypot(mx, my) * 2.2 * near);
        kick(mx, my, -Math.min(.25, Math.hypot(mx, my)) * near);
      } else {                                      // 처음 닿는 순간(탭 포함)에는 그 자리가 말랑하게 튕긴다
        const d = Math.hypot(X, Y) || 1, near = Math.max(0, Math.min(1, (1.35 - d) / .3)); left = 0;
        act = Math.max(act, near); pull.vx += X / d * 2.6 * near; pull.vy += Y / d * 2.6 * near; kick(X, Y, -.9 * near);
      }
      pull.x = X; pull.y = Y; from = [x, y];
    },
    leave() { from = null; },
    // place = { x, y, size, open }: 구슬의 가운데와 판 한 변. words: 글자를 함께 그릴지(0~1)
    draw(place, words = 0, now = 0, dt = 0) {
      if (gl.isContextLost()) { api.words = false; return; }
      at = place; const { x, y, size, open } = place, R = size * RADIUS, s = now / 1000;
      for (rest = Math.min(rest + dt, .05); rest >= .008; rest -= .008) step(.008);
      for (let i = 0; i < 2; i++) tilt[i] += ((from ? Math.max(-1, Math.min(1, (from[i] - [x, y][i]) / R)) * .18 : 0) - tilt[i]) * Math.min(1, dt * 2.5);   // 커서 쪽으로 천천히 돌아본다
      clock += dt * open;
      const blobs = [x, H - y, R, 0], turns = [-.52 + (Math.sin(s * .42) * .16 + tilt[0]) * open, .50 + (Math.sin(s * .33) * .14 + tilt[1]) * open, 0, 0];
      for (const d of drops) { blobs.push(x + d.x * R, H - (y + d.y * R), d.r > .01 ? d.r * R * open : 0, d.spin); turns.push(d.tx - .4, .4 + d.ty, d.tie * open, 0); }
      const idle = [Math.sin(s * 1.15) * .020, Math.cos(s * .9) * .018, Math.sin(s * 1.5 + 1) * .013, Math.cos(s * 1.3) * .012];
      const use = p => {
        gl.useProgram(p.prog); gl.uniform2f(p.uSize, W, H); gl.uniform1f(p.uDpr, dpr); gl.uniform1f(p.uTime, clock); gl.uniform1f(p.uAct, act); gl.uniform1f(p.uOpen, open);
        gl.uniform4fv(p.uBlob, blobs); gl.uniform4f(p.uPull, x + pull.x * R, H - (y + pull.y * R), pull.dx * R * open, -pull.dy * R * open);
      };
      const cover = pass => { gl.uniform1f(sheet.uPass, pass); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(sheet); gl.uniform1f(sheet.uWords, words); cover(0);
      use(beads); gl.uniform4fv(beads.uTurn, turns); gl.uniform4fv(beads.uWave, wave.map((v, i) => (v + idle[i]) * open)); gl.uniform1f(beads.uBead, R * Math.sqrt(12.57 / main) * 1.75);
      gl.enable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, count); gl.disable(gl.DEPTH_TEST);
      if (words > 0) { use(sheet); cover(1); }
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 구슬의 지름이 차지하는 비율
