import { TIKO_DEBUG } from './tiko-debug.js';

import * as THREE from 'three';

export class TikoBlink {
  constructor(model) {
    this.value = { value: 0 };
    this.meshes = [];

    this.autoEnabled = false;
    this.blinkStarted = null;
    this.nextBlink = Infinity;
    this.doublePending = false;

    this.singleBlink = false;

    this.closeDuration = 65;
    this.holdDuration = 15;
    this.openDuration = 80;

    model.updateMatrixWorld(true);

    const inverse = model.matrixWorld.clone().invert();

    const sides = [
      ['Tiko_Eye_L', 'Tiko_Catchlight_L'],
      ['Tiko_Eye_R', 'Tiko_Catchlight_R']
    ];

    for (const [eyeName, catchlightName] of sides) {
      const eye = model.getObjectByName(eyeName);
      const catchlight = model.getObjectByName(catchlightName);

      if (!eye) {
        console.warn('Blink eye not found:', eyeName);
        continue;
      }

      const bounds = new THREE.Box3();
      bounds.makeEmpty();

      eye.traverse((obj) => {
        if (!obj.isMesh) return;

        const position = obj.geometry.attributes.position;

        const transform = inverse.clone()
          .multiply(obj.matrixWorld);

        const point = new THREE.Vector3();

        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i);
          point.applyMatrix4(transform);
          bounds.expandByPoint(point);
        }
      });

      const minY = bounds.min.y;
      const maxY = bounds.max.y;

      TIKO_DEBUG && console.log('Blink bounds:', eyeName, minY, maxY);

      for (const root of [eye, catchlight]) {
        if (!root) continue;

        root.traverse((obj) => {
          if (!obj.isMesh) return;

          const transform = inverse.clone()
            .multiply(obj.matrixWorld);

          const position = obj.geometry.attributes.position;
          const heights = new Float32Array(position.count);
          const point = new THREE.Vector3();

          obj.geometry = obj.geometry.clone();

          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i);
            point.applyMatrix4(transform);

            heights[i] =
              (point.y - minY) / (maxY - minY);
          }

          obj.geometry.setAttribute(
            'tikoBlinkHeight',
            new THREE.BufferAttribute(heights, 1)
          );

          const prepareMaterial = (original) => {
            const mat = original.clone();
            const blink = this.value;

            mat.onBeforeCompile = (shader) => {
              shader.uniforms.tikoBlink = blink;

              shader.vertexShader = `
                attribute float tikoBlinkHeight;
                varying float vTikoBlinkHeight;
              ` + shader.vertexShader;

              shader.vertexShader =
                shader.vertexShader.replace(
                  '#include <begin_vertex>',
                  `#include <begin_vertex>
                   vTikoBlinkHeight = tikoBlinkHeight;`
                );

              shader.fragmentShader = `
                uniform float tikoBlink;
                varying float vTikoBlinkHeight;
              ` + shader.fragmentShader;

              shader.fragmentShader =
                shader.fragmentShader.replace(
                  '#include <clipping_planes_fragment>',
                  `#include <clipping_planes_fragment>

                   if (
                     tikoBlink >= 0.999 ||
                     (
                       tikoBlink > 0.0 &&
                       vTikoBlinkHeight > (1.0 - tikoBlink)
                     )
                   ) {
                     discard;
                   }`
                );
            };

            mat.customProgramCacheKey =
              () => 'tiko-blink-v1';

            mat.needsUpdate = true;

            return mat;
          };

          obj.material = Array.isArray(obj.material)
            ? obj.material.map(prepareMaterial)
            : prepareMaterial(obj.material);

          this.meshes.push(obj);
        });
      }
    }

    TIKO_DEBUG && console.log(
      'Blink controller ready:',
      this.meshes.length,
      'meshes'
    );
  }

  schedule(now) {
    this.nextBlink =
      now + 4000 + Math.random() * 4000;
  }

  blinkOnce(now = performance.now()) {
    this.disable();
    this.singleBlink = true;
    this.blinkStarted = now;
  }

  enable(now = performance.now()) {
    this.singleBlink = false;
    this.autoEnabled = true;
    this.blinkStarted = null;
    this.doublePending = false;
    this.set(0);
    this.schedule(now);
  }

  disable() {
    this.singleBlink = false;
    this.autoEnabled = false;
    this.blinkStarted = null;
    this.doublePending = false;
    this.nextBlink = Infinity;
    this.set(0);
  }

  update(now) {
    if (!this.autoEnabled && !this.singleBlink) return;

    if (this.blinkStarted === null) {
      if (now < this.nextBlink) return;

      this.blinkStarted = now;
    }

    const elapsed = now - this.blinkStarted;

    const close = this.closeDuration;
    const hold = this.holdDuration;
    const open = this.openDuration;

    const smooth = (t) =>
      t * t * (3 - 2 * t);

    if (elapsed < close) {
      this.set(smooth(elapsed / close));

    } else if (elapsed < close + hold) {
      this.set(1);

    } else if (elapsed < close + hold + open) {
      const t = (elapsed - close - hold) / open;
      this.set(1 - smooth(t));

    } else {
      this.set(0);
      this.blinkStarted = null;

      if (this.singleBlink) {
        this.singleBlink = false;
        this.nextBlink = Infinity;
        return;
      }

      if (this.doublePending) {
        this.doublePending = false;
        this.schedule(now);

      } else if (Math.random() < 0.10) {
        this.doublePending = true;
        this.nextBlink = now + 180;

      } else {
        this.schedule(now);
      }
    }
  }

  set(value) {
    this.value.value = THREE.MathUtils.clamp(
      value, 0, 1
    );
  }
}
