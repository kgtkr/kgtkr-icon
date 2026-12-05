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

  // Neck and head resting back naturally against forearms, chin clear above open collar
  body.neckBone.rotation.set(-0.08, -0.03, 0);
  head.bone.rotation.set(-0.02, -0.02, -0.04);

  // Left arm (viewer's right): flared outward with forearm folded behind head
  armL.shoulderBone.rotation.set(0, 0.04, 0.06);
  armL.upperBone.rotation.set(0.15, 0.08, 0.14);
  armL.lowerBone.rotation.set(-0.4, -0.55, 2.35);
  handL.bone.rotation.set(0, 0, 0);
  handL.bone.position.set(0, 0, 0);
  handL.bone.scale.set(0, 0, 0);

  // Right arm (viewer's left): flared outward below cheek with forearm folded behind head
  armR.shoulderBone.rotation.set(0, -0.10, -0.04);
  armR.upperBone.rotation.set(0.15, -0.22, -0.08);
  armR.lowerBone.rotation.set(-0.4, 0.55, -2.35);
  handR.bone.rotation.set(0, 0, 0);
  handR.bone.position.set(0, 0, 0);
  handR.bone.scale.set(0, 0, 0);

  // Left leg (character's left = viewer's right): straight relaxed leg on the floor
  legL.upperLegBone.rotation.set(-0.05, 0, -0.04);
  legL.lowerLegBone.rotation.set(0.0, 0, 0);
  footL.bone.rotation.set(0.45, 0.08, 0);

  // Right leg (character's right = viewer's left): bent knee with sole planted flat on floor (phi = 2 * theta)
  legR.upperLegBone.rotation.set(-0.86, -0.08, 0.04);
  legR.lowerLegBone.rotation.set(1.72, 0, -0.04);
  footR.bone.rotation.set(0.55, 0.12, 0.04);
}
