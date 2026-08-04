import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildCharacterModel } from "./model";
import { createGearBackgroundTexture } from "./background";
import { applyProfileIconPose } from "./pose";

const scene = new THREE.Scene();
scene.background = createGearBackgroundTexture();

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

// Miiスタイルの自然なライティング
const mainLight = new THREE.DirectionalLight(0xfffaed, 1.6);
mainLight.position.set(1.5, 4, 3);
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0xdceeff, 0.7);
fillLight.position.set(-2, 2, 1);
scene.add(fillLight);

const hemiLight = new THREE.HemisphereLight(0xfff8ee, 0x444455, 0.9);
scene.add(hemiLight);

// 顔全体を明るく均一に照らす正面ソフトライト（顎下の陰影を除去し温かな肌色を表現）
const faceLight = new THREE.DirectionalLight(0xfff8ee, 1.8);
faceLight.position.set(0, 0.2, 4.0);
scene.add(faceLight);

const character = buildCharacterModel({ useStandardMaterial: true });
scene.add(character.model);

let isBoneAnimating = false;

function setIconCamera() {
  // 正面カメラ。頭部（左上）〜足元（右下）が正方形枠に綺麗に配置されるよう調整
  camera.position.set(0.05, 0.0, 2.05);
  controls.target.set(0.05, 0.0, 0);
  controls.update();
}

applyProfileIconPose(character.characterBones);
setIconCamera();

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const t = 2 * clock.elapsedTime;

  if (isBoneAnimating) {
    character.head.bone.rotation.z = Math.sin(t + 1.5) * 0.3;
    character.armL.upperBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
    character.armR.upperBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
    character.armL.lowerBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
    character.armR.lowerBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
    character.body.hipsBone.rotation.z = Math.sin(t + 2) * 0.3;
    character.legL.upperLegBone.rotation.x = Math.sin(t * 3) * 0.5;
    character.legR.upperLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
    character.legL.lowerLegBone.rotation.x = Math.sin(t * 3) * 0.5;
    character.legR.lowerLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
  } else {
    applyProfileIconPose(character.characterBones);
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

const exportIconBtn = document.getElementById("exportIconBtn");
exportIconBtn?.addEventListener("click", () => {
  const size = 1024;
  renderer.setSize(size, size, false);
  camera.aspect = 1;
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);

  const downloadLink = document.createElement("a");
  downloadLink.download = "kgtkr-icon.png";
  downloadLink.href = renderer.domElement.toDataURL("image/png");
  downloadLink.click();

  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

const resetCamBtn = document.getElementById("resetCamBtn");
resetCamBtn?.addEventListener("click", () => {
  setIconCamera();
});

const toggleAnimBtn = document.getElementById("toggleAnimBtn");
toggleAnimBtn?.addEventListener("click", () => {
  isBoneAnimating = !isBoneAnimating;
  if (!isBoneAnimating) {
    applyProfileIconPose(character.characterBones);
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
