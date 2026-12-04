import * as THREE from 'three';

export class TikoFacing {

  constructor() {
    this.yaw = 0;
    this.pitch = 0;

    this.targetYaw = 0;
    this.targetPitch = 0;

    this.turnSpeed =
      THREE.MathUtils.degToRad(48);

    this.turnSmoothing = 0.45;
    this.pitchSmoothing = 0.40;

    this.maxPitch =
      THREE.MathUtils.degToRad(15);
  }

  reset() {
    this.yaw = 0;
    this.pitch = 0;

    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  update(now, dt, velocity, bodyHeight) {

    const horizontalSpeed = Math.hypot(
      velocity.x,
      velocity.z
    );

    const speed = velocity.length();

    // Face the horizontal direction of travel.

    if (horizontalSpeed > bodyHeight * 0.025) {

      this.targetYaw = Math.atan2(
        velocity.x,
        velocity.z
      );

    }

    // Gentle upward or downward head tilt.

    if (speed > bodyHeight * 0.025) {

      const elevation = Math.atan2(
        velocity.y,
        horizontalSpeed
      );

      this.targetPitch = THREE.MathUtils.clamp(
        -elevation * 0.45,
        -this.maxPitch,
        this.maxPitch
      );

    } else {

      this.targetPitch = 0;

    }

    // Take the shortest horizontal turning path.

    const difference = Math.atan2(
      Math.sin(this.targetYaw - this.yaw),
      Math.cos(this.targetYaw - this.yaw)
    );

    const turn = difference *
      (1 - Math.exp(-dt / this.turnSmoothing));

    const maxTurn = this.turnSpeed * dt;

    this.yaw += THREE.MathUtils.clamp(
      turn,
      -maxTurn,
      maxTurn
    );

    this.yaw = Math.atan2(
      Math.sin(this.yaw),
      Math.cos(this.yaw)
    );

    // Smooth vertical head movement.

    this.pitch = THREE.MathUtils.lerp(
      this.pitch,
      this.targetPitch,
      1 - Math.exp(-dt / this.pitchSmoothing)
    );

    return this.yaw;
  }
}
