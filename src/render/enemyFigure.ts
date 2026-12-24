import * as THREE from 'three';
import type { BodyPart, Enemy } from '../core';

const CLOTH = new THREE.MeshStandardMaterial({ color: 0x8a8462, roughness: 0.85 });
const SKIN = new THREE.MeshStandardMaterial({ color: 0xb98b68, roughness: 0.7 });
const GUN = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.5 });

/**
 * A grey-box enemy soldier (M2 replaces it with an animated model). Each body part is its own
 * mesh tagged with `{ enemyId, part }`, so a tap can tell where it landed (GDD §4.3).
 */
export class EnemyFigure {
  readonly group = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];
  private readonly body = new THREE.Group();
  pickable = true;

  constructor(readonly id: string) {
    const part = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      name: BodyPart,
      x: number,
      y: number,
      z = 0,
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.userData = { enemyId: id, part: name };
      this.body.add(mesh);
      this.hitMeshes.push(mesh);
      return mesh;
    };
    part(new THREE.BoxGeometry(0.16, 0.85, 0.2), CLOTH, 'legs', -0.1, 0.43);
    part(new THREE.BoxGeometry(0.16, 0.85, 0.2), CLOTH, 'legs', 0.1, 0.43);
    part(new THREE.BoxGeometry(0.44, 0.6, 0.26), CLOTH, 'torso', 0, 1.15);
    part(new THREE.BoxGeometry(0.11, 0.58, 0.13), CLOTH, 'arms', -0.29, 1.13);
    part(new THREE.BoxGeometry(0.11, 0.58, 0.13), CLOTH, 'arms', 0.29, 1.13);
    part(new THREE.SphereGeometry(0.13, 16, 12), SKIN, 'head', 0, 1.62);
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.7), GUN);
    rifle.position.set(0.18, 1.2, -0.3);
    rifle.castShadow = true;
    this.body.add(rifle);
    this.group.add(this.body);
  }

  update(prev: Enemy, cur: Enemy, alpha: number): void {
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    this.group.position.set(lerp(prev.pos.x, cur.pos.x), 0, lerp(prev.pos.z, cur.pos.z));
    this.group.rotation.y = cur.yaw;
    this.pickable = !cur.downed;
    if (cur.downed) {
      // Lies on the ground.
      this.body.rotation.x = -Math.PI / 2;
      this.body.position.set(0, 0.15, 0.9);
    } else {
      this.body.rotation.x = 0;
      this.body.position.set(0, 0, 0);
    }
  }
}
