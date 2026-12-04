import * as THREE from 'three';
import { TikoFacing } from './tiko-facing.js';
import { TIKO_DEBUG } from './tiko-debug.js';

export class TikoFloat {

  constructor(model, scene) {
    this.model = model;
    this.scene = scene;

    this.active = false;

    this.returning = false;
    this.returnStarted = 0;
    this.returnDuration = 0;
    this.returnPosition = new THREE.Vector3();
    this.returnVelocity = new THREE.Vector3();
    this.returnYaw = 0;
    this.returnPitch = 0;
    this.pitch = 0;

    model.updateMatrixWorld(true);

    const bounds = new THREE.Box3()
      .setFromObject(model);

    this.center = bounds.getCenter(
      new THREE.Vector3()
    );

    this.bodySize = bounds.getSize(
      new THREE.Vector3()
    );

    // Experimental 3D floating space.
    this.spaceSize = this.bodySize.clone()
      .multiply(new THREE.Vector3(
        2.6,
        3.6,
        2.6
      ));

    this.space = new THREE.Box3()
      .setFromCenterAndSize(
        this.center,
        this.spaceSize
      );

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();

    this.orientation = new THREE.Quaternion();
    this.facing = new TikoFacing();

    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;

    this.turnSpeed = THREE.MathUtils.degToRad(48);
    this.turnSmoothing = 0.80;

    this.turnHoldUntil = 0;
    this.bounceCount = 0;

    this.viewTime = {
      front: 0,
      threeQuarter: 0,
      side: 0,
      back: 0
    };

    if (TIKO_DEBUG) window.tikoViewStats = () => {
      const total = Object.values(this.viewTime)
        .reduce((a, b) => a + b, 0);

      console.table(
        Object.fromEntries(
          Object.entries(this.viewTime).map(
            ([key, value]) => [
              key,
              {
                seconds: value.toFixed(1),
                percent: total
                  ? (value / total * 100).toFixed(1) + '%'
                  : '0%'
              }
            ]
          )
        )
      );
    };

    this.lastUpdate = null;
    this.nextDriftChange = 0;

    this.drift = new THREE.Vector3();
    this.targetDrift = new THREE.Vector3();
    this.acceleration = new THREE.Vector3();

    // Conservative travel limits for our first experiment.
    this.travel = this.bodySize.clone().multiply(
      new THREE.Vector3(0.70, 1.20, 0.70)
    );

    this.maxSpeed = this.bodySize.y * 0.546;
    this.driftStrength = this.bodySize.y * 0.169;

    this.reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    // Temporary visual boundary for testing.
    this.boundary = new THREE.Box3Helper(
      this.space,
      0x8da9c4
    );

    this.boundary.visible = false;

    scene.add(this.boundary);

    TIKO_DEBUG && console.log('[Tiko Float] Space ready', {
      body: this.bodySize.toArray(),
      space: this.spaceSize.toArray()
    });
  }

  start(now = performance.now()) {
    if (this.active || this.reducedMotion.matches) return;

    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.drift.set(0, 0, 0);

    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;

    this.lastUpdate = now;
    this.nextDriftChange = now;

    this.turnHoldUntil = 0;
    this.bounceCount = 0;
    this.viewTime = {
      front: 0,
      threeQuarter: 0,
      side: 0,
      back: 0
    };

    this.facing.reset(now);

    this.returning = false;
    this.active = true;

    TIKO_DEBUG && console.log('[Tiko Float] Started');
  }

  stop() {
    this.active = false;
    this.returning = false;
    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.lastUpdate = null;

    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;

    TIKO_DEBUG && console.log('[Tiko Float] Stopped');
  }

  returnHome(now = performance.now()) {

    if (!this.active || this.returning) return;

    this.returning = true;
    this.returnStarted = now;

    this.returnPosition.copy(this.position);
    this.returnVelocity.copy(this.velocity);
    this.returnYaw = this.yaw;
    this.returnPitch = this.pitch;

    const distance = this.position.length();

    this.returnDuration = THREE.MathUtils.clamp(
      distance / (this.maxSpeed * 1.80) * 1000 + 308,
      770,
      1460
    );

    TIKO_DEBUG && console.log('[Tiko Float] Returning home');
  }

  updateReturn(now) {

    const t = THREE.MathUtils.clamp(
      (now - this.returnStarted) /
        this.returnDuration,
      0,
      1
    );

    const t2 = t * t;
    const t3 = t2 * t;

    // Cubic Hermite interpolation:
    // preserve initial velocity and arrive at rest.
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;

    this.position.copy(this.returnPosition)
      .multiplyScalar(h00);

    this.position.addScaledVector(
      this.returnVelocity,
      h10 * this.returnDuration / 1000
    );

    // Keep the return inside the floating space.
    for (const axis of ['x', 'y', 'z']) {
      this.position[axis] =
        THREE.MathUtils.clamp(
          this.position[axis],
          -this.travel[axis],
          this.travel[axis]
        );
    }

    // Gradually face the visitor.
    const smooth = t2 * (3 - 2 * t);

    this.yaw = this.returnYaw * (1 - smooth);
    this.pitch = this.returnPitch * (1 - smooth);

    if (t >= 1) {
      this.stop();
      TIKO_DEBUG && console.log('[Tiko Float] Home');
    }

    return this.position;
  }

  chooseDrift(now) {

    // Prefer an initial direction toward the visitor.
    this.targetDrift.set(
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
      Math.random() * 2 - 1
    ).normalize();

    this.targetDrift.multiplyScalar(
      this.driftStrength
    );



    // No random direction changes during flight.
    this.nextDriftChange = Infinity;
  }

  update(now = performance.now()) {
    if (!this.active) return this.position;

    if (this.reducedMotion.matches) {
      this.stop();
      return this.position;
    }

    if (this.returning) {
      return this.updateReturn(now);
    }

    const dt = Math.min(
      0.05,
      Math.max(0, (now - this.lastUpdate) / 1000)
    );

    this.lastUpdate = now;

    if (now >= this.nextDriftChange) {
      this.chooseDrift(now);
    }

    // Gradual changes in direction.
    this.drift.lerp(
      this.targetDrift,
      1 - Math.exp(-dt / 1.8)
    );

    if (this.velocity.length() >
        this.bodySize.y * 0.025) {

      this.acceleration.copy(this.velocity)
        .normalize()
        .multiplyScalar(this.driftStrength);

    } else {
      this.acceleration.copy(this.drift);
    }

    this.velocity.addScaledVector(
      this.acceleration,
      dt
    );

    // Gentle damping and speed control.
    this.velocity.multiplyScalar(
      Math.exp(-dt * 0.18)
    );

    this.velocity.clampLength(0, this.maxSpeed);

    this.position.addScaledVector(
      this.velocity,
      dt
    );

    // Contact and gentle rebound.
    let bounced = false;
    const hitAxes = new Set();

    for (const axis of ['x', 'y', 'z']) {
      const limit = this.travel[axis];

      if (Math.abs(this.position[axis]) >= limit) {
        const sign = Math.sign(this.position[axis]);

        this.position[axis] = sign * limit;

        if (this.velocity[axis] * sign > 0) {

          const restitution =
            0.85 + Math.random() * 0.10;

          this.velocity[axis] *= -restitution;

          // Redirect the drift away from the wall.
          this.drift[axis] =
            -sign * Math.abs(this.drift[axis]);

          this.targetDrift[axis] =
            -sign * Math.abs(this.targetDrift[axis]);

          bounced = true;
          hitAxes.add(axis);
        }
      }
    }

    if (bounced) {

      // Slightly vary the outgoing direction.
      for (const axis of ['x', 'y', 'z']) {
        this.velocity[axis] +=
          (Math.random() - 0.5) *
          this.maxSpeed * 0.08;

        // Keep the outgoing velocity inside the space.
        if (
          Math.abs(this.position[axis]) >=
          this.travel[axis]
        ) {
          this.velocity[axis] =
            -Math.sign(this.position[axis]) *
            Math.abs(this.velocity[axis]);
        }
      }

      // Keep the final outgoing direction inward.
      for (const axis of ['x', 'y', 'z']) {
        if (
          Math.abs(this.position[axis]) >=
          this.travel[axis]
        ) {
          this.velocity[axis] =
            -Math.sign(this.position[axis]) *
            Math.abs(this.velocity[axis]);
        }
      }

      this.velocity.clampLength(0, this.maxSpeed);

      // Align future acceleration with the rebound.
      this.drift.copy(this.velocity)
        .normalize()
        .multiplyScalar(this.driftStrength);

      this.targetDrift.copy(this.drift);

      this.bounceCount++;

      TIKO_DEBUG && console.log(
        '[Tiko Float] Bounce',
        this.bounceCount
      );
    }

    this.yaw = this.facing.update(
      now,
      dt,
      this.velocity,
      this.bodySize.y
    );

    this.pitch = this.facing.pitch;

    // Measure actual orientation exposure.
    const angle = Math.abs(
      THREE.MathUtils.radToDeg(this.yaw)
    );

    const view = angle <= 25
      ? 'front'
      : angle <= 65
        ? 'threeQuarter'
        : angle <= 120
          ? 'side'
          : 'back';

    this.viewTime[view] += dt;

    return this.position;
  }

  showBoundary(visible = true) {
    this.boundary.visible = visible;
  }

}
