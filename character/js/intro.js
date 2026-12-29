// 인트로 3D 캐릭터: 머리에 꽃(英)이 핀 옥돌(珉). 모델 파일 없이 three.js 도형으로만 만든다
// - 위에서 떨어져 통통 튀며 자리 잡고 → 꽃이 피고 → 손을 흔든다
// - 눈·몸이 커서를 따라가고, 누르면 웃으며 뛰어오르고 꽃잎이 흩날린다
// - 움직임 줄이기 설정이면 완성된 자세 한 장만 그린다. WebGL·불러오기 실패면 images/character.webp를 보여준다
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const intro = document.getElementById('intro');
const canvas = intro.querySelector('.intro__canvas');
const button = intro.querySelector('.intro__hit');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const { sin, cos, PI, min, max, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };

/* ---------- 색 ---------- */
const COLOR = {
  jade: '#CFE3D2', jadeLight: '#F3F7EE', jadeDeep: '#A5D3B2',
  petal: '#4A22C9', petalTip: '#8E6BFA', core: '#FFC73D',
  leaf: '#4F8F68', eye: '#17151C', cheek: '#F2A3B8', cursor: '#4B2BC4',
};

/* ---------- 무대 ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .75;
const camera = new THREE.PerspectiveCamera(26, 1, .1, 60);

const key = new THREE.DirectionalLight('#FFF6E8', 1.9);
key.position.set(-2, 7, 4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.radius = 9;
key.shadow.blurSamples = 20;
key.shadow.bias = -.0005;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3, near: 1, far: 16 });
const rim = new THREE.DirectionalLight('#C9B8FF', 1);
rim.position.set(4, 3, -3);
scene.add(key, rim, new THREE.HemisphereLight('#FFFFFF', '#CDBBFF', 1.1));   // 바닥색이 아래쪽에 은은하게 비친다

const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: '#2B1470', opacity: .32 }));
floor.rotation.x = -PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const glossy = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: .38, clearcoat: .7, clearcoatRoughness: .22, ...extra });
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/* ---------- 몸: 아래가 통통한 조약돌 ---------- */
const root = new THREE.Group();     // 위치(점프)
const squash = new THREE.Group();   // 바닥 기준으로 눌리고 늘어남
const turn = new THREE.Group();     // 커서 쪽으로 돌아봄
turn.position.y = 1.2;
scene.add(root); root.add(squash); squash.add(turn);

// 방향 d의 표면 위치. 얼굴 부품도 이 함수로 표면에 붙인다
function surface(d, lift = 0) {
  const n = d.clone().normalize(), wide = 1 - .13 * n.y - .05 * n.y * n.y;
  return new THREE.Vector3(n.x * 1.12 * wide, n.y * 1.06, n.z * .98 * wide).addScaledVector(n, lift);
}
const bodyGeometry = new THREE.SphereGeometry(1, 128, 96);
{
  const p = bodyGeometry.attributes.position, colors = [], v = new THREE.Vector3(), c = new THREE.Color();
  const base = new THREE.Color(COLOR.jade), light = new THREE.Color(COLOR.jadeLight), deep = new THREE.Color(COLOR.jadeDeep);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 옥돌의 물결: 넓게 번지는 밝은 띠 + 아래로 갈수록 짙어짐
    const wave = sin(v.x * 2.4 + v.y * 3.6 + 1.3 * sin(v.z * 2.2 + v.y * 1.7));
    c.copy(base).lerp(light, smooth(wave * .5 + .5) * .75).lerp(deep, smooth(-v.y * .9 - .1) * .5);
    colors.push(c.r, c.g, c.b);
    v.copy(surface(v)); p.setXYZ(i, v.x, v.y, v.z);
  }
  bodyGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  bodyGeometry.computeVertexNormals();
}
add(turn, bodyGeometry, glossy('#fff', { vertexColors: true, roughness: .3, clearcoat: 1 })).receiveShadow = false;   // 제 그림자로 윤곽에 점선이 생기지 않게
const skin = glossy('#C4DCC8', { roughness: .3, clearcoat: 1 });

/* ---------- 얼굴 ---------- */
const ball = new THREE.SphereGeometry(1, 40, 28);
const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: .8 });
const face = [];                    // 시선을 따라 표면 위를 미끄러지는 부품들
function onFace(object, x, y, follow, lift = 0) { turn.add(object); face.push({ object, x, y, follow, lift }); return object; }
const eyes = [-1, 1].map(side => {
  const eye = onFace(new THREE.Group(), side * .36, .13, 1);
  const open = new THREE.Group(); eye.add(open);
  add(open, ball, glossy(COLOR.eye, { roughness: .12, clearcoat: 1 })).scale.set(.112, .15, .05);
  add(open, ball, new THREE.MeshBasicMaterial({ color: '#fff' }), -.034, .055, .045).scale.set(.034, .04, .014);
  add(open, ball, new THREE.MeshBasicMaterial({ color: '#fff' }), .034, -.05, .043).scale.setScalar(.014);
  const happy = add(eye, new THREE.TorusGeometry(.1, .026, 12, 32, PI), flat(COLOR.eye), 0, -.04, .02);
  happy.visible = false;
  return { open, happy };
});
[-1, 1].forEach(side => { add(onFace(new THREE.Group(), side * .62, -.12, .6, -.012), ball, flat(COLOR.cheek)).scale.set(.13, .08, .026); });
const mouth = onFace(new THREE.Group(), 0, -.07, .9);
const smile = add(mouth, new THREE.TorusGeometry(.085, .02, 12, 32, PI), flat(COLOR.eye), 0, .02, .012);
smile.rotation.z = PI;
const laugh = add(mouth, new THREE.SphereGeometry(1, 32, 16, 0, PI * 2, PI / 2, PI / 2), flat('#7A2440'), 0, .03, 0);
laugh.scale.set(.12, .13, .035); laugh.visible = false;

/* ---------- 팔·발 ---------- */
const armGeometry = new THREE.CapsuleGeometry(.15, .34, 12, 28).translate(0, -.26, 0);
const arms = [-1, 1].map(side => {
  const arm = new THREE.Group();
  arm.position.set(side * 1.02, -.12, .14);
  turn.add(arm); add(arm, armGeometry, skin);
  return arm;
});
[-1, 1].forEach(side => { add(squash, ball, glossy('#A9CBB3', { roughness: .3 }), side * .42, .15, .2).scale.set(.27, .17, .36); });

/* ---------- 손에 든 커서 ---------- */
const arrow = new THREE.Shape([[0, 0], [0, -1], [.235, -.78], [.4, -1.16], [.58, -1.08], [.42, -.71], [.72, -.71]].map(p => new THREE.Vector2(...p)));
const cursorGeometry = new THREE.ExtrudeGeometry(arrow, { depth: .13, bevelEnabled: true, bevelSize: .055, bevelThickness: .055, bevelSegments: 8 });
cursorGeometry.translate(-.45, 1.0, -.065);
const cursor = add(arms[1], cursorGeometry, glossy(COLOR.cursor, { roughness: .2, clearcoat: 1 }), 0, -.5, .1);
cursor.scale.setScalar(.66);

/* ---------- 머리 위 꽃 ---------- */
const plant = new THREE.Group();
plant.position.set(0, .98, 0); turn.add(plant);
const stem = new THREE.CatmullRomCurve3([[0, 0, 0], [-.02, .2, 0], [.05, .46, .03]].map(p => new THREE.Vector3(...p)));
add(plant, new THREE.TubeGeometry(stem, 24, .038, 12), glossy(COLOR.leaf));
const petalShape = new THREE.SphereGeometry(1, 40, 28);
{
  const p = petalShape.attributes.position, colors = [], a = new THREE.Color(COLOR.petal), b = new THREE.Color(COLOR.petalTip), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + 1) / 2, x = p.getX(i);                         // t: 0 뿌리 → 1 끝
    p.setXYZ(i, x * .235 * (.5 + .65 * t), t * .56 - .045 * t * max(0, 1 - x * x * 9), p.getZ(i) * .055 + t * t * .1 + x * x * .05);
    c.copy(a).lerp(b, smooth(t * 1.1 - .1)); colors.push(c.r, c.g, c.b);
  }
  petalShape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  petalShape.computeVertexNormals();
}
const petalMaterial = glossy('#fff', { vertexColors: true, roughness: .45, clearcoat: .35, side: THREE.DoubleSide });
const flower = new THREE.Group();
flower.position.set(.05, .48, .03); flower.rotation.x = .95; plant.add(flower);
const petals = Array.from({ length: 6 }, (_, i) => {
  const spin = new THREE.Group(); spin.rotation.y = i / 6 * PI * 2; flower.add(spin);
  const petal = add(spin, petalShape, petalMaterial); return petal;
});
add(flower, ball, glossy(COLOR.core, { roughness: .55 }), 0, .07, 0).scale.set(.16, .12, .16);
[-1, 1].forEach(side => {
  const leaf = add(plant, ball, glossy(COLOR.leaf), side * .15, .1, .03);
  leaf.scale.set(.17, .035, .08); leaf.rotation.z = side * .5;
});

/* ---------- 흩날리는 꽃잎 ---------- */
const confetti = Array.from({ length: 18 }, () => {
  const mesh = add(scene, petalShape, petalMaterial);
  mesh.visible = false; return { mesh, v: new THREE.Vector3(), r: new THREE.Vector3(), life: 0 };
});
function scatter() {
  for (const c of confetti) {
    const a = Math.random() * PI * 2, s = .8 + Math.random() * 1.5;
    c.mesh.position.set(0, root.position.y + 2.5, .2);
    c.v.set(cos(a) * s, 2.2 + Math.random() * 2, sin(a) * s * .6 + .4);
    c.r.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
    c.life = 2.2; c.mesh.visible = true;
  }
}

/* ---------- 움직임 ---------- */
const spring = (value, stiff, damp) => ({
  value, speed: 0,
  to(target, dt) { this.speed += ((target - this.value) * stiff - this.speed * damp) * dt; return this.value += this.speed * dt; },
});
const lookX = spring(0, 60, 11), lookY = spring(0, 60, 11), press = spring(0, 260, 13), sway = spring(0, 90, 6), nod = spring(0, 90, 6);
const GRAVITY = 17, target = { x: 0, y: 0 };
let time = 0, height = 7, fall = 0, landed = false, bloom = 0, waveUntil = 0, happyUntil = 0, nextBlink = 3, blink = 0, hover = false, lastTouch = -9;

function jump() {
  if (still.matches || !landed) return;
  if (height < .02) { fall = 5.4; press.speed = 5; }
  happyUntil = time + 1.7; waveUntil = time + 2.4;
  scatter();
}

function pose() {
  const happy = time < happyUntil || (hover && landed), gx = lookX.value, gy = lookY.value;
  root.position.y = height;
  const s = clamp(press.value, -.35, .3);
  squash.scale.set(1 - s * .5, 1 + s, 1 - s * .5);
  const breathe = sin(time * 2.1) * .012;
  turn.scale.set(1 - breathe * .5, 1 + breathe, 1 - breathe * .5);
  turn.rotation.set(-gy * .2, gx * .5, -gx * .05 + sin(time * 1.05) * .018);

  const d = new THREE.Vector3(), look = new THREE.Vector3();
  for (const f of face) {
    d.set(f.x + gx * .14 * f.follow, f.y + gy * .1 * f.follow, 1).normalize();
    f.object.position.copy(surface(d, f.lift));
    look.copy(f.object.position); look.x *= 2; look.y = look.y * 1.7 + .05; look.z *= 2;   // 표면 바깥쪽을 향하게
    f.object.rotation.set(-Math.atan2(look.y, hypot(look.x, look.z)), Math.atan2(look.x, look.z), 0, 'YXZ');
  }
  for (const eye of eyes) { eye.open.visible = !happy; eye.happy.visible = happy; eye.open.scale.y = 1 - blink * .92; }
  smile.visible = !happy; laugh.visible = happy;

  const air = clamp(height * .6), wave = smooth(min((waveUntil - time) * 3, 1)) * (landed ? 1 : 0);
  arms[0].rotation.set(0, 0, -.5 - wave * (2.0 + sin(time * 11) * .3) - air * .9 + sin(time * 2.1) * .04);
  arms[1].rotation.set(-.25, 0, 1.0 + air * .7 - sin(time * 2.1) * .04);
  cursor.rotation.set(.25, -.12, -1.2 + sin(time * 2.1) * .03);

  plant.rotation.set(nod.value, 0, sway.value + sin(time * 1.4) * .04);
  flower.rotation.y = (1 - smooth(bloom)) * -1.6;
  petals.forEach((petal, i) => {
    const open = smooth(bloom * 1.5 - i * .08);
    petal.rotation.x = .12 + open * 1.18;
    petal.scale.setScalar(.45 + open * .55);
  });
}

function step(dt) {
  time += dt;
  // 떨어지고 튀어 오르기
  if (height > 0 || fall > 0) {
    fall -= GRAVITY * dt; height += fall * dt;
    if (height <= 0) {
      height = 0; press.speed = clamp(fall * .55, -4.5, 0);
      fall = fall < -3 ? -fall * .3 : 0;
      if (!landed) { landed = true; waveUntil = time + 3.4; happyUntil = 0; intro.classList.add('is-in'); }
    }
  }
  press.to(clamp(fall * .02, -.1, .12), dt);
  const idle = time - lastTouch > 4;                                        // 커서가 없으면 천천히 두리번거린다
  const px = lookX.value, tx = idle ? sin(time * .55) * .35 : target.x, ty = idle ? sin(time * .4) * .12 : target.y;
  lookX.to(tx, dt); lookY.to(ty, dt);
  sway.to((px - lookX.value) / dt * .09, dt); nod.to(clamp(-fall * .05, -.35, .35), dt);
  if (landed) bloom = min(1, bloom + dt / 1.3);
  if (time > nextBlink) { blink = sin(clamp((time - nextBlink) / .16) * PI); if (time > nextBlink + .16) { blink = 0; nextBlink = time + 2 + Math.random() * 3; } }
  for (const c of confetti) if (c.life > 0) {
    c.life -= dt; c.v.y -= 3.4 * dt; c.v.multiplyScalar(1 - .9 * dt);
    c.mesh.position.addScaledVector(c.v, dt);
    c.mesh.rotation.x += c.r.x * dt; c.mesh.rotation.y += c.r.y * dt; c.mesh.rotation.z += c.r.z * dt;
    c.mesh.scale.setScalar(.42 * smooth(c.life * 1.6)); c.mesh.visible = c.life > 0 && c.mesh.position.y > .03;
  }
}
function settle() {                                                         // 움직임 줄이기: 완성된 자세
  height = fall = blink = 0; landed = true; bloom = 1; time = .4; waveUntil = 9; happyUntil = 0; hover = false;
  for (const s of [lookX, lookY, press, sway, nod]) s.value = s.speed = 0;
  for (const c of confetti) { c.life = 0; c.mesh.visible = false; }
  intro.classList.add('is-in');
}

/* ---------- 크기 맞추기 · 반복 ---------- */
function layout() {
  const w = intro.clientWidth, h = intro.clientHeight;
  if (!w || !h) return;                                                     // 케이스 스터디를 보는 동안은 숨어 있다
  renderer.setPixelRatio(min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const distance = max(5.2, 4.1 / camera.aspect) / (2 * Math.tan(camera.fov * PI / 360));   // 세로 5.2, 가로 4.1만큼은 항상 보인다
  camera.position.set(0, 2.1, distance); camera.lookAt(0, 1.52, 0);
  camera.updateProjectionMatrix();
  if (still.matches) draw();
}
function draw() { pose(); renderer.render(scene, camera); }
let frame = 0, last = 0, visible = true;
function loop(now) {
  let dt = min((now - last) / 1000, .05); last = now;
  while (dt > 0) { step(min(dt, 1 / 120)); dt -= 1 / 120; }                 // 짧게 나눠 계산해 느린 기기에서도 같은 움직임
  draw(); frame = requestAnimationFrame(loop);
}
function play() {
  cancelAnimationFrame(frame);
  if (still.matches) { settle(); draw(); return; }
  if (visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
}

addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  target.x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1);
  target.y = clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1);
  lastTouch = time;
}, { passive: true });
button.addEventListener('pointerenter', e => { hover = e.pointerType === 'mouse'; });
button.addEventListener('pointerleave', () => { hover = false; });
button.addEventListener('click', jump);
document.addEventListener('visibilitychange', play);
still.addEventListener('change', play);
new ResizeObserver(layout).observe(intro);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); }).observe(intro);

layout(); intro.classList.add('is-live'); play();
