// 인트로 캐릭터: 시트 그림 한 장(full.webp)을 다시 그리지 않고, 깊이 지도(depth.png)로 조금씩 휘어 움직인다
// - 고개와 시선이 커서를 따라가고 가끔 눈을 깜빡인다. 커서가 없으면 천천히 둘러본다
// - 많이 돌리면 얼굴이 일그러지므로 각도(TURN)는 작게 둔다
// - 움직임 줄이기 설정, WebGL 없음, 불러오기 실패면 원본 그림이 그대로 보인다
(() => {
  const intro = document.getElementById('intro');
  const image = intro.querySelector('.me__full');
  const canvas = intro.querySelector('.me__live');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const TURN = { yaw: 9, pitch: 6, roll: 2.5 };                               // 최대 각도(도)
  const { min, max, sin, abs, PI } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));

  const VERT = 'attribute vec2 a; varying vec2 p; void main(){ p = vec2(a.x, 1. - a.y) * vec2(1086., 1448.); gl_Position = vec4(a * 2. - 1., 0., 1.); }';
  const FRAG = `
precision highp float;
varying vec2 p;                                  // 그림 좌표(px)
uniform sampler2D art, depth, eyes;                    // depth: r 깊이, g 머리를 따라 움직이는 정도
uniform vec3 now, late;                          // 고개 각도(좌우, 상하, 갸웃). late는 머리카락이 늦게 따라오는 값
uniform vec2 gaze; uniform float blink;
const vec2 SIZE = vec2(1086., 1448.);
const vec3 NECK = vec3(520., 693., -243.);       // 고개가 도는 중심

vec2 shift(vec2 q){
  vec4 d = texture2D(depth, q / SIZE);
  vec3 r = mix(late, now, smoothstep(.55, 1., d.g)), v = vec3(q, mix(-420., 260., d.r)) - NECK;
  vec3 s = sin(r), c = cos(r);
  vec3 a = vec3(v.x * c.x + v.z * s.x, v.y, v.z * c.x - v.x * s.x);
  a = vec3(a.x, a.y * c.y + a.z * s.y, a.z);
  a.xy = vec2(a.x * c.z - a.y * s.z, a.x * s.z + a.y * c.z);
  return (a.xy - v.xy) * d.g;
}
// 눈 하나: 원본에서 나눈 흰자·눈동자·눈꺼풀(eyes.png)을 다시 겹친다. up·dn은 눈꺼풀 곡선
vec4 cut(vec2 q, vec2 size, vec2 from){
  vec2 e = step(vec2(.5), q) * step(q, size - .5);
  return texture2D(eyes, (q + from) / vec2(200., 210.)) * e.x * e.y;
}
vec4 eye(vec4 color, vec2 q, float n, vec2 box, vec2 iris, vec2 mid, vec4 up, float up4, vec4 dn, float dn4){
  vec2 b = q - box;
  if (b.x < 0. || b.y < 0. || b.x > 100. || b.y > 70.) return color;
  float t = (q.x - mid.x) / mid.y;
  if (abs(t) > 1.06) return color;
  vec4 k = vec4(1., t, t * t, t * t * t);
  float top = dot(k, up) + up4 * t * t * t * t, bottom = dot(k, dn) + dn4 * t * t * t * t;
  vec4 white = cut(b, vec2(100., 70.), vec2(n * 100., 0.));
  vec4 ball = cut(q - iris - gaze + 25., vec2(50.), vec2(n * 50., 140.));
  color = color * (1. - white.a) + white * (1. - ball.a) + ball * white.a;
  float lid = mix(top, bottom, blink), on = smoothstep(0., .12, blink);
  vec4 skin = cut(b, vec2(100., 70.), vec2(n * 100., 70.));
  float above = smoothstep(lid + .5, lid - .5, q.y) * on;
  color = mix(color, color * (1. - skin.a) + skin, above);
  vec4 lash = texture2D(art, (q + vec2(0., top - lid)) / SIZE);                // 속눈썹 선은 눈꺼풀 끝을 따라 내려온다
  float band = smoothstep(lid - 7., lid - 4.5, q.y) * smoothstep(lid + 1., lid, q.y) * smoothstep(1.06, .94, abs(t)) * on;
  return mix(color, lash, band);
}
void main(){
  vec2 q = p;
  for (int i = 0; i < 5; i++) q = p - shift(q);
  vec2 e = step(vec2(0.), q) * step(q, SIZE);
  vec4 c = texture2D(art, q / SIZE) * e.x * e.y;
  c = eye(c, q, 0., vec2(500., 420.), vec2(570., 458.), vec2(551.75, 40.75), vec4(439.726, 9.956, 4.017, 6.388), 14.7, vec4(474.29, 13.994, -12.049, 6.91), -.512);
  c = eye(c, q, 1., vec2(670., 475.), vec2(736.5, 504.), vec2(721.25, 42.75), vec4(488.866, -.956, 12.288, 3.501), 9.48, vec4(520.915, 11.642, -11.113, -8.165), .791);
  gl_FragColor = c;
}`;

  let gl, u, ready = false, visible = true, frame = 0, last = 0;
  function texture(unit, source) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  async function start() {
    if (still.matches || gl) return;
    try {
      const depth = new Image(), parts = new Image();
      depth.src = 'images/me/depth.png'; parts.src = 'images/me/eyes.png';
      await Promise.all([image.decode(), depth.decode(), parts.decode()]);
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) throw new Error('WebGL 없음');
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(program, s);
      }
      gl.bindAttribLocation(program, 0, 'a'); gl.linkProgram(program); gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      texture(1, depth);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      texture(2, parts); texture(0, image);
      u = Object.fromEntries(['art', 'depth', 'eyes', 'now', 'late', 'gaze', 'blink'].map(n => [n, gl.getUniformLocation(program, n)]));
      gl.uniform1i(u.art, 0); gl.uniform1i(u.depth, 1); gl.uniform1i(u.eyes, 2);
      ready = true; play();
    } catch (error) { console.warn('캐릭터를 움직일 수 없어 원본 그림을 보여줍니다.', error); }
  }

  /* ---------- 움직임: x·y는 -1 ~ 1 ---------- */
  const spring = (stiff, damp) => ({ x: 0, y: 0, vx: 0, vy: 0, to(t, dt) { for (const k of ['x', 'y']) { this['v' + k] += ((t[k] - this[k]) * stiff - this['v' + k] * damp) * dt; this[k] += this['v' + k] * dt; } } });
  const aim = { x: 0, y: 0 }, head = spring(38, 11), hair = spring(26, 6), eyes = spring(190, 26);
  let clock = 0, lastMove = -9, blinkAt = 2;
  addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    aim.x = clamp((e.clientX - r.left - r.width * .59) / (innerWidth * .4), -1, 1);
    aim.y = clamp((e.clientY - r.top - r.height * .33) / (innerHeight * .5), -1, 1);
    lastMove = clock;
  }, { passive: true });
  const angles = s => [s.x * TURN.yaw, s.y * TURN.pitch, s.x * TURN.roll].map(v => v * PI / 180);
  function draw(blink) {
    gl.uniform3f(u.now, ...angles(head)); gl.uniform3f(u.late, ...angles(hair));
    const g = -10 + eyes.x * 11;                                                 // 원본은 옆을 보고 있어 정면 쪽으로 조금 당긴다
    gl.uniform2f(u.gaze, g * .96, g * .27 + eyes.y * 3);
    gl.uniform1f(u.blink, max(blink, max(0, eyes.y) * .18));                  // 아래를 볼 때는 눈꺼풀도 조금 내려온다
    gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function loop(time) {
    let dt = min((time - last) / 1000, .05); last = time; clock += dt;
    if (clock - lastMove > 3.5) { aim.x = sin(clock * .55) * .6; aim.y = sin(clock * .4) * .3; }
    for (; dt > 0; dt -= 1 / 120) { const d = min(dt, 1 / 120); eyes.to(aim, d); head.to(aim, d); hair.to(head, d); }
    const b = clock - blinkAt, blink = b < 0 ? 0 : clamp(min(b / .07, (.2 - b) / .09), 0, 1);
    if (b > .2) blinkAt = clock + 2 + Math.random() * 3.5;
    draw(blink); frame = requestAnimationFrame(loop);
  }
  function play() {
    cancelAnimationFrame(frame);
    const on = ready && !still.matches;
    if (on && visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); draw(0); }
    intro.classList.toggle('is-live', on);
  }
  canvas.addEventListener('webglcontextlost', () => { ready = false; play(); });
  document.addEventListener('visibilitychange', play);
  still.addEventListener('change', () => { start(); play(); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); }).observe(intro);
  start();
})();
