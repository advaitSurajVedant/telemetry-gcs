/**
 * Quaternion to Euler angle conversion.
 * Port of TeensyTransceiver._quat_to_euler().
 *
 * Returns [roll, pitch, yaw] in degrees.
 */

const RAD_TO_DEG = 180 / Math.PI;

export function quaternionToEuler(
  w: number,
  x: number,
  y: number,
  z: number
): { roll: number; pitch: number; yaw: number } {
  const ysqr = y * y;

  // Roll (x-axis rotation)
  const t0 = 2.0 * (w * x + y * z);
  const t1 = 1.0 - 2.0 * (x * x + ysqr);
  const roll = Math.atan2(t0, t1) * RAD_TO_DEG;

  // Pitch (y-axis rotation) — clamp sine argument to [-1, 1]
  let t2 = 2.0 * (w * y - z * x);
  t2 = Math.max(-1.0, Math.min(1.0, t2));
  const pitch = Math.asin(t2) * RAD_TO_DEG;

  // Yaw (z-axis rotation)
  const t3 = 2.0 * (w * z + x * y);
  const t4 = 1.0 - 2.0 * (ysqr + z * z);
  const yaw = Math.atan2(t3, t4) * RAD_TO_DEG;

  return { roll, pitch, yaw };
}
