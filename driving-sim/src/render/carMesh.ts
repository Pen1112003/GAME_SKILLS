import * as THREE from 'three';
import type { VehicleConfig, VehicleState } from '../physics/types';

export interface CarRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelSteerGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  wheelSpinMeshes: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  cockpitSteerWheel: THREE.Group;
  brakeLightsMat: THREE.MeshStandardMaterial;
  cockpitAnchor: THREE.Object3D;
  hoodAnchor: THREE.Object3D;
}

export function createCarRig(config: VehicleConfig): CarRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    metalness: 0.55,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x16222f,
    metalness: 0.2,
    roughness: 0.1,
    transparent: true,
    opacity: 0.45,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e2126,
    metalness: 0.2,
    roughness: 0.8,
  });

  // Lower chassis
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 4.35), bodyMat);
  lowerBody.position.set(0, 0.55, 0);
  lowerBody.castShadow = true;
  chassisGroup.add(lowerBody);

  // Cabin pillars / roof (hollow-ish feel for cockpit view)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.95), bodyMat);
  roof.position.set(0, 1.32, 0.15);
  roof.castShadow = true;
  chassisGroup.add(roof);

  // A/B/C pillars
  const pillarGeo = new THREE.BoxGeometry(0.08, 0.54, 0.08);
  const pillarPositions: [number, number, number][] = [
    [-0.72, 1.05, -0.78],
    [0.72, 1.05, -0.78],
    [-0.72, 1.05, 1.08],
    [0.72, 1.05, 1.08],
  ];
  for (const [px, py, pz] of pillarPositions) {
    const pillar = new THREE.Mesh(pillarGeo, darkMat);
    pillar.position.set(px, py, pz);
    chassisGroup.add(pillar);
  }

  // Windshield & rear glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.5, 0.04), glassMat);
  windshield.position.set(0, 1.04, -0.82);
  windshield.rotation.x = -0.35;
  chassisGroup.add(windshield);

  // Dashboard + Cockpit Steering Wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.45), darkMat);
  dash.position.set(0, 0.82, -0.68);
  chassisGroup.add(dash);

  const cockpitSteerWheel = new THREE.Group();
  cockpitSteerWheel.position.set(-0.36, 0.92, -0.44);
  cockpitSteerWheel.rotation.x = -0.25;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 20), darkMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.02), darkMat);
  cockpitSteerWheel.add(rim, spoke);
  chassisGroup.add(cockpitSteerWheel);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.1, 0.12);
  const leftMirror = new THREE.Mesh(mirrorGeo, bodyMat);
  leftMirror.position.set(-0.98, 0.92, -0.58);
  const rightMirror = new THREE.Mesh(mirrorGeo, bodyMat);
  rightMirror.position.set(0.98, 0.92, -0.58);
  chassisGroup.add(leftMirror, rightMirror);

  // Headlights & Brake lights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.7,
  });
  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0x990000,
    emissive: 0xff1111,
    emissiveIntensity: 0.25,
  });
  const lightGeo = new THREE.BoxGeometry(0.32, 0.12, 0.05);
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(lightGeo, headlightMat);
    hl.position.set(sx, 0.58, -2.18);
    const bl = new THREE.Mesh(lightGeo, brakeLightsMat);
    bl.position.set(sx, 0.62, 2.18);
    chassisGroup.add(hl, bl);
  }

  // Camera anchors attached to chassis so cockpit feels pitch/roll/bumps
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(-0.36, 1.12, 0.02);
  chassisGroup.add(cockpitAnchor);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(0, 1.08, -0.85);
  chassisGroup.add(hoodAnchor);

  // 4 Wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, metalness: 0.8, roughness: 0.25 });
  const wheelGeo = new THREE.CylinderGeometry(config.wheelRadius, config.wheelRadius, 0.26, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(config.wheelRadius * 0.58, config.wheelRadius * 0.58, 0.27, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.28, config.wheelRadius * 1.1, 0.05);

  const halfTrack = config.trackWidth / 2;
  const frontZ = -config.wheelbase * (1 - config.frontWeightRatio);
  const rearZ = config.wheelbase * config.frontWeightRatio;
  const wheelCoords: [number, number][] = [
    [-halfTrack, frontZ],
    [halfTrack, frontZ],
    [-halfTrack, rearZ],
    [halfTrack, rearZ],
  ];

  const steerGroups: THREE.Group[] = [];
  const spinMeshes: THREE.Group[] = [];

  for (const [wx, wz] of wheelCoords) {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(wx, config.wheelRadius, wz);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, rimMat);
    const spokeA = new THREE.Mesh(spokeGeo, darkMat);
    spinGroup.add(tire, hub, spokeA);
    steerGroup.add(spinGroup);
    root.add(steerGroup);
    steerGroups.push(steerGroup);
    spinMeshes.push(spinGroup);
  }

  return {
    root,
    chassisGroup,
    wheelSteerGroups: steerGroups as CarRig['wheelSteerGroups'],
    wheelSpinMeshes: spinMeshes as CarRig['wheelSpinMeshes'],
    cockpitSteerWheel,
    brakeLightsMat,
    cockpitAnchor,
    hoodAnchor,
  };
}

export function syncCarRig(rig: CarRig, state: VehicleState, braking: boolean): void {
  rig.root.position.set(state.x, state.y, state.z);
  rig.root.rotation.set(0, -state.yaw, 0);

  // Chassis pitch/roll/heave from weight transfer & suspension
  rig.chassisGroup.rotation.set(state.pitch, 0, -state.roll);
  const avgComp =
    (state.wheels[0].compression +
      state.wheels[1].compression +
      state.wheels[2].compression +
      state.wheels[3].compression) *
    0.25;
  rig.chassisGroup.position.y = 0.11 - avgComp * 0.45;

  // Steering wheel inside cockpit
  rig.cockpitSteerWheel.rotation.z = -state.steerAngle * 2.8;

  // Brake lights glow
  rig.brakeLightsMat.emissiveIntensity = braking ? 2.4 : 0.25;

  // 4 Wheels independent suspension travel, steering, and spin
  for (let i = 0; i < 4; i++) {
    const w = state.wheels[i];
    const steerGroup = rig.wheelSteerGroups[i];
    const spinMesh = rig.wheelSpinMeshes[i];

    steerGroup.position.y = Math.max(0.28, 0.34 + (w.groundHeight - state.y));
    steerGroup.rotation.y = -w.steerAngle;
    spinMesh.rotation.x = -w.spinAngle;
  }
}
