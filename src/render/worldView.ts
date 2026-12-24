import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { eyeHeight, type SimState, type World } from '../core';

/**
 * Renders the simulation in first person (GDD §5, ADR-0002). It only reads state.
 * M0 is a grey box: physically based materials, a sky that also lights the scene, one sun with
 * soft shadows and filmic tone mapping, so the lighting pipeline for real assets is in place.
 */
export interface Quality {
  /** Highest device pixel ratio to render at. */
  maxPixelRatio: number;
  shadowMapSize: number;
}

/** GDD §5.2: phones get the same scene with cheaper settings. */
export function pickQuality(coarsePointer: boolean): Quality {
  return coarsePointer
    ? { maxPixelRatio: 1.5, shadowMapSize: 1024 }
    : { maxPixelRatio: 2, shadowMapSize: 2048 };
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
  private readonly marker: THREE.Mesh;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    world: World,
    private readonly quality: Quality,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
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

    // A patrolling marker that runs on world time: it shows focus mode freezing the world.
    this.marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.35, metalness: 0.2 }),
    );
    this.marker.castShadow = true;
    this.scene.add(this.marker);

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Draws the state; `prev` and `alpha` interpolate between two ticks for smooth motion. */
  render(prev: SimState, cur: SimState, alpha: number): void {
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const p = cur.player;
    this.camera.position.set(
      lerp(prev.player.pos.x, p.pos.x),
      lerp(eyeHeight(prev), eyeHeight(cur)),
      lerp(prev.player.pos.z, p.pos.z),
    );
    this.camera.rotation.set(p.pitch, p.yaw, 0);
    const t = lerp(prev.clock.worldTime, cur.clock.worldTime);
    this.marker.position.set(
      Math.cos(t * 0.6) * 8,
      0.9 + Math.sin(t * 2) * 0.15,
      Math.sin(t * 0.6) * 8,
    );
    this.renderer.render(this.scene, this.camera);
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
