import * as THREE from "three";

export function createGearBackgroundCanvas(width = 1024, height = 1024): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // 温かみのあるキャンバスベージュ
  ctx.fillStyle = "#ded8ce";
  ctx.fillRect(0, 0, width, height);

  // ノイズテクスチャ
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 8;
    data[i] = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
  }
  ctx.putImageData(imgData, 0, 0);

  // 歯車の中心同士を結ぶ細い設計図風接続線
  const centers = [
    { x: 0, y: 140 },
    { x: 860, y: 220 },
    { x: 700, y: 140 },
    { x: 140, y: 640 },
    { x: 480, y: 840 },
    { x: 800, y: 560 },
    { x: 930, y: 870 },
  ];

  ctx.strokeStyle = "rgba(165, 160, 145, 0.45)";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(centers[0].x, centers[0].y);
  ctx.lineTo(centers[2].x, centers[2].y);
  ctx.lineTo(centers[1].x, centers[1].y);
  ctx.lineTo(centers[5].x, centers[5].y);
  ctx.lineTo(centers[6].x, centers[6].y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(centers[0].x, centers[0].y);
  ctx.lineTo(centers[3].x, centers[3].y);
  ctx.lineTo(centers[4].x, centers[4].y);
  ctx.stroke();

  function drawGear(
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    holeR: number,
    teeth: number,
    fillColor: string,
    strokeColor: string,
    lineWidth = 4,
    spokes = 4
  ) {
    ctx.save();
    ctx.translate(cx, cy);

    // 歯車本体のパス
    ctx.beginPath();
    const angleStep = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a = i * angleStep;
      const a1 = a + angleStep * 0.15;
      const a2 = a + angleStep * 0.35;
      const a3 = a + angleStep * 0.65;
      const a4 = a + angleStep * 0.85;

      if (i === 0) {
        ctx.moveTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
      } else {
        ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
      }
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
    }
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();

    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }

    // 中央のくり抜き円
    if (holeR > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, holeR, 0, Math.PI * 2);
      ctx.fillStyle = "#ded8ce";
      ctx.fill();
      if (strokeColor) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    }

    // スポーク
    if (spokes > 0 && holeR > 0 && innerR > holeR * 1.2) {
      ctx.strokeStyle = strokeColor || fillColor;
      ctx.lineWidth = lineWidth;
      for (let s = 0; s < spokes; s++) {
        const sa = (s * Math.PI * 2) / spokes + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * holeR, Math.sin(sa) * holeR);
        ctx.lineTo(Math.cos(sa) * innerR, Math.sin(sa) * innerR);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // 1. 左上（頭の後ろ）の大きな白い歯車
  drawGear(0, 140, 320, 270, 60, 24, "rgba(240, 238, 232, 0.8)", "rgba(195, 190, 180, 0.85)", 5, 4);
  // 2. 右上のオリーブ歯車
  drawGear(860, 220, 240, 200, 45, 20, "rgba(115, 115, 95, 0.32)", "rgba(80, 80, 65, 0.5)", 4, 4);
  // 3. 右上小歯車
  drawGear(700, 140, 130, 110, 25, 16, "rgba(130, 125, 105, 0.28)", "rgba(90, 85, 70, 0.45)", 3, 4);
  // 4. 左下オリーブ歯車
  drawGear(140, 640, 210, 175, 35, 18, "rgba(125, 120, 100, 0.35)", "rgba(85, 80, 65, 0.5)", 4, 4);
  // 5. 中央下ライトベージュ歯車
  drawGear(480, 840, 310, 265, 55, 22, "rgba(225, 220, 210, 0.6)", "rgba(175, 170, 160, 0.75)", 5, 4);
  // 6. 中右オリーブ歯車
  drawGear(800, 560, 220, 185, 40, 18, "rgba(115, 110, 95, 0.3)", "rgba(80, 75, 60, 0.45)", 4, 4);
  // 7. 右下オリーブ歯車
  drawGear(930, 870, 160, 135, 30, 16, "rgba(120, 115, 95, 0.28)", "rgba(85, 80, 65, 0.45)", 3, 4);

  return canvas;
}

export function createGearBackgroundTexture(): THREE.CanvasTexture {
  const canvas = createGearBackgroundCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return texture;
}
