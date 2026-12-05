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

export function createLatheFromProfile(points: THREE.Vector2[], latheSegments = 48) {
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

  // 2. Intermediate cylinder rings for smooth joint bending (e.g. knees)
  const topStartY = bottomHeight + cylinderHeight;
  const cylinderSteps = 16;
  if (cylinderHeight > 0) {
    for (let i = 1; i < cylinderSteps; i++) {
      const t = i / cylinderSteps;
      const r = radiusBottom + (radiusTop - radiusBottom) * t;
      const y = bottomHeight + cylinderHeight * t;
      points.push(new THREE.Vector2(r, y));
    }
  }

  // 3. Top sphere cap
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

  return createLatheFromProfile(points, 48);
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

  // Matte charcoal nylon puffer base
  ctx.fillStyle = "#202024";
  ctx.fillRect(0, 0, 512, 512);

  const imgData = ctx.getImageData(0, 0, 512, 512);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 8;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  // 6 horizontal quilted puffer bands
  const numBands = 6;
  const bandH = 512 / numBands;
  for (let i = 0; i < numBands; i++) {
    const y1 = i * bandH;
    const y2 = y1 + bandH;

    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.16)");
    g.addColorStop(0.35, "rgba(255, 255, 255, 0.06)");
    g.addColorStop(0.8, "rgba(0, 0, 0, 0.25)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, y1, 512, bandH);

    ctx.strokeStyle = "rgba(12, 12, 15, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y2);
    ctx.lineTo(512, y2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y1 + 2);
    ctx.lineTo(512, y1 + 2);
    ctx.stroke();
  }

  const cx = 256;

  // Slim dark zipper tape starting below the open V-collar (y = 165..512)
  ctx.fillStyle = "#18181c";
  ctx.fillRect(cx - 5, 165, 10, 347);

  // Fine silver zipper center track
  ctx.strokeStyle = "#b4b9c4";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, 165);
  ctx.lineTo(cx, 512);
  ctx.stroke();

  // Delicate alternating silver teeth
  ctx.strokeStyle = "#dfe3ec";
  ctx.lineWidth = 1.5;
  for (let y = 168; y < 512; y += 5) {
    const offset = ((y / 5) | 0) % 2 === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(cx - 4, y);
    ctx.lineTo(cx + 4, y + offset);
    ctx.stroke();
  }

  // White inner T-shirt V-opening extending onto upper chest
  ctx.beginPath();
  ctx.moveTo(cx - 52, 0);
  ctx.lineTo(cx - 34, 105);
  ctx.lineTo(cx, 165);
  ctx.lineTo(cx + 34, 105);
  ctx.lineTo(cx + 52, 0);
  ctx.closePath();
  ctx.fillStyle = "#f6f7f9";
  ctx.fill();

  // Subtle crew-neck rib shading on the white inner tee (y = 105..125)
  const teeRib = ctx.createLinearGradient(0, 102, 0, 128);
  teeRib.addColorStop(0, "rgba(180, 188, 200, 0.35)");
  teeRib.addColorStop(0.5, "rgba(255, 255, 255, 0.1)");
  teeRib.addColorStop(1, "rgba(180, 188, 200, 0.2)");
  ctx.fillStyle = teeRib;
  ctx.beginPath();
  ctx.ellipse(cx, 114, 34, 12, 0, 0, Math.PI);
  ctx.fill();

  ctx.strokeStyle = "#d4d8e2";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 34, 105);
  ctx.lineTo(cx, 165);
  ctx.lineTo(cx + 34, 105);
  ctx.stroke();

  // Folded-open jacket collar lapels flanking both sides of the white V-opening
  ctx.fillStyle = "#1a1a1f";
  ctx.beginPath();
  ctx.moveTo(cx - 52, 0);
  ctx.lineTo(cx - 72, 75);
  ctx.lineTo(cx - 24, 165);
  ctx.lineTo(cx, 165);
  ctx.lineTo(cx - 34, 105);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 52, 0);
  ctx.lineTo(cx + 72, 75);
  ctx.lineTo(cx + 24, 165);
  ctx.lineTo(cx, 165);
  ctx.lineTo(cx + 34, 105);
  ctx.closePath();
  ctx.fill();

  // Subtle highlight edge along the outer lapel folds
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 52, 0);
  ctx.lineTo(cx - 72, 75);
  ctx.lineTo(cx - 24, 165);
  ctx.moveTo(cx + 52, 0);
  ctx.lineTo(cx + 72, 75);
  ctx.lineTo(cx + 24, 165);
  ctx.stroke();

  // Small metallic zipper pull tab at top of zipper (cx, 165)
  ctx.fillStyle = "#cfd5e2";
  ctx.strokeStyle = "#6c7280";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - 4, 162, 8, 13, 2);
  ctx.fill();
  ctx.stroke();

  return canvas;
}

export function createSleeveCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#202024";
  ctx.fillRect(0, 0, 512, 512);

  const numBands = 5;
  const bandH = 512 / numBands;
  for (let i = 0; i < numBands; i++) {
    const y1 = i * bandH;
    const y2 = y1 + bandH;

    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.16)");
    g.addColorStop(0.35, "rgba(255, 255, 255, 0.05)");
    g.addColorStop(0.82, "rgba(0, 0, 0, 0.25)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, y1, 512, bandH);

    ctx.strokeStyle = "rgba(12, 12, 15, 0.82)";
    ctx.lineWidth = 3;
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

  // Classic indigo denim top (0..444)
  ctx.fillStyle = "#1d5fa8";
  ctx.fillRect(0, 0, 512, 444);

  const imgData = ctx.getImageData(0, 0, 512, 444);
  const d = imgData.data;
  for (let y = 0; y < 444; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4;
      const twill = (x + y) % 3 === 0 ? 10 : -8;
      const noise = (Math.random() - 0.5) * 10 + twill;
      d[idx] = Math.min(255, Math.max(0, d[idx] + noise));
      d[idx + 1] = Math.min(255, Math.max(0, d[idx + 1] + noise));
      d[idx + 2] = Math.min(255, Math.max(0, d[idx + 2] + noise));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Soft faded wash along front thighs/knees
  for (const cx of [128, 384]) {
    const grad = ctx.createLinearGradient(cx - 65, 0, cx + 65, 0);
    grad.addColorStop(0, "rgba(255, 255, 255, 0)");
    grad.addColorStop(0.5, "rgba(210, 230, 255, 0.22)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 65, 0, 130, 434);
  }

  // Subtle denim topstitching along side seams
  ctx.strokeStyle = "#6b93c2";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  [60, 256 - 60, 256 + 60, 512 - 60].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 434);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Folded indigo cuff (432..446) with light-blue lower rim highlight
  ctx.fillStyle = "#164d8c";
  ctx.fillRect(0, 432, 512, 14);
  ctx.strokeStyle = "#8cb4dc";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 444);
  ctx.lineTo(512, 444);
  ctx.stroke();

  // Compact warm medium-gray ribbed ankle sock (446..512)
  ctx.fillStyle = "#9b968f";
  ctx.fillRect(0, 446, 512, 66);
  const sockData = ctx.getImageData(0, 446, 512, 66);
  const sd = sockData.data;
  for (let y = 0; y < 66; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4;
      const rib = Math.sin(x * 0.7) * 5;
      const grain = (Math.random() - 0.5) * 6;
      const delta = rib + grain;
      sd[idx] = Math.min(255, Math.max(0, sd[idx] + delta));
      sd[idx + 1] = Math.min(255, Math.max(0, sd[idx + 1] + delta));
      sd[idx + 2] = Math.min(255, Math.max(0, sd[idx + 2] + delta));
    }
  }
  ctx.putImageData(sockData, 0, 446);

  // Subtle cuff shadow over top of sock
  const sockShadow = ctx.createLinearGradient(0, 446, 0, 458);
  sockShadow.addColorStop(0, "rgba(0, 0, 0, 0.28)");
  sockShadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = sockShadow;
  ctx.fillRect(0, 446, 512, 12);

  return canvas;
}

export function createSneakerCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // Clean warm cream / off-white upper
  ctx.fillStyle = "#f3ede3";
  ctx.fillRect(0, 0, 256, 256);

  // Subtle collar edge near top
  ctx.fillStyle = "#b0a89c";
  ctx.fillRect(0, 0, 256, 44);
  ctx.strokeStyle = "#9e9890";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(256, 44);
  ctx.stroke();

  // Subtle warm-taupe outsole rim at bottom
  ctx.fillStyle = "#c2b9ad";
  ctx.fillRect(0, 196, 256, 60);
  ctx.strokeStyle = "#a89f93";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 196);
  ctx.lineTo(256, 196);
  ctx.stroke();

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
    g.strokeStyle = "#111113";
    g.lineWidth = 2.8;
    g.lineCap = "round";
    g.beginPath();
    g.ellipse(0, -4, 9.5, 7, 0, Math.PI * (25 / 180), Math.PI * (155 / 180));
    g.stroke();
  } else {
    const rx = 8.0;
    const ry = 9.2;

    // Rounder Mii eye contour (closer to circular in 3D projection)
    const traceEyePath = () => {
      g.beginPath();
      g.moveTo(-rx, 0.4);
      g.bezierCurveTo(-rx * 0.58, -ry * 1.12, rx * 0.58, -ry * 1.12, rx, 0.4);
      g.bezierCurveTo(rx * 0.58, ry * 1.05, -rx * 0.58, ry * 1.05, -rx, 0.4);
      g.closePath();
    };

    // White sclera
    traceEyePath();
    g.fillStyle = "#ffffff";
    g.fill();

    // Clipped circular black iris/pupil (compensating equirectangular aspect ratio)
    g.save();
    traceEyePath();
    g.clip();
    g.fillStyle = "#111113";
    g.beginPath();
    g.ellipse(0.2, -0.6, 4.6, 7.4, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Upper eyelid (original lineWidth)
    g.strokeStyle = "#111113";
    g.lineWidth = 2.8;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(-rx, 0.4);
    g.bezierCurveTo(-rx * 0.58, -ry * 1.12, rx * 0.58, -ry * 1.12, rx, 0.4);
    g.stroke();

    // Lower eyelid (original lineWidth)
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(rx, 0.4);
    g.bezierCurveTo(rx * 0.58, ry * 1.05, -rx * 0.58, ry * 1.05, -rx, 0.4);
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

  // Bright warm cream-peach Mii skin base
  g.fillStyle = "#fff1cc";
  g.fillRect(0, 0, width, height);

  // Soft subtle warm peach radial cheek blush & lower-chin glow
  for (const cx of [99, 157]) {
    const blush = g.createRadialGradient(cx, 172, 2, cx, 172, 22);
    blush.addColorStop(0, "rgba(255, 168, 118, 0.26)");
    blush.addColorStop(1, "rgba(255, 168, 118, 0)");
    g.fillStyle = blush;
    g.fillRect(cx - 24, 148, 48, 48);
  }
  const chinWarmth = g.createRadialGradient(128, 210, 8, 128, 210, 48);
  chinWarmth.addColorStop(0, "rgba(255, 178, 122, 0.20)");
  chinWarmth.addColorStop(1, "rgba(255, 178, 122, 0)");
  g.fillStyle = chinWarmth;
  g.fillRect(70, 160, 116, 96);

  // Hair (#111113): 3-step transition from front bangs -> mid temple tier -> sideburn tier -> back hair
  g.fillStyle = "#111113";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 178);
  g.lineTo(66, 176);
  // Left step 3 (lower sideburn tier)
  g.lineTo(68, 154);
  g.lineTo(84, 154);
  // Left step 2 (mid temple tier)
  g.lineTo(84, 132);
  g.lineTo(95, 132);
  // Left step 1 (bangs edge)
  g.lineTo(95, 108);
  // 5 crisp jagged Mii bangs spikes across x = 95..161
  g.lineTo(101, 116);
  g.lineTo(107, 100);
  g.lineTo(114, 117);
  g.lineTo(120, 99);
  g.lineTo(127, 118);
  g.lineTo(134, 99);
  g.lineTo(140, 117);
  g.lineTo(147, 100);
  g.lineTo(154, 116);
  g.lineTo(161, 108);
  // Right step 2 (mid temple tier)
  g.lineTo(161, 132);
  g.lineTo(172, 132);
  // Right step 3 (lower sideburn tier)
  g.lineTo(172, 154);
  g.lineTo(188, 154);
  g.lineTo(190, 176);
  g.lineTo(256, 178);
  g.lineTo(256, 0);
  g.closePath();
  g.fill();

  // Eyebrows: clean curved black arcs slightly raised above thicker eyes
  g.strokeStyle = "#111113";
  g.lineWidth = 3.2;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(105, 124.5);
  g.quadraticCurveTo(112, 121.0, 119, 124.0);
  g.stroke();
  g.beginPath();
  g.moveTo(137, 124.0);
  g.quadraticCurveTo(144, 121.0, 151, 124.5);
  g.stroke();

  if (kind !== "faceBase") {
    // Mouth
    g.lineWidth = 3.2;
    g.lineCap = "round";
    g.strokeStyle = "#111113";

    if (kind === "aa") {
      g.fillStyle = "#111113";
      g.beginPath();
      g.ellipse(128, 176, 7.5, 10.5, 0, 0, Math.PI * 2);
      g.fill();
    } else if (kind === "ih") {
      g.beginPath();
      g.ellipse(128, 175, 7.5, 3, 0, 0, Math.PI * 2);
      g.fillStyle = "#111113";
      g.fill();
    } else if (kind === "ou") {
      g.beginPath();
      g.ellipse(128, 175, 10, 7.5, 0, 0, Math.PI * 2);
      g.fillStyle = "#111113";
      g.fill();
    } else if (kind === "ee") {
      g.beginPath();
      g.ellipse(128, 175, 11, 4, 0, 0, Math.PI * 2);
      g.fillStyle = "#111113";
      g.fill();
    } else if (kind === "oh") {
      g.beginPath();
      g.ellipse(128, 175, 7.5, 9, 0, 0, Math.PI * 2);
      g.fillStyle = "#111113";
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(119, 175);
      g.lineTo(137, 175);
      g.stroke();
    }

    drawEye(kind === "blinkRight", g, 112.5, 138);
    drawEye(kind === "blinkLeft", g, 143.5, 138, true);
  }

  // Nose (neat curved Mii J/hook nose)
  g.strokeStyle = "#111113";
  g.lineWidth = 2.8;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(126, 144);
  g.lineTo(126, 153);
  g.quadraticCurveTo(126, 156, 131.5, 155.5);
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

    const shoulderBone = new THREE.Bone();
    shoulderBone.name = `${namePrefix}Shoulder`;
    shoulderBone.position.set(0.06 * direction, 0, 0);
    const shoulderBoneIdx = addBone(shoulderBone);

    const upperBone = new THREE.Bone();
    upperBone.name = `${namePrefix}UpperArm`;
    upperBone.position.x = 0.09 * direction;
    shoulderBone.add(upperBone);
    const upperBoneIdx = addBone(upperBone);

    const lowerBone = new THREE.Bone();
    lowerBone.name = `${namePrefix}LowerArm`;
    lowerBone.position.set(0.21 * direction, 0, -0.01);
    upperBone.add(lowerBone);
    const lowerBoneIdx = addBone(lowerBone);

    // Slimmer puffer sleeve with 5 subtle 3D quilted ridges along height = 0.48
    const armHeight = 0.48;
    const armPoints: THREE.Vector2[] = [];
    const capSegs = 8;
    const rWrist = 0.072;
    const rShoulder = 0.082;
    for (let i = 0; i <= capSegs; i++) {
      const theta = (Math.PI / 2) * (i / capSegs) - Math.PI / 2;
      armPoints.push(
        new THREE.Vector2(Math.max(0.0001, rWrist * Math.cos(theta)), rWrist + rWrist * Math.sin(theta))
      );
    }
    const midStart = rWrist;
    const midEnd = armHeight - rShoulder;
    const midSteps = 32;
    for (let i = 1; i < midSteps; i++) {
      const t = i / midSteps;
      const y = midStart + (midEnd - midStart) * t;
      const baseR = rWrist + (rShoulder - rWrist) * t;
      const puff = 0.006 * Math.abs(Math.sin(t * 5 * Math.PI));
      armPoints.push(new THREE.Vector2(baseR + puff, y));
    }
    for (let i = 0; i <= capSegs; i++) {
      const theta = (Math.PI / 2) * (i / capSegs);
      armPoints.push(
        new THREE.Vector2(
          Math.max(0.0001, rShoulder * Math.cos(theta)),
          midEnd + rShoulder * Math.sin(theta)
        )
      );
    }
    const geometry = createLatheFromProfile(armPoints, 48);
    geometry.rotateZ(direction * (Math.PI / 2));

    // skinIndices と skinWeights を設定
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const vertexCount = geometry.attributes.position.count;
    const position = geometry.attributes.position;
    for (let i = 0; i < vertexCount; i++) {
      const x = position.getX(i) * direction;

      if (x < -0.32) {
        skinIndices.push(shoulderBoneIdx, upperBoneIdx, 0, 0);
        const weight = smoothstep(-0.48, -0.38, x);
        skinWeights.push(1 - weight, weight, 0, 0);
      } else {
        skinIndices.push(upperBoneIdx, lowerBoneIdx, 0, 0);
        const weight = smoothstep(-0.26, -0.16, x);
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
      ? new THREE.MeshStandardMaterial({ map: sleeveTexture, roughness: 0.58, metalness: 0.08 })
      : new THREE.MeshBasicMaterial({ map: sleeveTexture });

    return {
      part: new Part(
        `${namePrefix}Arm`,
        geometry,
        material,
        new THREE.Vector3(0.56 * direction, 0.14, 0)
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
    bone.position.set(direction * 0.21, 0, 0.01);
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

    const geometry = new THREE.SphereGeometry(0.08, 16);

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
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.02 })
      : new THREE.MeshBasicMaterial({ color });

    return {
      part: new Part(
        `${namePrefix}Hand`,
        geometry,
        material,
        new THREE.Vector3(0.05 * direction, 0, 0)
      ),
      bone,
    };
  }

  function createLeg(namePrefix: "left" | "right") {
    const direction = { left: 1, right: -1 }[namePrefix];

    const upperLegBone = new THREE.Bone();
    upperLegBone.name = `${namePrefix}UpperLeg`;
    upperLegBone.position.set(0.095 * direction, -0.02, 0);
    const upperLegBoneIdx = addBone(upperLegBone);

    const lowerLegBone = new THREE.Bone();
    lowerLegBone.name = `${namePrefix}LowerLeg`;
    lowerLegBone.position.set(0, -0.21, 0.01);
    upperLegBone.add(lowerLegBone);
    const lowerLegBoneIdx = addBone(lowerLegBone);

    const geometry = createSphereCylinder({
      radiusTop: 0.088,
      radiusBottom: 0.074,
      height: 0.46,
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
      const threshold = 0.06;
      const centerY = 0.18;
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
    geometry.translate(0, 0.03, 0);

    const bodyMaterial = useStandardMaterial
      ? new THREE.MeshStandardMaterial({ map: jeansTexture, roughness: 0.85, metalness: 0.02 })
      : new THREE.MeshBasicMaterial({ map: jeansTexture });

    return {
      part: new Part(
        `${namePrefix}Leg`,
        geometry,
        bodyMaterial,
        new THREE.Vector3(0.095 * direction, -0.74, 0)
      ),
      upperLegBone,
      lowerLegBone,
    };
  }

  function createFoot(namePrefix: "left" | "right") {
    const bone = new THREE.Bone();
    bone.name = `${namePrefix}Foot`;
    bone.position.set(0, -0.21, -0.01);
    const boneIdx = addBone(bone);

    // Rounded plump slip-on Mii sneaker built from subdivided SphereGeometry
    const geometry = new THREE.SphereGeometry(0.10, 24, 18);

    const posAttr = geometry.attributes.position;
    const uvAttr = geometry.attributes.uv;

    if (posAttr && uvAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        let x = posAttr.getX(i);
        let y = posAttr.getY(i);
        let z = posAttr.getZ(i);

        const nx = x / 0.10;
        const ny = y / 0.10;
        const nz = z / 0.10;

        // Flatten bottom sole
        if (ny < -0.25) {
          y = -0.045 + (y + 0.025) * 0.18;
        }

        // Stretch into compact, slightly slimmer sneaker proportions
        x *= 0.78;
        y *= 0.92;
        z *= 1.22;

        // Gentle rounded toe taper
        if (nz > 0) {
          x *= 1.0 - Math.pow(nz, 1.5) * 0.18;
        }

        // Slope toe dome & lift heel collar slightly
        if (nz > 0.1 && ny > -0.2) {
          y -= Math.pow(nz - 0.1, 1.3) * 0.022 * Math.max(0, ny + 0.2);
        } else if (nz < -0.3 && ny > 0.2) {
          y += 0.01;
        }

        // Subtle toe spring
        if (nz > 0.3 && ny < -0.2) {
          y += Math.pow((nz - 0.3) / 0.7, 2) * 0.01;
        }

        posAttr.setXYZ(i, x, y, z);

        // Map UVs: sole at bottom (v=0.08), ankle collar at top (v=0.88), cream upper in middle (v=0.5)
        const u = 0.5 + 0.45 * nx;
        let v = 0.5;
        if (y < -0.024) {
          v = 0.08;
        } else if (nz < -0.05 && ny > 0.35) {
          v = 0.88;
        }
        uvAttr.setXY(i, u, v);
      }
      posAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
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
      ? new THREE.MeshStandardMaterial({ map: sneakerTexture, roughness: 0.78, metalness: 0.02 })
      : new THREE.MeshBasicMaterial({ map: sneakerTexture });

    return {
      part: new Part(
        `${namePrefix}Foot`,
        geometry,
        material,
        new THREE.Vector3(0, 0.01, 0.04)
      ),
      bone,
    };
  }

  function createHead() {
    const atlasTexture = new THREE.CanvasTexture(createFaceTextureAtlasCanvas());
    atlasTexture.colorSpace = THREE.SRGBColorSpace;
    atlasTexture.flipY = false;
    atlasTexture.magFilter = THREE.LinearFilter;
    atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    atlasTexture.generateMipmaps = true;

    const bone = new THREE.Bone();
    bone.name = "head";
    bone.position.set(0, 0.06, 0);
    const boneIdx = addBone(bone);

    const headRadius = 0.38;
    const geometry = new THREE.SphereGeometry(headRadius, 64, 64);

    // Sleek vertical Mii oval with gentle chin taper (height/width ~ 1.19)
    const positionAttr = geometry.attributes.position;
    for (let i = 0; i < positionAttr.count; i++) {
      const x = positionAttr.getX(i);
      const y = positionAttr.getY(i);
      const z = positionAttr.getZ(i);
      const normalizedY = y / headRadius;
      const jawTaper = normalizedY < 0
        ? 1.0 + normalizedY * 0.085
        : 1.0 + normalizedY * 0.025;
      positionAttr.setXYZ(
        i,
        x * jawTaper * 0.93,
        y * 1.11,
        z * jawTaper * 0.94
      );
    }
    positionAttr.needsUpdate = true;
    geometry.computeVertexNormals();

    geometry.rotateY((Math.PI / 2) * 3);

    for (let i = 0; i < geometry.attributes.uv.count; i++) {
      const u = geometry.attributes.uv.getX(i);
      const v = geometry.attributes.uv.getY(i);
      geometry.attributes.uv.setXY(i, u, (1 - v) / TextureKinds.length);
    }
    geometry.attributes.uv.needsUpdate = true;

    // Classify vertices for mouth and eyes
    const uv = geometry.attributes.uv;
    const mouthVertexIndices: number[] = [];
    const leftEyeVertexIndices: number[] = [];
    const rightEyeVertexIndices: number[] = [];
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const u = uv.getX(i);
      const v = uv.getY(i);
      const vOriginal = v * TextureKinds.length;

      if (z > 0.1 && 0.41 < u && u < 0.59 && 0.65 < vOriginal && vOriginal < 0.78) {
        mouthVertexIndices.push(i);
      } else if (0.36 < u && u < 0.49 && 0.49 < vOriginal && vOriginal < 0.60) {
        rightEyeVertexIndices.push(i);
      } else if (0.51 < u && u < 0.64 && 0.49 < vOriginal && vOriginal < 0.60) {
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
        ? new THREE.MeshStandardMaterial({
            map: atlasTexture.clone(),
            roughness: 0.85,
            metalness: 0.0,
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
        new THREE.Vector3(0, 0.59, 0)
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
    chestBone.position.set(0, 0.15, 0);
    spineBone.add(chestBone);
    const chestBoneIdx = addBone(chestBone);

    const upperChestBone = new THREE.Bone();
    upperChestBone.name = "upperChest";
    upperChestBone.position.set(0, 0.19, 0);
    chestBone.add(upperChestBone);
    const upperChestBoneIdx = addBone(upperChestBone);

    const neckBone = new THREE.Bone();
    neckBone.name = "neck";
    neckBone.position.set(0, 0.1, 0);
    upperChestBone.add(neckBone);
    const neckBoneIdx = addBone(neckBone);

    // Conical A-line puffer jacket torso tapering from waist up to shoulders
    const bodyHeight = 0.56;
    const bodyPoints: THREE.Vector2[] = [];
    const hemSteps = 8;
    for (let i = 0; i <= hemSteps; i++) {
      const t = i / hemSteps;
      const y = t * 0.04;
      const r = 0.0001 + 0.21 * Math.sin((t * Math.PI) / 2);
      bodyPoints.push(new THREE.Vector2(r, y));
    }
    const bodySteps = 38;
    for (let i = 1; i < bodySteps; i++) {
      const t = i / bodySteps;
      const y = 0.04 + t * 0.42;
      const baseR = 0.215 - t * 0.075;
      const puff = 0.012 * Math.abs(Math.sin(t * 5 * Math.PI));
      bodyPoints.push(new THREE.Vector2(baseR + puff, y));
    }
    // Subtle raised stand-up collar ridge near y = 0.46..0.52
    const collarSteps = 8;
    for (let i = 0; i <= collarSteps; i++) {
      const t = i / collarSteps;
      const y = 0.46 + t * 0.06;
      const r = 0.140 + 0.010 * Math.sin(t * Math.PI);
      bodyPoints.push(new THREE.Vector2(r, y));
    }
    const shoulderSteps = 6;
    for (let i = 1; i <= shoulderSteps; i++) {
      const t = i / shoulderSteps;
      const y = 0.52 + 0.04 * Math.sin((t * Math.PI) / 2);
      const r = Math.max(0.0001, 0.140 * Math.cos((t * Math.PI) / 2));
      bodyPoints.push(new THREE.Vector2(r, y));
    }
    const bodyGeometry = createLatheFromProfile(bodyPoints, 48);
    bodyGeometry.scale(1.06, 1.0, 0.84);

    const bodyOffsetY = -0.3;
    bodyGeometry.translate(0, bodyOffsetY, 0);

    const vertexCount = bodyGeometry.attributes.position.count;
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const position = bodyGeometry.attributes.position;
    for (let i = 0; i < vertexCount; i++) {
      const y = position.getY(i);

      const edge0 = bodyOffsetY;
      const edge1 = bodyOffsetY + bodyHeight * 0.18;
      const edge2 = bodyOffsetY + bodyHeight * 0.45;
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
      ? new THREE.MeshStandardMaterial({ map: jacketTexture, roughness: 0.58, metalness: 0.08 })
      : new THREE.MeshBasicMaterial({ map: jacketTexture });

    return {
      part: new Part(
        "body",
        bodyGeometry,
        bodyMaterial,
        new THREE.Vector3(0, 0, 0)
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
