// 인트로 3D 컴퓨터 (three.js 0.170.0)
// - 모델과 빛은 source/scene.py · bake.py로 블렌더에서 미리 계산해 model/에 넣어 둔다. 여기서는 반사광만 실시간으로 더한다
// - 모니터 머리(head)만 커서를 따라 움직인다. 받침(base)은 고정. 커서가 없으면 혼자 천천히 둘러본다
// - 화면 속 폴더 위에 실제 링크(.folders a)를 겹친다. 좁은 화면에서는 아래 버튼으로 보인다
// - 움직임 줄이기 설정이면 멈춘 3D, WebGL이 안 되면 images/still*.webp가 보인다
import * as THREE from './vendor/three.module.min.js';

const intro = document.getElementById('intro');
const canvas = intro.querySelector('.intro__3d');
const links = [...intro.querySelectorAll('.folders a')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const TURN = { yaw: 13, pitch: 6 };                                           // 머리가 움직이는 최대 각도(도)
const REST = { yaw: -12, pitch: -3 };                                         // 커서가 가운데일 때 자세
const FOLDERS = [[.049, .085, .147, .197], [.049, .314, .147, .197], [.049, .543, .147, .197]];   // 화면 그림(source/screen.html) 속 폴더 위치: 왼쪽, 위, 너비, 높이
const SCREEN = { w: 3.36, h: 2.36, y: -1.2, z: 2.01 + .17 };
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const file = name => new URL(`../model/${name}`, import.meta.url).href;
async function part(name) {
  const [info, data] = await Promise.all([fetch(file(name + '.json')).then(r => r.json()), fetch(file(name + '.bin')).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })]);
  const g = new THREE.BufferGeometry(), n = info.v;
  const s16 = new THREE.InterleavedBuffer(new Int16Array(data, 0, n * 8), 8);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(s16, 3, 0, true));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(data, 0, n * 16), 16), 3, 8, true));
  g.setAttribute('uv', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(data, 0, n * 8), 8), 2, 6, true));
  g.setIndex(new THREE.BufferAttribute(info.wide ? new Uint32Array(data, n * 16, info.i) : new Uint16Array(data, n * 16, info.i), 1));
  const mesh = new THREE.Mesh(g); mesh.scale.setScalar(info.scale); mesh.frustumCulled = false;
  const group = new THREE.Group(); group.add(mesh);
  group.applyMatrix4(new THREE.Matrix4().set(...info.m.flat()));
  return { mesh, group };
}
async function picture(name, dir = '../model/') {
  const t = await new THREE.TextureLoader().loadAsync(new URL(dir + name, import.meta.url).href);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
// 반사에 비칠 조명: 블렌더 장면의 조명과 같은 자리
function studio(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color('#DDF3E4').multiplyScalar(.42);
  for (const [x, y, z, size, power, color] of [[-5.5, -6.5, 8, 4, 820, '#FFF4E2'], [6.5, -6, 3.5, 5, 190, '#FFD9E6'], [6.5, 3, 5, 2.6, 560, '#C3A6FF'], [-6, 3.8, 4.5, 2.4, 330, '#8FE8FF'], [0, 1, 9.5, 5, 420, '#FFFFFF']]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power / (size * size * Math.PI)), side: THREE.DoubleSide }));
    m.position.set(x, y, z - 1.8); m.lookAt(0, 0, 0); room.add(m);
  }
  const p = new THREE.PMREMGenerator(renderer), env = p.fromScene(room, .02).texture; p.dispose(); return env;
}

let renderer, scene, camera, head, arrow, toggle, screenMap, ready = false, visible = true, frame = 0, last = 0;
async function start() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.NeutralToneMapping;
    scene = new THREE.Scene(); scene.environment = studio(renderer);
    camera = new THREE.PerspectiveCamera(30, 1, 1, 120); camera.up.set(0, 0, 1);
    const names = ['floor', 'base', 'head', 'arrow', 'toggle'];
    const parts = await Promise.all([...names, 'screen', 'leg'].map(part));
    const maps = await Promise.all([...names.map(n => picture(n + '.webp')), picture('screen.webp'), picture('keys.webp')]);
    const [floor, base, h, a, t, screen, leg] = parts;
    // 구운 그림은 밝기를 절반으로 줄여 저장했으므로 2배로 되돌린다
    const baked = (map, rough) => new THREE.MeshPhysicalMaterial({ color: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 2, roughness: rough, metalness: 0, clearcoat: .25, clearcoatRoughness: .18 });
    floor.mesh.material = new THREE.MeshBasicMaterial({ map: maps[0], color: new THREE.Color(2, 2, 2), side: THREE.DoubleSide, dithering: true });
    base.mesh.material = baked(maps[1], .4); h.mesh.material = baked(maps[2], .36); a.mesh.material = baked(maps[3], .36); t.mesh.material = baked(maps[4], .34);
    screenMap = maps[5]; screenMap.generateMipmaps = true; screenMap.minFilter = THREE.LinearMipmapLinearFilter; screenMap.anisotropy = 8;
    screen.mesh.material = new THREE.MeshPhysicalMaterial({ color: 0, emissive: 0xffffff, emissiveMap: screenMap, emissiveIntensity: .93, roughness: .12, specularIntensity: .5 });
    leg.mesh.material = new THREE.MeshBasicMaterial({ map: maps[6], transparent: true, color: new THREE.Color(.92, .92, .92) });
    head = h.group; head.add(screen.mesh); head.rotation.set(0, 0, 0, 'ZXY'); arrow = a.group; toggle = t.group;
    for (const o of [arrow, toggle]) o.userData.home = o.position.clone();
    scene.add(floor.group, base.group, leg.group, head, arrow, toggle);
    size(); ready = true; intro.classList.add('is-live'); play();
  } catch (error) { console.warn('3D 컴퓨터를 불러올 수 없어 그림을 보여줍니다.', error); }
}

/* ---------- 화면 크기: 넓으면 가로로, 좁으면 컴퓨터가 화면 너비에 맞게 ---------- */
function size() {
  const w = intro.clientWidth, h = intro.clientHeight, aspect = w / h;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
const tall = aspect < 1;
  const half = tall ? Math.max(5, 3 / aspect) : Math.max(3.95, 4.9 / aspect);   // 세로 절반에 담을 높이
  // 세로 화면에서는 이름 아래(top px)에서 모니터가 시작한다
  const look = tall ? 5.85 - half + Math.max(152, h * .24) * 2 * half / h : 2.62;
  camera.aspect = aspect; camera.fov = 2 * Math.atan(half / 17.85) / RAD;
  camera.position.set(0, -17.6, 5.3); camera.lookAt(0, 0, look); camera.updateProjectionMatrix();
  // 세로 화면에서는 소품을 모니터 위 오른쪽으로 옮긴다
  place(arrow, tall ? [.55, -.5, 6.5] : null, tall ? .72 : 1); place(toggle, tall ? [2.0, -.3, 6.5] : null, tall ? .78 : 1);
}
function place(o, at, scale) { o.userData.at = at ? new THREE.Vector3(...at) : o.userData.home.clone(); o.position.copy(o.userData.at); o.scale.setScalar(scale * (o === arrow ? 1.15 : 1)); }

/* ---------- 움직임 ---------- */
const aim = { x: 0, y: 0 }, pose = { x: 0, y: 0, vx: 0, vy: 0 };
let clock = 0, lastMove = -9;
addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  aim.x = clamp((e.clientX - r.left - r.width / 2) / (r.width * .45), -1, 1);
  aim.y = clamp((e.clientY - r.top - r.height * .4) / (r.height * .5), -1, 1);
  lastMove = clock;
}, { passive: true });
const v = new THREE.Vector3();
function draw() {
  head.rotation.z = (REST.yaw + pose.x * TURN.yaw) * RAD;
  head.rotation.x = (REST.pitch + pose.y * TURN.pitch) * RAD;
  for (const [o, k, s] of [[arrow, 0, 1], [toggle, 2, -1]]) {
    const at = o.userData.at;
    o.position.set(at.x + pose.x * .1 * s, at.y, at.z + Math.sin(clock * 1.1 + k) * .07 - pose.y * .05);
  }
  renderer.render(scene, camera);
  overlay();
}
// 화면 속 폴더의 네 귀퉁이를 화면 좌표로 옮겨 링크를 겹친다
function overlay() {
  const w = intro.clientWidth, h = intro.clientHeight; head.updateMatrixWorld();
  const boxes = FOLDERS.map(([x, y, fw, fh]) => {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      v.set((x + i * fw - .5) * SCREEN.w, SCREEN.y, (.5 - y - j * fh) * SCREEN.h + SCREEN.z).applyMatrix4(head.matrixWorld).project(camera);
      const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h; l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
    }
    return [l, t, r - l, b - t];
  });
  const on = boxes.every(b => b[2] >= 44 && b[3] >= 44);                      // 손으로 누르기에 작으면 아래 버튼을 쓴다
  intro.classList.toggle('on-screen', on);
  links.forEach((a, i) => { const [x, y, bw, bh] = boxes[i]; a.style.cssText = on ? `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);width:${bw.toFixed(1)}px;height:${bh.toFixed(1)}px` : ''; });
}
function loop(time) {
  let dt = Math.min((time - last) / 1000, .05); last = time; clock += dt;
  if (clock - lastMove > 4) { aim.x = Math.sin(clock * .5) * .6; aim.y = Math.sin(clock * .37) * .35; }
  for (; dt > 0; dt -= 1 / 120) {
    const d = Math.min(dt, 1 / 120);
    for (const k of ['x', 'y']) { pose['v' + k] += ((aim[k] - pose[k]) * 48 - pose['v' + k] * 11) * d; pose[k] += pose['v' + k] * d; }
  }
  draw(); frame = requestAnimationFrame(loop);
}
function play() {
  cancelAnimationFrame(frame); if (!ready) return;
  if (still.matches) { pose.x = pose.y = 0; draw(); return; }
  if (visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
}
new ResizeObserver(() => { if (ready && intro.clientWidth) { size(); draw(); } }).observe(intro);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; play(); }).observe(intro);
document.addEventListener('visibilitychange', play);
still.addEventListener('change', play);
canvas.addEventListener('webglcontextlost', () => { ready = false; cancelAnimationFrame(frame); intro.classList.remove('is-live', 'on-screen'); links.forEach(a => a.removeAttribute('style')); });
start();
