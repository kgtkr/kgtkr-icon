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

  // 歯車の中心同士を結ぶ細い設計図風接続線（reference.png のデザイン）
  const centers = [
    { x: 220, y: 200 },
    { x: 840, y: 220 },
    { x: 700, y: 150 },
    { x: 160, y: 720 },
    { x: 540, y: 880 },
    { x: 920, y: 680 },
  ];

  ctx.strokeStyle = "rgba(165, 160, 145, 0.45)";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(centers[0].x, centers[0].y);
  ctx.lineTo(centers[2].x, centers[2].y);
  ctx.lineTo(centers[1].x, centers[1].y);
  ctx.lineTo(centers[5].x, centers[5].y);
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

    // 4本スポーク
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

  // reference.png 正確配置：
  // 1. 左上（頭の後ろ）の大きな白い歯車
  drawGear(220, 200, 360, 310, 75, 24, "rgba(245, 245, 245, 0.8)", "rgba(195, 195, 195, 0.9)", 6, 4);
  // 2. 右上のオリーブ歯車
  drawGear(840, 220, 300, 260, 55, 20, "rgba(125, 130, 115, 0.35)", "rgba(90, 95, 80, 0.55)", 5, 4);
  // 3. 右上小歯車
  drawGear(700, 150, 160, 135, 30, 16, "rgba(145, 140, 120, 0.3)", "rgba(105, 100, 80, 0.45)", 4, 4);
  // 4. 左下歯車
  drawGear(160, 720, 240, 210, 45, 18, "rgba(135, 125, 110, 0.35)", "rgba(95, 85, 70, 0.5)", 4, 4);
  // 5. 中央下ライトベージュ歯車
  drawGear(540, 880, 340, 300, 65, 22, "rgba(225, 220, 210, 0.65)", "rgba(175, 170, 160, 0.8)", 5, 4);
  // 6. 右下オリーブ歯車
  drawGear(920, 680, 210, 180, 40, 16, "rgba(120, 115, 100, 0.3)", "rgba(85, 80, 65, 0.45)", 4, 4);

  return canvas;
}

export function createGearBackgroundTexture(): THREE.CanvasTexture {
  const canvas = createGearBackgroundCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return texture;
}
