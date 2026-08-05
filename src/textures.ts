import {
  createJacketCanvas,
  createSleeveCanvas,
  createJeansCanvas,
  createSneakerCanvas,
  createFaceTextureCanvas,
  createFaceTextureAtlasCanvas,
  TextureKinds,
} from "./model";
import { createGearBackgroundCanvas } from "./background";

interface TextureItem {
  id: string;
  name: string;
  description: string;
  getCanvas: () => HTMLCanvasElement;
  isAtlas?: boolean;
}

const textures: TextureItem[] = [
  {
    id: "jacket",
    name: "Puffer Jacket Texture",
    description: "黒ダウンジャケット（パファーキルティング段・シルバーファスナー・白Tシャツインナー）",
    getCanvas: createJacketCanvas,
  },
  {
    id: "sleeve",
    name: "Jacket Sleeve Texture",
    description: "パファージャケット袖部キルティングテクスチャ",
    getCanvas: createSleeveCanvas,
  },
  {
    id: "jeans",
    name: "Denim Jeans Texture",
    description: "デニムパンツ（ウォッシュ加工ハイライト・ダブル黄ステッチ縫い目）",
    getCanvas: createJeansCanvas,
  },
  {
    id: "sneakers",
    name: "Casual Sneakers Texture",
    description: "キャンバススニーカー（ウォームグレー・靴紐・ラバーキャップ・ソール）",
    getCanvas: createSneakerCanvas,
  },
  {
    id: "background-gears",
    name: "Blueprint Gear Background",
    description: "歯車背景テクスチャ（設計図風接続線・マルチカラー歯車）",
    getCanvas: () => createGearBackgroundCanvas(1024, 1024),
  },
  {
    id: "face-atlas",
    name: "Face Texture Atlas",
    description: "全表情アトラス（Normal, AA, IH, OU, EE, OH, BlinkLeft, BlinkRight）",
    getCanvas: createFaceTextureAtlasCanvas,
    isAtlas: true,
  },
  ...TextureKinds.map((kind) => ({
    id: `face-${kind}`,
    name: `Face: Expression (${kind})`,
    description: `顔テクスチャ 表情: ${kind} (Miiスタイルの前髪・眉毛・目・鼻・口)`,
    getCanvas: () => createFaceTextureCanvas(kind),
  })),
];

const grid = document.getElementById("texture-grid");

if (grid) {
  for (const item of textures) {
    const card = document.createElement("div");
    card.className = "card";

    const canvas = item.getCanvas();
    const resolution = `${canvas.width} × ${canvas.height}px`;

    card.innerHTML = `
      <div class="card-header">
        <div class="card-title">${item.name}</div>
        <div class="badge">${resolution}</div>
      </div>
      <div class="canvas-wrapper ${item.isAtlas ? "atlas" : ""}" id="wrapper-${item.id}"></div>
      <div style="font-size: 13px; color: #94a3b8; line-height: 1.4;">${item.description}</div>
      <div class="card-actions">
        <button class="btn btn-download" id="dl-${item.id}">📷 Download PNG</button>
      </div>
    `;

    grid.appendChild(card);

    const wrapper = document.getElementById(`wrapper-${item.id}`);
    if (wrapper) {
      wrapper.appendChild(canvas);
    }

    const dlBtn = document.getElementById(`dl-${item.id}`);
    dlBtn?.addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = `${item.id}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });
  }
}
