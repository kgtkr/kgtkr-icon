import * as THREE from "three";

interface GearSpec {
  cx: number;
  cy: number;
  outerR: number;
  rootR: number;
  rimInnerR: number;
  hubOuterR: number;
  hubInnerR: number;
  teeth: number;
  spokes: number;
  spokeWidth: number;
  rot: number;
  color: string;
  hubColor?: string;
  alpha: number;
}

export function createGearBackgroundCanvas(width = 1024, height = 1024): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Warm taupe-beige woven linen base
  ctx.fillStyle = "#cac1b6";
  ctx.fillRect(0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  for (let y = 0; y < height; y++) {
    const weaveY = Math.sin(y * 1.6) * 2.5;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const weaveX = Math.sin(x * 1.6) * 2.5;
      const mottle = Math.sin(x * 0.015 + y * 0.012) * 2.5 + Math.cos(x * 0.021 - y * 0.018) * 2.0;
      const grain = (Math.random() - 0.5) * 8;
      const delta = weaveY + weaveX + mottle + grain;
      data[idx] = Math.min(255, Math.max(0, data[idx] + delta));
      data[idx + 1] = Math.min(255, Math.max(0, data[idx + 1] + delta));
      data[idx + 2] = Math.min(255, Math.max(0, data[idx + 2] + delta));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  function drawHollowGear(spec: GearSpec) {
    const {
      cx,
      cy,
      outerR,
      rootR,
      rimInnerR,
      hubOuterR,
      hubInnerR,
      teeth,
      spokes,
      spokeWidth,
      rot,
      color,
      hubColor,
      alpha,
    } = spec;

    const size = Math.ceil(outerR * 2 + 16);
    const half = size / 2;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d")!;

    octx.save();
    octx.translate(half, half);
    octx.rotate(rot);

    // 1. Trapezoidal teeth outer ring
    octx.beginPath();
    const angleStep = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a = i * angleStep;
      const a1 = a + angleStep * 0.14;
      const a2 = a + angleStep * 0.32;
      const a3 = a + angleStep * 0.68;
      const a4 = a + angleStep * 0.86;

      if (i === 0) {
        octx.moveTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      } else {
        octx.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      }
      octx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      octx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      octx.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    octx.closePath();
    octx.fillStyle = color;
    octx.fill();

    // 2. Punch out interior so background fabric & underlying gears show through
    octx.globalCompositeOperation = "destination-out";
    octx.beginPath();
    octx.arc(0, 0, rimInnerR, 0, Math.PI * 2);
    octx.fill();

    // 3. Draw spokes
    octx.globalCompositeOperation = "source-over";
    if (spokes > 0) {
      octx.fillStyle = color;
      for (let s = 0; s < spokes; s++) {
        octx.save();
        octx.rotate((s * Math.PI * 2) / spokes);
        octx.fillRect(0, -spokeWidth / 2, rimInnerR + 4, spokeWidth);
        octx.restore();
      }
    }

    // 4. Center hub and axle hole
    if (hubOuterR > 0) {
      octx.beginPath();
      octx.arc(0, 0, hubOuterR, 0, Math.PI * 2);
      octx.fillStyle = hubColor ?? color;
      octx.fill();

      // Subtle inner ring accent when hubColor differs
      if (hubColor) {
        octx.strokeStyle = color;
        octx.lineWidth = Math.max(1.5, spokeWidth * 0.1);
        octx.beginPath();
        octx.arc(0, 0, hubOuterR, 0, Math.PI * 2);
        octx.stroke();
      }
    }

    if (hubInnerR > 0) {
      octx.globalCompositeOperation = "destination-out";
      octx.beginPath();
      octx.arc(0, 0, hubInnerR, 0, Math.PI * 2);
      octx.fill();
    }

    octx.restore();

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(off, cx - half, cy - half);
    ctx.restore();
  }

  const gears: GearSpec[] = [
    // Faint top-center-left gear
    {
      cx: 380,
      cy: 55,
      outerR: 155,
      rootR: 136,
      rimInnerR: 105,
      hubOuterR: 46,
      hubInnerR: 20,
      teeth: 22,
      spokes: 4,
      spokeWidth: 16,
      rot: 0.3,
      color: "#b7afa4",
      alpha: 0.7,
    },
    // Top-center tan gear
    {
      cx: 525,
      cy: 45,
      outerR: 195,
      rootR: 174,
      rimInnerR: 138,
      hubOuterR: 58,
      hubInnerR: 24,
      teeth: 26,
      spokes: 5,
      spokeWidth: 18,
      rot: 0.2,
      color: "#b5aca0",
      alpha: 0.76,
    },
    // Upper-left dark olive/slate gear (peeking below white gear)
    {
      cx: 65,
      cy: 265,
      outerR: 265,
      rootR: 240,
      rimInnerR: 195,
      hubOuterR: 72,
      hubInnerR: 32,
      teeth: 36,
      spokes: 5,
      spokeWidth: 22,
      rot: 0.4,
      color: "#6d7063",
      alpha: 0.78,
    },
    // Hero top-left big white gear (center hub clearly visible)
    {
      cx: 125,
      cy: 115,
      outerR: 325,
      rootR: 294,
      rimInnerR: 220,
      hubOuterR: 88,
      hubInnerR: 30,
      teeth: 32,
      spokes: 4,
      spokeWidth: 34,
      rot: 0.55,
      color: "#e5e5e3",
      hubColor: "#dededd",
      alpha: 0.94,
    },
    // Upper-mid-right dark brown gear
    {
      cx: 645,
      cy: 245,
      outerR: 185,
      rootR: 165,
      rimInnerR: 132,
      hubOuterR: 52,
      hubInnerR: 22,
      teeth: 32,
      spokes: 4,
      spokeWidth: 18,
      rot: 0.15,
      color: "#766759",
      alpha: 0.8,
    },
    // Top-right sage/olive-gray gear
    {
      cx: 855,
      cy: 255,
      outerR: 185,
      rootR: 166,
      rimInnerR: 132,
      hubOuterR: 58,
      hubInnerR: 24,
      teeth: 36,
      spokes: 4,
      spokeWidth: 20,
      rot: 0.78,
      color: "#858c7f",
      hubColor: "#c4bfb5",
      alpha: 0.8,
    },
    // Middle-right taupe gear (behind torso/legs)
    {
      cx: 685,
      cy: 565,
      outerR: 200,
      rootR: 178,
      rimInnerR: 142,
      hubOuterR: 54,
      hubInnerR: 22,
      teeth: 32,
      spokes: 4,
      spokeWidth: 18,
      rot: 0.35,
      color: "#968c80",
      alpha: 0.78,
    },
    // Far-right brown gear
    {
      cx: 980,
      cy: 565,
      outerR: 155,
      rootR: 136,
      rimInnerR: 105,
      hubOuterR: 46,
      hubInnerR: 20,
      teeth: 26,
      spokes: 4,
      spokeWidth: 16,
      rot: 0.25,
      color: "#78695c",
      alpha: 0.8,
    },
    // Lower-left dark brown gear
    {
      cx: 120,
      cy: 625,
      outerR: 190,
      rootR: 168,
      rimInnerR: 132,
      hubOuterR: 60,
      hubInnerR: 26,
      teeth: 28,
      spokes: 4,
      spokeWidth: 18,
      rot: 0.65,
      color: "#78695b",
      alpha: 0.82,
    },
    // Lower-center large tan gear
    {
      cx: 455,
      cy: 845,
      outerR: 220,
      rootR: 196,
      rimInnerR: 154,
      hubOuterR: 64,
      hubInnerR: 28,
      teeth: 30,
      spokes: 4,
      spokeWidth: 20,
      rot: 0.2,
      color: "#aaa093",
      alpha: 0.8,
    },
    // Bottom-center-right light gray-beige gear (under shoes)
    {
      cx: 685,
      cy: 900,
      outerR: 140,
      rootR: 124,
      rimInnerR: 94,
      hubOuterR: 50,
      hubInnerR: 20,
      teeth: 24,
      spokes: 4,
      spokeWidth: 14,
      rot: 0.5,
      color: "#bbb4aa",
      hubColor: "#a29a90",
      alpha: 0.8,
    },
    // Bottom-right muted gray-brown gear
    {
      cx: 995,
      cy: 920,
      outerR: 155,
      rootR: 136,
      rimInnerR: 104,
      hubOuterR: 48,
      hubInnerR: 20,
      teeth: 26,
      spokes: 4,
      spokeWidth: 16,
      rot: 0.1,
      color: "#8c847a",
      alpha: 0.78,
    },
    // Bottom-left subtle peeking gear
    {
      cx: 140,
      cy: 940,
      outerR: 130,
      rootR: 114,
      rimInnerR: 86,
      hubOuterR: 38,
      hubInnerR: 16,
      teeth: 22,
      spokes: 4,
      spokeWidth: 14,
      rot: 0.4,
      color: "#b5ada2",
      alpha: 0.65,
    },
  ];

  for (const gear of gears) {
    drawHollowGear(gear);
  }

  return canvas;
}

export function createGearBackgroundTexture(): THREE.CanvasTexture {
  const canvas = createGearBackgroundCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  return texture;
}
