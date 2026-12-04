import * as THREE from 'three';
import type { SurfaceType, VehicleState } from '../physics/types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
}

const MAX_SKIDS = 260;
const MAX_PARTICLES = 140;

/**
 * Object-pooled tire skidmarks and surface-aware particles (tire smoke, water spray, gravel dust)
 * rendered with 2 InstancedMeshes for minimal mobile draw calls.
 */
export class TrackEffects {
  private skidMesh: THREE.InstancedMesh;
  private skidIndex = 0;
  private skidDummy = new THREE.Object3D();
  private lastSkidPos: [THREE.Vector3 | null, THREE.Vector3 | null, THREE.Vector3 | null, THREE.Vector3 | null] = [
    null,
    null,
    null,
    null,
  ];

  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleDummy = new THREE.Object3D();
  private particleCursor = 0;

  private readonly smokeColor = new THREE.Color(0xd8dde4);
  private readonly sprayColor = new THREE.Color(0x9ed4f5);
  private readonly dustColor = new THREE.Color(0x9b876c);

  constructor(scene: THREE.Scene) {
    const skidGeo = new THREE.PlaneGeometry(0.28, 0.72);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111215,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
    this.skidMesh.frustumCulled = false;
    for (let i = 0; i < MAX_SKIDS; i++) {
      this.skidDummy.scale.set(0, 0, 0);
      this.skidDummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
    }
    scene.add(this.skidMesh);

    const pGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.6,
        size: 1,
        color: this.smokeColor.clone(),
      });
      this.particleDummy.scale.set(0, 0, 0);
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      this.particleMesh.setColorAt(i, this.smokeColor);
    }
    scene.add(this.particleMesh);
  }

  public update(state: VehicleState, dt: number): void {
    const speed = Math.hypot(state.vx, state.vz);
    const cosYaw = Math.cos(state.yaw);
    const sinYaw = Math.sin(state.yaw);
    const fwdX = sinYaw;
    const fwdZ = -cosYaw;
    const rightX = cosYaw;
    const rightZ = sinYaw;

    let skidDirty = false;

    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      const wx = state.x + w.localX * rightX - w.localZ * fwdX;
      const wz = state.z + w.localX * rightZ - w.localZ * fwdZ;
      const slip = Math.max(w.lateralSlip, w.longitudinalSlip);

      // Emit skidmark on asphalt when slipping heavily
      if (w.surface === 'asphalt' && slip > 0.45 && speed > 2.2) {
        const prev = this.lastSkidPos[i];
        const dist = prev ? Math.hypot(wx - prev.x, wz - prev.z) : 999;
        if (dist > 0.48) {
          this.skidDummy.position.set(wx, w.groundHeight + 0.018, wz);
          this.skidDummy.rotation.set(0, -state.yaw - w.steerAngle, 0);
          this.skidDummy.scale.set(1, 1, 1);
          this.skidDummy.updateMatrix();
          this.skidMesh.setMatrixAt(this.skidIndex, this.skidDummy.matrix);
          this.skidIndex = (this.skidIndex + 1) % MAX_SKIDS;
          this.lastSkidPos[i] = new THREE.Vector3(wx, w.groundHeight, wz);
          skidDirty = true;
        }
      } else {
        this.lastSkidPos[i] = null;
      }

      // Emit surface-specific particles (smoke / water spray / gravel dust)
      const shouldSpray =
        (w.surface === 'asphalt' && slip > 0.5 && speed > 3) ||
        (w.surface === 'wet' && speed > 4.5) ||
        (w.surface === 'gravel' && speed > 2.5);

      if (shouldSpray && Math.random() < 0.45) {
        this.spawnParticle(wx, w.groundHeight + 0.14, wz, state.vx, state.vz, w.surface);
      }
    }

    if (skidDirty) {
      this.skidMesh.instanceMatrix.needsUpdate = true;
    }

    // Update particle pool
    let pDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.particleDummy.scale.set(0, 0, 0);
        this.particleDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
        pDirty = true;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 1.2 * dt; // gentle gravity/settling

      const lifeT = p.age / p.maxAge;
      const scale = p.size * (0.6 + lifeT * 1.4) * (1 - lifeT * 0.45);
      this.particleDummy.position.set(p.x, p.y, p.z);
      this.particleDummy.scale.set(scale, scale, scale);
      this.particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.particleDummy.matrix);
      pDirty = true;
    }

    if (pDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    carVx: number,
    carVz: number,
    surface: SurfaceType,
  ): void {
    const idx = this.particleCursor;
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    const p = this.particles[idx];

    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.25;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.25;
    p.vx = carVx * 0.25 + (Math.random() - 0.5) * 1.4;
    p.vy = 0.7 + Math.random() * 1.1;
    p.vz = carVz * 0.25 + (Math.random() - 0.5) * 1.4;
    p.age = 0;
    p.maxAge = surface === 'wet' ? 0.45 : 0.75;
    p.size = surface === 'gravel' ? 1.15 : 0.9;

    const col = surface === 'wet' ? this.sprayColor : surface === 'gravel' ? this.dustColor : this.smokeColor;
    p.color.copy(col);
    this.particleMesh.setColorAt(idx, p.color);
  }
}
