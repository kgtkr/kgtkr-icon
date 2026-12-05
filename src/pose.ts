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

  // 3/4 diagonal tilt: head at top-left, feet at bottom-right, turned gently toward viewer's right
  model.position.set(0.06, -0.05, 0);
  model.rotation.set(-0.22, 0.34, 0.65);

  // Torso gently reclined
  body.hipsBone.rotation.set(0.08, 0, 0);
  body.spineBone.rotation.set(0.04, 0, 0);
  body.chestBone.rotation.set(0.04, 0, 0);
  body.upperChestBone.rotation.set(0.04, 0, 0);

  // Neck and head facing viewer naturally, allowing white V-neck collar to peek under chin
  body.neckBone.rotation.set(-0.04, -0.04, 0);
  head.bone.rotation.set(-0.02, -0.02, -0.04);

  // Left arm behind head with elbow flared clearly outward
  armL.shoulderBone.rotation.set(0, 0.12, 0.18);
  armL.upperBone.rotation.set(-0.12, 0.42, 0.45);
  armL.lowerBone.rotation.set(0, 0.35, 2.05);
  handL.bone.rotation.set(0, 0, 0);
  handL.bone.position.set(0, 0, 0);
  handL.bone.scale.set(0, 0, 0);

  // Right arm behind head with elbow flared outward on upper-right side of neck/collar
  armR.shoulderBone.rotation.set(0, 0.08, -0.25);
  armR.upperBone.rotation.set(-0.20, 0.25, -0.52);
  armR.lowerBone.rotation.set(0.15, -0.35, -2.0);
  handR.bone.rotation.set(0, 0, 0);
  handR.bone.position.set(0, 0, 0);
  handR.bone.scale.set(0, 0, 0);

  // Left leg: distinct bent knee & staggered stride
  legL.upperLegBone.rotation.set(-0.46, -0.05, -0.06);
  legL.lowerLegBone.rotation.set(1.06, 0, 0);
  footL.bone.rotation.set(-0.22, 0.14, 0.08);

  // Right leg: slightly higher/closer bent knee
  legR.upperLegBone.rotation.set(-0.60, 0.05, 0.03);
  legR.lowerLegBone.rotation.set(1.16, 0, 0);
  footR.bone.rotation.set(-0.22, 0.12, 0.08);
}
