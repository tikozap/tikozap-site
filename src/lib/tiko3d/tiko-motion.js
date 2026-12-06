import { TIKO_DEBUG } from './tiko-debug.js';

import * as THREE from 'three';

export class TikoMotion {
  constructor(model) {
    this.model = model;
    this.enabled = false;
    this.started = 0;
    this.lastUpdate = null;

    this.profile = {
      floating: 1,
      yaw: 1,
      pitch: 1,
      roll: 1,
      pitchOffset: 0,
      rollOffset: 0
    };

    this.targetProfile = { ...this.profile };

    this.basePosition = model.position.clone();
    this.baseQuaternion = model.quaternion.clone();

    model.updateMatrixWorld(true);

    const bounds = new THREE.Box3()
      .setFromObject(model);

    const size = bounds.getSize(
      new THREE.Vector3()
    );

    this.height = size.y;

    // Rotate around the visual center of Tiko.
    this.pivot = bounds.getCenter(
      new THREE.Vector3()
    );

    this.localOffset = this.basePosition.clone()
      .sub(this.pivot);

    this.floatAmplitude = this.height * 0.01;

    this.yawAmplitude = THREE.MathUtils.degToRad(2);
    this.pitchAmplitude = THREE.MathUtils.degToRad(0.8);
    this.rollAmplitude = THREE.MathUtils.degToRad(1.5);

    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.rotation = new THREE.Quaternion();
    this.offset = new THREE.Vector3();

    TIKO_DEBUG && console.log('Motion controller ready:', {
      height: this.height,
      floatAmplitude: this.floatAmplitude
    });
  }

  setProfile(profile) {
    this.targetProfile = {
      ...this.targetProfile,
      ...profile
    };
  }

  enable(now = performance.now()) {
    this.started = now;
    this.lastUpdate = now;
    this.enabled = true;
  }

  disable() {
    this.enabled = false;

    this.model.position.copy(this.basePosition);
    this.model.quaternion.copy(this.baseQuaternion);
  }

  update(
    now,
    showcaseYaw = 0,
    floatOffset = null,
    floatYaw = null,
    floatPitch = 0
  ) {
    if (!this.enabled) return;

    const t = (now - this.started) / 1000;

    const dt = Math.min(
      0.1,
      Math.max(0, (now - (this.lastUpdate ?? now)) / 1000)
    );

    this.lastUpdate = now;

    // Smoothly transition between behavior profiles.
    const blend = 1 - Math.exp(-dt / 0.35);

    for (const key of Object.keys(this.profile)) {
      this.profile[key] = THREE.MathUtils.lerp(
        this.profile[key],
        this.targetProfile[key],
        blend
      );
    }

    const p = this.profile;
    const wave = (period) =>
      Math.sin(t * Math.PI * 2 / period);

    // Gradually introduce movement.
    const fade = Math.min(1, Math.max(0, t / 1.5));

    const floating =
      wave(5.5) * this.floatAmplitude * fade * p.floating;

    const yaw =
      wave(9) * this.yawAmplitude * fade * p.yaw;

    const pitch =
      (
        wave(11) * this.pitchAmplitude * p.pitch +
        THREE.MathUtils.degToRad(p.pitchOffset)
      ) * fade;

    const roll =
      (
        wave(13) * this.rollAmplitude * p.roll +
        THREE.MathUtils.degToRad(p.rollOffset)
      ) * fade;

    if (floatYaw !== null) {
      // Free-floating: upright directional turning.
      this.euler.set(
        floatPitch,
        floatYaw,
        0,
        'YXZ'
      );
    } else {
      // Original approved working behavior.
      this.euler.set(
        pitch,
        yaw + showcaseYaw,
        roll,
        'YXZ'
      );
    }

    this.rotation.setFromEuler(this.euler);

    this.model.quaternion
      .copy(this.rotation)
      .multiply(this.baseQuaternion);

    this.offset.copy(this.localOffset)
      .applyQuaternion(this.rotation);

    this.model.position
      .copy(this.pivot)
      .add(this.offset);

    if (floatYaw === null) {
      this.model.position.y += floating;
    }

    if (floatOffset) {
      this.model.position.add(floatOffset);
    }
  }
}
