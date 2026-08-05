import * as THREE from "three";

export interface CharacterBones {
  model: THREE.Group;
  body: {
    hipsBone: THREE.Bone;
    spineBone: THREE.Bone;
    chestBone: THREE.Bone;
    upperChestBone: THREE.Bone;
    neckBone: THREE.Bone;
  };
  head: {
    bone: THREE.Bone;
  };
  armL: {
    shoulderBone: THREE.Bone;
    upperBone: THREE.Bone;
    lowerBone: THREE.Bone;
  };
  armR: {
    shoulderBone: THREE.Bone;
    upperBone: THREE.Bone;
    lowerBone: THREE.Bone;
  };
  handL: {
    bone: THREE.Bone;
  };
  handR: {
    bone: THREE.Bone;
  };
  legL: {
    upperLegBone: THREE.Bone;
    lowerLegBone: THREE.Bone;
  };
  legR: {
    upperLegBone: THREE.Bone;
    lowerLegBone: THREE.Bone;
  };
  footL: {
    bone: THREE.Bone;
  };
  footR: {
    bone: THREE.Bone;
  };
}

export function applyProfileIconPose(bones: CharacterBones) {
  const { model, body, head, armL, armR, handL, handR, legL, legR, footL, footR } = bones;

  // reference.png 正確配置：頭部が「左上」、足が「右下」へ伸びる対角線レイアウト
  model.position.set(0.12, -0.05, 0);
  model.rotation.set(-0.55, -0.08, 0.65);

  // 体幹（腰・背中）を後方へ寝そべらせる
  body.hipsBone.rotation.set(0.15, 0, 0);
  body.spineBone.rotation.set(0.05, 0, 0);
  body.chestBone.rotation.set(0.05, 0, 0);
  body.upperChestBone.rotation.set(0.05, 0, 0);

  // 首と頭：カメラ（正面）を直視させるよう前傾補正
  body.neckBone.rotation.set(0.15, 0, 0);
  head.bone.rotation.set(-0.05, 0.08, 0.0);

  // 肩の回転をクリア（顎下へのメッシュ貫通を防止）
  armL.shoulderBone.rotation.set(0, 0, 0);
  armR.shoulderBone.rotation.set(0, 0, 0);

  // 左腕：上腕の肘を左外側（画面左上）に大きく張り出し、黒袖の綺麗な三角形を作る
  armL.upperBone.rotation.set(-0.35, 1.45, 1.25);
  armL.lowerBone.rotation.set(0.1, 0.4, 2.1);
  handL.bone.rotation.set(0, 0, 0);
  handL.bone.position.set(0, 0, 0);
  handL.bone.scale.set(0, 0, 0); // 枕ポーズ時は手を頭の後ろへ非表示化（胸元・顎下の肌色球体を完全削除）

  // 右腕：上腕の肘を右外側（画面右上）に大きく張り出し、黒袖の綺麗な三角形を作る
  armR.upperBone.rotation.set(-0.35, -1.45, -1.25);
  armR.lowerBone.rotation.set(-0.1, -0.4, -2.1);
  handR.bone.rotation.set(0, 0, 0);
  handR.bone.position.set(0, 0, 0);
  handR.bone.scale.set(0, 0, 0); // 枕ポーズ時は手を頭の後ろへ非表示化（胸元・顎下の肌色球体を完全削除）

  // 左脚
  legL.upperLegBone.rotation.set(0.25, 0, -0.1);
  legL.lowerLegBone.rotation.set(-0.35, 0, 0);
  footL.bone.rotation.set(-0.8, 0.1, 0.1);

  // 右脚
  legR.upperLegBone.rotation.set(0.35, 0, 0.1);
  legR.lowerLegBone.rotation.set(-0.45, 0, 0);
  footR.bone.rotation.set(-0.8, 0.1, 0.1);
}
