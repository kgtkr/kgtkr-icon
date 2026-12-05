import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CharacterBones } from "./pose";

export const enableBone = true;
export const debugBoneWeights: number | null = null; // ボーンウェイトの可視化デバッグ対象のインデックス

export const TextureKind = {
  normal: null,
  aa: null,
  ih: null,
  ou: null,
  ee: null,
  oh: null,
  blinkLeft: null,
  blinkRight: null,
  faceBase: null,
} as const;
export type TextureKind = keyof typeof TextureKind;
export const TextureKinds = Object.keys(TextureKind) as TextureKind[];
export const TextureKindToIndex: { [key in TextureKind]: number } = Object.fromEntries(
  TextureKinds.map((k, i) => [k, i])
) as { [key in TextureKind]: number };

export class Part {
  constructor(
    public name: string,
    public geometry: THREE.BufferGeometry,
    public material: THREE.Material | THREE.Material[],
    public position: THREE.Vector3,
    public children: Part[] = []
  ) {
    if (debugBoneWeights !== null) {
      this.material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        wireframe: true,
      });
      addBoneWeightVisualization(geometry);
    }
  }

  add(part: Part) {
    this.children.push(part);
  }

  private createMesh(meshes: THREE.SkinnedMesh[]): THREE.Mesh {
    const mesh = enableBone
      ? (() => {
          const mesh = new THREE.SkinnedMesh(this.geometry, this.material);
          // モーフターゲットが存在する場合、morphTargetInfluencesを初期化
          if (
            this.geometry.morphAttributes.position &&
            this.geometry.morphAttributes.position.length > 0
          ) {
            mesh.morphTargetInfluences = new Array(
              this.geometry.morphAttributes.position.length
            ).fill(0);
          }
          meshes.push(mesh);
          return mesh;
        })()
      : new THREE.Mesh(this.geometry, this.material);
    mesh.name = `${this.name}_mesh`;
    if (this.name === "head") {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
    } else {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    return mesh;
  }

  build(meshes: THREE.SkinnedMesh[]): THREE.Group {
    const group = new THREE.Group();
    group.position.copy(this.position);

    const mesh = this.createMesh(meshes);
    group.name = `${this.name}_group`;
    group.add(mesh);

    for (const child of this.children) {
      const childGroup = child.build(meshes);
      group.add(childGroup);
    }

    return group;
  }

  buildFlat(
    meshes: THREE.SkinnedMesh[],
    parentOffset: THREE.Vector3,
    targetGroup: THREE.Group,
    ignoreOwnPosition = false
  ): void {
    const offset = ignoreOwnPosition
      ? parentOffset.clone()
      : parentOffset.clone().add(this.position);

    this.geometry.translate(offset.x, offset.y, offset.z);

    const mesh = this.createMesh(meshes);
    targetGroup.add(mesh);

    for (const child of this.children) {
      child.buildFlat(meshes, offset, targetGroup, false);
    }
  }
}

export function createSphereCylinder({
  radiusTop,
  radiusBottom,
  height,
  sphereTop,
  sphereBottom,
}: {
  radiusTop: number;
  radiusBottom: number;
  height: number;
  sphereTop: boolean;
  sphereBottom: boolean;
}) {
  const topHeight = sphereTop ? radiusTop : 0;
  const bottomHeight = sphereBottom ? radiusBottom : 0;
  const cylinderHeight = Math.max(0, height - topHeight - bottomHeight);

  const points: THREE.Vector2[] = [];
  const segments = 16;

  // 1. Bottom sphere cap
  if (sphereBottom && bottomHeight > 0) {
    for (let i = 0; i <= segments; i++) {
      const theta = (Math.PI / 2) * (i / segments) - Math.PI / 2;
      const x = radiusBottom * Math.cos(theta);
      const y = radiusBottom + radiusBottom * Math.sin(theta);
      points.push(new THREE.Vector2(Math.max(0.0001, x), y));
    }
  } else {
    points.push(new THREE.Vector2(radiusBottom, 0));
  }

  // 2. Top sphere cap
  const topStartY = bottomHeight + cylinderHeight;
  if (sphereTop && topHeight > 0) {
    for (let i = 0; i <= segments; i++) {
      const theta = (Math.PI / 2) * (i / segments);
      const x = radiusTop * Math.cos(theta);
      const y = topStartY + radiusTop * Math.sin(theta);
      points.push(new THREE.Vector2(Math.max(0.0001, x), y));
    }
  } else {
    points.push(new THREE.Vector2(radiusTop, topStartY));
  }

  const latheSegments = 48;
  const geometry = new THREE.LatheGeometry(points, latheSegments);
  geometry.computeVertexNormals();

  // Recalculate UVs to be proportional to cumulative distance along the profile points
  const uvAttr = geometry.attributes.uv;
  if (uvAttr) {
    const N = points.length;
    const cumulativeDistance = new Float32Array(N);
    cumulativeDistance[0] = 0;
    for (let j = 1; j < N; j++) {
      cumulativeDistance[j] = cumulativeDistance[j - 1] + points[j].distanceTo(points[j - 1]);
    }
    const totalDistance = cumulativeDistance[N - 1];

    for (let i = 0; i <= latheSegments; i++) {
      const u = i / latheSegments;
      for (let j = 0; j < N; j++) {
        const v = totalDistance > 0 ? cumulativeDistance[j] / totalDistance : 0;
        const idx = i * N + j;
        uvAttr.setXY(idx, u, v);
      }
    }
    uvAttr.needsUpdate = true;
  }

  return geometry;
}

function addBoneWeightVisualization(geometry: THREE.BufferGeometry) {
  const vertexCount = geometry.attributes.position.count;
  const colors: number[] = [];
  const skinIndices = geometry.attributes.skinIndex.array as Uint16Array;
  const skinWeights = geometry.attributes.skinWeight.array as Float32Array;

  // 特定のボーンの影響範囲のみ表示
  for (let i = 0; i < vertexCount; i++) {
    let weight = 0;

    // この頂点が対象ボーンの影響を受けているかチェック
    for (let j = 0; j < 4; j++) {
      const boneIndex = skinIndices[i * 4 + j];
      if (boneIndex === debugBoneWeights) {
        weight = skinWeights[i * 4 + j];
        break;
      }
    }

    // ウェイトに応じて色を設定（赤＝強い影響、黒＝影響なし）
    const red = weight;
    const green = weight * 0.3; // 少し緑を混ぜて見やすく
    const blue = 0;

    colors.push(red, green, blue);
  }

  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  const r = t * t * (3 - 2 * t);
  return Math.max(0, Math.min(1, r));
}

export function createJacketCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1c1c20";
  ctx.fillRect(0, 0, 512, 512);

  const imgData = ctx.getImageData(0, 0, 512, 512);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  const numBands = 7;
  const bandH = 512 / numBands;
  for (let i = 0; i < numBands; i++) {
    const y1 = i * bandH;
    const y2 = y1 + bandH;

    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.22)");
    g.addColorStop(0.3, "rgba(255, 255, 255, 0.08)");
    g.addColorStop(0.8, "rgba(0, 0, 0, 0.35)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0.75)");
    ctx.fillStyle = g;
    ctx.fillRect(0, y1, 512, bandH);

    ctx.strokeStyle = "rgba(10, 10, 12, 0.95)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y2);
    ctx.lineTo(512, y2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y1 + 2);
    ctx.lineTo(512, y1 + 2);
    ctx.stroke();
  }

  const cx = 256;

  ctx.fillStyle = "#2d2d34";
  ctx.fillRect(cx - 12, 0, 24, 512);

  ctx.strokeStyle = "#b8bcc8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, 110);
  ctx.lineTo(cx, 512);
  ctx.stroke();

  ctx.strokeStyle = "#e2e6f0";
  ctx.lineWidth = 2;
  for (let y = 110; y < 512; y += 6) {
    ctx.beginPath();
    ctx.moveTo(cx - 7, y);
    ctx.lineTo(cx + 7, y);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(cx - 40, 0);
  ctx.lineTo(cx + 40, 0);
  ctx.lineTo(cx, 110);
  ctx.closePath();
  ctx.fillStyle = "#f8f9fa";
  ctx.fill();

  ctx.strokeStyle = "#d0d4de";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#151518";
  ctx.beginPath();
  ctx.moveTo(cx - 60, 0);
  ctx.lineTo(cx - 40, 0);
  ctx.lineTo(cx, 110);
  ctx.lineTo(cx - 20, 110);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 60, 0);
  ctx.lineTo(cx + 40, 0);
  ctx.lineTo(cx, 110);
  ctx.lineTo(cx + 20, 110);
  ctx.closePath();
  ctx.fill();

  return canvas;
}

export function createSleeveCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1c1c20";
  ctx.fillRect(0, 0, 512, 512);

  const numBands = 6;
  const bandH = 512 / numBands;
  for (let i = 0; i < numBands; i++) {
    const y1 = i * bandH;
    const y2 = y1 + bandH;

    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.2)");
    g.addColorStop(0.3, "rgba(255, 255, 255, 0.05)");
    g.addColorStop(0.85, "rgba(0, 0, 0, 0.3)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0.7)");
    ctx.fillStyle = g;
    ctx.fillRect(0, y1, 512, bandH);

    ctx.strokeStyle = "rgba(10, 10, 12, 0.9)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y2);
    ctx.lineTo(512, y2);
    ctx.stroke();
  }

  return canvas;
}

export function createJeansCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#2563eb";
  ctx.fillRect(0, 0, 512, 512);

  const imgData = ctx.getImageData(0, 0, 512, 512);
  const d = imgData.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4;
      const diagonal = (x + y) % 3 === 0 ? 16 : -16;
      const noise = (Math.random() - 0.5) * 12 + diagonal;
      d[idx] = Math.min(255, Math.max(0, d[idx] + noise));
      d[idx + 1] = Math.min(255, Math.max(0, d[idx + 1] + noise));
      d[idx + 2] = Math.min(255, Math.max(0, d[idx + 2] + noise));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const grad1 = ctx.createLinearGradient(128 - 70, 0, 128 + 70, 0);
  grad1.addColorStop(0, "rgba(255, 255, 255, 0)");
  grad1.addColorStop(0.5, "rgba(255, 255, 255, 0.28)");
  grad1.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad1;
  ctx.fillRect(128 - 70, 0, 140, 512);

  const grad2 = ctx.createLinearGradient(384 - 70, 0, 384 + 70, 0);
  grad2.addColorStop(0, "rgba(255, 255, 255, 0)");
  grad2.addColorStop(0.5, "rgba(255, 255, 255, 0.28)");
  grad2.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad2;
  ctx.fillRect(384 - 70, 0, 140, 512);

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 4]);

  [60, 68, 256 - 60, 256 - 68, 256 + 60, 256 + 68, 512 - 60, 512 - 68].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  });

  ctx.setLineDash([]);
  return canvas;
}

export function createSneakerCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ab9f91";
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#f3eee6";
  ctx.fillRect(0, 185, 256, 71);
  ctx.strokeStyle = "#c5beb4";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 185, 256, 71);

  ctx.beginPath();
  ctx.ellipse(128, 185, 65, 38, 0, 0, Math.PI);
  ctx.fillStyle = "#f3eee6";
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#e8e2d8";
  ctx.lineWidth = 4;
  for (let y = 50; y < 140; y += 22) {
    ctx.beginPath();
    ctx.moveTo(85, y);
    ctx.lineTo(171, y);
    ctx.stroke();
  }

  return canvas;
}

function drawEye(
  blink: boolean,
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  flip = false
) {
  g.save();
  g.translate(x, y);
  if (flip) {
    g.scale(-1, 1);
  }

  if (blink) {
    g.strokeStyle = "black";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0, -5, 12, 9, 0, Math.PI * (30 / 180), Math.PI * (150 / 180));
    g.stroke();
  } else {
    // 白目
    g.fillStyle = "white";
    g.beginPath();
    g.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2);
    g.fill();

    // 黒目
    g.fillStyle = "black";
    g.beginPath();
    g.ellipse(1, 0, 4.5, 5, 0, 0, Math.PI * 2);
    g.fill();

    // 上まぶた
    g.strokeStyle = "black";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0, 0.2, 9, 6, 0, Math.PI * (180 / 180), Math.PI * (360 / 180));
    g.stroke();

    // 下まぶた
    g.beginPath();
    g.ellipse(0, -0.2, 9, 6, 0, Math.PI * (0 / 180), Math.PI * (180 / 180));
    g.stroke();
  }

  g.restore();
}

export function createFaceTextureCanvas(kind: TextureKind) {
  const UP_SCALE = 4;
  const width = 256;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width * UP_SCALE;
  canvas.height = height * UP_SCALE;
  const g = canvas.getContext("2d")!;
  g.scale(UP_SCALE, UP_SCALE);

  g.fillStyle = "#ffe0c8";
  g.fillRect(0, 0, width, height);

  // 前髪（5本のMiiスタイルのギザギザ）
  g.fillStyle = "#141414";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 115);
  g.lineTo(50, 126);
  g.lineTo(70, 112);
  g.lineTo(95, 128);
  g.lineTo(112, 112);
  g.lineTo(128, 130);
  g.lineTo(144, 112);
  g.lineTo(162, 128);
  g.lineTo(182, 112);
  g.lineTo(206, 126);
  g.lineTo(256, 115);
  g.lineTo(256, 0);
  g.closePath();
  g.fill();

  // 後ろ髪
  g.fillStyle = "#141414";
  g.beginPath();
  g.ellipse(254, 80, 120, 80, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(-8, 80, 120, 80, 0, 0, Math.PI * 2);
  g.fill();

  // 眉毛
  g.strokeStyle = "#141414";
  g.lineWidth = 3.5;
  g.beginPath();
  g.ellipse(112, 134, 11, 5, -0.1, Math.PI * (190 / 180), Math.PI * (350 / 180));
  g.stroke();
  g.beginPath();
  g.ellipse(144, 134, 11, 5, 0.1, Math.PI * (190 / 180), Math.PI * (350 / 180));
  g.stroke();

  if (kind !== "faceBase") {
    // 口
    g.lineWidth = 3;
    g.strokeStyle = "#141414";

    if (kind === "aa") {
      g.fillStyle = "#141414";
      g.beginPath();
      g.ellipse(128, 190, 8, 12, 0, 0, Math.PI * 2);
      g.fill();
    } else if (kind === "ih") {
      g.beginPath();
      g.ellipse(128, 185, 8, 3, 0, 0, Math.PI * 2);
      g.fillStyle = "#141414";
      g.fill();
    } else if (kind === "ou") {
      g.beginPath();
      g.ellipse(128, 185, 12, 8, 0, 0, Math.PI * 2);
      g.fillStyle = "#141414";
      g.fill();
    } else if (kind === "ee") {
      g.beginPath();
      g.ellipse(128, 185, 12, 4, 0, 0, Math.PI * 2);
      g.fillStyle = "#141414";
      g.fill();
    } else if (kind === "oh") {
      g.beginPath();
      g.ellipse(128, 185, 8, 10, 0, 0, Math.PI * 2);
      g.fillStyle = "#141414";
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(118, 185);
      g.lineTo(138, 185);
      g.stroke();
    }

    drawEye(kind === "blinkRight", g, 113, 146);
    drawEye(kind === "blinkLeft", g, 143, 146, true);
  }

  // 鼻（L字フック形状）
  g.strokeStyle = "#141414";
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(125, 164);
  g.lineTo(125, 169);
  g.lineTo(130, 169);
  g.stroke();

  return canvas;
}

export function createFaceTextureAtlasCanvas() {
  const UP_SCALE = 4;
  const width = 256 * UP_SCALE;
  const h = 256 * UP_SCALE;
  const height = h * TextureKinds.length;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d")!;
  for (let i = 0; i < TextureKinds.length; i++) {
    const kind = TextureKinds[i];
    g.drawImage(createFaceTextureCanvas(kind), 0, i * h, width, h);
  }
  return canvas;
}

export function buildCharacterModel({
  useStandardMaterial = false,
  position,
  normalizeRoot = false,
}: {
  useStandardMaterial?: boolean;
  position?: THREE.Vector3;
  normalizeRoot?: boolean;
} = {}) {
  const bones: THREE.Bone[] = [];

  const jacketTexture = new THREE.CanvasTexture(createJacketCanvas());
  jacketTexture.colorSpace = THREE.SRGBColorSpace;
  jacketTexture.wrapS = THREE.RepeatWrapping;
  jacketTexture.wrapT = THREE.RepeatWrapping;
  jacketTexture.offset.set(0.50, 0);

  const sleeveTexture = new THREE.CanvasTexture(createSleeveCanvas());
  sleeveTexture.colorSpace = THREE.SRGBColorSpace;
  sleeveTexture.wrapS = THREE.RepeatWrapping;
  sleeveTexture.wrapT = THREE.RepeatWrapping;

  const jeansTexture = new THREE.CanvasTexture(createJeansCanvas());
  jeansTexture.colorSpace = THREE.SRGBColorSpace;
  jeansTexture.wrapS = THREE.RepeatWrapping;
  jeansTexture.wrapT = THREE.RepeatWrapping;
  jeansTexture.offset.set(0.25, 0);

  const sneakerTexture = new THREE.CanvasTexture(createSneakerCanvas());
  sneakerTexture.colorSpace = THREE.SRGBColorSpace;
  sneakerTexture.wrapS = THREE.RepeatWrapping;
  sneakerTexture.wrapT = THREE.RepeatWrapping;

  function addBone(bone: THREE.Bone): number {
    const idx = bones.length;
    bones.push(bone);
    return idx;
  }

  function createArm(namePrefix: "left" | "right") {
    const direction = { left: 1, right: -1 }[namePrefix];
    const color = 0x333333;

    const shoulderBone = new THREE.Bone();
    shoulderBone.name = `${namePrefix}Shoulder`;
    shoulderBone.position.set(0.05 * direction, 0, 0);
    const shoulderBoneIdx = addBone(shoulderBone);

    const upperBone = new THREE.Bone();
    upperBone.name = `${namePrefix}UpperArm`;
    upperBone.position.x = 0.1 * direction;
    shoulderBone.add(upperBone);
    const upperBoneIdx = addBone(upperBone);

    const lowerBone = new THREE.Bone();
    lowerBone.name = `${namePrefix}LowerArm`;
    lowerBone.position.set(0.2 * direction, 0, -0.01);
    upperBone.add(lowerBone);
    const lowerBoneIdx = addBone(lowerBone);

    const geometry = createSphereCylinder({
      radiusTop: 0.15 / 2,
      radiusBottom: 0.15 / 2,
      height: 0.5,
      sphereTop: true,
      sphereBottom: true,
    });
    geometry.rotateZ(direction * (Math.PI / 2));

    // skinIndices と skinWeights を設定
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const vertexCount = geometry.attributes.position.count;
    const position = geometry.attributes.position;
    for (let i = 0; i < vertexCount; i++) {
      const x = position.getX(i) * direction;
      const edge0 = -0.5;
      const edge1 = -0.3;
      const edge2 = 0.0;

      if (x < edge1) {
        skinIndices.push(shoulderBoneIdx, upperBoneIdx, 0, 0);
        const weight = smoothstep(edge0, edge1, x);
        skinWeights.push(1 - weight, weight, 0, 0);
      } else {
        skinIndices.push(upperBoneIdx, lowerBoneIdx, 0, 0);
        const weight = smoothstep(edge1, edge2, x);
        skinWeights.push(1 - weight, weight, 0, 0);
      }
    }

    geometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    geometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );

    const material = useStandardMaterial
      ? new THREE.MeshLambertMaterial({ map: sleeveTexture })
      : new THREE.MeshBasicMaterial({ map: sleeveTexture });

    return {
      part: new Part(
        `${namePrefix}Arm`,
        geometry,
        material,
        new THREE.Vector3(0.6 * direction, 0.2, 0)
      ),
      shoulderBone,
      upperBone,
      lowerBone,
    };
  }

  function createHand(namePrefix: "left" | "right") {
    const direction = { left: 1, right: -1 }[namePrefix];
    const color = 0xffdca6;
    const bone = new THREE.Bone();
    bone.name = `${namePrefix}Hand`;
    bone.position.set(direction * 0.3, 0, 0.01);
    const boneIdx = addBone(bone);

    const fingerDefs: Array<{
      names: [string, string, string];
      offsets: [
        [number, number, number],
        [number, number, number],
        [number, number, number]
      ];
    }> = [
      {
        names: [
          `${namePrefix}ThumbMetacarpal`,
          `${namePrefix}ThumbProximal`,
          `${namePrefix}ThumbDistal`,
        ],
        offsets: [
          [0.002 * direction, -0.01, 0.016],
          [0.033 * direction, -0.003, 0.033],
          [0.021 * direction, -0.002, 0.019],
        ],
      },
      {
        names: [
          `${namePrefix}IndexProximal`,
          `${namePrefix}IndexIntermediate`,
          `${namePrefix}IndexDistal`,
        ],
        offsets: [
          [0.064 * direction, 0.006, 0.025],
          [0.033 * direction, 0, 0.002],
          [0.02 * direction, 0, 0.001],
        ],
      },
      {
        names: [
          `${namePrefix}MiddleProximal`,
          `${namePrefix}MiddleIntermediate`,
          `${namePrefix}MiddleDistal`,
        ],
        offsets: [
          [0.066 * direction, 0.007, 0.008],
          [0.037 * direction, 0, 0.003],
          [0.023 * direction, 0, 0.001],
        ],
      },
      {
        names: [
          `${namePrefix}RingProximal`,
          `${namePrefix}RingIntermediate`,
          `${namePrefix}RingDistal`,
        ],
        offsets: [
          [0.067 * direction, 0.007, -0.008],
          [0.034 * direction, 0, 0.002],
          [0.02 * direction, 0, 0.001],
        ],
      },
      {
        names: [
          `${namePrefix}LittleProximal`,
          `${namePrefix}LittleIntermediate`,
          `${namePrefix}LittleDistal`,
        ],
        offsets: [
          [0.063 * direction, 0.007, -0.024],
          [0.031 * direction, 0, 0.002],
          [0.018 * direction, 0, 0.001],
        ],
      },
    ];

    for (const finger of fingerDefs) {
      let parentBone: THREE.Bone = bone;
      for (let i = 0; i < 3; i++) {
        const fBone = new THREE.Bone();
        fBone.name = finger.names[i];
        const [ox, oy, oz] = finger.offsets[i];
        fBone.position.set(ox, oy, oz);
        parentBone.add(fBone);
        addBone(fBone);
        parentBone = fBone;
      }
    }

    const geometry = new THREE.SphereGeometry(0.1, 16);

    // skinIndices と skinWeights を設定
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const vertexCount = geometry.attributes.position.count;
    for (let i = 0; i < vertexCount; i++) {
      skinIndices.push(boneIdx, 0, 0, 0);
      skinWeights.push(1, 0, 0, 0);
    }

    geometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    geometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );

    const material = useStandardMaterial
      ? new THREE.MeshLambertMaterial({ color })
      : new THREE.MeshBasicMaterial({ color });

    return {
      part: new Part(
        `${namePrefix}Hand`,
        geometry,
        material,
        new THREE.Vector3(0.1 * direction, 0, 0)
      ),
      bone,
    };
  }

  function createLeg(namePrefix: "left" | "right") {
    const direction = { left: 1, right: -1 }[namePrefix];

    const upperLegBone = new THREE.Bone();
    upperLegBone.name = `${namePrefix}UpperLeg`;
    upperLegBone.position.set(0.15 * direction, -0.05, 0);
    const upperLegBoneIdx = addBone(upperLegBone);

    const lowerLegBone = new THREE.Bone();
    lowerLegBone.name = `${namePrefix}LowerLeg`;
    lowerLegBone.position.set(0, -0.3, 0.01);
    upperLegBone.add(lowerLegBone);
    const lowerLegBoneIdx = addBone(lowerLegBone);

    const geometry = createSphereCylinder({
      radiusTop: 0.15 / 2,
      radiusBottom: 0.15 / 2,
      height: 0.5,
      sphereTop: true,
      sphereBottom: false,
    });

    const vertexCount = geometry.attributes.position.count;
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const position = geometry.attributes.position;
    for (let i = 0; i < vertexCount; i++) {
      skinIndices.push(upperLegBoneIdx, lowerLegBoneIdx, 0, 0);

      const y = position.getY(i);
      const threshold = 0.15;
      const centerY = 0.25;
      const edge0 = centerY - threshold;
      const edge1 = centerY + threshold;

      const weight = smoothstep(edge0, edge1, y);
      skinWeights.push(weight, 1 - weight, 0, 0);
    }
    geometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    geometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );
    geometry.translate(0, 0.05, 0);

    const bodyMaterial = useStandardMaterial
      ? new THREE.MeshLambertMaterial({ map: jeansTexture })
      : new THREE.MeshBasicMaterial({ map: jeansTexture });

    return {
      part: new Part(
        `${namePrefix}Leg`,
        geometry,
        bodyMaterial,
        new THREE.Vector3(0.15 * direction, -0.9, 0)
      ),
      upperLegBone,
      lowerLegBone,
    };
  }

  function createFoot(namePrefix: "left" | "right") {
    const direction = { left: 1, right: -1 }[namePrefix];

    const bone = new THREE.Bone();
    bone.name = `${namePrefix}Foot`;
    bone.position.set(0, -0.3, -0.01);
    const boneIdx = addBone(bone);

    const geometry = new THREE.BoxGeometry(0.2, 0.1, 0.3, 2, 2, 4);

    const posAttr = geometry.attributes.position;
    const uvAttr = geometry.attributes.uv;

    // 1. Map UVs based on face projections
    if (posAttr && uvAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);

        let u = 0.5;
        let v = 0.5;

        const eps = 0.001;
        if (Math.abs(y - 0.05) < eps) {
          // Top (+Y) - Laces/Upper
          u = 0.1 + ((x + 0.1) / 0.2) * 0.8;
          v = 0.45 + ((z + 0.15) / 0.3) * 0.35;
        } else if (Math.abs(y + 0.05) < eps) {
          // Bottom (-Y) - Sole
          u = (x + 0.1) / 0.2;
          v = ((z + 0.15) / 0.3) * 0.28;
        } else if (Math.abs(z - 0.15) < eps) {
          // Front (+Z) - Toe cap
          u = 0.1 + ((x + 0.1) / 0.2) * 0.8;
          v = ((y + 0.05) / 0.1) * 0.35;
        } else if (Math.abs(z + 0.15) < eps) {
          // Back (-Z) - Heel/Collar
          u = 0.1 + ((x + 0.1) / 0.2) * 0.8;
          v = ((y + 0.05) / 0.1) * 0.8;
        } else if (Math.abs(x - 0.1) < eps) {
          // Right (+X) - Side canvas
          u = (z + 0.15) / 0.3;
          v = ((y + 0.05) / 0.1) * 0.8;
        } else if (Math.abs(x + 0.1) < eps) {
          // Left (-X) - Side canvas
          u = (z + 0.15) / 0.3;
          v = ((y + 0.05) / 0.1) * 0.8;
        }

        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;
    }

    // 2. Apply organic/tapered deformations to the vertices to create a sneaker shape
    if (posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        let x = posAttr.getX(i);
        let y = posAttr.getY(i);
        let z = posAttr.getZ(i);

        // Toe taper (narrower front)
        if (z > 0) {
          const taperX = 1.0 - (z / 0.15) * 0.4;
          x *= taperX;

          // Curve sole upwards (toe spring)
          if (y < 0.02) {
            y += Math.pow(z / 0.15, 2.0) * 0.018;
          }
        }

        // Heel rounding
        if (z < 0) {
          const taperHeel = 1.0 - (Math.abs(z) / 0.15) * 0.15;
          x *= taperHeel;
        }

        // Slope collar down to toe cap
        if (y > 0) {
          if (z < -0.05) {
            y += 0.015; // heel collar
          } else if (z > 0.02) {
            y -= (z - 0.02) * 0.35; // slope to toe cap
          }
        }

        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }
    geometry.computeVertexNormals();

    const vertexCount = geometry.attributes.position.count;
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    for (let i = 0; i < vertexCount; i++) {
      skinIndices.push(boneIdx, 0, 0, 0);
      skinWeights.push(1, 0, 0, 0);
    }
    geometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    geometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );

    const material = useStandardMaterial
      ? new THREE.MeshLambertMaterial({ map: sneakerTexture })
      : new THREE.MeshBasicMaterial({ map: sneakerTexture });

    return {
      part: new Part(
        `${namePrefix}Foot`,
        geometry,
        material,
        new THREE.Vector3(0, 0, 0.05)
      ),
      bone,
    };
  }

  function createHead() {
    // 複数の表情テクスチャを作成

    // テクスチャアトラス生成: 上半分=normal, 下半分=aa
    const atlasTexture = new THREE.CanvasTexture(createFaceTextureAtlasCanvas());
    atlasTexture.colorSpace = THREE.SRGBColorSpace;
    atlasTexture.flipY = false;
    atlasTexture.magFilter = THREE.LinearFilter;
    atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    atlasTexture.generateMipmaps = true;

    const atlasTexture2 = new THREE.Texture(
      (() => {
        const c = createFaceTextureAtlasCanvas();
        const g = c.getContext("2d")!;
        g.fillStyle = "magenta";
        g.fillRect(0, 0, c.width, c.height);
        return c;
      })()
    );
    atlasTexture2.flipY = false;
    atlasTexture2.magFilter = THREE.LinearFilter;
    atlasTexture2.minFilter = THREE.LinearMipmapLinearFilter;
    atlasTexture2.generateMipmaps = true;



    const bone = new THREE.Bone();
    bone.name = "head";
    bone.position.set(0, 0.05, 0);
    const boneIdx = addBone(bone);

    const geometry = new THREE.SphereGeometry(0.36, 64, 64);
    
    // Apply egg-shaped taper (narrower chin at bottom, wider forehead at top)
    const positionAttr = geometry.attributes.position;
    for (let i = 0; i < positionAttr.count; i++) {
      const x = positionAttr.getX(i);
      const y = positionAttr.getY(i);
      const z = positionAttr.getZ(i);
      const normalizedY = y / 0.36; // Range ~[-1, 1]
      const factor = 1.0 + normalizedY * 0.08; // narrower chin, wider forehead
      positionAttr.setXYZ(i, x * factor, y, z * factor);
    }
    positionAttr.needsUpdate = true;
    geometry.computeVertexNormals();

    geometry.scale(1.0, 1.04, 0.98);
    geometry.rotateY((Math.PI / 2) * 3);

    for (let i = 0; i < geometry.attributes.uv.count; i++) {
      const u = geometry.attributes.uv.getX(i);
      const v = geometry.attributes.uv.getY(i);
      // 1 - vでflipY=falseに対応
      // さらにテクスチャ数で割ることで一部テクスチャを使う
      geometry.attributes.uv.setXY(i, u, (1 - v) / TextureKinds.length);
    }
    geometry.attributes.uv.needsUpdate = true;

    // 頂点を分類
    const uv = geometry.attributes.uv;
    const mouthVertexIndices: number[] = [];
    const leftEyeVertexIndices: number[] = [];
    const rightEyeVertexIndices: number[] = [];
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const u = uv.getX(i);
      const v = uv.getY(i);

      const vOriginal = v * TextureKinds.length;

      if (y < -0.1 && y > -0.3 && z > 0.1 && Math.abs(x) < 0.15) {
        mouthVertexIndices.push(i);
      } else if (0.38 < u && u < 0.49 && 0.54 < vOriginal && vOriginal < 0.62) {
        rightEyeVertexIndices.push(i);
      } else if (0.51 < u && u < 0.62 && 0.54 < vOriginal && vOriginal < 0.62) {
        leftEyeVertexIndices.push(i);
      }
    }

    // 口などのパーツを別のマテリアルで描画するために、ジオメトリをグループ分け
    geometry.clearGroups();
    const index = geometry.index;
    const faceCount = index
      ? index.count / 3
      : geometry.attributes.position.count / 3;

    const GROUP_FACE = 0;
    const GROUP_MOUTH = 1;
    const GROUP_LEFT_EYE = 2;
    const GROUP_RIGHT_EYE = 3;

    const faceIndices: number[] = [];
    const mouthIndices: number[] = [];
    const leftEyeIndices: number[] = [];
    const rightEyeIndices: number[] = [];

    for (let f = 0; f < faceCount; f++) {
      // 各三角形の頂点インデックス
      const i0 = index ? index.getX(f * 3) : f * 3;
      const i1 = index ? index.getX(f * 3 + 1) : f * 3 + 1;
      const i2 = index ? index.getX(f * 3 + 2) : f * 3 + 2;
      // 3頂点のうち2つ以上がxxxVertexIndicesに含まれていればそのパーツとみなす
      // TODO: 計算量
      const mouthCount = [i0, i1, i2].filter((i) =>
        mouthVertexIndices.includes(i)
      ).length;
      const leftEyeCount = [i0, i1, i2].filter((i) =>
        leftEyeVertexIndices.includes(i)
      ).length;
      const rightEyeCount = [i0, i1, i2].filter((i) =>
        rightEyeVertexIndices.includes(i)
      ).length;

      if (mouthCount >= 2) {
        mouthIndices.push(i0, i1, i2);
      } else if (leftEyeCount >= 2) {
        leftEyeIndices.push(i0, i1, i2);
      } else if (rightEyeCount >= 2) {
        rightEyeIndices.push(i0, i1, i2);
      } else {
        faceIndices.push(i0, i1, i2);
      }
    }

    // addGroupを行う
    const newIndices = new Uint32Array([
      ...faceIndices,
      ...mouthIndices,
      ...leftEyeIndices,
      ...rightEyeIndices,
    ]);
    geometry.setIndex(new THREE.BufferAttribute(newIndices, 1));
    let indexOffset = 0;
    geometry.addGroup(indexOffset, faceIndices.length, GROUP_FACE);
    indexOffset += faceIndices.length;
    geometry.addGroup(indexOffset, mouthIndices.length, GROUP_MOUTH);
    indexOffset += mouthIndices.length;
    geometry.addGroup(indexOffset, leftEyeIndices.length, GROUP_LEFT_EYE);
    indexOffset += leftEyeIndices.length;
    geometry.addGroup(indexOffset, rightEyeIndices.length, GROUP_RIGHT_EYE);

    /*
    // モーフターゲット用のジオメトリを作成（口を開いた状態）
    const aaGeometry = geometry.clone();
    const positions = aaGeometry.attributes.position;
    const positionsArray = positions.array as Float32Array;

    // 口の部分の頂点を変形（Y座標が低く、Z座標が前面の頂点を対象）
    for (let i = 0; i < positions.count; i++) {
      const x = positionsArray[i * 3];
      const y = positionsArray[i * 3 + 1];
      const z = positionsArray[i * 3 + 2];

      // 口の領域（顔の下部、前面）を判定
      if (y < -0.2 && y > -0.3 && z > 0.1 && Math.abs(x) < 0.15) {
        // 口を開く変形：下方向に移動
        positionsArray[i * 3 + 1] = y - 0.05; // Y座標を下げる
        // 口の奥行きも少し調整
        positionsArray[i * 3 + 2] = z - 0.02; // Z座標を少し後ろに
      }
    }
    aaGeometry.attributes.position.name = "aa";

    // モーフターゲットを設定
    geometry.morphAttributes.position = [aaGeometry.attributes.position];
    geometry.morphTargetsRelative = false;
    */

    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      skinIndices.push(boneIdx, 0, 0, 0);
      skinWeights.push(1, 0, 0, 0);
    }
    geometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    geometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );

    const createMat = (name: string) => {
      const mat = useStandardMaterial
        ? new THREE.MeshLambertMaterial({
            map: atlasTexture.clone(),
          })
        : new THREE.MeshBasicMaterial({
            map: atlasTexture.clone(),
          });
      mat.name = name;
      mat.map!.offset.set(0, 0);
      return mat;
    };

    const faceMaterial = createMat("headFaceMaterial");
    faceMaterial.map!.offset.set(
      0,
      TextureKindToIndex["faceBase"] * (1 / TextureKinds.length)
    );
    const mouthMaterial = createMat("headMouthMaterial");
    const leftEyeMaterial = createMat("headLeftEyeMaterial");
    const rightEyeMaterial = createMat("headRightEyeMaterial");

    // 口部分のUV切り替え用情報を返す
    return {
      part: new Part(
        "head",
        geometry,
        [faceMaterial, mouthMaterial, leftEyeMaterial, rightEyeMaterial],
        new THREE.Vector3(0, 0.65, 0)
      ),
      bone,
      faceMaterial,
      mouthMaterial,
      leftEyeMaterial,
      rightEyeMaterial,
      geometry,
      mouthVertexIndices,
      uv,
    };
  }

  function createBody() {
    const hipsBone = new THREE.Bone();
    hipsBone.name = "hips";
    hipsBone.position.set(0, normalizeRoot ? 0.7 : -0.3, 0);
    const hipsBoneIdx = addBone(hipsBone);

    const spineBone = new THREE.Bone();
    spineBone.name = "spine";
    spineBone.position.set(0, 0.1, 0);
    hipsBone.add(spineBone);
    const spineBoneIdx = addBone(spineBone);

    const chestBone = new THREE.Bone();
    chestBone.name = "chest";
    chestBone.position.set(0, 0.2, 0);
    spineBone.add(chestBone);
    const chestBoneIdx = addBone(chestBone);

    const upperChestBone = new THREE.Bone();
    upperChestBone.name = "upperChest";
    upperChestBone.position.set(0, 0.2, 0);
    chestBone.add(upperChestBone);
    const upperChestBoneIdx = addBone(upperChestBone);

    const neckBone = new THREE.Bone();
    neckBone.name = "neck";
    neckBone.position.set(0, 0.1, 0);
    upperChestBone.add(neckBone);
    const neckBoneIdx = addBone(neckBone);

    // 胴体メッシュ
    const bodyHeight = 0.8;
    const bodyGeometry = createSphereCylinder({
      radiusTop: 0.15,
      radiusBottom: 0.25,
      height: bodyHeight,
      sphereTop: true,
      sphereBottom: true,
    });

    const bodyOffsetY = -0.5;
    // TODO: ルートなのでtranslateなしで配置するのめんどくさい
    bodyGeometry.translate(0, bodyOffsetY, 0);

    const vertexCount = bodyGeometry.attributes.position.count;
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const position = bodyGeometry.attributes.position;
    for (let i = 0; i < vertexCount; i++) {
      const y = position.getY(i);

      const edge0 = bodyOffsetY;
      const edge1 = bodyOffsetY + bodyHeight * 0.1;
      const edge2 = bodyOffsetY + bodyHeight * 0.4;
      const edge3 = bodyOffsetY + bodyHeight * 0.8;
      const edge4 = bodyOffsetY + bodyHeight;
      if (y < edge1) {
        skinIndices.push(hipsBoneIdx, spineBoneIdx, 0, 0);
        const weight = smoothstep(edge0, edge1, y);
        skinWeights.push(1 - weight, weight, 0, 0);
      } else if (y < edge2) {
        skinIndices.push(spineBoneIdx, chestBoneIdx, 0, 0);
        const weight = smoothstep(edge1, edge2, y);
        skinWeights.push(1 - weight, weight, 0, 0);
      } else if (y < edge3) {
        skinIndices.push(chestBoneIdx, upperChestBoneIdx, 0, 0);
        const weight = smoothstep(edge2, edge3, y);
        skinWeights.push(1 - weight, weight, 0, 0);
      } else {
        skinIndices.push(upperChestBoneIdx, neckBoneIdx, 0, 0);
        const weight = smoothstep(edge3, edge4, y);
        skinWeights.push(1 - weight, weight, 0, 0);
      }
    }

    bodyGeometry.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(skinIndices, 4)
    );
    bodyGeometry.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeights, 4)
    );

    const bodyMaterial = useStandardMaterial
      ? new THREE.MeshLambertMaterial({ map: jacketTexture })
      : new THREE.MeshBasicMaterial({ map: jacketTexture });

    return {
      part: new Part(
        "body",
        bodyGeometry,
        bodyMaterial,
        new THREE.Vector3(0, -0.05, 0)
      ),
      neckBone,
      upperChestBone,
      hipsBone,
      spineBone,
      chestBone,
    };
  }

  const body = createBody();
  const head = createHead();
  const armL = createArm("left");
  const armR = createArm("right");
  const handL = createHand("left");
  const handR = createHand("right");

  body.part.add(head.part);
  body.neckBone.add(head.bone);
  body.upperChestBone.add(armL.shoulderBone);
  body.upperChestBone.add(armR.shoulderBone);

  body.part.add(armL.part);
  body.part.add(armR.part);

  armL.lowerBone.add(handL.bone);
  armR.lowerBone.add(handR.bone);
  armL.part.add(handL.part);
  armR.part.add(handR.part);

  const legL = createLeg("left");
  const legR = createLeg("right");

  body.hipsBone.add(legL.upperLegBone);
  body.hipsBone.add(legR.upperLegBone);
  body.part.add(legL.part);
  body.part.add(legR.part);

  const footL = createFoot("left");
  const footR = createFoot("right");

  legL.lowerLegBone.add(footL.bone);
  legR.lowerLegBone.add(footR.bone);
  legL.part.add(footL.part);
  legR.part.add(footR.part);

  const skeleton = new THREE.Skeleton(bones);
  console.log(skeleton);
  console.log(body.part);

  const meshes: THREE.SkinnedMesh[] = [];
  let model: THREE.Group;
  if (normalizeRoot) {
    model = new THREE.Group();
    model.name = "Root";
    body.part.buildFlat(meshes, new THREE.Vector3(0, 1.0, 0), model, true);
  } else {
    model = body.part.build(meshes);
    if (position) {
      model.position.copy(position);
    }
  }
  console.log(model);

  if (enableBone) {
    model.add(body.hipsBone);
    model.updateMatrixWorld(true);

    for (const m of meshes) {
      m.bind(skeleton);
    }
  }

  const characterBones: CharacterBones = {
    model,
    body,
    head,
    armL,
    armR,
    handL,
    handR,
    legL,
    legR,
    footL,
    footR,
  };

  return {
    model,
    bones,
    skeleton,
    meshes,
    head,
    armL,
    armR,
    handL,
    handR,
    body,
    legL,
    legR,
    footL,
    footR,
    characterBones,
  };
}
