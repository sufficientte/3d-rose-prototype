import * as THREE from 'https://unpkg.com/three@0.158.0/build/three.module.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.158.0/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'https://unpkg.com/three@0.158.0/examples/jsm/controls/OrbitControls.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(window.devicePixelRatio ? window.devicePixelRatio : 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020);

// Camera
const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 200);
camera.position.set(0, 0.8, 2.2);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.12;

// Lights
const hemi = new THREE.HemisphereLight(0xffffee, 0x111122, 0.6);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 0.9);
dir.position.set(5, 10, 7);
scene.add(dir);

// Ground subtle
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20,20), new THREE.MeshStandardMaterial({color:0x071018, roughness:1}));
ground.rotation.x = -Math.PI/2;
ground.position.y = -1.2;
scene.add(ground);

// Raycaster for interaction
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

// Group for rose
let roseGroup = new THREE.Group();
scene.add(roseGroup);

// === Petal Texture Generator ===
function createPetalTexture(hexColor = '#b3002d') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(size*0.45, size*0.35, size*0.05, size*0.5, size*0.5, size*0.9);
  g.addColorStop(0, hexColor);
  g.addColorStop(0.6, shadeColor(hexColor, -18));
  g.addColorStop(1, shadeColor(hexColor, -38));
  ctx.fillStyle = g;
  ctx.fillRect(0,0,size,size);

  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let i=0;i<22;i++){
    ctx.beginPath();
    const x = size*0.5 + (Math.random()-0.5)*size*0.1;
    ctx.moveTo(x, size*0.55);
    ctx.quadraticCurveTo(size*0.5, size*0.3 - Math.random()*size*0.2, Math.random()*size, 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function shadeColor(color, percent) {
  const num = parseInt(color.slice(1),16);
  let r = (num >> 16) + percent;
  let g = ((num >> 8) & 0x00FF) + percent;
  let b = (num & 0x0000FF) + percent;
  r = Math.max(Math.min(255, r), 0);
  g = Math.max(Math.min(255, g), 0);
  b = Math.max(Math.min(255, b), 0);
  return `rgb(${r},${g},${b})`;
}

let petalMaterial = new THREE.MeshPhysicalMaterial({
  color: 0xb3002d,
  roughness: 0.45,
  metalness: 0.02,
  clearcoat: 0.3,
  clearcoatRoughness: 0.2,
  reflectivity: 0.2,
  sheen: 0.5,
  sheenColor: new THREE.Color(0x330000),
});
petalMaterial.map = createPetalTexture('#b3002d');

const leafMaterial = new THREE.MeshStandardMaterial({color:0x2a6b2b, roughness:0.6, metalness:0.02});
const defaultMaterial = new THREE.MeshStandardMaterial({color:0xcccccc, roughness:0.9});

// Load GLB
const loader = new GLTFLoader();
loader.load('rose.glb', function(gltf){
  const root = gltf.scene || gltf.scenes[0];
  root.traverse( (child) => {
    if (child.isMesh) {
      const name = (child.name || '').toLowerCase();
      if (name.includes('petal') || name.includes('flower')) {
        child.material = petalMaterial.clone();
        child.material.map = createPetalTexture('#b3002d');
      } else if (name.includes('stem') || name.includes('leaf')) {
        child.material = leafMaterial.clone();
      } else {
        child.material = defaultMaterial.clone();
      }
    }
  });
  // center and scale
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(); box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z);
  const scale = 1.1 / maxDim;
  root.scale.setScalar(scale);
  box.setFromObject(root);
  box.getCenter(root.position).multiplyScalar(-1);

  roseGroup.add(root);
}, undefined, (err)=>console.error('GLTF load error', err));

// Resize
function resizeRendererToDisplaySize(renderer) {
  const canvas = renderer.domElement;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const needResize = canvas.width !== Math.floor(width * window.devicePixelRatio) || canvas.height !== Math.floor(height * window.devicePixelRatio);
  if (needResize) {
    renderer.setSize(width, height, false);
  }
  return needResize;
}

// Render loop
let clock = new THREE.Clock();
function render() {
  resizeRendererToDisplaySize(renderer);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

// Interactions
function onClick(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObject(roseGroup, true);
  if (intersects.length > 0) triggerClickAnimation(intersects[0].object);
}
renderer.domElement.addEventListener('pointerdown', onClick);

let animating = false;
function triggerClickAnimation(mesh) {
  if (animating) return;
  animating = true;
  const root = mesh.parent;
  const start = performance.now();
  const duration = 600;
  const initialScale = root.scale.clone();
  const targetScale = initialScale.clone().multiplyScalar(1.12);

  function step() {
    const now = performance.now();
    const p = Math.min(1, (now - start) / duration);
    root.scale.lerpVectors(initialScale, targetScale, (p<0.5)?(p/0.5):(1-(p-0.5)/0.5));
    if (p<1) requestAnimationFrame(step);
    else animating = false;
  }
  requestAnimationFrame(step);
}

// UI
document.getElementById('resetBtn').addEventListener('click', () => {
  roseGroup.rotation.set(0,0,0);
  roseGroup.scale.set(1,1,1);
  controls.reset();
});

document.getElementById('petalColor').addEventListener('input', (e) => {
  const hex = e.target.value;
  roseGroup.traverse((c) => {
    if (c.isMesh && c.material) {
      if (c.material.sheen !== undefined) {
        c.material.color = new THREE.Color(hex);
        c.material.map = createPetalTexture(hex);
        c.material.needsUpdate = true;
      }
    }
  });
});

window.addEventListener('resize', ()=>{
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
});
