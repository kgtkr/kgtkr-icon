import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { buildCharacterModel, TextureKinds, TextureKindToIndex } from "./model";
import { createGearBackgroundTexture } from "./background";
import { applyProfileIconPose } from "./pose";

export class ThreeViewer {
  private container: HTMLDivElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  // Lights
  private iconLightsGroup: THREE.Group;

  // Characters
  public exporterCharacter: ReturnType<typeof buildCharacterModel>;
  public iconCharacter: ReturnType<typeof buildCharacterModel>;

  // Helpers
  private gridHelper: THREE.GridHelper;
  private skeletonHelper: THREE.SkeletonHelper;

  // State
  private currentView: "exporter" | "icon" | "expressions" | "textures" = "exporter";
  private isBoneAnimating: boolean = false;
  private clock: THREE.Clock;
  private animationFrameId: number | null = null;

  // VRM Export
  private vrm: VRM | null = null;
  private gltfVrmScene: THREE.Group | null = null;
  private downloadUrl: string | null = null;
  private vrmUrlResolvers: Array<(url: string) => void> = [];
  private isVRMExported: boolean = false;

  private gearBackgroundTexture: THREE.CanvasTexture | null = null;

  constructor(container: HTMLDivElement) {
    this.container = container;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x999999);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      75,
      container.clientWidth / container.clientHeight,
      0.1,
      1000,
    );
    this.camera.position.set(0, 1.6, 3);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.0, 0);
    this.controls.update();

    // Lights
    this.iconLightsGroup = new THREE.Group();

    const mainLight = new THREE.DirectionalLight(0xfff9f0, 1.25);
    mainLight.position.set(1.5, 3.0, 4.0);
    this.iconLightsGroup.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0xffebd6, 0.55);
    fillLight.position.set(-2.0, -0.5, 2.5);
    this.iconLightsGroup.add(fillLight);

    const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xe8d0ba, 1.3);
    this.iconLightsGroup.add(hemiLight);

    const faceLight = new THREE.DirectionalLight(0xfff8ee, 0.6);
    faceLight.position.set(0.2, 0.4, 4.0);
    this.iconLightsGroup.add(faceLight);

    this.scene.add(this.iconLightsGroup);
    this.iconLightsGroup.visible = false;

    // Characters
    // 1. Exporter character (unlit)
    this.exporterCharacter = buildCharacterModel({
      useStandardMaterial: false,
      normalizeRoot: true,
    });
    this.scene.add(this.exporterCharacter.model);

    // Helpers
    this.gridHelper = new THREE.GridHelper(10);
    this.skeletonHelper = new THREE.SkeletonHelper(this.exporterCharacter.model);
    this.scene.add(this.gridHelper);
    this.scene.add(this.skeletonHelper);

    // 2. Icon character (lit)
    this.iconCharacter = buildCharacterModel({
      useStandardMaterial: true,
      position: new THREE.Vector3(0, 1, 0),
    });
    this.scene.add(this.iconCharacter.model);
    this.iconCharacter.model.visible = false;

    // Setup Exporter
    this.initVRMExporter();

    this.clock = new THREE.Clock();
    this.animate();

    window.addEventListener("resize", this.handleResize);
  }

  private initVRMExporter() {
    const exporter = new GLTFExporter();
    exporter.register((parser) => {
      let nodeCount = 0;
      const meshToNodeIndex = new Map<string, number>();
      const boneNameToNodeIndex = new Map<string, number>();
      let materialCount = 0;
      const materialToIndex = new Map<string, number>();

      return {
        writeNode: (obj) => {
          if (obj instanceof THREE.Mesh) {
            meshToNodeIndex.set(obj.name, nodeCount);
          } else if (obj instanceof THREE.Bone && obj.name) {
            boneNameToNodeIndex.set(obj.name, nodeCount);
          }
          nodeCount++;
        },
        writeMaterialAsync: async (material) => {
          materialToIndex.set(material.name, materialCount);
          materialCount++;
        },
        afterParse: () => {
          parser.extensionsUsed["VRMC_vrm"] = true;
          const gltf = (parser as any).json;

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
            "leftThumbMetacarpal",
            "leftThumbProximal",
            "leftThumbDistal",
            "leftIndexProximal",
            "leftIndexIntermediate",
            "leftIndexDistal",
            "leftMiddleProximal",
            "leftMiddleIntermediate",
            "leftMiddleDistal",
            "leftRingProximal",
            "leftRingIntermediate",
            "leftRingDistal",
            "leftLittleProximal",
            "leftLittleIntermediate",
            "leftLittleDistal",
            "rightThumbMetacarpal",
            "rightThumbProximal",
            "rightThumbDistal",
            "rightIndexProximal",
            "rightIndexIntermediate",
            "rightIndexDistal",
            "rightMiddleProximal",
            "rightMiddleIntermediate",
            "rightMiddleDistal",
            "rightRingProximal",
            "rightRingIntermediate",
            "rightRingDistal",
            "rightLittleProximal",
            "rightLittleIntermediate",
            "rightLittleDistal",
          ];
          const humanBones: any = {};
          boneNames.forEach((boneName) => {
            const nodeIndex = boneNameToNodeIndex.get(boneName);
            if (nodeIndex !== undefined) {
              humanBones[boneName] = { node: nodeIndex };
            }
          });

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
            humanoid: { humanBones },
            expressions: {
              preset: {
                aa: {
                  isBinary: true,
                  overrideBlink: "none",
                  overrideLookAt: "none",
                  overrideMouth: "none",
                  textureTransformBinds: [
                    {
                      material: materialToIndex.get(this.exporterCharacter.head.mouthMaterial.name),
                      offset: [0, TextureKindToIndex["aa"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(this.exporterCharacter.head.mouthMaterial.name),
                      offset: [0, TextureKindToIndex["ih"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(this.exporterCharacter.head.mouthMaterial.name),
                      offset: [0, TextureKindToIndex["ou"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(this.exporterCharacter.head.mouthMaterial.name),
                      offset: [0, TextureKindToIndex["ee"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(this.exporterCharacter.head.mouthMaterial.name),
                      offset: [0, TextureKindToIndex["oh"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(
                        this.exporterCharacter.head.leftEyeMaterial.name,
                      ),
                      offset: [0, TextureKindToIndex["blinkLeft"] * (1 / TextureKinds.length)],
                      scale: [1, 1],
                    },
                    {
                      material: materialToIndex.get(
                        this.exporterCharacter.head.rightEyeMaterial.name,
                      ),
                      offset: [0, TextureKindToIndex["blinkRight"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(
                        this.exporterCharacter.head.leftEyeMaterial.name,
                      ),
                      offset: [0, TextureKindToIndex["blinkLeft"] * (1 / TextureKinds.length)],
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
                      material: materialToIndex.get(
                        this.exporterCharacter.head.rightEyeMaterial.name,
                      ),
                      offset: [0, TextureKindToIndex["blinkRight"] * (1 / TextureKinds.length)],
                      scale: [1, 1],
                    },
                  ],
                },
              },
            },
          };
        },
      };
    });

    exporter.parse(
      this.exporterCharacter.model,
      async (blb: any) => {
        this.isVRMExported = true;
        const blob = new Blob([blb], { type: "application/octet-stream" });
        this.downloadUrl = URL.createObjectURL(blob);
        for (const resolve of this.vrmUrlResolvers) {
          resolve(this.downloadUrl);
        }
        this.vrmUrlResolvers = [];

        // Load testing VRM model in scene
        const loader = new GLTFLoader();
        loader.register((parser) => new VRMLoaderPlugin(parser));
        loader.load(
          this.downloadUrl,
          (gltf) => {
            this.vrm = gltf.userData.vrm as VRM;
            this.gltfVrmScene = gltf.scene;

            VRMUtils.removeUnnecessaryVertices(gltf.scene);
            VRMUtils.combineSkeletons(gltf.scene);
            VRMUtils.combineMorphs(this.vrm);

            gltf.scene.position.x += 1;
            this.scene.add(gltf.scene);

            // Apply visibility depending on tab
            gltf.scene.visible = this.currentView === "exporter";
          },
          undefined,
          (error) => console.error("Error loading test VRM:", error),
        );
      },
      (error) => console.error("An error occurred during export:", error),
      { binary: true, trs: true, includeCustomExtensions: true, onlyVisible: false },
    );
  }

  /** Resolves with the exported VRM blob URL once GLTFExporter completes. */
  public getVRMUrl(): Promise<string> {
    if (this.downloadUrl) {
      return Promise.resolve(this.downloadUrl);
    }
    return new Promise((resolve) => {
      this.vrmUrlResolvers.push(resolve);
    });
  }

  public switchView(target: "exporter" | "icon" | "expressions" | "textures") {
    this.currentView = target;

    // Reset icon pose when transitioning
    applyProfileIconPose(this.iconCharacter.characterBones);

    if (target === "exporter") {
      this.exporterCharacter.model.visible = !this.gltfVrmScene;
      if (this.gltfVrmScene) this.gltfVrmScene.visible = true;
      this.gridHelper.visible = true;
      this.skeletonHelper.visible = true;

      this.iconCharacter.model.visible = false;
      this.iconLightsGroup.visible = false;

      this.scene.background = new THREE.Color(0x999999);
      this.handleResize();
      this.setCameraForExporter();
    } else if (target === "icon") {
      delete this.renderer.domElement.dataset.iconReady;
      this.exporterCharacter.model.visible = false;
      if (this.gltfVrmScene) this.gltfVrmScene.visible = false;
      this.gridHelper.visible = false;
      this.skeletonHelper.visible = false;

      this.iconCharacter.model.visible = true;
      this.iconLightsGroup.visible = true;

      applyProfileIconPose(this.iconCharacter.characterBones);
      this.handleResize();
      this.setCameraForIcon();

      if (!this.gearBackgroundTexture) {
        this.gearBackgroundTexture = createGearBackgroundTexture();
      }
      this.scene.background = this.gearBackgroundTexture;
    }
  }

  public setBoneAnimating(animating: boolean) {
    this.isBoneAnimating = animating;
    if (!animating && this.currentView === "icon") {
      applyProfileIconPose(this.iconCharacter.characterBones);
    }
  }

  public resetIconCamera() {
    this.setCameraForIcon();
  }

  public triggerVRMDownload() {
    if (this.downloadUrl) {
      const link = document.createElement("a");
      link.href = this.downloadUrl;
      link.download = "kgtkr.vrm";
      link.click();
    } else {
      alert("VRM model is still preparing. Please wait a moment.");
    }
  }

  public triggerIconDownload() {
    this.renderer.render(this.scene, this.camera);
    const downloadLink = document.createElement("a");
    downloadLink.download = "kgtkr-icon.png";
    downloadLink.href = this.renderer.domElement.toDataURL("image/png");
    downloadLink.click();
  }

  private setCameraForExporter() {
    this.camera.position.set(0, 1.6, 3);
    this.controls.target.set(0, 1.0, 0);
    this.controls.update();
  }

  private setCameraForIcon() {
    this.camera.position.set(0.02, 0.05, 2.82);
    this.controls.target.set(0.02, 0.05, 0);
    this.controls.update();
  }

  private handleResize = () => {
    if (this.currentView === "icon") {
      this.camera.aspect = 1;
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(1024, 1024, false);
    } else {
      const width = this.container.clientWidth || 1;
      const height = this.container.clientHeight || 1;
      this.camera.aspect = width / height;
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    }
  };

  private animate = () => {
    this.animationFrameId = requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();
    const t = 2 * this.clock.elapsedTime;

    if (this.currentView === "exporter") {
      if (this.vrm != null) {
        this.vrm.update(delta);
        const isMouthOpen = Math.abs(Math.sin(t * 0.5)) <= 0.2;
        this.vrm.expressionManager!.setValue("aa", isMouthOpen ? 1 : 0);

        const isBlinkLeft = Math.abs(Math.sin(t * 0.5 + 1)) <= 0.2;
        this.vrm.expressionManager!.setValue("blinkLeft", isBlinkLeft ? 1 : 0);

        const isBlinkRight = Math.abs(Math.sin(t * 0.5 + 2)) <= 0.2;
        this.vrm.expressionManager!.setValue("blinkRight", isBlinkRight ? 1 : 0);
      }

      // Exporter sway (only after VRM export finishes so T-pose stays intact during parse)
      if (this.isVRMExported) {
        const headB = this.exporterCharacter.head.bone;
        const armL = this.exporterCharacter.armL;
        const armR = this.exporterCharacter.armR;
        const hips = this.exporterCharacter.body.hipsBone;
        const legL = this.exporterCharacter.legL;
        const legR = this.exporterCharacter.legR;

        headB.rotation.z = Math.sin(t + 1.5) * 0.3;
        armL.upperBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
        armR.upperBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
        armL.lowerBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
        armR.lowerBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
        hips.rotation.z = Math.sin(t + 2) * 0.3;
        legL.upperLegBone.rotation.x = Math.sin(t * 3) * 0.5;
        legR.upperLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
        legL.lowerLegBone.rotation.x = Math.sin(t * 3) * 0.5;
        legR.lowerLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
      }
    } else if (this.currentView === "icon") {
      if (this.isBoneAnimating) {
        const headB = this.iconCharacter.head.bone;
        const armL = this.iconCharacter.armL;
        const armR = this.iconCharacter.armR;
        const hips = this.iconCharacter.body.hipsBone;
        const legL = this.iconCharacter.legL;
        const legR = this.iconCharacter.legR;

        headB.rotation.z = Math.sin(t + 1.5) * 0.3;
        armL.upperBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
        armR.upperBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
        armL.lowerBone.rotation.z = -Math.abs(Math.sin(t)) * 0.7;
        armR.lowerBone.rotation.z = Math.abs(Math.sin(t)) * 0.7;
        hips.rotation.z = Math.sin(t + 2) * 0.3;
        legL.upperLegBone.rotation.x = Math.sin(t * 3) * 0.5;
        legR.upperLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
        legL.lowerLegBone.rotation.x = Math.sin(t * 3) * 0.5;
        legR.lowerLegBone.rotation.x = Math.sin(t * 3 + 1) * 0.5;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (this.currentView === "icon") {
      this.renderer.domElement.dataset.iconReady = "true";
    }
  };

  public dispose() {
    window.removeEventListener("resize", this.handleResize);
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
