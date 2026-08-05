import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import {
  buildCharacterModel,
  TextureKinds,
  TextureKindToIndex,
} from "./model";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x999999);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.z = 3;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

const character = buildCharacterModel({ useStandardMaterial: false });
const { model, head, armL, armR, body, legL, legR, skeleton } = character;

model.position.add(new THREE.Vector3(0, 1, 0));
model.add(body.hipsBone);
model.updateMatrixWorld(true);

for (const m of character.meshes) {
  m.bind(skeleton);
}
scene.add(new THREE.SkeletonHelper(model));
scene.add(model);
scene.add(new THREE.GridHelper(10));

let clock = new THREE.Clock();
const boneAnimation = true;
let vrm: VRM | null = null;

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const t = 2 * clock.elapsedTime;

  if (vrm != null) {
    vrm.update(delta);

    if (Math.abs(Math.sin(t * 0.5)) > 0.2) {
      vrm.expressionManager!.setValue("aa", 0);
    } else {
      vrm.expressionManager!.setValue("aa", 1);
    }

    if (Math.abs(Math.sin(t * 0.5 + 1)) > 0.2) {
      vrm.expressionManager!.setValue("blinkLeft", 0);
    } else {
      vrm.expressionManager!.setValue("blinkLeft", 1);
    }

    if (Math.abs(Math.sin(t * 0.5 + 2)) > 0.2) {
      vrm.expressionManager!.setValue("blinkRight", 0);
    } else {
      vrm.expressionManager!.setValue("blinkRight", 1);
    }
  }

  if (boneAnimation) {
    head.bone.rotation.z = Math.sin(t + 1.5) * 0.3;
    armL.upperBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
    armR.upperBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;

    armL.lowerBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
    armR.lowerBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
    body.hipsBone.rotation.z = Math.sin(t + 2) * 0.3;

    legL.upperLegBone.rotation.x = Math.sin(t * 3) * 0.5;
    legR.upperLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;

    legL.lowerLegBone.rotation.x = Math.sin(t * 3) * 0.5;
    legR.lowerLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
  }

  controls.update();
  renderer.render(scene, camera);
}

const exporter = new GLTFExporter();

exporter.register((parser) => {
  let nodeCount = 0;
  const meshToNodeIndex = new Map<string, number>();
  let materialCount = 0;
  const materialToIndex = new Map<string, number>();

  return {
    writeNode: (obj, _node) => {
      if (obj instanceof THREE.Mesh) {
        meshToNodeIndex.set(obj.name, nodeCount);
      }
      nodeCount++;
    },
    writeMaterialAsync: async (material) => {
      materialToIndex.set(material.name, materialCount);
      materialCount++;
    },
    afterParse: (_input) => {
      parser.extensionsUsed["VRMC_vrm"] = true;
      const gltf = (parser as any).json;
      const nodeNameToIndex = new Map<string, number>();
      gltf.nodes.forEach((node: any, index: number) => {
        if (node.name) {
          nodeNameToIndex.set(node.name, index);
        }
      });

      const boneNames = [
        "hips",
        "spine",
        "chest",
        "upperChest",
        "neck",
        "head",
        "leftUpperLeg",
        "leftLowerLeg",
        "leftFoot",
        "rightUpperLeg",
        "rightLowerLeg",
        "rightFoot",
        "leftShoulder",
        "leftUpperArm",
        "leftLowerArm",
        "leftHand",
        "rightShoulder",
        "rightUpperArm",
        "rightLowerArm",
        "rightHand",
      ];
      const humanBones: any = {};
      boneNames.forEach((boneName) => {
        const nodeIndex = nodeNameToIndex.get(boneName);
        if (nodeIndex !== undefined) {
          humanBones[boneName] = { node: nodeIndex };
        } else {
          console.warn(`Bone "${boneName}" not found in the scene.`);
        }
      });

      console.log("Human bones:", humanBones);

      gltf.extensionsUsed = gltf.extensionsUsed || [];
      gltf.extensionsUsed.push("VRMC_vrm");
      gltf.extensions = gltf.extensions || {};
      gltf.extensions.VRMC_vrm = {
        specVersion: "1.0",
        meta: {
          name: "kgtkr",
          version: "1.0",
          authors: ["kgtkr"],
          licenseUrl: "https://vrm.dev/licenses/1.0/",
        },
        humanoid: {
          humanBones,
        },
        expressions: {
          preset: {
            aa: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.mouthMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["aa"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            ih: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.mouthMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["ih"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            ou: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.mouthMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["ou"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            ee: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.mouthMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["ee"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            oh: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.mouthMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["oh"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            blink: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.leftEyeMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["blinkLeft"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
                {
                  material: materialToIndex.get(head.rightEyeMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["blinkRight"] *
                      (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            blinkLeft: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.leftEyeMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["blinkLeft"] * (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
            blinkRight: {
              isBinary: true,
              overrideBlink: "none",
              overrideLookAt: "none",
              overrideMouth: "none",
              textureTransformBinds: [
                {
                  material: materialToIndex.get(head.rightEyeMaterial.name),
                  offset: [
                    0,
                    TextureKindToIndex["blinkRight"] *
                      (1 / TextureKinds.length),
                  ],
                  scale: [1, 1],
                },
              ],
            },
          },
        },
      };
      console.log("afterParse:", JSON.parse(JSON.stringify(gltf)));
    },
  };
});

exporter.parse(
  model,
  async (blb: any) => {
    const blob = new Blob([blb], {
      type: "application/octet-stream",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "kgtkr.vrm";

    animate();

    const exportBtn = document.getElementById("exportBtn")!;
    exportBtn?.addEventListener("click", () => {
      link.click();
    });

    // 正常に読み込めるかチェック
    const loader = new GLTFLoader();
    loader.register((parser) => {
      return new VRMLoaderPlugin(parser);
    });
    loader.load(
      link.href,
      (gltf) => {
        console.log(gltf.parser.json);
        vrm = gltf.userData.vrm as VRM;
        console.log(gltf);
        console.log(vrm);

        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        VRMUtils.combineMorphs(vrm);

        gltf.scene.position.x += 1;
        scene.add(gltf.scene);
      },
      (progress) => {},
      (error) => console.error(error)
    );
  },
  (error) => {
    console.error("An error occurred during export:", error);
  },
  { binary: true, includeCustomExtensions: true }
);
