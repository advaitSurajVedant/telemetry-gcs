/**
 * Dynamic binary payload parser.
 * Uses DataView to unpack bytes according to a user-defined schema.
 */

import type { FieldType, SchemaField } from "./stores";

/** Byte size of each supported field type. */
export const FIELD_TYPE_SIZE: Record<FieldType, number> = {
  Uint8: 1,
  Int8: 1,
  Uint16: 2,
  Int16: 2,
  Uint32: 4,
  Int32: 4,
  Float32: 4,
  Float64: 8,
};

/** Read a single typed value from a DataView at the given byte offset (little-endian). */
function readField(
  view: DataView,
  offset: number,
  type: FieldType
): number {
  switch (type) {
    case "Uint8":
      return view.getUint8(offset);
    case "Int8":
      return view.getInt8(offset);
    case "Uint16":
      return view.getUint16(offset, true);
    case "Int16":
      return view.getInt16(offset, true);
    case "Uint32":
      return view.getUint32(offset, true);
    case "Int32":
      return view.getInt32(offset, true);
    case "Float32":
      return view.getFloat32(offset, true);
    case "Float64":
      return view.getFloat64(offset, true);
  }
}

export interface ParsedField {
  key: string;
  value: number;
}

/**
 * Parse a raw payload (after Command ID byte and before CRC byte)
 * according to the given schema fields.
 *
 * @param dataBytes  The raw bytes to parse (excluding Command ID and CRC).
 * @param fields     The ordered list of fields to extract.
 * @returns An array of parsed key-value pairs, or null if data is too short.
 */
export function parsePayload(
  dataBytes: Uint8Array,
  fields: SchemaField[]
): ParsedField[] | null {
  // Calculate required length
  let requiredLength = 0;
  for (const field of fields) {
    requiredLength += FIELD_TYPE_SIZE[field.type];
  }

  if (dataBytes.length < requiredLength) return null;

  const view = new DataView(
    dataBytes.buffer,
    dataBytes.byteOffset,
    dataBytes.byteLength
  );
  const result: ParsedField[] = [];
  let offset = 0;

  for (const field of fields) {
    result.push({
      key: field.key,
      value: readField(view, offset, field.type),
    });
    offset += FIELD_TYPE_SIZE[field.type];
  }

  return result;
}

/**
 * Compute the total byte length of a schema's fields.
 */
export function schemaByteLength(fields: SchemaField[]): number {
  let total = 0;
  for (const field of fields) {
    total += FIELD_TYPE_SIZE[field.type];
  }
  return total;
}
