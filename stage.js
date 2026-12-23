// 첫 화면 전체를 쓰는 3D 장면. 스크롤하면 프로젝트가 차례로 앞으로 나온다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const tour = document.getElementById('tour'), stage = document.getElementById('stage');
const canvas = stage.querySelector('canvas'), label = stage.querySelector('.stage-label');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT = '"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';

// 배경 가장자리, 배경 가운데 빛, 강조색
const LOOK = [
  ['#05080f', '#23385f', '#ffe08a'], ['#05081a', '#2b4688', '#7fa6ff'], ['#0a0714', '#48357c', '#c39bff'],
  ['#050b0a', '#28493f', '#7fe0b4'], ['#04090d', '#1f4860', '#4fc3f7'],
].map((c) => c.map((x) => new THREE.Color(x)));
const rows = [...document.querySelectorAll('#projects a')];
const PROJECTS = rows.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('b').textContent, text: a.querySelector('span').firstChild.textContent, meta: a.querySelector('small').textContent }));
const N = PROJECTS.length, STEP = Math.PI * 2 / N, RING = 5.4;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const lerp = THREE.MathUtils.lerp;

const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#060b18', 9, 19);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.42;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(30, 1, 2, 60);
camera.layers.enable(1);                       // 1번 층은 바닥에 비치지 않는다

const key = new THREE.DirectionalLight('#fff3e0', 1.75);
key.position.set(-4, 8, RING + 6); key.target.position.set(0, 1, RING);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3, near: 1, far: 20 });
key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
const rimL = new THREE.SpotLight('#fff', 80, 16, 0.7, 0.8), rimR = new THREE.SpotLight('#fff', 80, 16, 0.7, 0.8);
rimL.position.set(-5, 4, RING - 4); rimR.position.set(5, 3.4, RING - 4);
rimL.target.position.set(0, 1.2, RING); rimR.target.position.set(0, 1.2, RING);
scene.add(key, key.target, rimL, rimL.target, rimR, rimR.target);

/* 배경과 비치는 바닥 */
const edge = { value: LOOK[0][0].clone() }, glow = { value: LOOK[0][1].clone() };
const BACK = 'uniform vec3 uEdge, uGlow; vec3 back(vec2 s){ float d = length((s - vec2(.5, .6)) * vec2(1.15, 1.)); return mix(uEdge, uGlow, pow(1. - smoothstep(0., .78, d), 1.7)); }';
const backdrop = new THREE.Mesh(new THREE.SphereGeometry(32, 32, 16), new THREE.ShaderMaterial({
  uniforms: { uEdge: edge, uGlow: glow }, side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec4 c; void main(){ c = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = c; }',
  fragmentShader: `varying vec4 c; ${BACK} void main(){ gl_FragColor = vec4(back(c.xy / c.w * .5 + .5), 1.); }`,
}));
backdrop.layers.set(1); backdrop.renderOrder = -1; scene.add(backdrop);

const floor = new Reflector(new THREE.CircleGeometry(26, 64), {
  textureWidth: 1024, textureHeight: 1024, clipBias: 0.002,
  shader: {
    name: 'WetFloor',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uEdge: edge, uGlow: glow, uSpots: { value: Array.from({ length: N }, () => new THREE.Vector3()) } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUvP, c; varying vec3 w; void main(){ vUvP = textureMatrix * vec4(position, 1.); w = (modelMatrix * vec4(position, 1.)).xyz; c = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = c; }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uSpots[${N}]; varying vec4 vUvP, c; varying vec3 w; ${BACK}
      void main(){
        vec2 u = vUvP.xy / vUvP.w; float away = w.z - ${RING.toFixed(1)};
        float r = .0012 + .0085 * smoothstep(.2, 3.4, away); vec3 m = vec3(0.);
        for (int i = 0; i < 20; i++) { float f = float(i), a = f * 2.39996; m += min(texture2D(tDiffuse, u + vec2(cos(a), sin(a) * 1.5) * r * sqrt((f + .5) / 20.)).rgb, vec3(1.1)); }
        m /= 20.; float shade = 1.;
        for (int i = 0; i < ${N}; i++) shade *= 1. - .55 * exp(-pow(length(w.xz - uSpots[i].xy) / 1.75, 4.)) * uSpots[i].z;
        float near = smoothstep(-9., 3., w.z);
        gl_FragColor = vec4(back(c.xy / c.w * .5 + .5) * mix(1., .5, near) * shade + m * .5 * (1. - smoothstep(.3, 4.2, away)), 1.);
      }`,
  },
});
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.06; scene.add(floor);
Object.assign(floor.material.uniforms, { uEdge: edge, uGlow: glow });
const mirror = floor.onBeforeRender;               // 배경, 먼지, 큰 글자는 바닥에 비추지 않는다
floor.onBeforeRender = (r, s, c) => { c.layers.disable(1); mirror.call(floor, r, s, c); c.layers.enable(1); };
const spots = floor.material.uniforms.uSpots.value;

const DUST = 170, dustGeo = new THREE.BufferGeometry(), dustPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) dustPos.set([(Math.random() - 0.5) * 16, Math.random() * 6, Math.random() * 13 - 2], i * 3);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.028, color: '#fff', transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending }));
dust.layers.set(1); scene.add(dust);

/* 재료와 모양 */
const mat = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  frame: new THREE.MeshPhysicalMaterial({ color: '#33383f', roughness: 0.28, metalness: 0.9, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  alu: new THREE.MeshPhysicalMaterial({ color: '#aab0b9', roughness: 0.3, metalness: 0.95, clearcoat: 0.3 }),
  dark: mat('#111418', 0.55, 0.3), paper: mat('#f6f6f3', 0.85), mark: mat('#ffd83a', 0.5), blue: mat('#2f5bd0', 0.5), navy: mat('#1b3f9c', 0.5), gold: mat('#f3b645', 0.3, 0.85),
};
function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
function slab(w, h, d, r, bevel = 0.02, fine = true) {
  const g = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r), { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: fine ? 5 : 2, curveSegments: fine ? 18 : 5 });
  g.translate(0, 0, -(d - bevel * 2) / 2); return g;
}
const loader = new THREE.TextureLoader();
let screens = [];                               // 지금 만드는 모형의 화면들. 옆에 있을 때 어둡게 한다
function drawn(w, h, paint) {                   // 글자나 무늬를 그려 넣은 그림
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function screen(files, w, h, r) {                // 여러 장이면 번갈아 보여준다
  const g = new THREE.ShapeGeometry(rounded(w, h, r), 18), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const maps = [files].flat().map((f) => { const t = loader.load(`images/${f}.webp`, wake); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; });
  const box = new THREE.Group(), a = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: maps[0], color: '#fff' }));
  const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: maps[1] || maps[0], color: '#fff', transparent: true, opacity: 0 })); b.position.z = 0.005; b.visible = maps.length > 1;
  box.add(a, b);
  screens.push((v) => { a.material.color.setScalar(v); b.material.color.setScalar(v); });
  box.userData.cycle = (t) => {
    if (maps.length < 2) return; const k = Math.floor(t / 5.5), f = smooth((t / 5.5 - k - 0.8) / 0.2);
    a.material.map = maps[k % maps.length]; b.material.map = maps[(k + 1) % maps.length]; b.material.opacity = f;
  };
  return box;
}
function phone(file, ratio, w = 1.16) {
  const g = new THREE.Group(), h = w * ratio;
  g.add(mesh(slab(w + 0.09, h + 0.09, 0.12, 0.15, 0.028), M.frame));
  const s = screen(file, w, h, 0.12); s.position.z = 0.062; g.add(s);
  g.add(mesh(slab(0.42, 0.44, 0.05, 0.1), M.frame, 0.32, h / 2 - 0.34, -0.075));
  for (const [x, y] of [[0.23, 0.1], [0.41, -0.1]]) { const l = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 28), M.dark, x, h / 2 - 0.34 + y, -0.11); l.rotation.x = Math.PI / 2; g.add(l); }
  return g;
}

/* 프로젝트별 모형. f는 앞으로 나온 정도(0~1), t는 앞에 있는 동안 흐른 시간 */
let spread = 1;                                 // 세로 화면에서는 덜 펼친다
const builders = [
  function hub(g) {
    const base = mesh(slab(2.9, 1.9, 0.1, 0.13, 0.03), M.alu, 0, 0.08, 0.3); base.rotation.x = -Math.PI / 2; g.add(base);
    const bed = mesh(slab(2.56, 0.86, 0.012, 0.05, 0.004), M.dark, 0, 0.131, 0.02); bed.rotation.x = -Math.PI / 2; g.add(bed);
    const keys = new THREE.InstancedMesh(slab(0.17, 0.13, 0.025, 0.025, 0.008, false), mat('#2a2e35', 0.6), 70), o = new THREE.Object3D(); o.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 70; i++) { o.position.set((i % 14 - 6.5) * 0.18, 0.148, -0.3 + Math.floor(i / 14) * 0.16); o.updateMatrix(); keys.setMatrixAt(i, o.matrix); }
    const pad = mesh(slab(0.95, 0.52, 0.01, 0.05, 0.003), mat('#9aa0a9', 0.35, 0.9), 0, 0.132, 0.84); pad.rotation.x = -Math.PI / 2; g.add(keys, pad);
    const lid = new THREE.Group(); lid.position.set(0, 0.13, -0.62);
    lid.add(mesh(slab(2.9, 1.76, 0.07, 0.12, 0.025), M.alu, 0, 0.88, -0.004), mesh(slab(2.84, 1.7, 0.02, 0.1, 0.006), M.dark, 0, 0.88, 0.028));
    const s = screen(['knowledge-hub-search', 'knowledge-hub-documents', 'knowledge-hub-upload'], 2.7, 2.7 * 0.5625, 0.04); s.position.set(0, 0.9, 0.041); lid.add(s); g.add(lid);
    const TYPES = [['PDF', '#d9503f'], ['HWP', '#2f7dd1'], ['DOCX', '#2f5bd0'], ['XLSX', '#2c8a57'], ['PPTX', '#d9722e'], ['MD', '#4a5261']];
    const sheets = TYPES.map(([type, color], i) => {
      const p = new THREE.Group(); p.add(mesh(slab(0.66, 0.9, 0.018, 0.035, 0.005), M.paper));
      const map = drawn(330, 450, (x) => {
        x.fillStyle = '#f8f8f5'; x.fillRect(0, 0, 330, 450); x.fillStyle = color; x.font = `700 44px ${FONT}`; x.fillText(type, 32, 72);
        for (let k = 0; k < 8; k++) { if (k === 2 + i % 4) { x.fillStyle = '#ffdc4d'; x.fillRect(24, 102 + k * 40, 282, 32); } x.fillStyle = k === 2 + i % 4 ? '#3a3f49' : '#c6cbd3'; x.fillRect(32, 112 + k * 40, [262, 230, 250, 190, 262, 240, 258, 140][(k + i) % 8], 12); }
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.86), new THREE.MeshStandardMaterial({ map, roughness: 0.9 })); face.position.z = 0.014; face.receiveShadow = true; p.add(face);
      g.add(p); return p;
    });
    return (t, f) => {
      lid.rotation.x = lerp(Math.PI / 2 - 0.03, -0.24, smooth((f - 0.25) / 0.6)); s.userData.cycle(t);
      sheets.forEach((p, i) => {                 // 화면에서 나와 양옆에 자리 잡는다
        const k = smooth((f - 0.45 - i * 0.04) / 0.32), side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
        const x = spread < 1 ? [1.12, 0, 0.42][row] : [1.92, 2.42, 1.98][row], y = spread < 1 ? [2.18, 1, 2.42][row] : [2.02, 1.4, 0.82][row];
        p.position.set(side * x * k, 1 + (y - 1) * k + Math.sin(t * 0.9 + i * 1.9) * 0.045 + Math.sin(k * Math.PI) * 0.5, [-0.2, -0.75, 0.25][row] * (spread < 1 ? 2 : 1) * k);
        p.rotation.set(Math.sin(t * 0.6 + i) * 0.06, -side * (0.42 - row * 0.06) + (1 - k) * side * 3 + Math.sin(t * 0.5 + i) * 0.08, side * [-0.09, 0.05, 0.1][row]); p.scale.setScalar(Math.max(0.001, k * (spread < 1 ? 0.8 : 1))); p.visible = k > 0.01 && (spread === 1 || row !== 1);
      });
    };
  },
  function campus(g) {
    const r = 1688 / 780, main = phone('ask-campus-start', r), l = phone('ask-campus-home', r), q = phone('ask-campus-answer', r); g.add(l, q, main);
    const cap = new THREE.Group(), board = mesh(slab(1, 1, 0.06, 0.03, 0.015), M.blue, 0, 0.16, 0); board.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    const cord = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8), M.mark, 0.31, 0.21, 0); cord.rotation.z = Math.PI / 2;
    const tassel = new THREE.Group(); tassel.position.set(0.62, 0.21, 0);
    tassel.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 8), M.mark, 0, -0.12, 0), mesh(new THREE.ConeGeometry(0.06, 0.2, 20), M.mark, 0, -0.33, 0));
    cap.add(board, mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.26, 40), M.navy), mesh(new THREE.SphereGeometry(0.05, 20, 14), M.mark, 0, 0.22, 0), cord, tassel); g.add(cap);
    return (t, f) => {
      const k = smooth((f - 0.35) / 0.6), b = Math.sin(t * 1.1) * 0.03;
      main.position.set(0, 1.42 + b, 0.35 * k);
      l.position.set(-1.42 * k * spread, 1.36 - b, -0.25 * k); l.rotation.set(0, 0.42 * k, 0.05 * k);
      q.position.set(1.42 * k * spread, 1.36 - b, -0.25 * k); q.rotation.set(0, -0.42 * k, -0.05 * k);
      cap.scale.setScalar(0.82); cap.position.set(0.34, 2.8 + (1 - k) * 0.25 + b * 1.5, 0.3 * k); cap.rotation.set(0.24, -0.35 + Math.sin(t * 0.7) * 0.2 + (1 - k) * 3, -0.2);
      tassel.rotation.z = 0.12 + Math.sin(t * 2.2) * 0.22;
    };
  },
  function trip(g) {
    const r = 1150 / 530, main = phone('tripbudget-split', r), q = phone('tripbudget-confirm', r, 1); g.add(main, q);
    const RW = 1.12, RH = 2.5, geo = new THREE.PlaneGeometry(RW, RH, 10, 60), pos = geo.attributes.position, flat = pos.array.slice();
    const map = drawn(560, 1250, (x) => {
      x.fillStyle = '#fbf9f3'; x.fillRect(0, 0, 560, 1250); x.fillStyle = '#2b2733'; const mono = 'Consolas, "Courier New", monospace';
      const dash = (y) => { for (let i = 44; i < 516; i += 20) x.fillRect(i, y, 11, 3); }, pair = (a, b, y, f) => { x.font = f; x.textAlign = 'left'; x.fillText(a, 44, y); x.textAlign = 'right'; x.fillText(b, 516, y); };
      x.textAlign = 'center'; x.font = `700 50px ${mono}`; x.fillText('MAGARA RESTORAN', 280, 130); dash(190);
      [['KEBAP', '4 x 450', '1800'], ['EFES', '2 x 180', '360'], ['SU', '4 x 60', '240']].forEach(([n, c, v], i) => { const y = 270 + i * 140; pair(n, v, y, `700 46px ${mono}`); x.globalAlpha = 0.6; pair(c, 'TL', y + 48, `400 34px ${mono}`); x.globalAlpha = 1; });
      dash(690); x.fillStyle = '#ffdc4d'; x.fillRect(28, 736, 504, 92); x.fillStyle = '#2b2733'; pair('TOPLAM', '2400', 800, `700 58px ${mono}`); dash(880);
      for (let i = 0, a = 90; a < 470; i++) { const w = [4, 9, 4, 6, 12, 4, 7][i % 7]; x.fillRect(a, 940, w, 150); a += w + [6, 4, 9, 5][i % 4]; }
    });
    const slip = mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 })); slip.frustumCulled = false; g.add(slip);
    const PILE = [7, 7, 5, 5], TOTAL = 24, body = new THREE.CylinderGeometry(0.16, 0.16, 0.046, 48), coins = new THREE.InstancedMesh(body, M.gold, TOTAL), rims = new THREE.InstancedMesh(new THREE.TorusGeometry(0.146, 0.012, 8, 48).rotateX(Math.PI / 2).translate(0, 0.024, 0), M.gold, TOTAL), o = new THREE.Object3D();
    coins.castShadow = coins.receiveShadow = true; coins.frustumCulled = rims.frustumCulled = false; g.add(coins, rims);
    return (t, f) => {
      const k = smooth((f - 0.3) / 0.65), b = Math.sin(t * 1.1) * 0.03, open = smooth((f - 0.4) / 0.55);
      main.position.set(0.1 * k, 1.5 + b, -0.1); q.position.set(1.62 * k * spread, 1.36 - b, -0.5 * k); q.rotation.y = -0.42 * k;
      slip.position.set(-1.5 * k * (spread < 1 ? 0.72 : 1), 1.42 - b, spread < 1 ? 0.35 * k : -0.1 * k); slip.rotation.set(0, 0.36 * k, 0.05 * k); slip.scale.setScalar(spread < 1 ? 0.72 : 0.94); slip.visible = k > 0.02;
      for (let i = 0; i < pos.count; i++) {      // 말려 있던 종이가 위에서 아래로 풀린다
        const d = RH / 2 - flat[i * 3 + 1], end = RH * (0.16 + 0.84 * open) - 0.3, over = Math.max(0, d - end), R = 0.13 + over * 0.02, a = over / R;
        pos.setXYZ(i, flat[i * 3], RH / 2 - Math.min(d, end) - Math.sin(a) * R, Math.sin(d * 2.1 + t * 0.9) * 0.035 + (flat[i * 3] ** 2) * 0.12 + (1 - Math.cos(a)) * R);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
      let n = 0; PILE.forEach((c, j) => { for (let i = 0; i < c; i++, n++) { const d = smooth((f - 0.42 - i * 0.03 - j * 0.045) / 0.2); o.position.set((j - 1.5) * 0.44 + 0.1 + Math.sin(i * 2.3 + j) * 0.012, 0.025 + i * 0.05 + (1 - d) * 1.8, 1 + Math.cos(i * 1.7 + j) * 0.012 - Math.abs(j - 1.5) * 0.09); o.rotation.set((1 - d) * 3, 0, (1 - d) * 2); o.scale.setScalar(Math.max(0.001, Math.min(1, d * 3))); o.updateMatrix(); coins.setMatrixAt(n, o.matrix); rims.setMatrixAt(n, o.matrix); } });
      coins.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    };
  },
  function calendar(g) {
    const w = 2.8, h = w * 1152 / 1760;
    const head = new THREE.Group(); head.position.set(0, 1.94, -0.25); g.add(head);
    head.add(mesh(slab(w + 0.1, h + 0.1, 0.08, 0.07, 0.022), M.frame)); const s = screen('glass-calendar', w, h, 0.04); s.position.z = 0.043; head.add(s);
    const neck = mesh(slab(0.34, 1.3, 0.05, 0.03), M.alu, 0, 0.68, -0.5); neck.rotation.x = 0.24; const foot = mesh(slab(1.15, 0.82, 0.04, 0.06, 0.012), M.alu, 0, 0.05, -0.55); foot.rotation.x = -Math.PI / 2; g.add(neck, foot);
    const COL = 7, ROW = 5, box = slab(0.33, 0.33, 0.1, 0.05, 0.02, false), days = new THREE.InstancedMesh(box, new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15 }), COL * ROW), o = new THREE.Object3D();
    const tint = { 9: '#8257d8', 10: '#2f9e62', 11: '#2f9e62', 12: '#e06a3c', 17: '#e06a3c', 18: '#8257d8', 23: '#ffd83a', 30: '#3f78d8', 31: '#3f78d8', 32: '#3f78d8' }, cc = new THREE.Color();
    for (let i = 0; i < COL * ROW; i++) days.setColorAt(i, cc.set(tint[i] || '#b4bfba')); days.castShadow = days.receiveShadow = true; days.frustumCulled = false; g.add(days);
    const nums = Array.from({ length: COL * ROW }, (_, i) => {
      const d = i - 1; if (d < 1 || d > 31) return null;
      const map = drawn(128, 128, (x) => { x.fillStyle = tint[i] && tint[i] !== '#ffd83a' ? '#fff' : i % 7 === 0 ? '#c43d2b' : '#1d2a26'; x.font = `700 74px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d, 64, 69); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.matrixAutoUpdate = false; m.layers.set(1); g.add(m); return m;
    }), lift = new THREE.Matrix4().makeTranslation(0, 0, 0.056);
    return (t, f) => {
      head.rotation.y = Math.sin(t * 0.4) * 0.05;
      for (let i = 0; i < COL * ROW; i++) {      // 달력 칸이 물결치며 떠오른다
        const cx = i % COL - 3, r = Math.floor(i / COL), k = smooth((f - 0.35 - (Math.abs(cx) + r) * 0.035) / 0.35);
        o.position.set(cx * 0.385, 0.2 + (4 - r) * 0.168 + (1 - k) * 1.2 + Math.sin(t * 1.3 + cx * 0.6) * 0.022 * k + (tint[i] ? 0.02 * k : 0), 0.28 + r * 0.345);
        o.rotation.set(-Math.PI / 2 + 0.45 + (1 - k) * 2.4, 0, 0); o.scale.setScalar(Math.max(0.001, k)); o.updateMatrix(); days.setMatrixAt(i, o.matrix); if (nums[i]) { nums[i].matrix.multiplyMatrices(o.matrix, lift); nums[i].matrixWorldNeedsUpdate = true; nums[i].visible = k > 0.5; }
      }
      days.instanceMatrix.needsUpdate = true;
    };
  },
  function bot(g) {
    const w = 2.05, h = w * 512 / 481, sky = new THREE.MeshPhysicalMaterial({ color: '#2aa1dc', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }), bubble = new THREE.Group(); g.add(bubble);
    const body = rounded(w + 0.14, h + 0.14, 0.2); bubble.add(mesh(slab(w + 0.18, h + 0.18, 0.16, 0.2, 0.05), sky));
    const tail = new THREE.Shape(); tail.moveTo(-0.7, 0); tail.quadraticCurveTo(-0.72, -0.4, -1.12, -0.52); tail.quadraticCurveTo(-0.45, -0.5, -0.1, 0); tail.lineTo(-0.7, 0);
    const tg = new THREE.ExtrudeGeometry(tail, { depth: 0.06, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 5, curveSegments: 16 }); tg.translate(0, -h / 2 - 0.02, -0.03); bubble.add(mesh(tg, sky));
    const s = screen('trending-bot', w, h, 0.13); s.position.z = 0.082; bubble.add(s);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .5, -.38, .08, -.35, -.05, 0, -.3, 0, 0, .5, .05, 0, -.3, .38, .08, -.35, 0, 0, .5, -.05, 0, -.3, 0, -.2, -.32, 0, 0, .5, 0, -.2, -.32, .05, 0, -.3], 3)); geo.computeVertexNormals();
    const white = new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.6, flatShading: true });
    const planes = Array.from({ length: 4 }, (_, i) => { const p = mesh(geo, white); p.scale.setScalar(i ? 0.62 : 1); g.add(p); return p; });
    const LINE = 70, trails = planes.map(() => { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE * 3), 3)); const co = new Float32Array(LINE * 3); for (let i = 0; i < LINE; i++) { const v = (1 - i / LINE) ** 1.6; co.set([v * 0.5, v * 1.3, v * 1.7], i * 3); } lg.setAttribute('color', new THREE.BufferAttribute(co, 3)); const l = new THREE.Line(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); l.frustumCulled = false; g.add(l); return l; });
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    const at = (i, a, k, out) => out.set(Math.cos(a) * (1.8 + (i % 2) * 0.22) * (spread < 1 ? 0.8 : 1) * k, 1.62 - Math.sin(a) * (1.32 - (i % 2) * 0.1) * k, Math.sin(a) * (1.35 + (i % 2) * 0.2) * k);
    return (t, f) => {
      const k = smooth((f - 0.3) / 0.6); bubble.position.set(0, 1.72 + Math.sin(t * 1.2) * 0.045, 0); bubble.rotation.set(0, (1 - k) * -1.6 + Math.sin(t * 0.5) * 0.06, 0);
      planes.forEach((p, i) => {
        const a = i * Math.PI / 2 + t * 0.55; at(i, a, k, p.position); at(i, a + 0.05, k, v); g.localToWorld(q.copy(v)); p.lookAt(q); p.scale.setScalar((i ? 0.62 : 1) * (spread < 1 ? 0.65 : 1)); p.visible = trails[i].visible = k > 0.02;
        const arr = trails[i].geometry.attributes.position; for (let j = 0; j < LINE; j++) { at(i, a - 0.12 - j * 0.014, k, v); arr.setXYZ(j, v.x, v.y, v.z); } arr.needsUpdate = true;
      });
    };
  },
];

/* 뒤에 서는 큰 글자 */
function title(text) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); let size = 340;
  x.font = `700 ${size}px ${FONT}`; const m = x.measureText(text); c.width = Math.ceil(m.width) + 60; c.height = 430;
  x.font = `700 ${size}px ${FONT}`; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(text, 30, 225);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1, c.height / c.width), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0 })); p.position.set(0, 2.15, -2.3); p.layers.set(1); p.userData.ratio = c.height / c.width; return p;
}
await Promise.race([Promise.all(PROJECTS.map((p) => document.fonts.load(`700 340px ${FONT}`, p.name))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

const items = PROJECTS.map((p, i) => {
  const root = new THREE.Group(), model = new THREE.Group(), accent = LOOK[i][2];
  const disc = mesh(new THREE.CylinderGeometry(1.95, 2, 0.09, 96), new THREE.MeshPhysicalMaterial({ color: LOOK[i][1].clone().multiplyScalar(0.35), roughness: 0.38, metalness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.35 }), 0, 0, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.985, 0.008, 10, 160), new THREE.MeshBasicMaterial({ color: accent.clone(), fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.045;
  const word = title(p.name); root.add(disc, ring, word, model); model.position.y = 0.045; scene.add(root); screens = []; const tick = builders[i](model);
  return { root, screens, model, ring, word, accent, lum: accent.r * 0.21 + accent.g * 0.72 + accent.b * 0.07, tick, front: 0, time: 0 };
});

/* 화면 처리 */
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.26, 0.45, 1.2);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

/* 상태 */
let turn = 0, goal = 0, current = -1, intro = still ? 1 : 0, raf = 0, last = 0, visible = true, clock = 0;
let ratio = 1, slow = 0, count = 0, view = { z: 9, y: 2 };
const lean = { x: 0, y: 0, tx: 0, ty: 0 }, spin = { a: 0, v: 0, idle: 9 };
let drag = null;
const ticks = [...stage.querySelectorAll('.ticks button')];

function show(i) {
  if (i === current) return; current = i; const p = PROJECTS[i]; label.href = p.href;
  label.querySelector('b').textContent = p.name; label.querySelector('span').textContent = p.text; label.querySelector('small').textContent = p.meta;
  ticks.forEach((b, k) => b.toggleAttribute('aria-current', k === i));
}
function read() {                                // 스크롤 위치를 프로젝트 번호로 바꾼다. 프로젝트마다 잠시 머문다
  if (!still) { const r = tour.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight)) * (N - 1), i = Math.min(N - 2, Math.floor(p)); goal = i + smooth((p - i - 0.24) / 0.52); stage.classList.toggle('moved', p > 0.12); }
  show(Math.round(goal)); wake();
}
function go(i) {
  i = clamp(i, 0, N - 1); if (still) { goal = i; show(i); wake(); return; }
  const r = tour.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * i / (N - 1), behavior: 'smooth' });
}

function frame(now) {
  raf = 0; const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = now; clock += still ? 0 : dt;
  const ease = (k) => still ? 1 : 1 - Math.exp(-k * dt);
  turn += (goal - turn) * ease(6); intro = Math.min(1, intro + dt / 2.2);
  lean.x += (lean.tx - lean.x) * ease(3.5); lean.y += (lean.ty - lean.y) * ease(3.5);
  if (!drag) { spin.idle += dt; spin.a += spin.v * dt; spin.v *= Math.exp(-2.2 * dt); if (spin.idle > 1.1) { const home = Math.round(spin.a / (Math.PI * 2)) * Math.PI * 2; spin.a += (home - spin.a) * ease(2.6); } }
  const i0 = clamp(Math.floor(turn), 0, N - 1), i1 = Math.min(N - 1, i0 + 1), mix = turn - i0, open = smooth(intro * 1.25 - 0.1);
  edge.value.lerpColors(LOOK[i0][0], LOOK[i1][0], mix); glow.value.lerpColors(LOOK[i0][1], LOOK[i1][1], mix); glow.value.multiplyScalar(0.25 + 0.75 * open);
  scene.fog.color.copy(edge.value); rimL.color.lerpColors(LOOK[i0][2], LOOK[i1][2], mix); rimR.color.copy(rimL.color).lerp(glow.value, 0.35);
  items.forEach((it, i) => {
    const a = (i - turn) * STEP, off = Math.abs(i - turn), f = clamp(1 - off * 1.15) * open; it.front = f;
    it.root.visible = Math.cos(a) > -0.35; spots[i].set(Math.sin(a) * RING, Math.cos(a) * RING, it.root.visible ? 1 : 0); if (!it.root.visible) return;
    if (!still) it.time += dt * (0.15 + 0.85 * f);
    it.root.position.set(spots[i].x, 0, spots[i].y); it.root.rotation.y = Math.sin(a) * 0.75;
    it.model.rotation.y = lean.x * 0.22 * f + (i === current ? spin.a : 0) + (1 - open) * 1.2; it.model.scale.setScalar((0.86 + 0.14 * f) * view.size); for (const dim of it.screens) dim(0.3 + 0.7 * smooth(f * 1.4));
    it.ring.material.color.copy(it.accent).multiplyScalar((0.22 + 1.15 * f) / it.lum);
    it.word.material.opacity = smooth((f - 0.45) / 0.5) * 0.96; it.word.visible = it.word.material.opacity > 0.01; it.word.scale.setScalar(view.word(it.word.userData.ratio)); it.word.position.x = (i - turn) * 2.5 - lean.x * 0.25; it.word.position.y = view.word_y;
    it.root.updateWorldMatrix(true, true); it.tick(still ? 1.2 : it.time, f);
  });
  dust.rotation.y = clock * 0.012; dust.position.y = Math.sin(clock * 0.2) * 0.2;
  const pull = Math.sin(clamp(mix) * Math.PI) + (1 - open) * 1.6;
  camera.position.set(lean.x * 0.85, view.y - lean.y * 0.45 + pull * 0.55, RING + view.z + pull * 1.7); camera.lookAt(lean.x * 0.1, view.look, RING - 0.6);
  composer.render(dt);
  if (raw < 0.2 && intro === 1 && ++count && (slow += raw) && count === 50) { if (slow / 50 > 0.026 && (ratio > 0.8 || bloom.enabled)) { if (ratio > 1) ratio = Math.max(1, ratio * 0.75); else if (bloom.enabled) bloom.enabled = false; else ratio *= 0.85; resize(); } slow = count = 0; }
  if (!still || Math.abs(goal - turn) > 0.001 || drag || Math.abs(spin.v) > 0.01 || Math.abs(spin.a % (Math.PI * 2)) > 0.002) wake();
}
function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; const aspect = w / h, tan = Math.tan(Math.PI / 12);
  spread = aspect < 0.9 ? 0.62 : 1; view.z = Math.max(9.4, 3.5 / (2 * tan * aspect)); view.y = aspect < 0.9 ? 3 : 2.1; view.look = aspect < 0.9 ? 1.05 : 1.36;
  scene.fog.near = view.z + 0.6; scene.fog.far = view.z + 9.5;
  const wide = 2 * tan * (view.z + 2.3) * aspect * 0.9; view.word = (r) => Math.min(wide, 1.12 / r); view.word_y = aspect < 0.9 ? 3.75 : 3.28; view.size = aspect < 0.9 ? 1 : 0.88;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  floor.getRenderTarget().setSize(Math.round(Math.min(1400, w * ratio * 0.75)), Math.round(Math.min(1000, h * ratio * 0.75)));
  camera.aspect = aspect; camera.updateProjectionMatrix(); wake();
}

/* 끌면 맨 앞 모형이 돌아간다. 눌렀다 떼면 설명으로 간다 */
const ray = new THREE.Raycaster(), point = new THREE.Vector2();
const pick = (e) => { const r = canvas.getBoundingClientRect(); point.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(point, camera); for (const [i, it] of items.entries()) if (it.root.visible && ray.intersectObject(it.model, true).length) return i; return -1; };
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, last: e.clientX, time: e.timeStamp, moved: false }; spin.v = 0; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held'); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  const d = (e.clientX - drag.last) * 0.0085, s = Math.max(0.008, (e.timeStamp - drag.time) / 1000); if (drag.moved) { spin.a += d; spin.v = clamp(d / s, -9, 9); } drag.last = e.clientX; drag.time = e.timeStamp; wake();
});
function release(e, cancelled) {
  if (!drag) return; const d = drag; drag = null; spin.idle = 0; canvas.classList.remove('held'); if (e.timeStamp - d.time > 90) spin.v = 0; wake();
  if (d.moved || cancelled) return; const i = pick(e); if (i === current) location.hash = PROJECTS[i].href; else if (i >= 0) go(i);
}
canvas.addEventListener('pointerup', (e) => release(e, false)); canvas.addEventListener('pointercancel', (e) => release(e, true));
stage.addEventListener('pointermove', (e) => { if (still || e.pointerType !== 'mouse') return; lean.tx = e.clientX / innerWidth * 2 - 1; lean.ty = e.clientY / innerHeight * 2 - 1; });
stage.addEventListener('pointerleave', () => { lean.tx = lean.ty = 0; });
ticks.forEach((b, i) => b.addEventListener('click', () => go(i)));
addEventListener('scroll', read, { passive: true });

ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.75 : 2);
new ResizeObserver(() => { resize(); read(); }).observe(stage);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); stage.dataset.active = visible; wake(); }).observe(stage);
document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); });
resize(); read(); turn = goal; stage.classList.add('ready');
