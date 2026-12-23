// 첫 화면의 3D 회전 무대. 실제 프로젝트 화면을 기기 모형에 입힌다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('stage');
const canvas = stage.querySelector('canvas');
const label = stage.querySelector('.stage-label');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const PROJECTS = [
  { id: 'knowledge-hub', name: 'Knowledge Hub', text: '내용으로 찾는 사내 문서 검색', bg: '#14264a', dark: true, plinth: '#2c4a86' },
  { id: 'ask-campus', name: '물어봐 캠퍼스', text: '학교 자료만 근거로 답하는 캠퍼스 Q&A', bg: '#c9d7f8', plinth: '#2f5bd0' },
  { id: 'tripbudget', name: '트립버짓', text: '영수증 사진과 말로 나눠 내는 여행 가계부', bg: '#d9cff6', plinth: '#7a52d6' },
  { id: 'glass-calendar', name: 'Glass Calendar', text: '바탕화면에 깔아 두는 Windows 캘린더', bg: '#c5d8ce', plinth: '#3f7a63' },
  { id: 'trending-bot', name: 'GitHub 트렌딩 봇', text: '새 저장소를 번역해 보내는 텔레그램 봇', bg: '#17212b', dark: true, plinth: '#2c8fc9' },
];
const N = PROJECTS.length, STEP = Math.PI * 2 / N, RING = 2.75;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(28, 1, 1, 40);

const key = new THREE.DirectionalLight('#fff4e2', 2.6);
key.position.set(-4, 8, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 });
key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key);

const world = new THREE.Group();
scene.add(world);

/* 재료와 모양 */
const mat = (color, roughness = 0.55, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = { body: mat('#23272d', 0.35, 0.6), silver: mat('#c4c9d0', 0.32, 0.85), key: mat('#30353c', 0.7), paper: mat('#ffffff', 0.9), yellow: mat('#ffd83a', 0.55), blue: mat('#2f5bd0', 0.6), navy: mat('#1b3f9c', 0.6), gold: mat('#ffc93c', 0.35, 0.35) };

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  return m;
}
function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
function slab(w, h, d, r, bevel = 0.02) {
  const g = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r), { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  return g;
}
const loader = new THREE.TextureLoader();
function screen(file, w, h, r) {
  const g = new THREE.ShapeGeometry(rounded(w, h, r), 14), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const map = loader.load(`images/${file}.webp`, wake);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
}
function phone(file, ratio) {
  const g = new THREE.Group(), w = 1.12, h = w * ratio;
  g.add(mesh(slab(w + 0.1, h + 0.1, 0.13, 0.15), M.body));
  const s = screen(file, w, h, 0.11); s.position.z = 0.067; g.add(s);
  g.position.y = h / 2 + 0.05;
  return g;
}

/* 프로젝트별 모형. tick(t, front)는 앞에 나왔을 때의 움직임 */
const builders = [
  function hub(g) {
    const base = mesh(slab(2.7, 1.75, 0.09, 0.12), M.silver, 0, 0.05, 0.3); base.rotation.x = -Math.PI / 2; g.add(base);
    const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.02, 0.13), M.key, 60), o = new THREE.Object3D();
    for (let i = 0; i < 60; i++) { o.position.set((i % 12 - 5.5) * 0.2, 0.105, -0.22 + Math.floor(i / 12) * 0.16); o.updateMatrix(); keys.setMatrixAt(i, o.matrix); }
    g.add(keys, mesh(new THREE.BoxGeometry(0.8, 0.01, 0.42), mat('#aeb4bc', 0.4, 0.7), 0, 0.1, 0.86));
    const lid = new THREE.Group(); lid.position.set(0, 0.1, -0.56); lid.rotation.x = -0.2;
    lid.add(mesh(slab(2.7, 1.62, 0.07, 0.1), M.body, 0, 0.81, 0));
    const s = screen('knowledge-hub-search', 2.56, 1.44, 0.04); s.position.set(0, 0.83, 0.038); lid.add(s); g.add(lid);
    const sheets = [];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group(); p.add(mesh(slab(0.74, 0.98, 0.025, 0.03, 0.006), M.paper));
      for (let k = 0; k < 6; k++) {
        const hot = k === 2, w = hot ? 0.56 : [0.36, 0.54, 0, 0.5, 0.56, 0.4][k];
        const bar = mesh(new THREE.BoxGeometry(w, hot ? 0.11 : 0.045, 0.006), hot ? M.yellow : mat(k ? '#c9cfd8' : '#14264a', 0.9), w / 2 - 0.29, 0.36 - k * 0.135, 0.016);
        bar.castShadow = false; p.add(bar);
      }
      g.add(p); sheets.push(p);
    }
    return (t, f) => sheets.forEach((p, i) => {
      p.position.set(-1.25 - i * 0.12 * f, 1.35 + i * (0.05 + 0.13 * f) + Math.sin(t * 1.3 + i * 0.7) * 0.035, 0.75 - i * 0.16);
      p.rotation.set(-0.08, 0.32, 0.1 + i * 0.1 * f);
    });
  },
  function campus(g) {
    g.add(phone('ask-campus-start', 1688 / 780));
    const cap = new THREE.Group();
    const board = mesh(new THREE.BoxGeometry(0.95, 0.06, 0.95), M.blue, 0, 0.16, 0); board.rotation.y = Math.PI / 4;
    cap.add(board, mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.26, 32), M.navy), mesh(new THREE.SphereGeometry(0.05, 16, 12), M.yellow, 0, 0.21, 0));
    const cord = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 8), M.yellow, 0.3, 0.2, 0); cord.rotation.z = Math.PI / 2;
    const tassel = new THREE.Group(); tassel.position.set(0.6, 0.2, 0);
    tassel.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 8), M.yellow, 0, -0.12, 0), mesh(new THREE.ConeGeometry(0.06, 0.2, 16), M.yellow, 0, -0.33, 0));
    cap.add(cord, tassel); g.add(cap);
    return (t, f) => {
      cap.position.set(0.12, 2.68 + 0.16 * f + Math.sin(t * 1.6) * 0.05 * f, 0.05);
      cap.rotation.set(0.28, -0.35 + Math.sin(t * 0.8) * 0.2 * f, -0.14);
      tassel.rotation.z = 0.14 + Math.sin(t * 2.4) * 0.2 * f;
    };
  },
  function trip(g) {
    g.add(phone('tripbudget-split', 1150 / 530));
    const strip = new THREE.PlaneGeometry(0.8, 1.75, 1, 40), p = strip.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 3.1) * 0.07);
    strip.computeVertexNormals();
    const c = document.createElement('canvas'); c.width = 256; c.height = 560;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 560); x.fillStyle = '#2b2140'; x.fillRect(68, 34, 120, 20);
    for (let i = 0; i < 8; i++) { x.fillStyle = i === 3 ? '#ffd83a' : '#fff'; x.fillRect(14, 88 + i * 42, 228, 32); x.fillStyle = i === 3 ? '#2b2140' : '#b9b2c9'; x.fillRect(26, 98 + i * 42, 90 + (i * 37) % 50, 11); x.fillRect(190, 98 + i * 42, 40, 11); }
    x.fillStyle = '#2b2140'; x.fillRect(26, 446, 204, 4); x.fillRect(26, 472, 60, 18); x.fillRect(150, 472, 80, 18);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const bill = mesh(strip, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 })); g.add(bill);
    const coins = [0, 1, 2].map((i) => { const k = new THREE.Group(), d = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 36), M.gold); d.rotation.x = Math.PI / 2; k.add(d); g.add(k); return k; });
    return (t, f) => {
      bill.position.set(-0.98, 1.12 + Math.sin(t * 1.2) * 0.04 * f, 0.34); bill.rotation.set(0, 0.38, 0.1);
      coins.forEach((k, i) => { k.position.set(0.92 + (i % 2) * 0.2, 0.3 + i * (0.3 + 0.3 * f) + Math.sin(t * 1.7 + i) * 0.05 * f, 0.4); k.rotation.y = i + t * 1.4 * f; });
    };
  },
  function calendar(g) {
    const w = 2.55, h = w * 1152 / 1760;
    g.add(mesh(slab(w + 0.12, h + 0.12, 0.09, 0.07), M.body, 0, 1.45, 0));
    const s = screen('glass-calendar', w, h, 0.04); s.position.set(0, 1.45, 0.048); g.add(s);
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.7, 24), M.silver, 0, 0.36, -0.14), mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.05, 48), M.silver, 0, 0.03, -0.05));
    const colors = ['#ef6b4a', '#4a7be0', '#46a86f'];
    const days = colors.map((c, i) => {
      const d = new THREE.Group(); d.add(mesh(slab(0.5, 0.5, 0.12, 0.08), M.paper), mesh(new THREE.BoxGeometry(0.44, 0.12, 0.012), mat(c, 0.5), 0, 0.14, 0.064));
      for (let k = 0; k < 6; k++) d.add(mesh(new THREE.BoxGeometry(0.075, 0.075, 0.01), k === i + 1 ? mat(c, 0.5) : mat('#cfd6d2', 0.9), (k % 3 - 1) * 0.13, -0.02 - Math.floor(k / 3) * 0.12, 0.064));
      g.add(d); return d;
    });
    return (t, f) => days.forEach((d, i) => { d.position.set(-1.05 + i * 1.05, 0.3 + 0.12 * f + Math.sin(t * 1.5 + i * 1.1) * 0.05 * f, 0.62 + (i % 2) * 0.12); d.rotation.set(-0.1, (1 - i) * 0.22 + Math.sin(t + i) * 0.12 * f, 0); });
  },
  function bot(g) {
    const w = 1.75, h = w * 512 / 481;
    g.add(mesh(slab(w + 0.16, h + 0.16, 0.14, 0.14), mat('#2aa1dc', 0.45), 0, 1.45, 0));
    const tail = mesh(new THREE.ConeGeometry(0.2, 0.42, 3), mat('#2aa1dc', 0.45), -0.62, 0.36, 0); tail.rotation.z = Math.PI; tail.scale.z = 0.35; g.add(tail);
    const s = screen('trending-bot', w, h, 0.08); s.position.set(0, 1.45, 0.073); g.add(s);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .5, -.38, .08, -.35, -.05, 0, -.3, 0, 0, .5, .05, 0, -.3, .38, .08, -.35, 0, 0, .5, -.05, 0, -.3, 0, -.2, -.32, 0, 0, .5, 0, -.2, -.32, .05, 0, -.3], 3));
    geo.computeVertexNormals();
    const plane = mesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.7, flatShading: true })); g.add(plane);
    const at = (t, v) => v.set(Math.cos(t) * 1.35, 1.75 + Math.sin(t * 2) * 0.4, Math.sin(t) * 0.95), next = new THREE.Vector3(), q = new THREE.Vector3();
    return (t, f) => { const a = f > 0.02 ? 0.9 + t * 0.9 : 0.9; at(a, plane.position); at(a + 0.06, next); g.localToWorld(q.copy(next)); plane.lookAt(q); };
  },
];

const floor = mesh(new THREE.CylinderGeometry(4.15, 4.15, 0.16, 96), mat('#ffffff', 0.85), 0, -0.4, 0);
const rim = mesh(new THREE.CylinderGeometry(4.17, 4.17, 0.05, 96), M.yellow, 0, -0.42, 0);
world.add(floor, rim);

const items = PROJECTS.map((p, i) => {
  const root = new THREE.Group(), model = new THREE.Group();
  const plinth = mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.32, 72), mat(p.plinth, 0.6), 0, -0.16, 0);
  root.add(plinth, model); world.add(root);
  if (!i) model.scale.setScalar(0.92);
  return { root, model, tick: builders[i](model), front: i ? 0 : 1, time: i };
});

/* 회전 상태 */
let turn = 0, goal = 0, current = -1, auto = !still, wait = 0, lift = still ? 1 : 0;
let raf = 0, last = 0, visible = true, width = 0;
const lean = { x: 0, y: 0, tx: 0, ty: 0 };
const mod = (n) => ((n % N) + N) % N;

function show(i) {
  if (i === current) return;
  current = i; const p = PROJECTS[i];
  stage.style.backgroundColor = p.bg; stage.classList.toggle('dark', !!p.dark);
  label.href = '#' + p.id; label.querySelector('b').textContent = p.name; label.querySelector('span').textContent = p.text;
}
function go(i, byUser) {                        // 가까운 방향으로 돌린다
  if (byUser) auto = false;
  const from = Math.round(goal); let d = mod(i - from); if (d > N / 2) d -= N;
  goal = from + d; wait = 0; show(mod(goal)); wake();
}

function frame(now) {
  raf = 0;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  const ease = (k) => still ? 1 : 1 - Math.exp(-k * dt);
  if (auto && !drag && lift > 0.98 && (wait += dt) > 4.5) go(Math.round(goal) + 1);
  turn += (goal - turn) * ease(drag ? 18 : 4.2);
  lift = Math.min(1, lift + dt / 1.5);
  lean.x += (lean.tx - lean.x) * ease(4); lean.y += (lean.ty - lean.y) * ease(4);
  items.forEach((it, i) => {
    const a = (i - turn) * STEP, near = Math.max(0, Math.cos(a)) ** 6;
    it.front += (near - it.front) * ease(6);
    if (!still) it.time += dt * it.front;
    const k = 1 - (1 - Math.min(1, Math.max(0, lift * 1.8 - i * 0.16))) ** 4;
    it.root.position.set(Math.sin(a) * RING, (k - 1) * 2.6, Math.cos(a) * RING);
    it.root.rotation.y = Math.sin(a) * 0.5;
    it.root.scale.setScalar((0.86 + 0.18 * it.front) * (0.4 + 0.6 * k));
    it.model.position.y = 0.05 * it.front;
    it.model.rotation.y = lean.x * 0.42 * it.front;
    it.root.updateWorldMatrix(true, true);
    it.tick(it.time, it.front);
  });
  camera.position.set(lean.x * 0.7, 3.5 - lean.y * 0.5, camera.userData.z);
  camera.lookAt(0, camera.userData.y, 0);
  renderer.render(scene, camera);
  const busy = Math.abs(goal - turn) > 0.0005 || lift < 1;
  if (visible && !document.hidden && (!still || busy)) wake();
}
function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  width = w; const aspect = w / h;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
  camera.aspect = aspect; camera.userData.z = aspect < 1 ? 15.2 : 13.9; camera.userData.y = aspect < 1 ? 0.05 : 0.12;
  camera.updateProjectionMatrix(); wake();
}

/* 끌어서 돌리기, 누르면 앞으로 가져오거나 설명으로 이동 */
let drag = null;
const ray = new THREE.Raycaster(), point = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect();
  point.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
  ray.setFromCamera(point, camera);
  const hit = ray.intersectObjects(items.map((it) => it.root), true)[0]; if (!hit) return -1;
  let o = hit.object; while (o.parent !== world) o = o.parent;
  return items.findIndex((it) => it.root === o);
}
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, from: goal, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    const d = e.clientX - drag.x; if (Math.abs(d) > 6) { drag.moved = true; auto = false; }
    if (drag.moved) { goal = drag.from - d / (width * 0.42); show(mod(Math.round(goal))); wake(); }
  } else if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) >= 0 ? 'pointer' : 'grab';
});
function release(e, cancelled) {
  if (!drag) return; const d = drag; drag = null; goal = Math.round(goal); show(mod(goal)); wake();
  if (d.moved || cancelled) return;
  const i = pick(e); if (i < 0) return;
  if (i === current) location.hash = PROJECTS[i].id; else go(i, true);
}
canvas.addEventListener('pointerup', (e) => release(e, false));
canvas.addEventListener('pointercancel', (e) => release(e, true));
stage.addEventListener('pointermove', (e) => {
  if (still || e.pointerType !== 'mouse') return;
  const r = stage.getBoundingClientRect(); lean.tx = (e.clientX - r.left) / r.width * 2 - 1; lean.ty = (e.clientY - r.top) / r.height * 2 - 1;
});
stage.addEventListener('pointerleave', () => { lean.tx = lean.ty = 0; });
stage.querySelector('[data-prev]').addEventListener('click', () => go(Math.round(goal) - 1, true));
stage.querySelector('[data-next]').addEventListener('click', () => go(Math.round(goal) + 1, true));
document.querySelectorAll('#projects a').forEach((a, i) => a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') go(i, true); }));

new ResizeObserver(resize).observe(stage);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); stage.dataset.active = visible; wake(); }).observe(stage);
document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); });
show(0); resize(); stage.classList.add('ready');
