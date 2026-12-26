import * as THREE from 'three';

/**
 * Frame-rate independent exponential joint damper for silky-smooth
 * procedural cricket character animation blending across poses (no snappy pops).
 */
export function dampEuler(euler, target, lambda, dt) {
  euler.x = THREE.MathUtils.damp(euler.x, target[0], lambda, dt);
  euler.y = THREE.MathUtils.damp(euler.y, target[1], lambda, dt);
  euler.z = THREE.MathUtils.damp(euler.z, target[2], lambda, dt);
}

export function blendRigPose(rig, pose, lambda, dt, batPivot = null) {
  if (!rig || !pose) return;

  if (pose.hipsY !== undefined) {
    rig.hips.position.y = THREE.MathUtils.damp(rig.hips.position.y, pose.hipsY, lambda, dt);
  }
  if (pose.hipsRot) dampEuler(rig.hips.rotation, pose.hipsRot, lambda, dt);
  if (pose.torso) dampEuler(rig.torso.rotation, pose.torso, lambda, dt);
  if (pose.head) dampEuler(rig.headPivot.rotation, pose.head, lambda, dt);

  if (pose.lLeg) dampEuler(rig.leftLeg.legPivot.rotation, pose.lLeg, lambda, dt);
  if (pose.lKnee !== undefined) {
    rig.leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(
      rig.leftLeg.kneePivot.rotation.x,
      pose.lKnee,
      lambda,
      dt
    );
  }
  if (pose.rLeg) dampEuler(rig.rightLeg.legPivot.rotation, pose.rLeg, lambda, dt);
  if (pose.rKnee !== undefined) {
    rig.rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(
      rig.rightLeg.kneePivot.rotation.x,
      pose.rKnee,
      lambda,
      dt
    );
  }

  if (pose.lShoulder) dampEuler(rig.leftArm.shoulder.rotation, pose.lShoulder, lambda, dt);
  if (pose.lElbow) dampEuler(rig.leftArm.elbow.rotation, pose.lElbow, lambda, dt);
  if (pose.rShoulder) dampEuler(rig.rightArm.shoulder.rotation, pose.rShoulder, lambda, dt);
  if (pose.rElbow) dampEuler(rig.rightArm.elbow.rotation, pose.rElbow, lambda, dt);

  if (batPivot && pose.bat) {
    dampEuler(batPivot.rotation, pose.bat, lambda, dt);
  }
}

export function snapRigPose(rig, pose, batPivot = null) {
  if (!rig || !pose) return;
  if (pose.hipsY !== undefined) rig.hips.position.y = pose.hipsY;
  if (pose.hipsRot) rig.hips.rotation.set(pose.hipsRot[0], pose.hipsRot[1], pose.hipsRot[2]);
  if (pose.torso) rig.torso.rotation.set(pose.torso[0], pose.torso[1], pose.torso[2]);
  if (pose.head) rig.headPivot.rotation.set(pose.head[0], pose.head[1], pose.head[2]);
  if (pose.lLeg) rig.leftLeg.legPivot.rotation.set(pose.lLeg[0], pose.lLeg[1], pose.lLeg[2]);
  if (pose.lKnee !== undefined) rig.leftLeg.kneePivot.rotation.x = pose.lKnee;
  if (pose.rLeg) rig.rightLeg.legPivot.rotation.set(pose.rLeg[0], pose.rLeg[1], pose.rLeg[2]);
  if (pose.rKnee !== undefined) rig.rightLeg.kneePivot.rotation.x = pose.rKnee;
  if (pose.lShoulder) rig.leftArm.shoulder.rotation.set(pose.lShoulder[0], pose.lShoulder[1], pose.lShoulder[2]);
  if (pose.lElbow) rig.leftArm.elbow.rotation.set(pose.lElbow[0], pose.lElbow[1], pose.lElbow[2]);
  if (pose.rShoulder) rig.rightArm.shoulder.rotation.set(pose.rShoulder[0], pose.rShoulder[1], pose.rShoulder[2]);
  if (pose.rElbow) rig.rightArm.elbow.rotation.set(pose.rElbow[0], pose.rElbow[1], pose.rElbow[2]);
  if (batPivot && pose.bat) batPivot.rotation.set(pose.bat[0], pose.bat[1], pose.bat[2]);
}
