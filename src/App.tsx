import React, { useEffect, useRef, useState } from "react";
import { ThreeViewer } from "./viewer";
import { createGearBackgroundTexture } from "./background";
import { buildCharacterModel, createFaceTextureAtlasCanvas } from "./model";
import styles from "./App.module.css";

type Tab = "exporter" | "icon" | "textures";

interface TextureSource {
  title: string;
  badge: string;
  getImage: () => HTMLCanvasElement | HTMLImageElement;
  desc: string;
  isAtlas?: boolean;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("exporter");
  const [isBoneAnimating, setIsBoneAnimating] = useState(false);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ThreeViewer | null>(null);

  // Initialize and switch view in ThreeViewer
  useEffect(() => {
    if (!viewerRef.current && canvasContainerRef.current) {
      viewerRef.current = new ThreeViewer(canvasContainerRef.current);
    }

    if (viewerRef.current) {
      viewerRef.current.switchView(activeTab);
    }
  }, [activeTab]);

  // Sync animation state
  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.setBoneAnimating(isBoneAnimating);
    }
  }, [isBoneAnimating]);

  const handleExportVRM = () => {
    viewerRef.current?.triggerVRMDownload();
  };

  const handleExportIcon = () => {
    viewerRef.current?.triggerIconDownload();
  };

  const handleResetCamera = () => {
    viewerRef.current?.resetIconCamera();
  };

  // Lazy generate texture list only when gallery tab is active
  const getTextureSources = (): TextureSource[] => {
    const tempCharacter = buildCharacterModel({ useStandardMaterial: true });
    return [
      {
        title: "Puffer Jacket Texture",
        badge: "512 x 512",
        getImage: () => (tempCharacter.meshes[0].material as THREE.MeshStandardMaterial).map!.image,
        desc: "黒ダウンジャケット（パフィーキルティング段・シルバーファスナー・白Tシャツインナー）",
      },
      {
        title: "Jacket Sleeve Texture",
        badge: "512 x 512",
        getImage: () => (tempCharacter.meshes[2].material as THREE.MeshStandardMaterial).map!.image,
        desc: "パファージャケット袖部キルティングテクスチャ",
      },
      {
        title: "Denim Jeans Texture",
        badge: "512 x 512",
        getImage: () => (tempCharacter.meshes[6].material as THREE.MeshStandardMaterial).map!.image,
        desc: "デニムパンツ（ウォッシュ加工ハイライト・ダブル黄ステッチ縫い目）",
      },
      {
        title: "Casual Sneakers Texture",
        badge: "256 x 256",
        getImage: () => (tempCharacter.meshes[7].material as THREE.MeshStandardMaterial).map!.image,
        desc: "靴テクスチャ（スニーカー丸形トウ・ステッチライン）",
      },
      {
        title: "Blueprint Gear Background",
        badge: "1024 x 1024",
        getImage: () => createGearBackgroundTexture().image,
        desc: "アイコン背景用ブループリント手書き風歯車テクスチャ",
      },
      {
        title: "Face Texture Atlas",
        badge: "1024 x 9216",
        getImage: () => createFaceTextureAtlasCanvas(),
        isAtlas: true,
        desc: "Miiスタイル瞬き・表情ブレンドシェイプ用9段テクスチャアトラス",
      },
    ];
  };

  return (
    <div>
      {/* Fixed Header */}
      <div className={styles.header}>
        <div className={styles.titleArea}>
          <span className={styles.headerIcon}>
            {activeTab === "exporter" ? "📦" : activeTab === "icon" ? "🖼️" : "🎨"}
          </span>
          <h1 className={styles.headerTitle}>
            {activeTab === "exporter"
              ? "Kgtkr VRM Exporter"
              : activeTab === "icon"
              ? "Kgtkr Icon Generator - Profile Icon"
              : "Generated Textures Gallery"}
          </h1>
        </div>
        <div className={styles.navBtns}>
          <button
            className={`${styles.btn} ${activeTab === "exporter" ? styles.btnActive : ""}`}
            onClick={() => setActiveTab("exporter")}
          >
            📦 VRM Exporter
          </button>
          <button
            className={`${styles.btn} ${activeTab === "icon" ? styles.btnActive : ""}`}
            onClick={() => setActiveTab("icon")}
          >
            🖼️ Profile Icon
          </button>
          <button
            className={`${styles.btn} ${activeTab === "textures" ? styles.btnActive : ""}`}
            onClick={() => setActiveTab("textures")}
          >
            🎨 Textures Gallery
          </button>
        </div>
      </div>

      {/* 3D Canvas (Always mounted to keep WebGL context, toggled via style.display) */}
      <div
        ref={canvasContainerRef}
        className={`${styles.canvasContainer} ${activeTab === "icon" ? styles.profileBackground : ""}`}
        style={{ display: activeTab === "textures" ? "none" : "block" }}
      />

      {/* Exporter Controls Overlay */}
      {activeTab === "exporter" && (
        <div className={styles.controlsPanel}>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportVRM}>
            📦 Export VRM
          </button>
        </div>
      )}

      {/* Profile Icon Controls Overlay */}
      {activeTab === "icon" && (
        <div className={styles.controlsPanel}>
          <button className={`${styles.btn} ${styles.btnSuccess}`} onClick={handleExportIcon}>
            📷 Export Icon PNG
          </button>
          <button className={styles.btn} onClick={handleResetCamera}>
            🎯 Icon Camera Angle
          </button>
          <button className={styles.btn} onClick={() => setIsBoneAnimating(!isBoneAnimating)}>
            🔄 Toggle Animation
          </button>
        </div>
      )}

      {/* Textures Gallery Container */}
      {activeTab === "textures" && (
        <div className={styles.container}>
          <div className={styles.grid}>
            {getTextureSources().map((src, index) => (
              <TextureCard key={index} src={src} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Sub-component to render texture canvas card
function TextureCard({ src }: { src: TextureSource }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const sourceImage = src.getImage();
      canvas.width = sourceImage.width;
      canvas.height = sourceImage.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(sourceImage, 0, 0);
      }
    }
  }, [src]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const link = document.createElement("a");
      link.download = `${src.title.toLowerCase().replace(/ /g, "-")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    }
  };

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <h4 className={styles.cardTitle}>{src.title}</h4>
        <span className={styles.badge}>{src.badge}</span>
      </div>
      <div className={`${styles.canvasWrapper} ${src.isAtlas ? styles.atlas : ""}`}>
        <canvas ref={canvasRef} />
      </div>
      <p style={{ fontSize: "12px", color: "#94a3b8", margin: 0 }}>{src.desc}</p>
      <div className={styles.cardActions}>
        <button className={styles.btnDownload} onClick={handleDownload}>
          📥 Download PNG
        </button>
      </div>
    </div>
  );
}
