// 인트로 캐릭터: 블렌더로 만들어 고개 방향별로 렌더한 그림(images/me)을 커서에 맞춰 이어 붙인다
// - 그림은 가로 13 × 세로 5 방향. 이웃한 네 장을 움직임 지도(flow.png)로 휘어 섞어 중간 각도를 만든다
// - 커서가 없으면 천천히 둘러보고, 가끔 눈을 깜빡인다
// - 움직임 줄이기 설정, WebGL 없음, 불러오기 실패면 정면 그림(full.webp)이 그대로 보인다
(() => {
  const intro = document.getElementById('intro');
  const canvas = intro.querySelector('.me__head');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const DIR = 'images/me/', NI = 13, NJ = 5, W = 900, H = 816;               // W·H: 고개 그림이 차지하는 칸(원본 px)
  const { min, max, floor, round, sin, abs } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  let gl, program, u, started = false;

  const VERT = 'attribute vec2 a; varying vec2 p; void main(){ p = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }';
  const FRAG = `
precision highp float;
varying vec2 p;
uniform sampler2D c0, c1, c2, c3, flow, lids;   // 네 이웃: (i,j) (i+1,j) (i,j+1) (i+1,j+1)
uniform vec2 cell, t; uniform vec4 eye; uniform float blink;
const vec2 SIZE = vec2(${W}., ${H}.), GRID = vec2(${NI}., ${NJ}.);
vec2 move(vec2 c, vec2 slot){                    // 이웃 쪽으로 얼마나 움직이는지
  vec2 q = clamp(p, vec2(.5) / vec2(72., 66.), 1. - vec2(.5) / vec2(72., 66.));
  return (texture2D(flow, (c * 2. + slot + q) / (GRID * 2.)).xy * 255. - 128.) / 127. * 48. / SIZE;
}
vec4 corner(sampler2D s, vec2 o, float near){
  vec2 c = cell + o, d = abs(t - o);
  vec2 q = p - move(c, vec2(o.x, 0.)) * d.x - move(c, vec2(o.y, 1.)) * d.y;
  vec4 v = texture2D(s, q);
  if (near > .5 && blink > 0.) {
    vec2 e = (q * SIZE - eye.xy) / eye.zw;
    if (e.x > 0. && e.y > 0. && e.x < 1. && e.y < 1.) {
      vec2 f = smoothstep(vec2(0.), vec2(.08, .16), e) * smoothstep(vec2(0.), vec2(.08, .16), 1. - e);
      v.rgb = mix(v.rgb, texture2D(lids, (c + clamp(e, .01, .99)) / GRID).rgb * v.a, f.x * f.y * blink);
    }
  }
  return v;
}
void main(){
  vec2 n = step(.5, t);                          // 가장 가까운 그림
  vec4 w = vec4((1. - t.x) * (1. - t.y), t.x * (1. - t.y), (1. - t.x) * t.y, t.x * t.y);
  vec4 k = vec4((1. - n.x) * (1. - n.y), n.x * (1. - n.y), (1. - n.x) * n.y, n.x * n.y);
  w = mix(w, k, blink);
  vec4 v = corner(c0, vec2(0., 0.), k.x) * w.x + corner(c1, vec2(1., 0.), k.y) * w.y
         + corner(c2, vec2(0., 1.), k.z) * w.z + corner(c3, vec2(1., 1.), k.w) * w.w;
  gl_FragColor = v * smoothstep(1., .965, p.y);  // 아래쪽은 몸 그림으로 부드럽게 넘긴다
}`;

  const frames = new Array(NI * NJ).fill(null);
  let eyes, flowTex, lidTex;
  function texture(image) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  const load = async name => {
    const image = new Image(); image.src = DIR + name; await image.decode();
    return texture(image);
  };
  function setup() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('WebGL 없음');
    program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'a'); gl.linkProgram(program); gl.useProgram(program);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    u = Object.fromEntries(['c0', 'c1', 'c2', 'c3', 'flow', 'lids', 'cell', 't', 'eye', 'blink'].map(n => [n, gl.getUniformLocation(program, n)]));
    ['c0', 'c1', 'c2', 'c3', 'flow', 'lids'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  }

  /* ---------- 고개 방향 ---------- */
  const HOME = { x: 6, y: 2 };                                                // 정면 그림의 칸
  const now = { ...HOME, vx: 0, vy: 0 }, aim = { ...HOME };
  let clock = 0, lastMove = -9, blinkAt = 2.2, visible = true, frame = 0, last = 0;
  addEventListener('pointermove', e => {
    if (!started) return;
    const r = canvas.getBoundingClientRect(), cx = r.left + r.width * .5, cy = r.top + r.height * .42;
    aim.x = HOME.x + clamp((e.clientX - cx) / (innerWidth * .42), -1, 1) * 6;
    aim.y = HOME.y + clamp((e.clientY - cy) / (innerHeight * .5), -1, 1) * 2;
    lastMove = clock;
  }, { passive: true });

  function draw(blink) {
    const i = clamp(floor(now.x), 0, NI - 2), j = clamp(floor(now.y), 0, NJ - 2);
    const tx = clamp(now.x - i, 0, 1), ty = clamp(now.y - j, 0, 1), near = (j + round(ty)) * NI + i + round(tx);
    [j * NI + i, j * NI + i + 1, (j + 1) * NI + i, (j + 1) * NI + i + 1].forEach((k, s) => { gl.activeTexture(gl.TEXTURE0 + s); gl.bindTexture(gl.TEXTURE_2D, frames[k]); });
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, flowTex);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, lidTex);
    gl.uniform2f(u.cell, i, j); gl.uniform2f(u.t, tx, ty); gl.uniform4f(u.eye, ...eyes[near]); gl.uniform1f(u.blink, blink);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function loop(time) {
    const dt = min((time - last) / 1000, .05); last = time; clock += dt;
    if (clock - lastMove > 3.5) { aim.x = HOME.x + sin(clock * .5) * 2.6; aim.y = HOME.y + sin(clock * .37) * .7; }   // 커서가 멈추면 둘러본다
    for (const k of ['x', 'y']) { const v = 'v' + k; now[v] += ((aim[k] - now[k]) * 34 - now[v] * 11) * dt; now[k] += now[v] * dt; }
    const b = clock - blinkAt, blink = b < 0 ? 0 : clamp(min(b / .05, (.17 - b) / .06), 0, 1);
    if (b > .17) blinkAt = clock + 2 + Math.random() * 3.5;
    draw(blink); frame = requestAnimationFrame(loop);
  }
  function play() {
    cancelAnimationFrame(frame);
    intro.classList.toggle('is-live', started && !still.matches);
    if (started && !still.matches && visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }
  async function start() {
    if (still.matches || gl) return;
    try {
      setup();
      const order = frames.map((_, k) => k).sort((a, b) => abs(a % NI - 6) + abs(floor(a / NI) - 2) - abs(b % NI - 6) - abs(floor(b / NI) - 2));
      [eyes, flowTex, lidTex] = await Promise.all([fetch(DIR + 'eyes.json').then(r => r.json()).then(d => d.eyes), load('flow.png'), load('blink.webp')]);
      await Promise.all(order.map(async k => { frames[k] = await load(`h${String(k % NI).padStart(2, '0')}${floor(k / NI)}.webp`); }));
      started = true; draw(0); play();
    } catch (error) { console.warn('캐릭터를 움직일 수 없어 정면 그림을 보여줍니다.', error); }
  }
  canvas.addEventListener('webglcontextlost', () => { started = false; play(); });
  document.addEventListener('visibilitychange', play);
  still.addEventListener('change', () => { start(); play(); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); }).observe(intro);
  start();
})();
