import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { BALANCE, eyeHeight, type BodyPart, type Enemy, type SimState, type World } from '../core';
import { EnemyFigure } from './enemyFigure';

/**
 * Renders the simulation in first person (GDD §5, ADR-0002). It only reads state.
 * M0 is a grey box: physically based materials, a sky that also lights the scene, one sun with
 * soft shadows and filmic tone mapping, so the lighting pipeline for real assets is in place.
 */
export interface Quality {
  /** Highest device pixel ratio to render at. */
  maxPixelRatio: number;
  shadowMapSize: number;
  antialias: boolean;
}

/** GDD §5.2: phones get the same scene with cheaper settings. */
export function pickQuality(coarsePointer: boolean, low = false): Quality {
  // `low`: the cheapest settings, for slow machines and the e2e tests (software rendering in CI).
  if (low) return { maxPixelRatio: 0.5, shadowMapSize: 512, antialias: false };
  return coarsePointer
    ? { maxPixelRatio: 1.5, shadowMapSize: 1024, antialias: true }
    : { maxPixelRatio: 2, shadowMapSize: 2048, antialias: true };
}

const TRACER_SECONDS = 0.15;

function buildIntel(): THREE.Group {
  const g = new THREE.Group();
  const caseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xd9a400, roughness: 0.4, metalness: 0.3 }),
  );
  caseMesh.position.y = 0.06;
  caseMesh.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.7, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffd54a,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(caseMesh, ring);
  return g;
}

const SUN_DIRECTION = new THREE.Vector3().setFromSphericalCoords(
  1,
  THREE.MathUtils.degToRad(58),
  THREE.MathUtils.degToRad(140),
);

export class WorldView {
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly figures = new Map<string, EnemyFigure>();
  private readonly intel: THREE.Group;
  private readonly extraction: THREE.Mesh;
  private readonly gun = new THREE.Group();
  private readonly tracers: { line: THREE.Line; ttl: number }[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private recoil = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    world: World,
    private readonly quality: Quality,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.6;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera.rotation.order = 'YXZ';

    this.buildSky();
    this.buildWorld(world);

    this.intel = buildIntel();
    this.scene.add(this.intel);
    this.extraction = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x3ddc84,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    this.extraction.rotation.x = -Math.PI / 2;
    this.scene.add(this.extraction);
    this.buildGun();
    this.scene.add(this.camera);

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /**
   * Draws the state; `prev` and `alpha` interpolate between two ticks for smooth motion.
   * `frameDt` (real seconds) drives effects that don't touch the rules (tracers, recoil).
   */
  render(prev: SimState, cur: SimState, alpha: number, frameDt: number): void {
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const p = cur.player;
    this.camera.position.set(
      lerp(prev.player.pos.x, p.pos.x),
      lerp(eyeHeight(prev), eyeHeight(cur)),
      lerp(prev.player.pos.z, p.pos.z),
    );
    this.camera.rotation.set(p.pitch, p.yaw, 0);
    this.camera.updateMatrixWorld();

    for (const id of cur.enemyOrder) {
      const e = cur.enemies[id]!;
      let fig = this.figures.get(id);
      if (!fig) {
        fig = new EnemyFigure(id);
        this.figures.set(id, fig);
        this.scene.add(fig.group);
      }
      fig.update(prev.enemies[id] ?? e, e, alpha);
    }

    const m = cur.mission;
    this.intel.visible = !m.hasIntel;
    this.intel.position.set(m.objective.x, 0, m.objective.z);
    this.intel.rotation.y = performance.now() / 1000;
    const ex = m.extraction;
    this.extraction.scale.set(ex.max.x - ex.min.x, ex.max.z - ex.min.z, 1);
    this.extraction.position.set((ex.min.x + ex.max.x) / 2, 0.02, (ex.min.z + ex.max.z) / 2);
    (this.extraction.material as THREE.MeshBasicMaterial).opacity = m.hasIntel ? 0.35 : 0.12;

    this.recoil = Math.max(0, this.recoil - frameDt * 6);
    this.gun.position.set(0.16, -0.16 + this.recoil * 0.01, -0.38 + this.recoil * 0.04);
    this.gun.rotation.x = this.recoil * 0.12;
    this.gun.visible = !p.downed && p.action?.kind !== 'bandage';

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]!;
      t.ttl -= frameDt;
      (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.ttl / TRACER_SECONDS);
      if (t.ttl <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** Shows a shot: a short-lived tracer from the shooter to where it went (GDD §4.3). */
  shot(
    state: SimState,
    shooterId: string,
    targetId: string,
    hit: boolean,
    part: BodyPart | null,
  ): void {
    const shooter = shooterId === 'player' ? state.player : state.enemies[shooterId];
    const target = targetId === 'player' ? state.player : state.enemies[targetId];
    if (!shooter || !target) return;
    let from: THREE.Vector3;
    if (shooterId === 'player') {
      this.recoil = 1;
      from = this.gun.localToWorld(new THREE.Vector3(0, 0.03, -0.45));
    } else {
      from = new THREE.Vector3(shooter.pos.x, 1.35, shooter.pos.z);
    }
    const h = BALANCE.bodyHeights[target.stance];
    const y = part === 'head' ? h.head : part === 'legs' ? h.legs : h.torso;
    const to = new THREE.Vector3(target.pos.x, y, target.pos.z);
    if (targetId === 'player') to.y -= 0.35; // don't draw the line straight into the camera
    if (!hit) {
      // A miss flies past: push the end point sideways and beyond.
      const dir = to.clone().sub(from).normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(
        0.6 + (state.tick % 5) * 0.15,
      );
      to.add(side).addScaledVector(dir, 6);
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 1 }),
    );
    this.tracers.push({ line, ttl: TRACER_SECONDS });
    this.scene.add(line);
  }

  /** The enemy and body part under a screen point, or null (GDD §4.3 target picking). */
  pick(clientX: number, clientY: number): { enemyId: string; part: BodyPart } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = [...this.figures.values()]
      .filter((f) => f.pickable)
      .flatMap((f) => f.hitMeshes);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const { enemyId, part } = hit.object.userData as { enemyId: string; part: BodyPart };
    return { enemyId, part };
  }

  /** Screen box of an enemy (client px), or null when it is behind the camera. */
  screenBox(enemy: Enemy): { x: number; top: number; bottom: number; width: number } | null {
    const fig = this.figures.get(enemy.id);
    const base = fig ? fig.group.position : new THREE.Vector3(enemy.pos.x, 0, enemy.pos.z);
    const head = this.toScreen(new THREE.Vector3(base.x, 1.85, base.z));
    const feet = this.toScreen(new THREE.Vector3(base.x, 0, base.z));
    if (!head || !feet) return null;
    const height = feet.y - head.y;
    return {
      x: (head.x + feet.x) / 2,
      top: head.y,
      bottom: feet.y,
      width: Math.max(28, height * 0.45),
    };
  }

  private toScreen(v: THREE.Vector3): { x: number; y: number } | null {
    const camSpace = v.clone().applyMatrix4(this.camera.matrixWorldInverse);
    if (camSpace.z > -0.1) return null;
    const p = v.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((p.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - p.y) / 2) * rect.height,
    };
  }

  /** A grey-box carbine held in view (M2 replaces it with a real model). */
  private buildGun(): void {
    const metal = new THREE.MeshStandardMaterial({
      color: 0x2b2d30,
      roughness: 0.6,
      metalness: 0.25,
    });
    const grip = new THREE.MeshStandardMaterial({ color: 0x3b3a33, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.42), metal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 10), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.33);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), grip);
    mag.position.set(0, -0.09, -0.06);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.18), grip);
    stock.position.set(0, -0.01, 0.27);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.05), metal);
    sight.position.set(0, 0.055, -0.1);
    this.gun.add(body, barrel, mag, stock, sight);
    this.gun.scale.setScalar(0.6);
    this.camera.add(this.gun);
  }

  private buildSky(): void {
    const sky = new Sky();
    sky.scale.setScalar(1000);
    const u = sky.material.uniforms;
    u['turbidity']!.value = 6;
    u['rayleigh']!.value = 1.4;
    u['mieCoefficient']!.value = 0.005;
    u['mieDirectionalG']!.value = 0.8;
    u['sunPosition']!.value.copy(SUN_DIRECTION);
    this.scene.add(sky);

    // Image-based light from the same sky, so materials pick up its colour.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.add(sky.clone());
    this.scene.environment = pmrem.fromScene(envScene).texture;
    // The sky shader is very bright (HDR); as fill light it only needs a fraction.
    this.scene.environmentIntensity = 0.18;
    pmrem.dispose();

    const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
    sun.position.copy(SUN_DIRECTION).multiplyScalar(60);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.quality.shadowMapSize);
    const c = sun.shadow.camera;
    c.left = c.bottom = -26;
    c.right = c.top = 26;
    c.near = 1;
    c.far = 150;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.fog = new THREE.Fog(0xb9c7d6, 40, 180);
  }

  private buildWorld(world: World): void {
    const { min, max } = world.bounds;
    const w = max.x - min.x;
    const d = max.z - min.z;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 200, d + 200),
      new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const yard = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.9 }),
    );
    yard.rotation.x = -Math.PI / 2;
    yard.position.set((min.x + max.x) / 2, 0.005, (min.z + max.z) / 2);
    yard.receiveShadow = true;
    this.scene.add(yard);

    const concrete = new THREE.MeshStandardMaterial({ color: 0xa3a19b, roughness: 0.85 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6239, roughness: 0.7 });
    for (const box of world.obstacles) {
      const bw = box.max.x - box.min.x;
      const bd = box.max.z - box.min.z;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, box.height, bd),
        box.height <= 1.2 ? wood : concrete,
      );
      mesh.position.set((box.min.x + box.max.x) / 2, box.height / 2, (box.min.z + box.max.z) / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  private resize(): void {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}
