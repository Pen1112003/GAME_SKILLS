import * as THREE from 'three';
import type { VehicleConfig, VehicleState } from '../physics/types';
import { createGaugeDialTexture } from './textures';

export interface CarRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelSteerGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  wheelSpinMeshes: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  cockpitSteerWheel: THREE.Group;
  speedNeedle: THREE.Group;
  rpmNeedle: THREE.Group;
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
    metalness: 0.62,
    roughness: 0.24,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    metalness: 0.35,
    roughness: 0.55,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd5dbe3,
    metalness: 0.9,
    roughness: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x16222f,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.42,
  });

  // Main sculpted lower body + sloped hood + trunk deck
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.46, 4.32), bodyMat);
  mainBody.position.set(0, 0.54, 0);
  mainBody.castShadow = true;
  chassisGroup.add(mainBody);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 1.38), bodyMat);
  hood.position.set(0, 0.77, -1.42);
  hood.rotation.x = 0.06;
  hood.castShadow = true;
  chassisGroup.add(hood);

  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 0.85), bodyMat);
  trunk.position.set(0, 0.78, 1.65);
  chassisGroup.add(trunk);

  // Front aero splitter & rear diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.35), carbonMat);
  splitter.position.set(0, 0.3, -2.14);
  chassisGroup.add(splitter);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.26), carbonMat);
  diffuser.position.set(0, 0.32, 2.12);
  chassisGroup.add(diffuser);

  // Side skirts
  for (const sx of [-0.93, 0.93]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 2.2), carbonMat);
    skirt.position.set(sx, 0.32, 0);
    chassisGroup.add(skirt);
  }

  // Rear wing spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.24), carbonMat);
  wing.position.set(0, 1.04, 1.98);
  wing.rotation.x = 0.08;
  wing.castShadow = true;
  chassisGroup.add(wing);
  for (const sx of [-0.54, 0.54]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.14), carbonMat);
    strut.position.set(sx, 0.93, 1.96);
    chassisGroup.add(strut);
  }

  // Dual exhaust pipes
  const pipeGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10);
  pipeGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.48, 0.48]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(sx, 0.32, 2.2);
    chassisGroup.add(pipe);
  }

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.04), carbonMat);
  grille.position.set(0, 0.48, -2.17);
  chassisGroup.add(grille);

  // Cabin roof + A/B/C pillars
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 1.85), bodyMat);
  roof.position.set(0, 1.32, 0.18);
  roof.castShadow = true;
  chassisGroup.add(roof);

  const pillarGeo = new THREE.BoxGeometry(0.075, 0.56, 0.075);
  const pillarPositions: [number, number, number][] = [
    [-0.71, 1.05, -0.76],
    [0.71, 1.05, -0.76],
    [-0.71, 1.05, 1.06],
    [0.71, 1.05, 1.06],
  ];
  for (const [px, py, pz] of pillarPositions) {
    const pillar = new THREE.Mesh(pillarGeo, carbonMat);
    pillar.position.set(px, py, pz);
    chassisGroup.add(pillar);
  }

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.52, 0.03), glassMat);
  windshield.position.set(0, 1.04, -0.82);
  windshield.rotation.x = -0.38;
  chassisGroup.add(windshield);

  // Detailed Cockpit Dashboard + Working Analog Speedometer & Tachometer
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.44), carbonMat);
  dash.position.set(0, 0.82, -0.68);
  chassisGroup.add(dash);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.9), carbonMat);
  consoleBox.position.set(0, 0.68, -0.25);
  chassisGroup.add(consoleBox);

  const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.14, 8), chromeMat);
  shifter.position.set(0, 0.84, -0.25);
  chassisGroup.add(shifter);

  const speedDialMat = new THREE.MeshBasicMaterial({ map: createGaugeDialTexture('KM/H', 0.9) });
  const rpmDialMat = new THREE.MeshBasicMaterial({ map: createGaugeDialTexture('RPM', 0.82) });
  const dialGeo = new THREE.CircleGeometry(0.075, 20);
  const needleGeo = new THREE.BoxGeometry(0.008, 0.055, 0.004);
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const speedDial = new THREE.Mesh(dialGeo, speedDialMat);
  speedDial.position.set(-0.44, 0.94, -0.455);
  chassisGroup.add(speedDial);

  const speedNeedle = new THREE.Group();
  speedNeedle.position.set(-0.44, 0.94, -0.45);
  const sPin = new THREE.Mesh(needleGeo, needleMat);
  sPin.position.y = 0.022;
  speedNeedle.add(sPin);
  chassisGroup.add(speedNeedle);

  const rpmDial = new THREE.Mesh(dialGeo, rpmDialMat);
  rpmDial.position.set(-0.27, 0.94, -0.455);
  chassisGroup.add(rpmDial);

  const rpmNeedle = new THREE.Group();
  rpmNeedle.position.set(-0.27, 0.94, -0.45);
  const rPin = new THREE.Mesh(needleGeo, needleMat);
  rPin.position.y = 0.022;
  rpmNeedle.add(rPin);
  chassisGroup.add(rpmNeedle);

  // Detailed Cockpit Steering Wheel with 12-o'clock red stripe
  const cockpitSteerWheel = new THREE.Group();
  cockpitSteerWheel.position.set(-0.355, 0.91, -0.38);
  cockpitSteerWheel.rotation.x = -0.26;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 24), carbonMat);
  const topStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.044, 0.044),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
  );
  topStripe.position.set(0, 0.155, 0);
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.02), chromeMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.02), chromeMat);
  spokeV.position.set(0, -0.07, 0);
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12), carbonMat);
  hubCap.rotation.x = Math.PI / 2;
  cockpitSteerWheel.add(rim, topStripe, spokeH, spokeV, hubCap);
  chassisGroup.add(cockpitSteerWheel);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.09, 0.11);
  for (const sx of [-0.98, 0.98]) {
    const mirror = new THREE.Mesh(mirrorGeo, bodyMat);
    mirror.position.set(sx, 0.92, -0.58);
    chassisGroup.add(mirror);
  }

  // Headlights & full-width tail light bar
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.85,
  });
  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0x990000,
    emissive: 0xff1111,
    emissiveIntensity: 0.3,
  });
  const hlGeo = new THREE.BoxGeometry(0.36, 0.1, 0.05);
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx, 0.58, -2.16);
    chassisGroup.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 0.05), brakeLightsMat);
  tailBar.position.set(0, 0.64, 2.16);
  chassisGroup.add(tailBar);

  // Camera anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(-0.355, 1.11, 0.02);
  chassisGroup.add(cockpitAnchor);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(0, 1.04, -0.92);
  chassisGroup.add(hoodAnchor);

  // 4 Wheels with multi-spoke alloy rims & brake calipers
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6df, metalness: 0.85, roughness: 0.2 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 });
  const wheelGeo = new THREE.CylinderGeometry(config.wheelRadius, config.wheelRadius, 0.27, 24);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(config.wheelRadius * 0.62, config.wheelRadius * 0.62, 0.275, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.28, config.wheelRadius * 1.15, 0.042);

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
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.1), caliperMat);
    caliper.position.set(wx < 0 ? 0.05 : -0.05, 0.04, 0.14);
    steerGroup.add(caliper);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, rimMat);
    const spokeA = new THREE.Mesh(spokeGeo, carbonMat);
    const spokeB = new THREE.Mesh(spokeGeo, carbonMat);
    spokeB.rotation.x = Math.PI / 3;
    const spokeC = new THREE.Mesh(spokeGeo, carbonMat);
    spokeC.rotation.x = (Math.PI * 2) / 3;
    spinGroup.add(tire, hub, spokeA, spokeB, spokeC);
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
    speedNeedle,
    rpmNeedle,
    brakeLightsMat,
    cockpitAnchor,
    hoodAnchor,
  };
}

export function syncCarRig(rig: CarRig, state: VehicleState, braking: boolean): void {
  rig.root.position.set(state.x, state.y, state.z);
  rig.root.rotation.set(0, -state.yaw, 0);

  rig.chassisGroup.rotation.set(state.pitch, 0, -state.roll);
  const avgComp =
    (state.wheels[0].compression +
      state.wheels[1].compression +
      state.wheels[2].compression +
      state.wheels[3].compression) *
    0.25;
  rig.chassisGroup.position.y = 0.11 - avgComp * 0.45;

  // Steering wheel & working analog dashboard needles
  rig.cockpitSteerWheel.rotation.z = -state.steerAngle * 2.8;

  const speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
  const speedNorm = Math.min(1, speedKmh / 240);
  rig.speedNeedle.rotation.z = Math.PI * 0.75 - speedNorm * Math.PI * 1.5;

  const rpmNorm = Math.min(1, Math.max(0, state.rpm / 7200));
  rig.rpmNeedle.rotation.z = Math.PI * 0.75 - rpmNorm * Math.PI * 1.5;

  rig.brakeLightsMat.emissiveIntensity = braking ? 2.6 : 0.3;

  for (let i = 0; i < 4; i++) {
    const w = state.wheels[i];
    const steerGroup = rig.wheelSteerGroups[i];
    const spinMesh = rig.wheelSpinMeshes[i];

    steerGroup.position.y = Math.max(0.28, 0.34 + (w.groundHeight - state.y));
    steerGroup.rotation.y = -w.steerAngle;
    spinMesh.rotation.x = -w.spinAngle;
  }
}
