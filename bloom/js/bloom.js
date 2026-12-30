// 소개 화면의 꽃구슬: 꽃잎이 겹겹이 감긴 말랑한 액체 덩어리와 그 위의 큰 글자를 한 화면에 그린다
// - 가만히 있어도 물처럼 출렁인다. 커서가 지나가면 그 자리가 커서 쪽으로 불룩 끌려간다
// - 커서가 구슬 밖으로 나가면 꽃 한 송이가 길게 늘어지다 톡 떨어져 커서를 따라다니고, 다시 닿으면 녹듯이 붙는다
// - 구슬과 떨어진 꽃에 겹친 글자는 유리 속처럼 휘고 가장자리에 색이 번진다
// - 카드 안에 작게 있을 때(open 0)는 언제나 같은 모습이다
// - 좌표는 모두 캔버스의 CSS 픽셀. WebGL이 없으면 부드러운 공 하나만 그리고(words = false) 글자는 원래 글자가 그대로 보인다
window.Bloom = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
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
  const RADIUS = .385, N = 4;                       // 구슬의 반지름 (판 한 변 대비), 덩어리 수 (구슬 + 떨어지는 꽃 셋)
  const FRAG = `
precision highp float;
uniform sampler2D uText; uniform vec2 uSize; uniform vec3 uInk; uniform float uDpr, uWords, uTime, uAct, uOpen;
uniform vec4 uBlob[${N}];       // xy = 가운데(위가 +), z = 반지름, w = 꽃잎 무늬가 도는 각도
uniform vec2 uTilt[${N}];       // 꽃이 바라보는 방향
uniform vec4 uWave;             // 구슬 윤곽의 출렁임: 타원(2)과 세모(3) 모드
uniform vec4 uPull;             // xy = 커서, zw = 그 자리가 끌려간 거리
float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }

// 꽃잎 한 겹: 가운데서 rc만큼 떨어진 타원 꽃잎 n장. x = 높이, y = 끝에 가까운 정도
vec2 leaf(float r, float f, float rc, vec2 ax, float z){
  vec2 e = vec2(r * cos(f) - rc, r * sin(f)) / ax; e.y /= .80 + .26 * e.x;      // 밑동은 좁고 끝은 넓다
  float q = 1. - dot(e, e);
  return vec2(q > 0. ? z + .055 * e.x + .02 * e.y * e.y + .075 * pow(q, .42) : -1., e.x);
}
void ring(inout vec2 top, float r, float a, float n, float off, float rc, vec2 ax, float z){
  float s = 6.28318 / n, k = floor((a + off) / s + .5), f = a + off - k * s;
  z += .018 * sin(uTime * 1.3 + k * 2.4 + n) * uOpen;                      // 꽃잎마다 조금씩 늦게 숨 쉰다
  vec2 p = leaf(r, f, rc, ax, z), q = leaf(r, f - sign(f) * s, rc, ax, z - .012);
  if (q.x > p.x) { vec2 t = p; p = q; q = t; }
  if (p.x > top.x) top.y = mix(top.y, p.y, smoothstep(-.01, .012, p.x - top.x));
  top.x = smax(top.x, p.x, .018);
}
// 구 위에 겹겹이 감긴 꽃잎. u = 원판 위의 자리(반지름 1)
vec2 flower(vec2 u, vec2 tilt, float spin){
  float r2 = min(dot(u, u), .998); vec3 n = vec3(u, sqrt(1. - r2));
  float cx = cos(tilt.x), sx = sin(tilt.x), cy = cos(tilt.y), sy = sin(tilt.y);
  n = vec3(cx * n.x - sx * n.z, n.y, sx * n.x + cx * n.z); n = vec3(n.x, cy * n.y - sy * n.z, sy * n.y + cy * n.z);
  float r = acos(clamp(n.z, -1., 1.)) / 1.5708, a = atan(n.y, n.x) + spin + r * .35; vec2 top = vec2(0., 0.);
  ring(top, r, a, 9., .1, 1.30, vec2(.46, .62), .00);
  ring(top, r, a, 8., .5, .96, vec2(.44, .56), .07);
  ring(top, r, a, 7., .2, .66, vec2(.38, .44), .14);
  ring(top, r, a, 5., .9, .40, vec2(.31, .36), .21);
  ring(top, r, a, 4., .4, .19, vec2(.21, .23), .27);
  ring(top, r, a, 3., .9, .07, vec2(.11, .115), .32);
  return top;
}
// 한 덩어리의 윤곽까지 거리와, 원판으로 편 자리
float blob(vec2 p, vec4 b, float lobes, float deep, bool body, out vec2 u){
  vec2 v = p - b.xy; float a = atan(v.y, v.x), R = 1. + deep * (sqrt(pow(cos(a * lobes * .5 + b.w * lobes * .5), 2.) + .05) - .72);
  if (body) R += dot(uWave, vec4(cos(2. * a), sin(2. * a), cos(3. * a), sin(3. * a)));
  float rho = length(v) / (b.z * R); u = v / max(length(v), .001) * rho;
  return (rho - 1.) * b.z;
}
struct Skin { float d, h, h0, tip, R, small; vec2 lens; };
// 모든 덩어리를 액체처럼 이어 붙인 표면
Skin skin(vec2 p, bool full){
  float R0 = uBlob[0].z; vec2 g = (p - uPull.xy) / (R0 * .62); p -= uPull.zw * exp(-dot(g, g));
  float d = 1e5, sum = 0.; vec2 u; Skin s; s.h = 0.; s.tip = 0.; s.R = 0.; s.small = 0.; s.lens = vec2(0.); float pet = 0.;
  for (int i = 0; i < ${N}; i++) {
    vec4 b = uBlob[i]; if (b.z < 1.) continue;
    float di = blob(p, b, i == 0 ? 9. : 6., i == 0 ? .055 : .11, i == 0, u);
    d = i == 0 ? di : smin(d, di, min(R0 * .30, b.z * .95));
    float w = exp(-di / (R0 * .055)); w = min(w, 1e6); sum += w; s.R += w * b.z; if (i > 0) s.small += w;
    if (!full || di > b.z * .5) continue;
    float in1 = smoothstep(.02, -.16, di / b.z);                          // 늘어난 목은 꽃잎 없이 매끈하다
    vec2 f = flower(u * min(1., .999 / max(length(u), .001)), uTilt[i], b.w); pet += w * f.x * in1; s.tip += w * mix(.55, f.y, in1);
    float lens = i == 0 ? .035 : .20; s.lens += w * (p - b.xy) * lens * max(0., 1. - dot(u, u));
  }
  sum = max(sum, 1e-6); s.R /= sum; s.small /= sum; s.tip /= sum; s.lens /= sum; pet /= sum; s.d = d;
  float t = clamp(-d / s.R, 0., 1.), dome = sqrt(t * (2. - t)); s.h0 = s.R * dome; s.h = s.R * (dome * .92 + pet * .62 * smoothstep(0., .5, dome));
  return s;
}
void main(){
  vec2 p = gl_FragCoord.xy / uDpr; Skin s = skin(p, false); float R0 = uBlob[0].z;
  vec2 g = (p - uBlob[0].xy) / R0, sh = (g + vec2(0., 1.13)) / vec2(.85, .12);
  // 바닥 그림자와 둘레의 은은한 빛
  float dark = exp(-dot(sh, sh)) * .20 + .24 * exp(-max(skin(p + vec2(-.02, .06) * R0, false).d, 0.) / (R0 * .11)) ;
  vec4 col = vec4(vec3(.76, .71, .93) * dark, dark);
  vec2 bend = vec2(0.); float in1 = clamp(.5 - s.d * uDpr, 0., 1.), glass = 0.;
  if (in1 > 0.) {
    float e = max(1., R0 * .0045); s = skin(p, true); Skin X = skin(p + vec2(e, 0.), true), Y = skin(p + vec2(0., e), true);
    vec3 n = normalize(vec3(s.h - X.h, s.h - Y.h, e)), n0 = normalize(vec3(s.h0 - X.h0, s.h0 - Y.h0, e)), l = normalize(vec3(-.5, .75, .75));
    vec2 q = g; float rim = pow(1. - n.z, 2.5), tip = smoothstep(-.75, .9, s.tip);
    // 빛깔: 왼쪽 라일락, 아래 분홍, 오른쪽 비취, 위 크림. 떨어져 나온 꽃도 놓인 자리의 빛깔을 띤다
    vec2 tone = mix(clamp(q, -1., 1.), n.xy * .9, .25 + .45 * s.small);
    vec3 c = mix(vec3(.975, .95, .995), vec3(.915, .89, 1.), smoothstep(-.1, .95, -tone.x + tone.y * .1));
    c = mix(c, vec3(.86, .965, .96), smoothstep(.15, 1., tone.x + tone.y * .15));
    c = mix(c, vec3(1., .875, .905), smoothstep(0., .95, -tone.y - tone.x * .1));
    c = mix(c, vec3(1., .95, .895), smoothstep(.35, 1., tone.y) * .9);
    c *= mix(vec3(.90, .82, .96), vec3(1.02), tip);                          // 꽃잎 밑동은 조금 짙고 끝은 맑다
    c *= mix(vec3(.85, .80, .95), vec3(1.07), clamp(dot(n, l) * .55 + .5, 0., 1.));
    // 안쪽을 지나온 빛: 빛이 드는 반대쪽 아래가 환하고, 가장자리는 푸르스름하게 모인다
    c = mix(c, vec3(1., .97, .98), .5 * pow(clamp(dot(n, normalize(vec3(.55, -.6, .5))), 0., 1.), 4.));
    c = mix(c, vec3(.84, .82, 1.), rim * .45);
    vec3 r = reflect(vec3(0., 0., -1.), n);
    c = mix(c, vec3(1.), .60 * smoothstep(.80, 1., dot(r, normalize(vec3(-.55, .72, .42)))) + .35 * smoothstep(.88, 1., dot(r, normalize(vec3(.62, -.5, .6)))));
    col = mix(col, vec4(clamp(c, 0., 1.), 1.), in1);
    // 글자가 휘는 정도: 떨어진 꽃 속과 커서가 헤집은 자리는 크게, 가만히 있는 구슬은 아주 조금
    vec2 k = (p - uPull.xy) / (R0 * .55); float hot = uAct * exp(-dot(k, k)), neck = s.small * (1. - s.small) * 4.;
    glass = clamp(hot * (1. - s.small * .6) + s.small * .22 + neck * .8, 0., 1.4) * uOpen;
    bend = -s.lens * uOpen - (n0.xy * mix(1., s.R / R0, .6) + (n.xy - n0.xy) * .10) * R0 * (.012 * uOpen + .14 * glass) * smoothstep(0., .12, -s.d / s.R + .02);
  }
  if (uWords > 0.) {
    vec2 at = p + bend, f = bend * .16 * min(1., glass * 1.5);
    vec3 ink = vec3(texture2D(uText, vec2(at.x - f.x, uSize.y - at.y + f.y) / uSize).a, texture2D(uText, vec2(at.x, uSize.y - at.y) / uSize).a, texture2D(uText, vec2(at.x + f.x, uSize.y - at.y - f.y) / uSize).a) * uWords;
    float a = max(ink.r, max(ink.g, ink.b));
    col = vec4(uInk * ink + col.rgb * (1. - ink) + (a - ink) * (1. - col.a) * .95, a + col.a * (1. - a));
  }
  gl_FragColor = col;
}`;
  const prog = gl.createProgram(), u = {};
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return plain;
  gl.useProgram(prog); for (const n of ['uText', 'uSize', 'uInk', 'uDpr', 'uWords', 'uTime', 'uAct', 'uOpen', 'uBlob', 'uTilt', 'uWave', 'uPull']) u[n] = gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const slot = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  /* ---------- 움직임 (구슬 반지름을 1로 본 좌표, 아래가 +) ---------- */
  let W = 0, H = 0, dpr = 1, at = { x: 0, y: 0, size: 1, open: 0 }, from = null, act = 0, rest = 0, left = 0;
  const wave = [0, 0, 0, 0], waveV = [0, 0, 0, 0], tilt = [0, 0];
  const pull = { x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0 };
  const drops = [[.36, 150, 17], [.17, 60, 11], [.10, 34, 8.5]].map(([r, k, c]) => ({ full: r, k, c, r: 0, x: 0, y: 0, vx: 0, vy: 0, spin: r * 9, tx: 0, ty: 0 }));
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
    },
    // 글자를 그린 캔버스(투명 바탕). 화면 전체와 같은 비율이어야 한다
    text(c, ink) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      const n = ink.match(/[\d.]+/g).map(v => v / 255); gl.uniform3f(u.uInk, n[0], n[1], n[2]);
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
      for (let i = 0; i < 2; i++) tilt[i] += ((from ? Math.max(-1, Math.min(1, (from[i] - [x, y][i]) / R)) * .32 : 0) - tilt[i]) * Math.min(1, dt * 2.5);   // 커서 쪽으로 천천히 돌아본다
      const blobs = [x, H - y, R, .3 + Math.sin(s * .21) * .22 * open], turns = [-.30 + (Math.sin(s * .42) * .13 + tilt[0]) * open, .34 + (Math.sin(s * .33) * .10 + tilt[1]) * open];
      for (const d of drops) { blobs.push(x + d.x * R, H - (y + d.y * R), d.r * R * open, d.spin); turns.push(d.tx, .25 + d.ty); }
      const idle = [Math.sin(s * 1.15) * .020, Math.cos(s * .9) * .018, Math.sin(s * 1.5 + 1) * .013, Math.cos(s * 1.3) * .012];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4fv(u.uBlob, blobs); gl.uniform2fv(u.uTilt, turns); gl.uniform4fv(u.uWave, wave.map((v, i) => (v + idle[i]) * open));
      gl.uniform4f(u.uPull, x + pull.x * R, H - (y + pull.y * R), pull.dx * R * open, -pull.dy * R * open);
      gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uWords, words); gl.uniform1f(u.uTime, s); gl.uniform1f(u.uAct, act); gl.uniform1f(u.uOpen, open);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return api;
};
Bloom.SIZE = .78;                                   // 판 한 변에서 구슬의 지름이 차지하는 비율
