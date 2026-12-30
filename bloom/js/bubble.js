// 물방울: 진주빛이 도는 말랑한 방울 하나 (data-tone="pearl"의 첫 화면, 소개, 표지 배경)
// - 커서 쪽으로 끌려가며 늘어나고, 빠르게 스치면 출렁이다가 잦아든다
// - open이 0이면 언제나 같은 모습이라, 카드 그림과 커지는 화면이 끊기지 않는다
// - 쓰는 법은 js/flower.js와 같다. 좌표는 한 변 900, 방울의 지름은 그 72%(Bubble.SIZE). WebGL이 없으면 null
window.Bubble = canvas => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) return null;
  const FRAG = `
precision highp float;
uniform float uRes, uTime, uWob; uniform vec2 uPull, uLook;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float blob(vec2 p, vec2 at, vec2 size, float turn){ p -= at; float c = cos(turn), s = sin(turn); p = vec2(c * p.x + s * p.y, c * p.y - s * p.x) / size; return exp(-dot(p, p)); }
void main(){
  vec2 p = (gl_FragCoord.xy / uRes - .5) / ${(.72 / 2).toFixed(3)};      // 방울의 반지름이 1
  float a = atan(p.y, p.x), len = length(p);
  // 테두리: 느리게 일렁이고, 커서 쪽(uPull)으로 부풀며, 출렁일 때(uWob) 물결이 돈다
  vec2 dir = vec2(cos(a), sin(a));
  float edge = 1. + .012 * sin(a * 2. + .6 + uTime * .7) + .009 * sin(a * 3. - 1. - uTime * .9) + uWob * (.035 * sin(a * 3. + uTime * 7.) + .02 * sin(a * 5. - uTime * 9.));
  edge += dot(dir, uPull) * .8 - length(uPull) * .12;
  float d = len / edge, aa = 2.5 / (uRes * .36);
  float in_ = 1. - smoothstep(1. - aa, 1. + aa, d), z = sqrt(max(0., 1. - d * d)), rim = 1. - z;
  vec2 n = dir * min(d, 1.);
  vec2 q = n + .12 * vec2(sin(n.y * 2.6 + uTime * .5), cos(n.x * 2.3 - uTime * .4)) * z;
  // 빛깔: 위는 살구 분홍, 왼쪽은 라일락, 오른쪽 아래는 비취, 가운데는 우윳빛
  vec3 rose = vec3(.975, .77, .79), lilac = vec3(.77, .75, .965), jade = vec3(.745, .91, .885), milk = vec3(.945, .93, .955), honey = vec3(.99, .895, .82);
  vec3 c = mix(milk, lilac, smoothstep(-.1, 1., -q.x * .75 + rim * .55 - q.y * .1));
  c = mix(c, jade, smoothstep(.1, 1.05, q.x * .85 - q.y * .3 + rim * .15));
  c = mix(c, rose, smoothstep(.2, 1., q.y + rim * .15 + q.x * .12));
  c = mix(c, honey, smoothstep(.35, 1.1, -q.y + q.x * -.3 + rim * .1) * .85);
  c = mix(c, vec3(.70, .70, .95), pow(rim, 5.) * .5);                    // 가장자리의 얇은 띠
  vec2 l = uLook * .16;
  float shine = blob(n, vec2(-.3, .38) + l, vec2(.36, .24), .7) * .95 + blob(n, vec2(.5, -.52) + l * .6, vec2(.44, .2), .75) + blob(n, vec2(-.62, -.42) - l * .5, vec2(.1, .3), .55) * .45;
  c = mix(c, vec3(1.), clamp(shine, 0., 1.) * smoothstep(1., .82, d));
  float alpha = in_ * mix(.9, 1., rim);
  // 바닥에 번지는 빛 그림자
  vec2 g = p - vec2(uPull.x, -.2); float glow = 1. - smoothstep(.55, 1.17, length(g)); glow = glow * glow * .55 * (1. - smoothstep(1.2, 1.38, max(abs(p.x), abs(p.y))));
  vec3 below = mix(vec3(.78, .77, .97), vec3(.99, .84, .86), smoothstep(-.6, -1.2, p.y));
  float all = alpha + glow * (1. - alpha);
  gl_FragColor = vec4(c * alpha + below * glow * (1. - alpha), all) + (hash(gl_FragCoord.xy) - .5) / 200. * all;
}`;
  const prog = gl.createProgram(), u = {};
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  for (const n of ['uRes', 'uTime', 'uWob', 'uPull', 'uLook']) u[n] = gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  let from = null, wob = 0;
  const pull = [0, 0], speed = [0, 0], look = [0, 0];
  return {
    color() {},
    stir(x, y) {
      if (from) wob = Math.min(1, wob + Math.hypot(x - from[0], y - from[1]) / 900 * Math.max(0, 1 - Math.hypot(x - 450, y - 450) / 700));
      from = [x, y];
    },
    leave() { from = null; },
    draw(open, now = 0, dt = 0) {
      const to = from ? [(from[0] - 450) / 450, (450 - from[1]) / 450] : [0, 0], far = Math.hypot(...to), k = from ? .19 * Math.max(0, 1.7 - far) : 0;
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
Bubble.SIZE = .72;
