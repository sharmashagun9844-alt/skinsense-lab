// ===== 3D NEURON =====
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const canvas = document.getElementById("neuron");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const neuron = new THREE.Group();
scene.add(neuron);
scene.add(new THREE.HemisphereLight(0xbfefff, 0x3a0f3f, 1.6));
const key = new THREE.DirectionalLight(0xff8fa8, 2.5);
key.position.set(5, 6, 8);
scene.add(key);

const skin = new THREE.MeshStandardMaterial({ color: 0x8f7cf0, emissive: 0x2a1466, roughness: 0.35, metalness: 0.2 });
const sheath = new THREE.MeshStandardMaterial({ color: 0xff8fa8, emissive: 0x55142c, roughness: 0.3 });
const spark = new THREE.MeshBasicMaterial({ color: 0x9ff6ff });
const halo = new THREE.MeshBasicMaterial({ color: 0x7ee8f2, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
const ball = new THREE.SphereGeometry(1, 20, 20);
const paths = [];

function mesh(geometry, material, position, size = 1) {
  const m = new THREE.Mesh(geometry, material);
  m.position.copy(position); m.scale.setScalar(size); neuron.add(m);
  return m;
}
// A branch that gets thinner towards its tip
function branch(curve, from, to) {
  const tube = new THREE.TubeGeometry(curve, 20, 1, 8, false);
  const p = tube.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= 20; i++) {
    const centre = curve.getPointAt(i / 20), radius = from + (to - from) * i / 20;
    for (let j = 0; j <= 8; j++) {
      const k = i * 9 + j;
      v.fromBufferAttribute(p, k).sub(centre).multiplyScalar(radius).add(centre);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  mesh(tube, skin, new THREE.Vector3());
}
// Fixed "random" numbers, so the neuron looks the same on every visit
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const jitter = s => new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(s);

function grow(start, direction, length, radius, depth) {
  const end = start.clone().addScaledVector(direction, length).add(jitter(length * 0.4));
  const bend = start.clone().lerp(end, 0.5).add(jitter(length * 0.6));
  const curve = new THREE.QuadraticBezierCurve3(start, bend, end);
  branch(curve, radius, radius * 0.55);
  if (depth === 2) paths.push(curve);
  if (depth > 0)
    for (let i = 0; i < 2; i++)
      grow(end, direction.clone().add(jitter(1.5)).normalize(), length * 0.72, radius * 0.55, depth - 1);
  else mesh(ball, spark, end, 0.07);
}

// Cell body with a glowing nucleus
const body = new THREE.IcosahedronGeometry(1.15, 4);
const bp = body.attributes.position, v = new THREE.Vector3();
for (let i = 0; i < bp.count; i++) {
  v.fromBufferAttribute(bp, i);
  v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 4) * Math.sin(v.y * 4 + 1) * Math.sin(v.z * 4 + 2));
  bp.setXYZ(i, v.x, v.y, v.z);
}
body.computeVertexNormals();
mesh(body, new THREE.MeshStandardMaterial({ color: 0x9d86ff, emissive: 0x2a1466, roughness: 0.3, transparent: true, opacity: 0.72 }), new THREE.Vector3());
mesh(ball, spark, new THREE.Vector3(), 0.45);
const glow = mesh(ball, halo, new THREE.Vector3(), 0.75);

// Dendrites (input branches)
for (const d of [[-1, 0.9, 0.2], [0.2, 1, -0.3], [1, 0.7, 0.3], [-1, -0.1, -0.5], [-0.7, -0.4, 0.8], [0.9, 0.1, -0.8], [-0.2, 0.5, 1]]) {
  const dir = new THREE.Vector3(...d).normalize();
  grow(dir.clone().multiplyScalar(0.9), dir, 1.7, 0.27, 2);
}
// Axon (output fibre) with its myelin coating and end branches
const tip = new THREE.Vector3(1.5, -4.8, 0);
const axon = new THREE.CatmullRomCurve3([new THREE.Vector3(0.2, -0.9, 0), new THREE.Vector3(-0.3, -2.3, 0.4), new THREE.Vector3(0.6, -3.6, -0.3), tip]);
branch(axon, 0.24, 0.14);
paths.push(axon, axon, axon);
const capsule = new THREE.CapsuleGeometry(0.29, 0.42, 6, 14);
for (let i = 0; i < 4; i++) {
  const t = 0.2 + i * 0.21;
  const m = mesh(capsule, sheath, axon.getPointAt(t));
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axon.getTangentAt(t));
}
for (const d of [[-1, -0.6, 0.3], [0.2, -1, 0.4], [1, -0.4, -0.3]])
  grow(tip, new THREE.Vector3(...d).normalize(), 0.9, 0.13, 1);

// Signals travelling along the branches
const signals = paths.map((curve, i) => {
  const dot = mesh(ball, spark, curve.getPoint(0), 0.1);
  dot.add(new THREE.Mesh(ball, halo));
  dot.children[0].scale.setScalar(2.6);
  return { curve, dot, offset: (i * 0.37) % 1 };
});
neuron.position.y = 0.6;

// Drag to rotate
let angle = 0, tilt = 0, dragging = null;
canvas.addEventListener("pointerdown", e => { dragging = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", e => {
  if (!dragging) return;
  angle += (e.clientX - dragging[0]) * 0.01;
  tilt = Math.max(-0.7, Math.min(0.7, tilt + (e.clientY - dragging[1]) * 0.005));
  dragging = [e.clientX, e.clientY];
  draw();
});
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => dragging = null);

function draw() {
  neuron.rotation.set(tilt, angle, 0);
  renderer.render(scene, camera);
}
new ResizeObserver(() => {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.position.z = 15.5 / Math.min(1, camera.aspect * 1.1);
  camera.updateProjectionMatrix();
  draw();
}).observe(canvas);

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let last = 0, travel = 0;
  renderer.setAnimationLoop(time => {
    const step = Math.min((time - last) / 1000, 0.05);
    last = time;
    // Signals speed up while a photo is being analysed
    travel += step * (document.body.classList.contains("busy") ? 1.6 : 0.3);
    if (!dragging) angle += step * 0.18;
    for (const s of signals) s.dot.position.copy(s.curve.getPoint((travel + s.offset) % 1));
    glow.scale.setScalar(0.75 + Math.sin(time / 500) * 0.08);
    draw();
  });
}
