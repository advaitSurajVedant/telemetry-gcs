/**
 * Default schemas matching the TeensyPilot serial protocol
 * defined in SerialCommunicationHost/TeensyTransceiver.py.
 *
 * These are loaded into the schema store when localStorage is empty.
 */

import type { CommandSchema } from "./stores";

/**
 * Protocol constants — mirrors Python Protocol class.
 */
export const Protocol = {
  MSG_IMU: 1,
  MSG_ACK: 2,
  CMD_ROT_VEC: 10,
  CMD_MAG_CAL: 20,
  CMD_TARE: 99,
} as const;

/**
 * MSG_IMU (ID=1)
 *
 * Python payload layout (after command ID byte, before CRC):
 *   payload[1]     = status byte  (Uint8)
 *   payload[2:54]  = 13 × Float32 (little-endian):
 *     [0..3]  quat_w, quat_x, quat_y, quat_z
 *     [4..6]  accel_x, accel_y, accel_z
 *     [7..9]  gyro_x, gyro_y, gyro_z
 *     [10..12] mag_x, mag_y, mag_z
 *
 * Total body = 1 + 52 = 53 bytes
 */
const imuSchema: CommandSchema = {
  commandId: Protocol.MSG_IMU,
  label: "IMU Data",
  fields: [
    { key: "status", type: "Uint8" },
    { key: "quat_w", type: "Float32" },
    { key: "quat_x", type: "Float32" },
    { key: "quat_y", type: "Float32" },
    { key: "quat_z", type: "Float32" },
    { key: "accel_x", type: "Float32" },
    { key: "accel_y", type: "Float32" },
    { key: "accel_z", type: "Float32" },
    { key: "gyro_x", type: "Float32" },
    { key: "gyro_y", type: "Float32" },
    { key: "gyro_z", type: "Float32" },
    { key: "mag_x", type: "Float32" },
    { key: "mag_y", type: "Float32" },
    { key: "mag_z", type: "Float32" },
  ],
};

/**
 * MSG_ACK (ID=2)
 *
 * Python payload layout (after command ID byte, before CRC):
 *   payload[1] = acknowledged command ID  (Uint8)
 *   payload[2] = acknowledged value       (Uint8)
 *
 * Total body = 2 bytes
 */
const ackSchema: CommandSchema = {
  commandId: Protocol.MSG_ACK,
  label: "Acknowledgement",
  fields: [
    { key: "ack_cmd_id", type: "Uint8" },
    { key: "ack_value", type: "Uint8" },
  ],
};

/**
 * All default schemas for the TeensyPilot protocol.
 */
export const DEFAULT_SCHEMAS: CommandSchema[] = [imuSchema, ackSchema];

/**
 * Outgoing command definitions for UI buttons.
 */
export interface CommandDef {
  id: number;
  label: string;
  shortLabel: string;
  defaultValue: number;
  description: string;
}

export const OUTGOING_COMMANDS: CommandDef[] = [
  {
    id: Protocol.CMD_ROT_VEC,
    label: "Rotation Vector Mode",
    shortLabel: "RotVec",
    defaultValue: 0,
    description: "Switch Teensy to rotation vector output mode",
  },
  {
    id: Protocol.CMD_MAG_CAL,
    label: "Magnetometer Calibration",
    shortLabel: "MagCal",
    defaultValue: 0,
    description: "Trigger magnetometer calibration routine",
  },
  {
    id: Protocol.CMD_TARE,
    label: "Tare Yaw",
    shortLabel: "Tare",
    defaultValue: 0,
    description: "Zero the yaw reference angle",
  },
];
