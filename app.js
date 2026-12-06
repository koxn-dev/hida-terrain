import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const MODEL_URL = "https://github.com/koxn-dev/hida-terrain/releases/download/v1.0.0/3D.glb";
const MODEL_GZIP_URL = "https://github.com/koxn-dev/hida-terrain/releases/download/v1.0.0/3D.glb.gz";
const host = document.getElementById("canvasHost");
const loading = document.getElementById("loadingScreen");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("loadingPercent");
const errorScreen = document.getElementById("errorScreen");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1114);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100000);
camera.position.set(1, 1, 1);

// Limit rendering resolution on phones and lower-powered devices.
const compactDevice = window.matchMedia("(max-width: 650px)").matches || (navigator.hardwareConcurrency || 8) <= 4;
const renderer = new THREE.WebGLRenderer({
  antialias: !compactDevice,
  alpha: false,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compactDevice ? 1.2 : 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
host.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdce9dc, 0x34443b, 2));
const keyLight = new THREE.DirectionalLight(0xfff0d8, 2.5);
keyLight.position.set(-1, 2, 1.5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xa9c9c8, 1.25);
fillLight.position.set(1, 0.5, -1);
scene.add(fillLight);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.screenSpacePanning = true;
controls.autoRotateSpeed = 0.55;

const layers = { terrain: [], boundary: [], rivers: [], highways: [], mainroads: [], roads: [], labels: [], base: [] };
const materialEntries = [];
let initialCamera = null;
let initialTarget = null;

function classify(name = "") {
  if (name.includes("DEM メッシュ") || name.includes("3D地形")) return "terrain";
  if (name.includes("行政区域")) return "boundary";
  if (name.includes("河川")) return "rivers";
  if (name.includes("国道") || name.includes("主要地方道")) return "highways";
  if (name.includes("主要道路")) return "mainroads";
  if (name.includes("その他の道路")) return "roads";
  if (name.startsWith("地名:") || name.startsWith("地点:")) return "labels";
  if (name.includes("模型台座") || name.includes("模型タイトル")) return "base";
  return null;
}

function fitCamera(object) {
  const bounds = new THREE.Box3().setFromObject(object);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const distance = Math.max(Math.abs(maxDim / 2 / Math.tan(camera.fov * Math.PI / 360)) * 1.55, 1);
  camera.position.set(center.x + distance * 0.78, center.y + distance * 0.62, center.z + distance * 0.92);
  camera.near = Math.max(maxDim / 10000, 0.01);
  camera.far = Math.max(maxDim * 100, 1000);
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = Math.max(maxDim * 0.008, 0.1);
  controls.maxDistance = Math.max(maxDim * 8, 10);
  controls.update();
  initialCamera = camera.position.clone();
  initialTarget = center.clone();
}

function finishModelLoad(gltf) {
  const root = gltf.scene;
  scene.add(root);
  root.traverse((object) => {
    if (!object.isMesh) return;
    const layer = classify(object.name || "") || classify(object.parent?.name || "");
    if (layer) layers[layer].push(object);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materialEntries.push({ object, materials: materials.filter(Boolean) });
  });
  fitCamera(root);
  progressBar.style.width = "100%";
  progressText.textContent = "完了";
  loading.classList.add("hidden");
}

const loader = new GLTFLoader();

function loadOriginalModel() {
  progressText.textContent = "通常モデルを読み込み中...";
  loader.load(MODEL_URL, finishModelLoad, (event) => {
    if (event.total > 0) {
      const percent = Math.min(99, Math.round(event.loaded / event.total * 100));
      progressBar.style.width = percent + "%";
      progressText.textContent = percent + "%";
    } else {
      progressText.textContent = (event.loaded / 1048576).toFixed(1) + " MB 読み込み済み";
    }
  }, (error) => {
    console.error("GLB load failed:", error);
    loading.classList.add("hidden");
    errorScreen.classList.remove("hidden");
  });
}

async function loadCompressedModel() {
  if (!("DecompressionStream" in window)) {
    loadOriginalModel();
    return;
  }

  try {
    progressText.textContent = "圧縮モデルを確認中...";
    const response = await fetch(MODEL_GZIP_URL, { cache: "force-cache" });
    if (!response.ok || !response.body) {
      throw new Error("圧縮モデルがまだ公開されていません");
    }

    const total = Number(response.headers.get("content-length")) || 0;
    let loaded = 0;
    const progress = new TransformStream({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        if (total > 0) {
          const percent = Math.min(72, Math.round((loaded / total) * 72));
          progressBar.style.width = percent + "%";
          progressText.textContent = "圧縮データを取得中 " + Math.round((loaded / total) * 100) + "%";
        }
        controller.enqueue(chunk);
      }
    });

    const decompressedStream = response.body
      .pipeThrough(progress)
      .pipeThrough(new DecompressionStream("gzip"));

    progressText.textContent = "3Dデータを展開中...";
    const modelData = await new Response(decompressedStream).arrayBuffer();
    progressBar.style.width = "78%";
    progressText.textContent = "3Dモデルを構築中...";
    await new Promise((resolve) => requestAnimationFrame(resolve));

    await new Promise((resolve, reject) => {
      loader.parse(modelData, "", (gltf) => {
        finishModelLoad(gltf);
        resolve();
      }, reject);
    });
  } catch (error) {
    console.warn("Compressed model unavailable; using original GLB:", error);
    progressBar.style.width = "0%";
    loadOriginalModel();
  }
}

loadCompressedModel();

function resize() {
  const width = host.clientWidth || 1;
  const height = host.clientHeight || 1;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(host);
resize();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

document.querySelectorAll("[data-layer]").forEach((input) => {
  input.addEventListener("change", () => {
    (layers[input.dataset.layer] || []).forEach((object) => { object.visible = input.checked; });
  });
});
document.getElementById("allOnBtn").addEventListener("click", () => {
  document.querySelectorAll("[data-layer]").forEach((input) => {
    input.checked = true;
    (layers[input.dataset.layer] || []).forEach((object) => { object.visible = true; });
  });
});
document.getElementById("allOffBtn").addEventListener("click", () => {
  document.querySelectorAll("[data-layer]").forEach((input) => {
    input.checked = false;
    (layers[input.dataset.layer] || []).forEach((object) => { object.visible = false; });
  });
});
function setAutoRotate(enabled) {
  controls.autoRotate = enabled;
  document.getElementById("autoRotateSwitch").checked = enabled;
  document.getElementById("rotateBtn").classList.toggle("active", enabled);
}
document.getElementById("autoRotateSwitch").addEventListener("change", (event) => setAutoRotate(event.target.checked));
document.getElementById("rotateBtn").addEventListener("click", () => setAutoRotate(!controls.autoRotate));
document.getElementById("resetBtn").addEventListener("click", () => {
  if (!initialCamera || !initialTarget) return;
  camera.position.copy(initialCamera);
  controls.target.copy(initialTarget);
  controls.update();
});
document.getElementById("fullscreenBtn").addEventListener("click", async () => {
  const target = document.getElementById("viewport");
  try {
    if (!document.fullscreenElement) await target.requestFullscreen();
    else await document.exitFullscreen();
  } catch (error) { console.warn("Fullscreen unavailable", error); }
});
document.getElementById("wireframeSwitch").addEventListener("change", (event) => {
  const enabled = event.target.checked;
  materialEntries.forEach(({ materials }) => materials.forEach((material) => {
    if ("wireframe" in material) {
      material.wireframe = enabled;
      material.needsUpdate = true;
    }
  }));
});