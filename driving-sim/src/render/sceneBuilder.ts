import * as THREE from 'three';
import { SPEED_BUMPS, TRACK_BOUNDS } from '../physics/surfaces';

/**
 * Builds an optimized 3D proving ground with dry asphalt, a wet low-grip patch,
 * a gravel skidpad, sinusoidal speed bumps, slalom cones, and perimeter barriers.
 */
export function buildTestTrack(scene: THREE.Scene): void {
  scene.background = new THREE.Color(0x9ec5e8);
  scene.fog = new THREE.Fog(0x9ec5e8, 90, 260);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x3b4238, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff6e5, 1.45);
  sun.position.set(55, 85, 45);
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

  // Base dry asphalt ground
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2d3036,
    roughness: 0.88,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), asphaltMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle grid lines on asphalt for speed perception
  const grid = new THREE.GridHelper(size, 52, 0x454a54, 0x373b44);
  grid.position.y = 0.005;
  scene.add(grid);

  // Wet low-grip zone (x in [28..58], z in [-70..10])
  const wetMat = new THREE.MeshStandardMaterial({
    color: 0x1b2b3b,
    roughness: 0.16,
    metalness: 0.45,
  });
  const wetPatch = new THREE.Mesh(new THREE.PlaneGeometry(30, 80), wetMat);
  wetPatch.rotation.x = -Math.PI / 2;
  wetPatch.position.set(43, 0.01, -30);
  wetPatch.receiveShadow = true;
  scene.add(wetPatch);

  // Gravel skidpad zone (x in [-75..-25], z in [-40..40])
  const gravelMat = new THREE.MeshStandardMaterial({
    color: 0x7b6a53,
    roughness: 0.98,
    metalness: 0.0,
  });
  const gravelPatch = new THREE.Mesh(new THREE.PlaneGeometry(50, 80), gravelMat);
  gravelPatch.rotation.x = -Math.PI / 2;
  gravelPatch.position.set(-50, 0.01, 0);
  gravelPatch.receiveShadow = true;
  scene.add(gravelPatch);

  // Speed bumps
  const bumpMat = new THREE.MeshStandardMaterial({
    color: 0xe6b800,
    roughness: 0.65,
  });
  for (const b of SPEED_BUMPS) {
    const bumpGeo = new THREE.CylinderGeometry(b.height, b.height, b.halfWidth * 2, 12, 1, false, 0, Math.PI);
    bumpGeo.rotateZ(Math.PI / 2);
    const bumpMesh = new THREE.Mesh(bumpGeo, bumpMat);
    bumpMesh.scale.set(1, 1, b.halfLength / b.height);
    bumpMesh.position.set(b.x, 0.01, b.z);
    bumpMesh.castShadow = true;
    bumpMesh.receiveShadow = true;
    scene.add(bumpMesh);
  }

  // Slalom cones along main straightaway (instanced for 1 draw call!)
  const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 10);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.5 });
  const coneCount = 14;
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, coneCount);
  cones.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < coneCount; i++) {
    const side = i % 2 === 0 ? -4.5 : 4.5;
    dummy.position.set(side, 0.36, -15 - i * 8);
    dummy.updateMatrix();
    cones.setMatrixAt(i, dummy.matrix);
  }
  scene.add(cones);

  // Perimeter safety barriers
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xbfc5ce, roughness: 0.7 });
  const wallThickness = 1.5;
  const wallHeight = 1.4;
  const half = TRACK_BOUNDS.halfSize;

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
