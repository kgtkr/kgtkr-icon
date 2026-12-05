import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

export interface ExpressionMeta {
  key: "neutral" | "aa" | "ih" | "ou" | "ee" | "oh" | "blink" | "blinkLeft" | "blinkRight";
  title: string;
  badge: string;
  desc: string;
}

export interface ExpressionPreview extends ExpressionMeta {
  dataUrl: string;
}

export const EXPRESSION_LIST: ExpressionMeta[] = [
  { key: "neutral", title: "通常 (neutral)", badge: "neutral", desc: "デフォルト表情" },
  { key: "aa", title: "あ (aa)", badge: "aa", desc: "口を大きく開けた表情" },
  { key: "ih", title: "い (ih)", badge: "ih", desc: "横長に口を開けた表情" },
  { key: "ou", title: "う (ou)", badge: "ou", desc: "すぼめた口の表情" },
  { key: "ee", title: "え (ee)", badge: "ee", desc: "横に開いた口の表情" },
  { key: "oh", title: "お (oh)", badge: "oh", desc: "縦丸に開けた口の表情" },
  { key: "blink", title: "まばたき (blink)", badge: "blink", desc: "両目を閉じた表情" },
  {
    key: "blinkLeft",
    title: "左ウインク (blinkLeft)",
    badge: "blinkLeft",
    desc: "左目を閉じた表情",
  },
  {
    key: "blinkRight",
    title: "右ウインク (blinkRight)",
    badge: "blinkRight",
    desc: "右目を閉じた表情",
  },
];

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const stdMat = mat as THREE.MeshStandardMaterial;
        stdMat.map?.dispose();
        mat.dispose();
      }
    }
  });
}

export async function renderVRMExpressionPreviews(
  vrmUrl: string,
  options: { wireframe?: boolean } = {},
): Promise<ExpressionPreview[]> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  const gltf = await loader.loadAsync(vrmUrl);
  const vrm = gltf.userData.vrm as VRM;

  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.combineMorphs(vrm);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x999999);
  scene.add(gltf.scene);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(384, 384, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  let wireframeMaterial: THREE.MeshBasicMaterial | null = null;

  try {
    gltf.scene.updateMatrixWorld(true);

    let headObj: THREE.Object3D | null = null;
    const meshesToOverlay: THREE.Mesh[] = [];
    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshesToOverlay.push(obj);
        if (!headObj && obj.name.toLowerCase().includes("head")) {
          headObj = obj;
        }
      }
    });

    if (options.wireframe) {
      wireframeMaterial = new THREE.MeshBasicMaterial({
        color: 0x00ffaa,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      for (const mesh of meshesToOverlay) {
        if (mesh instanceof THREE.SkinnedMesh) {
          const wireMesh = new THREE.SkinnedMesh(mesh.geometry, wireframeMaterial);
          wireMesh.bind(mesh.skeleton, mesh.bindMatrix);
          wireMesh.frustumCulled = false;
          mesh.parent?.add(wireMesh);
        } else {
          const wireMesh = new THREE.Mesh(mesh.geometry, wireframeMaterial);
          wireMesh.position.copy(mesh.position);
          wireMesh.rotation.copy(mesh.rotation);
          wireMesh.scale.copy(mesh.scale);
          mesh.parent?.add(wireMesh);
        }
      }
    }

    const headBox = new THREE.Box3();
    if (headObj) {
      headBox.setFromObject(headObj);
    } else {
      const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
      const headPos = new THREE.Vector3(0, 1.55, 0);
      headNode?.getWorldPosition(headPos);
      headBox.setFromCenterAndSize(headPos, new THREE.Vector3(0.7, 0.85, 0.7));
    }

    const center = headBox.getCenter(new THREE.Vector3());
    const size = headBox.getSize(new THREE.Vector3());
    const fov = 36;
    const distance =
      (Math.max(size.x, size.y) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2))) * 1.25;

    const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 100);
    camera.position.set(center.x, center.y - 0.02, center.z + distance);
    camera.lookAt(center);

    const previews: ExpressionPreview[] = [];
    const manager = vrm.expressionManager;

    for (const expr of EXPRESSION_LIST) {
      if (manager) {
        for (const item of EXPRESSION_LIST) {
          if (item.key !== "neutral") {
            manager.setValue(item.key, 0);
          }
        }
        if (expr.key !== "neutral") {
          manager.setValue(expr.key, 1);
        }
      }

      vrm.update(0.016);
      renderer.render(scene, camera);

      previews.push({
        ...expr,
        dataUrl: renderer.domElement.toDataURL("image/png"),
      });
    }

    return previews;
  } finally {
    wireframeMaterial?.dispose();
    disposeObject3D(gltf.scene);
    renderer.dispose();
  }
}
