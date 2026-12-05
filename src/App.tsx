import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { ThreeViewer } from "./viewer";
import { createGearBackgroundTexture } from "./background";
import { buildCharacterModel, createFaceTextureAtlasCanvas } from "./model";
import { renderVRMExpressionPreviews, ExpressionPreview } from "./expressions";
import * as THREE from "three";
import styles from "./App.module.css";

interface TextureSource {
  title: string;
  badge: string;
  getImage: () => HTMLCanvasElement | HTMLImageElement;
  desc: string;
  isAtlas?: boolean;
}

export default function App() {
  const [location] = useLocation();
  const [isBoneAnimating, setIsBoneAnimating] = useState(false);
  const [showExpressionWireframe, setShowExpressionWireframe] = useState(false);
  const [expressionPreviews, setExpressionPreviews] = useState<ExpressionPreview[]>([]);
  const [isLoadingExpressions, setIsLoadingExpressions] = useState(false);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ThreeViewer | null>(null);

  const isIconView = location === "/icon";
  const isExpressionsView = location === "/expressions";
  const isTexturesView = location === "/textures";
  const viewMode = isTexturesView
    ? "textures"
    : isExpressionsView
      ? "expressions"
      : isIconView
        ? "icon"
        : "exporter";

  // Dispose ThreeViewer cleanly on unmount / HMR
  useEffect(() => {
    return () => {
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, []);

  // Initialize and update view in ThreeViewer on location change
  useEffect(() => {
    if (!viewerRef.current && canvasContainerRef.current) {
      viewerRef.current = new ThreeViewer(canvasContainerRef.current);
    }

    if (viewerRef.current) {
      viewerRef.current.switchView(viewMode);
    }
  }, [viewMode]);

  // Render VRM expression previews when visiting /expressions
  useEffect(() => {
    if (viewMode !== "expressions" || !viewerRef.current) return;
    let cancelled = false;
    setIsLoadingExpressions(true);

    viewerRef.current
      .getVRMUrl()
      .then((vrmUrl) => renderVRMExpressionPreviews(vrmUrl, { wireframe: showExpressionWireframe }))
      .then((previews) => {
        if (!cancelled) {
          setExpressionPreviews(previews);
          setIsLoadingExpressions(false);
        }
      })
      .catch((err) => {
        console.error("Failed to render expression previews:", err);
        if (!cancelled) {
          setIsLoadingExpressions(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [viewMode, showExpressionWireframe]);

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

  const getTextureSources = (): TextureSource[] => {
    const tempCharacter = buildCharacterModel({ useStandardMaterial: true });
    const findMap = (meshName: string) =>
      (
        tempCharacter.meshes.find((m) => m.name === meshName)!
          .material as THREE.MeshStandardMaterial
      ).map!.image;
    return [
      {
        title: "Puffer Jacket Texture",
        badge: "512 x 512",
        getImage: () => findMap("body_mesh"),
        desc: "黒ダウンジャケット（パフィーキルティング段・シルバーファスナー・白Tシャツインナー）",
      },
      {
        title: "Jacket Sleeve Texture",
        badge: "512 x 512",
        getImage: () => findMap("leftArm_mesh"),
        desc: "パファージャケット袖部キルティングテクスチャ",
      },
      {
        title: "Denim Jeans Texture",
        badge: "512 x 512",
        getImage: () => findMap("leftLeg_mesh"),
        desc: "デニムパンツ（ウォッシュ加工ハイライト・裾折り返し・グレーソックス）",
      },
      {
        title: "Casual Sneakers Texture",
        badge: "256 x 256",
        getImage: () => findMap("leftFoot_mesh"),
        desc: "靴テクスチャ（丸形クリームスニーカー）",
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
      {/* Fixed Header Layout */}
      <div className={styles.header}>
        <div className={styles.titleArea}>
          <span className={styles.headerIcon}>
            {viewMode === "exporter"
              ? "📦"
              : viewMode === "icon"
                ? "🖼️"
                : viewMode === "expressions"
                  ? "😊"
                  : "🎨"}
          </span>
          <h1 className={styles.headerTitle}>
            {viewMode === "exporter"
              ? "Kgtkr VRM Exporter"
              : viewMode === "icon"
                ? "Kgtkr Icon Generator - Profile Icon"
                : viewMode === "expressions"
                  ? "VRM Expressions Gallery"
                  : "Generated Textures Gallery"}
          </h1>
        </div>
        <div className={styles.navBtns}>
          <Link href="/">
            <button className={`${styles.btn} ${viewMode === "exporter" ? styles.btnActive : ""}`}>
              📦 VRM Exporter
            </button>
          </Link>
          <Link href="/icon">
            <button className={`${styles.btn} ${viewMode === "icon" ? styles.btnActive : ""}`}>
              🖼️ Profile Icon
            </button>
          </Link>
          <Link href="/expressions">
            <button
              className={`${styles.btn} ${viewMode === "expressions" ? styles.btnActive : ""}`}
            >
              😊 Expressions
            </button>
          </Link>
          <Link href="/textures">
            <button className={`${styles.btn} ${viewMode === "textures" ? styles.btnActive : ""}`}>
              🎨 Textures Gallery
            </button>
          </Link>
        </div>
      </div>

      {/* 3D Canvas Container */}
      <div
        ref={canvasContainerRef}
        className={`${styles.canvasContainer} ${isIconView ? styles.profileBackground : ""}`}
        style={{ display: isTexturesView || isExpressionsView ? "none" : "block" }}
      />

      {/* Exporter Controls Overlay */}
      {viewMode === "exporter" && (
        <div className={styles.controlsPanel}>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleExportVRM}>
            📦 Export VRM
          </button>
        </div>
      )}

      {/* Profile Icon Controls Overlay */}
      {viewMode === "icon" && (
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

      {/* Expressions Gallery Container */}
      {viewMode === "expressions" && (
        <div className={styles.container}>
          <div className={styles.galleryToolbar}>
            <span style={{ fontSize: "13px", color: "#94a3b8" }}>
              エクスポートされた VRM モデルの全9表情（{expressionPreviews.length}件）
            </span>
            <button
              className={`${styles.btn} ${showExpressionWireframe ? styles.btnActive : ""}`}
              onClick={() => setShowExpressionWireframe(!showExpressionWireframe)}
            >
              🔲 Show Wireframe
            </button>
          </div>
          {isLoadingExpressions ? (
            <div style={{ textAlign: "center", padding: "60px 0", color: "#94a3b8" }}>
              VRM 表情プレビューを生成中...
            </div>
          ) : (
            <div className={styles.grid}>
              {expressionPreviews.map((expr) => (
                <div key={expr.key} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h4 className={styles.cardTitle}>{expr.title}</h4>
                    <span className={styles.badge}>{expr.badge}</span>
                  </div>
                  <div className={styles.canvasWrapper}>
                    <img src={expr.dataUrl} alt={expr.title} />
                  </div>
                  <p style={{ fontSize: "12px", color: "#94a3b8", margin: 0 }}>{expr.desc}</p>
                  <div className={styles.cardActions}>
                    <a
                      href={expr.dataUrl}
                      download={`kgtkr-expression-${expr.key}.png`}
                      style={{ textDecoration: "none" }}
                    >
                      <button className={styles.btnDownload}>📥 Download PNG</button>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Textures Gallery Container */}
      {viewMode === "textures" && (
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
