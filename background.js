// ===== 3D BACKGROUND: NEURONS AND SKIN CELLS =====
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("bg"), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf4f7f8, 25, 75);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
camera.position.z = 40;
const world = new THREE.Group();
scene.add(world);
const random = s => (Math.random() - 0.5) * s;
const point = s => new THREE.Vector3(random(s * 2), random(s), random(s));

// Neurons: a glowing body with curved branches and travelling signals
const signals = [];
const lineMaterial = new THREE.LineBasicMaterial({ color: 0x0b6e75, transparent: true, opacity: 0.35 });
const ball = new THREE.SphereGeometry(1, 16, 16);
const glow = new THREE.MeshBasicMaterial({ color: 0x0b6e75 });
function add(geometry, material, position, size) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position); mesh.scale.setScalar(size); world.add(mesh);
  return mesh;
}
for (let n = 0; n < 14; n++) {
  const soma = point(34);
  add(ball, glow, soma, 0.4);
  for (let b = 0; b < 6; b++) {
    const end = soma.clone().add(point(8));
    const curve = new THREE.QuadraticBezierCurve3(soma, soma.clone().lerp(end, 0.5).add(point(4)), end);
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24)), lineMaterial));
    if (b < 2) signals.push({ curve, offset: Math.random(), mesh: add(ball, glow, soma, 0.15) });
  }
}
// Skin cells: soft pink shapes with a nucleus
scene.add(new THREE.HemisphereLight(0xffffff, 0x8aa5ad, 2.2));
const cell = new THREE.IcosahedronGeometry(1, 1);
const membrane = new THREE.MeshStandardMaterial({ color: 0x6f9ea8, transparent: true, opacity: 0.16, flatShading: true });
const nucleus = new THREE.MeshStandardMaterial({ color: 0x4a7c86 });
for (let i = 0; i < 26; i++) {
  const p = point(36), size = 1 + Math.random() * 1.8;
  add(cell, membrane, p, size);
  add(ball, nucleus, p, size * 0.28);
}

// Movement
let mouseX = 0, mouseY = 0;
addEventListener("pointermove", e => { mouseX = e.clientX / innerWidth - 0.5; mouseY = e.clientY / innerHeight - 0.5; });
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
addEventListener("resize", resize);
resize();
if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
  renderer.setAnimationLoop(time => {
    const t = time / 1000;
    world.rotation.y = Math.sin(t * 0.08) * 0.35 + mouseX * 0.3;
    world.rotation.x = mouseY * 0.2;
    for (const s of signals) s.mesh.position.copy(s.curve.getPoint((t * 0.25 + s.offset) % 1));
    renderer.render(scene, camera);
  });
