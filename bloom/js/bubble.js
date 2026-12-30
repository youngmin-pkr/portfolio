// 물방울: 빛을 굴절하고 반사하는 말랑한 유리 방울 하나 (소개 화면)
// - 울퉁불퉁한 공의 앞면에서 빛이 꺾여 들어가 뒷면으로 빠져나가는 길을 색마다 따로 계산한다. 비치는 풍경은 studio()의 조명들
// - 커서 쪽으로 끌려가며 늘어나고, 빠르게 스치면 출렁이다가 잦아든다. 조명은 커서를 따라 조금 돈다
// - open이 0이면 언제나 같은 모습이라, 카드 그림과 커지는 화면이 끊기지 않는다
// - 쓰는 법은 js/flower.js와 같다. 좌표는 한 변 900, 방울의 지름은 그 66%(Bubble.SIZE). WebGL이 없으면 null
window.Bubble = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) return null;
  const FRAG = `
precision highp float;
uniform float uRes, uTime, uWob; uniform vec2 uPull, uLook;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// 방향 d로 잰 반지름: 큰 굴곡 몇 개 + 커서 쪽으로 늘어남 + 출렁임
float radius(vec3 d){
  float r = 1. + .045 * sin(d.x * 2.3 + d.y * 1.4 + uTime * .6 + .4) * cos(d.y * 2.1 - d.z * 1.3 - uTime * .45) + .03 * sin(d.z * 3.1 + d.x * 2.2 - uTime * .7 + 1.);
  r += uWob * .06 * sin(d.x * 6. + uTime * 8.) * sin(d.y * 5. - uTime * 7. + d.z * 2.);
  return r + dot(d.xy, uPull) * .8 - length(uPull) * .12;
}
float box(vec2 p, vec2 at, vec2 size, float soft){ vec2 q = abs(p - at) - size; return 1. - smoothstep(-soft, soft, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); }
// 방울을 둘러싼 풍경: 위 살구 분홍, 왼쪽 라일락, 오른쪽 비취, 아래 크림. 그 위에 네모난 조명과 어두운 가림판
vec3 studio(vec3 d){
  d.xy += uLook * .22; d = normalize(d);
  vec3 c = mix(vec3(.93, .91, .965), vec3(1., .70, .72), smoothstep(.05, .85, d.y));
  c = mix(c, vec3(.60, .56, .95), smoothstep(.1, .95, -d.x));
  c = mix(c, vec3(.60, .86, .86), smoothstep(.3, 1., d.x) * .75);
  c = mix(c, vec3(1., .87, .76), smoothstep(.2, .95, -d.y) * .85);
  c *= 1. - .30 * exp(-pow((d.y + .12 + d.x * .3) * 5., 2.)) * smoothstep(.2, .8, length(d.xy));      // 수평선의 그늘이 두께를 만든다
  vec2 p = d.xy / (.35 + abs(d.z));
  c += vec3(1.) * box(p, vec2(-.85, 1.), vec2(.42, .34), .1) * .9 + vec3(1., .97, .95) * box(p, vec2(1.25, -.75), vec2(.3, .5), .16) * .7;
  return c;
}
void main(){
  vec2 p = (gl_FragCoord.xy / uRes - .5) / .33;                             // 방울의 반지름이 1
  float len = length(p), aa = 1.6 / (uRes * .33); vec3 side = vec3(p / max(len, .001), 0.);
  float edge = radius(side), inside = 1. - smoothstep(edge - aa, edge + aa, len);
  // 바닥 그림자와 방울을 지나 모인 빛
  vec2 g = (p - vec2(uPull.x * .4 + .06, -1.12)) / vec2(.8, .19); float dark = exp(-dot(g, g) * 1.1) * .42;
  vec2 h = (p - vec2(uPull.x * .4 + .12, -1.13)) / vec2(.42, .07); float hot = exp(-dot(h, h)) * .75;
  float halo = pow(1. - smoothstep(.7, 1.45, length(p + vec2(0., .1))), 2.) * .3, fade = 1. - smoothstep(1.25, 1.48, max(abs(p.x), abs(p.y)));
  vec3 under = mix(vec3(.80, .78, .97), vec3(.50, .46, .74), dark / (dark + halo + .001)); under = mix(under, vec3(1., .95, .93), hot * dark * 2.);
  float ua = (halo + dark) * fade;
  vec4 col = vec4(under * ua, ua);
  if (inside > 0.) {
    // 앞면의 자리: 반지름이 방향에 따라 다르므로 몇 번 되풀이해 맞춘다
    vec2 q = p * min(1., (edge - .002) / max(len, .001)); vec3 P = vec3(q, 0.);
    for (int i = 0; i < 5; i++) { float r = i == 0 ? 1. : radius(normalize(P)); P.z = sqrt(max(r * r - dot(q, q), 1e-5)); }
    vec3 d = normalize(P); float r0 = radius(d); const float E = .03;
    vec3 grad = vec3(radius(normalize(d + vec3(E, 0., 0.))), radius(normalize(d + vec3(0., E, 0.))), radius(normalize(d + vec3(0., 0., E)))) - r0; grad /= E;
    vec3 n = normalize(d - (grad - d * dot(grad, d)) / r0 * 1.6), v = vec3(0., 0., -1.);
    float cosv = clamp(n.z, 0., 1.), fres = .04 + .96 * pow(1. - cosv, 4.);
    // 굴절: 색마다 꺾이는 정도가 조금씩 달라 가장자리에 무지개가 생긴다
    vec3 through;
    for (int i = 0; i < 3; i++) {
      float ior = 1.20 + float(i) * .02; vec3 t = refract(v, n, 1. / ior); float far = -2. * dot(d, t); vec3 b = normalize(d + t * far);
      vec3 o = refract(t, -b, ior); if (dot(o, o) < .01) o = reflect(t, -b);
      vec3 s = studio(o); if (i == 0) through.r = s.r; else if (i == 1) through.g = s.g; else through.b = s.b;
    }
    vec3 mirror = studio(reflect(v, n));
    // 비눗방울 막의 색: 비스듬히 볼수록, 막이 두꺼울수록 띠가 돈다
    float film = .62 + .16 * sin(d.x * 2. + d.y * 2.6 + uTime * .5) + .5 * (1. - cosv);
    vec3 hue = .5 + .5 * cos(6.2832 * (film * vec3(.9, 1., 1.12) + vec3(.42, .02, .28))); hue = mix(hue, vec3(dot(hue, vec3(.333))), .3);
    vec3 c = mix(through, mirror * 1.06, clamp(fres * 1.1, 0., .92));
    c = mix(c, c * (.78 + .42 * hue), .16 + .5 * smoothstep(.8, .1, cosv));
    c *= 1. - .26 * smoothstep(.62, .12, cosv) * smoothstep(-.9, .5, dot(n, normalize(vec3(.6, -.75, .1))));  // 빛 반대쪽 테의 그늘
    c += .22 * smoothstep(.35, 0., cosv) * vec3(1., .96, 1.);                                                // 맨 가장자리의 밝은 테
    c = max(mix(vec3(dot(c, vec3(.33))), c, 1.4), 0.);
    // 또렷한 조명 반사: 창 모양 하이라이트와 그 반대편의 작은 빛
    vec3 l = normalize(vec3(-.48 + uLook.x * .2, .62 + uLook.y * .2, .62)), up = normalize(cross(l, vec3(.3, 1., 0.))), rt = cross(up, l);
    vec3 m = reflect(v, n); vec2 w = vec2(dot(m, up), dot(m, rt)) / max(dot(m, l), .05);
    float win = dot(m, l) > 0. ? box(w, vec2(0.), vec2(.3, .16), .16) : 0.;
    c = mix(c, vec3(1.), clamp(win * .92, 0., 1.));
    c = mix(c, vec3(1.), pow(max(dot(m, normalize(vec3(.72, -.58, .38))), 0.), 40.) * .9);
    c = mix(c, vec3(1.), pow(max(dot(m, normalize(vec3(.35, .85, .3))), 0.), 160.));
    col = mix(col, vec4(min(c, 1.), 1.), inside);
  }
  gl_FragColor = col + (hash(gl_FragCoord.xy) - .5) / 220. * col.a;
}`;
  const prog = gl.createProgram(), u = {};
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog), gl.getShaderInfoLog(gl.getAttachedShaders(prog)[1])); return null; }
  gl.useProgram(prog);
  for (const n of ['uRes', 'uTime', 'uWob', 'uPull', 'uLook']) u[n] = gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  let from = null, wob = 0;
  const pull = [0, 0], speed = [0, 0], look = [0, 0];
  return {
    color() {},
    stir(x, y) {
      if (from) wob = Math.min(1, wob + Math.hypot(x - from[0], y - from[1]) / 700 * Math.max(0, 1 - Math.hypot(x - 450, y - 450) / 700));
      from = [x, y];
    },
    leave() { from = null; },
    draw(open, now = 0, dt = 0) {
      const to = from ? [(from[0] - 450) / 450, (450 - from[1]) / 450] : [0, 0], k = from ? .19 * Math.max(0, 1.7 - Math.hypot(...to)) : 0;
      for (let i = 0; i < 2; i++) {                 // 용수철처럼 끌려갔다가 돌아온다
        speed[i] += ((to[i] * k - pull[i]) * 70 - speed[i] * 6) * dt; pull[i] += speed[i] * dt;
        look[i] += (Math.max(-1, Math.min(1, to[i])) - look[i]) * Math.min(1, dt * 4);
      }
      wob *= Math.exp(-dt * 1.6);
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.uRes, canvas.width); gl.uniform1f(u.uTime, Math.sin(now / 9000) * 9 * open); gl.uniform1f(u.uWob, wob * open);
      gl.uniform2f(u.uPull, pull[0] * open, pull[1] * open); gl.uniform2f(u.uLook, look[0] * open, look[1] * open);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
};
Bubble.SIZE = .66;
