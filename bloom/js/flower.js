// 소개 화면의 꽃: 꽃잎이 말린 듯한 덩어리를 점의 밀도(디더)로 그린다
// - 커서가 닿은 곳은 점들이 흩어지고, 커서가 떠나면 1~2초에 걸쳐 제 모양을 찾는다
// - 카드 안에 작게 있을 때는 매끈한 덩어리, 커지면서 점으로 풀린다 (open: 0 → 1)
// - open이 0이면 언제나 같은 모습이라, 카드 그림과 커지는 화면이 끊기지 않는다
// - 좌표는 캔버스 크기와 상관없이 한 변 900. WebGL이 없으면 null을 돌려준다 (reel.js가 평면 꽃을 그린다)
window.Flower = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) return null;
  const SIDE = 900, GRID = 60, RES = 720;           // 꽃 좌표 한 변, 흐트러짐 격자, 꽃을 먼저 그려 두는 판
  const FORM_VERT = `
precision highp float;
attribute vec3 aDir;
uniform float uTime; uniform vec2 uTurn;
varying vec3 vN, vP; varying float vH;
float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z) * 2. - 1.;
}
// 높이: 중심에서 바깥으로 말려 나가는 한 줄기 결. 한 바퀴에 두세 번 끊겨 꽃잎처럼 보인다
float height(vec3 d, out float tone){
  vec3 q = normalize(d + .13 * vec3(noise(d * 1.5 + uTime * .1), noise(d * 1.5 + 7.3), noise(d * 1.5 + 13.1 - uTime * .08)));
  float t = acos(clamp(q.z, -1., 1.)), a = atan(q.y, q.x) / 6.28318;
  float p = a + 4.3 * pow(t / 1.75, .85), x = fract(p), along = floor(p) - a;
  float lip = pow(x, 1.4) * (1. - smoothstep(.84, 1., x));
  float petal = .3 + .7 * pow(abs(cos(along * 3.14159 * 2.35 + .5)), .7);
  float g = smoothstep(0., .5, 5.4 - along);
  tone = g * mix(.3, 1., petal) * pow(x, 1.5) * (1. - smoothstep(.9, 1., x)) + .05;
  return g * lip * petal * smoothstep(0., .4, t) * (1. - .6 * smoothstep(1.7, 2.6, t)) * .56;
}
vec3 place(vec3 d, out float h){
  float up = height(d, h), r = .78 + up * .8 + .1 * noise(d * 1.3 + 3. + uTime * .12);
  vec3 p = d * r * vec3(1.02, .98, .82);
  float cy = cos(uTurn.x), sy = sin(uTurn.x), cx = cos(uTurn.y), sx = sin(uTurn.y);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  return vec3(p.x, cx * p.y - sx * p.z, sx * p.y + cx * p.z);
}
void main(){
  float h, x; vec3 d = normalize(aDir);
  vec3 u = normalize(cross(d, abs(d.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))), w = cross(d, u);
  vec3 p = place(d, h), a = place(normalize(d + u * .014), x), b = place(normalize(d + w * .014), x);
  vN = cross(a - p, b - p); if (dot(vN, p) < 0.) vN = -vN;
  vP = p; vH = h;
  gl_Position = vec4(p.xy * .64 / (1. - p.z * .2), -p.z * .4, 1.);
}`;
  const FORM_FRAG = `
precision highp float;
varying vec3 vN, vP; varying float vH;
void main(){
  vec3 light = vec3(1.3, 1.4, 1.15), n = normalize(vN), l = normalize(light - vP * .5);
  float d = clamp(dot(n, l) * .6 + .4, 0., 1.), side = smoothstep(-1.15, .55, dot(vP, normalize(light)));
  gl_FragColor = vec4(vec3(clamp(pow(vH, 1.1) * pow(d, 1.25) * side * 2.15, 0., 1.)), 1.);
}`;
  const DOTS_FRAG = `
precision highp float;
uniform sampler2D uForm, uHeat; uniform float uRes, uTime, uOpen; uniform vec3 uDeep, uLight;
const float CELL = 5.;
float b2(vec2 p){ p = mod(floor(p), 2.); return mod(3. * p.x + 2. * p.y - 4. * p.x * p.y + 4., 4.); }
float b8(vec2 p){ return (16. * b2(p) + 4. * b2(floor(p / 2.)) + b2(floor(p / 4.)) + .5) / 64.; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float form(vec2 uv){ return texture2D(uForm, vec2(uv.x, 1. - uv.y)).r; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes - gl_FragCoord.y) * ${SIDE}. / uRes, id = floor(px / CELL), at = (id + .5) * CELL;
  // 흐트러짐: 점마다 다른 방향으로 엉뚱한 곳을 비춘다. 세기(mess)가 줄면 저절로 제자리를 찾는다
  float mess = texture2D(uHeat, at / ${SIDE}.).r; mess *= mess * (3. - 2. * mess);
  float ang = hash(id) * 6.2832;
  vec2 curl = vec2(sin(at.y * .021 + uTime * .9) + sin(at.x * .013 - uTime * .6), cos(at.x * .019 - uTime * .8) + sin(at.y * .015 + uTime * .5));
  float v = form(at / ${SIDE}. + ((vec2(cos(ang), sin(ang)) * (.25 + hash(id + 7.) * .9) * .2 + curl * .05) * mess)) * (1. - .2 * mess);
  float size = mix(.3, .47, v), aa = .7 * ${SIDE}. / (CELL * uRes), d = length(px / CELL - id - .5);
  float dots = step(b8(id), v * 1.02) * (1. - smoothstep(size - aa, size + aa, d));
  float s = form(px / ${SIDE}.), a = mix(smoothstep(.01, .3, s), dots, uOpen), tone = mix(s, v, uOpen);
  float glow = 1. - smoothstep(0., .5, length(px / ${SIDE}. - .5)); glow *= glow * .22;
  vec3 c = mix(uDeep, uLight, smoothstep(.45, 1., tone)) * mix(.4 + .6 * smoothstep(0., .55, s), 1., uOpen);
  gl_FragColor = vec4(c * a + uDeep * glow * (1. - a), a + glow * (1. - a));
}`;
  function program(vert, frag) {
    const p = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, vert === FORM_VERT ? 'aDir' : 'a'); gl.linkProgram(p);
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  const formProg = program(FORM_VERT, FORM_FRAG), dotProg = program('attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }', DOTS_FRAG);
  const verts = [], index = [], NX = 230, NY = 150;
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
  texture(1); gl.useProgram(dotProg.p); gl.uniform1i(dotProg.u.uForm, 0); gl.uniform1i(dotProg.u.uHeat, 1);

  const heat = new Float32Array(GRID * GRID), bytes = new Uint8Array(GRID * GRID);
  let rest = 0, from = null;
  function warm(x, y, r, power) {
    const cx = x / SIDE * GRID, cy = y / SIDE * GRID;
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(GRID - 1, cy + r); j++)
      for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(GRID - 1, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / r, k = j * GRID + i;
        if (d < 1) heat[k] += Math.max(0, power * (1 - d * d) - heat[k]) * .3;
      }
  }
  return {
    color(deep, light) {
      gl.useProgram(dotProg.p);
      for (const [n, hex] of [['uDeep', deep], ['uLight', light]]) { const c = parseInt(hex.slice(1), 16); gl.uniform3f(dotProg.u[n], (c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255); }
    },
    // 커서가 지나간 길을 흐트러뜨린다. 꽃 좌표(0~900). 떠나면 leave()
    stir(x, y) {
      const n = from ? Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 14)) : 1, a = from || [x, y];
      for (let i = 1; i <= n; i++) warm(a[0] + (x - a[0]) * i / n, a[1] + (y - a[1]) * i / n, GRID * .17, .9);
      from = [x, y];
    },
    leave() { from = null; },
    draw(open, now = 0, dt = 0) {
      if (from && dt) warm(from[0], from[1], GRID * .2, 1);      // 커서가 머무는 동안은 계속 흐트러져 있다
      for (rest = Math.min(rest + dt * 1000, 50); rest >= 16; rest -= 16) for (let k = 0; k < heat.length; k++) heat[k] *= .97;
      for (let k = 0; k < heat.length; k++) bytes[k] = heat[k] * open * 255;
      gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GRID, GRID, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, RES, RES); gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(formProg.p); gl.bindBuffer(gl.ARRAY_BUFFER, ball); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.uniform1f(formProg.u.uTime, Math.sin(now / 5200) * 4 * open);
      gl.uniform2f(formProg.u.uTurn, -.25 + Math.sin(now / 2600) * .18 * open + (1 - open) * -.5, .3 + Math.sin(now / 3400) * .12 * open);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(dotProg.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(dotProg.u.uRes, canvas.width); gl.uniform1f(dotProg.u.uTime, now / 1000); gl.uniform1f(dotProg.u.uOpen, open);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
};
