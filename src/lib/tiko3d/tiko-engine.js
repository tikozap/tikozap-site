import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { TikoBlink } from './tiko-blink.js';
import { TikoMotion } from './tiko-motion.js';
import { TikoFloat } from './tiko-float.js';
import { TikoBehavior } from './tiko-behavior.js';
import { TikoLiveBridge } from './tiko-live-bridge.js';

export class TikoEngine {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.mode = options.mode || 'working';

    this.disposed = false;
    this.visible = options.visible !== false;
    this.ready = false;
    this.model = null;
    this.dimensions = null;

    this.blink = null;
    this.motion = null;
    this.float = null;
    this.behavior = null;
    this.liveBridge = null;

    this.mouthMeshes = [];

    this.geometries = new Set();
    this.materials = new Set();
    this.textures = new Set();

    this.scene = new THREE.Scene();

    this.camera = new THREE.OrthographicCamera(
      -1, 1, 1, -1, 0.01, 100
    );

    this.camera.position.set(0, 0, 5);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true
    });

    this.renderer.outputColorSpace =
      THREE.SRGBColorSpace;

    this.renderer.toneMapping =
      THREE.NeutralToneMapping;

    this.renderer.toneMappingExposure = 0.85;

    this.renderer.setClearColor(0x000000, 0);

    this.renderer.domElement.style.display = 'block';

    container.appendChild(this.renderer.domElement);

    this.createLighting();

    this.resizeObserver = new ResizeObserver(
      () => this.resize()
    );

    this.resizeObserver.observe(container);

    this.resize();
  }

  createLighting() {
    const pmrem = new THREE.PMREMGenerator(
      this.renderer
    );

    const room = new RoomEnvironment();

    const softbox = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3, 3, 3),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );

    softbox.position.set(0, 3, 5);
    softbox.lookAt(0, 0, 0);

    room.add(softbox);

    this.environment = pmrem.fromScene(
      room, 0.04
    );

    this.scene.environment =
      this.environment.texture;

    this.scene.environmentIntensity = 0.65;

    room.dispose();

    // Independent pupil reflection environment.
    const eyeRoom = new THREE.Scene();

    eyeRoom.background =
      new THREE.Color(0x080b12);

    const eyeSoftbox = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 4.0),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.5, 2.5, 2.5),
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );

    eyeSoftbox.position.set(0, 1.0, 4.0);
    eyeSoftbox.lookAt(0, 0, 0);

    eyeRoom.add(eyeSoftbox);

    this.eyeEnvironment = pmrem.fromScene(
      eyeRoom, 0.02
    );

    eyeSoftbox.geometry.dispose();
    eyeSoftbox.material.dispose();

    pmrem.dispose();

    const keyLight =
      new THREE.DirectionalLight(0xffffff, 2.0);

    keyLight.position.set(-3, 5, 5);
    this.scene.add(keyLight);

    const fillLight =
      new THREE.DirectionalLight(0xffffff, 0.6);

    fillLight.position.set(3, 1, 4);
    this.scene.add(fillLight);
  }

  collectResources(root) {
    root.traverse(obj => {
      if (obj.geometry) {
        this.geometries.add(obj.geometry);
      }

      if (!obj.material) return;

      const materials = Array.isArray(obj.material)
        ? obj.material
        : [obj.material];

      for (const mat of materials) {
        this.materials.add(mat);

        for (const value of Object.values(mat)) {
          if (value?.isTexture) {
            this.textures.add(value);
          }
        }
      }
    });
  }

  applyMaterials() {
    const processed = new Set();

    this.model.traverse(obj => {
      if (!obj.isMesh) return;

      const materials = Array.isArray(obj.material)
        ? obj.material
        : [obj.material];

      for (const mat of materials) {
        if (processed.has(mat)) continue;
        processed.add(mat);

        if (mat.name === 'Tiko_Gold_Premium_01.001') {
          if (mat.map?.image) {
            const image = mat.map.image;
            const canvas =
              document.createElement('canvas');

            canvas.width = image.width;
            canvas.height = image.height;

            const ctx = canvas.getContext('2d');

            if (ctx) {
              ctx.filter =
                'brightness(108%) saturate(70%)';

              ctx.drawImage(image, 0, 0);

              const texture = mat.map.clone();

              texture.image = canvas;
              texture.needsUpdate = true;

              mat.map = texture;
            }
          }

          mat.metalness = 0.35;
        }

        if (mat.name === 'Tiko_Mouth_Turquoise') {
          mat.emissiveIntensity = 1.25;
        }

        if (
          mat.name === 'Tiko_Catchlight_Material_L_Web' ||
          mat.name === 'Tiko_Catchlight_Material_R_Web'
        ) {
          mat.visible = true;
        }

        if (mat.name === 'Tiko_Eye_Dark_Web') {
          mat.roughness = 0.06;
          mat.envMap = this.eyeEnvironment.texture;
          mat.envMapIntensity = 1.5;
        }

        if (mat.name === 'Tiko_Black_Face') {
          mat.envMapIntensity = 0.4;
        }

        mat.needsUpdate = true;
      }
    });
  }

  async initialize() {
    if (this.disposed || this.ready) return;

    const loader = new GLTFLoader();

    const gltf = await loader.loadAsync(
      '/models/Tiko_Web_01.glb'
    );

    if (this.disposed) {
      this.collectResources(gltf.scene);
      this.releaseModelResources();
      return;
    }

    this.model = gltf.scene;

    // Track original resources before cloning.
    this.collectResources(this.model);

    this.applyMaterials();

    this.scene.add(this.model);

    const bounds = new THREE.Box3()
      .setFromObject(this.model);

    const center = bounds.getCenter(
      new THREE.Vector3()
    );

    this.dimensions = bounds.getSize(
      new THREE.Vector3()
    );

    this.model.position.sub(center);

    this.model.updateMatrixWorld(true);

    this.blink = new TikoBlink(this.model);
    this.motion = new TikoMotion(this.model);
    this.behavior = new TikoBehavior(this.motion);

    this.float = new TikoFloat(
      this.model,
      this.scene
    );

    this.float.showBoundary(false);

    // Include cloned blink resources.
    this.collectResources(this.scene);

    this.model.traverse(obj => {
      if (
        obj.isMesh &&
        obj.morphTargetDictionary &&
        'Idle_Smile' in obj.morphTargetDictionary
      ) {
        this.mouthMeshes.push(obj);
      }
    });

    this.setPose('Idle_Smile');

    this.liveBridge = new TikoLiveBridge(this);

    this.ready = true;

    this.setMode(this.mode);

    this.syncAnimationLoop();
  }

  setVisible(visible) {
    if (this.disposed) return;

    const next = Boolean(visible);

    if (this.visible === next) return;

    this.visible = next;

    if (next && this.ready) {
      this.setMode(this.mode);
    }

    this.syncAnimationLoop();
  }

  syncAnimationLoop() {
    if (this.disposed) return;

    this.renderer.setAnimationLoop(
      this.ready && this.visible
        ? now => this.update(now)
        : null
    );
  }

  setPose(name) {
    for (const mesh of this.mouthMeshes) {
      mesh.morphTargetInfluences.fill(0);

      const index =
        mesh.morphTargetDictionary[name];

      if (index !== undefined) {
        mesh.morphTargetInfluences[index] = 1;
      }
    }
  }

  setMode(mode) {
    if (
      mode !== 'floating' &&
      mode !== 'working'
    ) return;

    this.mode = mode;

    if (!this.ready || this.disposed) return;

    this.liveBridge?.stop({ immediate: true });

    this.float.stop();

    this.motion.disable();

    this.behavior.setState('idle');

    this.setPose('Idle_Smile');

    this.blink.enable();
    this.motion.enable();

    if (mode === 'floating') {
      this.float.start();
    }

    this.resize();
  }

  startLiveVoice() {
    if (
      !this.ready ||
      this.disposed ||
      this.mode !== 'working'
    ) return;

    this.liveBridge?.start();
  }

  prepareLiveAudio() {
    if (this.disposed || !this.liveBridge) {
      return Promise.resolve();
    }

    return this.liveBridge.prepareAudio();
  }

  attachLiveAudio(stream) {
    if (this.disposed || !this.liveBridge) {
      return Promise.resolve();
    }

    return this.liveBridge.attachAudio(stream);
  }

  handleLiveEvent(event) {
    if (this.disposed) return;

    this.liveBridge?.handleEvent(event);
  }

  stopLiveVoice() {
    if (this.disposed) return;

    this.liveBridge?.stop();
  }

  resize() {
    if (this.disposed) return;

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    if (!width || !height) return;

    this.renderer.setPixelRatio(
      2
    );

    this.renderer.setSize(width, height);

    if (!this.dimensions) return;

    const body = this.dimensions;

    let unitsPerPixel;

    if (this.mode === 'floating' && this.float) {
      const radius = body.length() / 2;

      const requiredWidth =
        2 * (this.float.travel.x + radius);

      const requiredHeight =
        2 * (this.float.travel.y + radius);

      unitsPerPixel = Math.max(
        body.y / 150,
        requiredWidth / (width * 0.94),
        requiredHeight / (height * 0.94)
      );
    } else {
      const headSize = Math.min(
        150,
        width * 0.90,
        height * 0.90
      );

      unitsPerPixel = body.y / headSize;
    }

    this.camera.left =
      -width * unitsPerPixel / 2;

    this.camera.right =
      width * unitsPerPixel / 2;

    this.camera.top =
      height * unitsPerPixel / 2;

    this.camera.bottom =
      -height * unitsPerPixel / 2;

    this.camera.updateProjectionMatrix();
  }

  update(now) {
    if (!this.ready || this.disposed || !this.visible) return;

    this.liveBridge?.update(now);

    this.blink.update(now);

    this.liveBridge?.afterBlink(now);

    const offset = this.float.update(now);

    const yaw = this.float.active
      ? this.float.yaw
      : null;

    const pitch = this.float.active
      ? this.float.pitch
      : 0;

    this.motion.update(
      now,
      0,
      offset,
      yaw,
      pitch
    );

    this.renderer.render(
      this.scene,
      this.camera
    );
  }

  hitTest(clientX, clientY) {
    if (
      !this.ready ||
      this.disposed ||
      !this.model
    ) return false;

    const rect =
      this.renderer.domElement.getBoundingClientRect();

    if (!rect.width || !rect.height) return false;

    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) return false;

    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.model.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);

    const raycaster = new THREE.Raycaster();

    raycaster.setFromCamera(pointer, this.camera);

    const hits = raycaster.intersectObject(
      this.model,
      true
    );

    return hits.some(hit => {
      if (!hit.object.isMesh) return false;

      let object = hit.object;

      while (object) {
        if (!object.visible) return false;
        object = object.parent;
      }

      const material = Array.isArray(hit.object.material)
        ? hit.object.material[hit.face?.materialIndex ?? 0]
        : hit.object.material;

      return Boolean(
        material &&
        material.visible &&
        material.opacity > 0
      );
    });
  }

  releaseModelResources() {
    for (const geometry of this.geometries) {
      geometry.dispose();
    }

    for (const material of this.materials) {
      material.dispose();
    }

    for (const texture of this.textures) {
      if (
        texture !== this.environment?.texture &&
        texture !== this.eyeEnvironment?.texture
      ) {
        texture.dispose();
      }
    }

    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }

  dispose() {
    if (this.disposed) return;

    this.disposed = true;
    this.ready = false;

    this.renderer.setAnimationLoop(null);

    this.resizeObserver.disconnect();

    this.liveBridge?.dispose();
    this.liveBridge = null;

    this.float?.stop();
    this.motion?.disable();
    this.blink?.disable();

    this.releaseModelResources();

    this.scene.environment = null;

    this.environment?.dispose();
    this.eyeEnvironment?.dispose();

    this.scene.clear();

    this.renderer.dispose();
    this.renderer.domElement.remove();

    this.mouthMeshes.length = 0;
    this.model = null;
  }
}
