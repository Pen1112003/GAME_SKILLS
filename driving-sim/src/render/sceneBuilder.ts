import * as THREE from 'three';
import { SPEED_BUMPS, TRACK_BOUNDS } from '../physics/surfaces';
import {
  createAsphaltTexture,
  createCurbTexture,
  createGravelTexture,
  createWetTexture,
} from './textures';

/**
 * Builds an optimized, high-detail 3D proving ground with textured asphalt,
 * wet reflective zone, gravel skidpad, FIA curbs, start gantry, speed bumps,
 * slalom cones, and instanced trees/light poles.
 */
export function buildTestTrack(scene: THREE.Scene): void {
  scene.background = new THREE.Color(0x8ec0e8);
  scene.fog = new THREE.Fog(0x8ec0e8, 95, 270);

  const hemi = new THREE.HemisphereLight(0xe4f3ff, 0x3b4436, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4df, 1.5);
  sun.position.set(55, 88, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 220;
  const d = 95;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  scene.add(sun);

  const size = TRACK_BOUNDS.halfSize * 2;

  // Textured Asphalt ground
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture(),
    roughness: 0.86,
    metalness: 0.06,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), asphaltMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Wet low-grip zone (x in [28..58], z in [-70..10])
  const wetMat = new THREE.MeshStandardMaterial({
    map: createWetTexture(),
    roughness: 0.14,
    metalness: 0.5,
  });
  const wetPatch = new THREE.Mesh(new THREE.PlaneGeometry(30, 80), wetMat);
  wetPatch.rotation.x = -Math.PI / 2;
  wetPatch.position.set(43, 0.01, -30);
  wetPatch.receiveShadow = true;
  scene.add(wetPatch);

  // Gravel skidpad zone (x in [-75..-25], z in [-40..40])
  const gravelMat = new THREE.MeshStandardMaterial({
    map: createGravelTexture(),
    roughness: 0.98,
    metalness: 0.0,
  });
  const gravelPatch = new THREE.Mesh(new THREE.PlaneGeometry(50, 80), gravelMat);
  gravelPatch.rotation.x = -Math.PI / 2;
  gravelPatch.position.set(-50, 0.01, 0);
  gravelPatch.receiveShadow = true;
  scene.add(gravelPatch);

  // Red-white FIA curbs bordering the main straightaway (x = -9 and x = 9)
  const curbMat = new THREE.MeshStandardMaterial({
    map: createCurbTexture(),
    roughness: 0.7,
  });
  for (const cx of [-9.2, 9.2]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 150), curbMat);
    curb.position.set(cx, 0.025, -45);
    curb.receiveShadow = true;
    scene.add(curb);
  }

  // Dashed center lane markings (instanced = 1 draw call)
  const dashGeo = new THREE.PlaneGeometry(0.22, 3.2);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe8ecf2 });
  const dashCount = 20;
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(0, 0.012, 22 - i * 7.2);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashes);

  // Start / Finish Gantry
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x20252d, metalness: 0.6, roughness: 0.4 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.5 });
  for (const gx of [-9.5, 9.5]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), gantryMat);
    post.position.set(gx, 2.6, -10);
    post.castShadow = true;
    scene.add(post);
  }
  const crossbeam = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.1, 0.6), bannerMat);
  crossbeam.position.set(0, 5.0, -10);
  crossbeam.castShadow = true;
  scene.add(crossbeam);

  // Speed bumps
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xe6b800, roughness: 0.6 });
  for (const b of SPEED_BUMPS) {
    const bumpGeo = new THREE.CylinderGeometry(b.height, b.height, b.halfWidth * 2, 14, 1, false, 0, Math.PI);
    bumpGeo.rotateZ(Math.PI / 2);
    const bumpMesh = new THREE.Mesh(bumpGeo, bumpMat);
    bumpMesh.scale.set(1, 1, b.halfLength / b.height);
    bumpMesh.position.set(b.x, 0.01, b.z);
    bumpMesh.castShadow = true;
    bumpMesh.receiveShadow = true;
    scene.add(bumpMesh);
  }

  // Slalom cones (instanced)
  const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 10);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.45 });
  const coneCount = 14;
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, coneCount);
  cones.castShadow = true;
  for (let i = 0; i < coneCount; i++) {
    const side = i % 2 === 0 ? -4.5 : 4.5;
    dummy.position.set(side, 0.36, -18 - i * 7.5);
    dummy.updateMatrix();
    cones.setMatrixAt(i, dummy.matrix);
  }
  scene.add(cones);

  // Instanced perimeter trees for speed reference & scenery
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const crownGeo = new THREE.ConeGeometry(1.9, 4.6, 7);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.85 });

  const treeCoords: [number, number][] = [];
  const half = TRACK_BOUNDS.halfSize;
  for (let p = -110; p <= 110; p += 22) {
    treeCoords.push([p, -half + 6], [p, half - 6], [-half + 6, p], [half - 6, p]);
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  treeCoords.forEach(([tx, tz], i) => {
    dummy.position.set(tx, 1.2, tz);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 4.3, tz);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunks, crowns);

  // Perimeter safety barriers
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xbfc5ce, roughness: 0.65 });
  const wallThickness = 1.5;
  const wallHeight = 1.4;
  const walls: [number, number, number, number][] = [
    [0, -half, size, wallThickness],
    [0, half, size, wallThickness],
    [-half, 0, wallThickness, size],
    [half, 0, wallThickness, size],
  ];
  for (const [wx, wz, w, dLen] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallHeight, dLen), wallMat);
    wall.position.set(wx, wallHeight / 2, wz);
    wall.receiveShadow = true;
    scene.add(wall);
  }
}
