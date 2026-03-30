# TeensyPilot GCS — Real-Time Serial Telemetry Dashboard

A browser-based ground control station for the TeensyPilot IMU telemetry system. Connects directly to a Teensy microcontroller over USB serial using the **Web Serial API**, decodes COBS-framed packets in real time, and renders configurable live charts on a drag-and-drop dashboard.

> **Browser requirement:** Chrome, Edge, or Opera (Web Serial API is not supported in Firefox or Safari).

---

## Quick Start

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

Open **http://localhost:3000** in Chrome/Edge. The dashboard loads with pre-configured schemas for the TeensyPilot IMU protocol.

---

## Using the Dashboard

### 1. Connecting to the Teensy

1. Plug in your Teensy via USB.
2. In the **Connection Bar** at the top, select the baud rate (default **921600**).
3. Click **Connect** — a browser dialog will prompt you to choose the serial port.
4. The status indicator turns green when connected. Packet counters (RX and CRC Fail) update live.

### 2. Sending Commands

Once connected, the command buttons appear in the connection bar:

| Button     | Command ID | Description                              |
|------------|------------|------------------------------------------|
| **RotVec** | `0x0A` (10)  | Switch Teensy to rotation vector output mode |
| **MagCal** | `0x14` (20)  | Trigger magnetometer calibration routine |
| **Tare**   | `0x63` (99)  | Zero the yaw reference angle             |

Each command is COBS-encoded with a CRC8 checksum appended, then framed with a `0x00` delimiter before transmission.

### 3. Viewing Live Data

- Click **+ Chart** in the toolbar to add a chart widget.
- Click the **⚙ Config** button on the chart to open the variable picker.
- Select which telemetry variables to plot (e.g., check `roll`, `pitch`, `yaw` for orientation).
- The chart updates in real time as packets arrive.
- Drag the widget header (hover to reveal the ⠿ handle) to reposition, or drag the edges to resize.

### 4. Raw Terminal

- Click **+ Terminal** to add a terminal widget.
- Shows every incoming and outgoing packet with timestamps, raw hex, and decoded content.
- Color-coded: **green** = RX, **blue** = TX, **red** = errors, **gray** = info.

### 5. Managing Schemas

Click the **Schemas** button to open the sidebar. The app ships with two default schemas matching the TeensyPilot protocol:

#### Viewing / Removing Schemas

Each schema card shows its label, command ID, byte size, and field list. Click **Remove** to delete it.

#### Adding a Custom Schema

1. Click **+ Add Schema**.
2. Set the **Command ID** (0–255) and a **Label**.
3. Define the **fields** in the exact order they appear in the binary payload (after the command ID byte, before the CRC). Each field has a name and a type.
4. Click **Save Schema**.

Schemas persist in `localStorage` and survive page reloads.

---

## Serial Protocol Reference

The protocol matches the implementation in `SerialCommunicationHost/TeensyTransceiver.py`.

### Packet Framing

```
Wire format:  [COBS-encoded data] [0x00 delimiter]
```

The `0x00` byte never appears inside COBS-encoded data, so it serves as an unambiguous frame boundary.

### Packet Structure (before COBS encoding)

```
[Command ID : 1 byte] [Payload : N bytes] [CRC8 : 1 byte]
```

- **Command ID** — identifies the message type.
- **Payload** — variable-length binary data, layout defined by the schema.
- **CRC8** — checksum of all preceding bytes (Command ID + Payload), polynomial `0x07`.

### MSG_IMU (Command ID = 0x01)

The primary telemetry message. 54 bytes before CRC.

| Offset | Size    | Field       | Description                        |
|--------|---------|-------------|------------------------------------|
| 0      | 1 byte  | `status`    | Sensor health bits (see below)     |
| 1–4    | 4 bytes | `quat_w`    | Quaternion W (Float32 LE)          |
| 5–8    | 4 bytes | `quat_x`    | Quaternion X (Float32 LE)          |
| 9–12   | 4 bytes | `quat_y`    | Quaternion Y (Float32 LE)          |
| 13–16  | 4 bytes | `quat_z`    | Quaternion Z (Float32 LE)          |
| 17–20  | 4 bytes | `accel_x`   | Accelerometer X (Float32 LE)       |
| 21–24  | 4 bytes | `accel_y`   | Accelerometer Y (Float32 LE)       |
| 25–28  | 4 bytes | `accel_z`   | Accelerometer Z (Float32 LE)       |
| 29–32  | 4 bytes | `gyro_x`    | Gyroscope X (Float32 LE)           |
| 33–36  | 4 bytes | `gyro_y`    | Gyroscope Y (Float32 LE)           |
| 37–40  | 4 bytes | `gyro_z`    | Gyroscope Z (Float32 LE)           |
| 41–44  | 4 bytes | `mag_x`     | Magnetometer X (Float32 LE)        |
| 45–48  | 4 bytes | `mag_y`     | Magnetometer Y (Float32 LE)        |
| 49–52  | 4 bytes | `mag_z`     | Magnetometer Z (Float32 LE)        |

**Status byte bitmask:**

| Bits  | Field          | Values                              |
|-------|----------------|-------------------------------------|
| [1:0] | `status_accel` | 0–3 (accelerometer accuracy)        |
| [3:2] | `status_gyro`  | 0–3 (gyroscope accuracy)            |
| [5:4] | `status_mag`   | 0–3 (magnetometer accuracy)         |

**Derived fields (computed automatically):**

The dashboard automatically converts the raw quaternion into Euler angles (degrees) and the status byte into individual accuracy values:

- `roll`, `pitch`, `yaw` — from `quat_w/x/y/z` using standard aerospace conversion
- `status_accel`, `status_gyro`, `status_mag` — from the status byte bitmask

These appear in the chart variable picker alongside the raw fields.

### MSG_ACK (Command ID = 0x02)

Acknowledgement reply from the Teensy after receiving a command.

| Offset | Size   | Field        | Description                     |
|--------|--------|--------------|---------------------------------|
| 0      | 1 byte | `ack_cmd_id` | The command ID being acknowledged |
| 1      | 1 byte | `ack_value`  | The value echoed back           |

### Outgoing Commands

Commands sent from the dashboard to the Teensy are 2-byte payloads:

```
[Command ID : 1 byte] [Value : 1 byte]
```

These are CRC8-appended, COBS-encoded, and `0x00`-delimited before transmission — identical framing to incoming packets.

| Command ID | Constant       | Description                    |
|------------|----------------|--------------------------------|
| `0x0A` (10)  | `CMD_ROT_VEC`  | Rotation vector mode           |
| `0x14` (20)  | `CMD_MAG_CAL`  | Magnetometer calibration       |
| `0x63` (99)  | `CMD_TARE`     | Tare (zero) yaw reference      |

---

## Defining Custom Schemas

The schema system is fully generic — it's not limited to IMU data. You can define a schema for **any** Command ID your firmware sends.

### Supported Field Types

| Type      | Size    | Description             |
|-----------|---------|-------------------------|
| `Uint8`   | 1 byte  | Unsigned 8-bit integer  |
| `Int8`    | 1 byte  | Signed 8-bit integer    |
| `Uint16`  | 2 bytes | Unsigned 16-bit (LE)    |
| `Int16`   | 2 bytes | Signed 16-bit (LE)      |
| `Uint32`  | 4 bytes | Unsigned 32-bit (LE)    |
| `Int32`   | 4 bytes | Signed 32-bit (LE)      |
| `Float32` | 4 bytes | IEEE 754 float (LE)     |
| `Float64` | 8 bytes | IEEE 754 double (LE)    |

All multi-byte fields are **little-endian**, matching the Teensy's ARM Cortex-M architecture.

### Example: Adding a GPS Schema

If your firmware sends a GPS message on Command ID `0x03` with three `Float64` values:

1. Open the Schemas sidebar.
2. Click **+ Add Schema**.
3. Set Command ID = `3`, Label = `GPS Data`.
4. Add fields: `latitude` (Float64), `longitude` (Float64), `altitude` (Float64).
5. Save — incoming ID 3 packets will now be parsed and available in charts.

---

## Project Structure

```
telemetry-gcs/
├── app/
│   ├── layout.tsx              Root layout (dark mode, system fonts)
│   ├── page.tsx                Renders the Dashboard component
│   └── globals.css             Tailwind CSS + theme variables
│
├── components/
│   ├── dashboard.tsx           Main page — grid layout, widget management
│   ├── connection-bar.tsx      Serial connect/disconnect, baud, command buttons
│   ├── schema-manager.tsx      UI for viewing/adding/removing schemas
│   ├── chart-panel.tsx         Chart wrapper with variable picker overlay
│   ├── chart-widget.tsx        uPlot canvas chart, multi-series
│   └── terminal-widget.tsx     Scrolling raw hex / decoded packet log
│
├── lib/
│   ├── serial-manager.ts       Web Serial API — connect, read loop, send
│   ├── cobs.ts                 COBS encode / decode (pure functions)
│   ├── crc8.ts                 CRC-8 with lookup table (poly 0x07)
│   ├── ring-buffer.ts          Fixed-capacity ring buffer for stream ingestion
│   ├── schema-parser.ts        DataView-based binary unpacker
│   ├── quaternion.ts           Quaternion → Euler angle conversion
│   ├── teensy-protocol.ts      Protocol constants, default schemas, commands
│   └── stores.ts               Zustand stores (schema, telemetry, serial)
│
├── types/
│   ├── web-serial.d.ts         TypeScript declarations for Web Serial API
│   └── react-grid-layout.d.ts  Updated type declarations for RGL v2.2
│
├── prisma/
│   └── schema.prisma           Database models (PayloadConfig, TelemetryLog)
│
└── package.json                Dependencies and scripts
```

---

## Tech Stack

| Layer              | Technology                                                       |
|--------------------|------------------------------------------------------------------|
| Framework          | [Next.js 16](https://nextjs.org/) (App Router) + TypeScript      |
| Styling            | [Tailwind CSS v4](https://tailwindcss.com/)                      |
| State Management   | [Zustand 5](https://github.com/pmndrs/zustand)                  |
| Data Visualization | [uPlot](https://github.com/leeoniya/uPlot) (canvas-based)       |
| Dashboard Layout   | [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) |
| Serial I/O         | [Web Serial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API) |
| Database           | [Prisma](https://www.prisma.io/) + SQLite (for future log persistence) |

---

## Data Pipeline

```
USB Serial → Web Serial API ReadableStream
    → RingBuffer (16 KB, rolling)
    → Frame extraction (0x00 delimiter)
    → COBS decode
    → CRC8 verification
    → Schema-based DataView unpacking
    → Zustand telemetry store (5000-point Float64Array ring buffers)
    → uPlot chart (canvas render, ~60 FPS)
```

Each variable's time-series data is stored in a pair of pre-allocated `Float64Array` ring buffers (timestamps + values), avoiding garbage collection pressure during high-frequency updates.

---

## How This Project Was Created

### Background

The original telemetry visualizer was a Python desktop app (`SerialCommunicationHost/DataVisualizer.py`) built with PyQt6 and pyqtgraph. It worked well for basic plotting but was difficult to extend, customize, and share across the team. The goal was to reimplement it as a modern web app that anyone could open in a browser — no Python install required.

### Planning & Architecture

The project was designed around these key decisions:

1. **Web Serial API over a backend proxy** — Communicating directly from the browser to the Teensy eliminates the need for a Node.js serial bridge or WebSocket server. This keeps the architecture simple: one process, one tab, zero backend dependencies for real-time data.

2. **Canvas charts over SVG** — At 100+ Hz telemetry rates with 13 simultaneous float channels, SVG-based charting libraries (Recharts, Victory) would create thousands of DOM nodes and thrash the garbage collector. uPlot renders directly to a `<canvas>` element with TypedArrays, keeping frame rates smooth.

3. **Zustand over React Context/Redux** — High-frequency store updates (every incoming packet) would cause cascading re-renders with Context. Zustand's selector-based subscriptions ensure only the specific chart widget consuming a variable re-renders when that variable updates.

4. **Generic schema system** — Rather than hardcoding the IMU packet layout, a user-configurable schema manager lets the app adapt to any binary protocol the Teensy firmware might use. The default schemas match the current IMU protocol, but adding new message types requires zero code changes.

5. **Ring buffer pipeline** — The serial read loop accumulates raw bytes into a `RingBuffer`, then drains complete frames. This handles the case where the browser delivers USB data in arbitrarily-sized chunks that don't align to packet boundaries.

### Implementation

The entire application was implemented in a single session using **Claude** (Anthropic's AI coding assistant) as a pair-programming partner inside VS Code via GitHub Copilot. The workflow was:

1. **Context gathering** — Claude read the existing Python files (`TeensyTransceiver.py`, `DataVisualizer.py`) to understand the exact COBS framing, CRC8 polynomial, packet layouts, quaternion conversion math, and serial parameters.

2. **Core protocol libraries first** — Pure TypeScript functions for COBS encode/decode, CRC8 (with a pre-computed lookup table for performance), the ring buffer, and the DataView-based schema parser were built and type-checked before any UI work.

3. **Serial manager** — The Web Serial integration was built with explicit lifecycle management: connect/disconnect, a background read loop that drains the ring buffer, COBS decoding, CRC verification, schema lookup, and dispatch into the Zustand stores.

4. **Zustand stores** — Three stores were designed: one for schemas (persisted to localStorage), one for telemetry time-series data (Float64Array ring buffers), and one for serial connection state and terminal logs.

5. **UI components** — The dashboard, chart widgets (uPlot), terminal widget, schema editor, and connection bar were built as client components wired to the stores. `react-grid-layout` was integrated for drag-and-drop panel management.

6. **Protocol defaults** — The Teensy-specific schemas (MSG_IMU, MSG_ACK) and command definitions (RotVec, MagCal, Tare) were extracted into `teensy-protocol.ts` with derived Euler angle and status byte post-processing wired into the serial pipeline.

7. **Iterative type-checking and build verification** — After each batch of changes, `tsc --noEmit` and `next build` were run to catch errors. The `react-grid-layout` v2.2 API change (removal of `WidthProvider` in favor of `useContainerWidth`) was discovered and resolved during this process by inspecting the actual ESM exports at runtime.

---

## Development

```bash
npm run dev      # Start dev server (http://localhost:3000)
npm run build    # Production build
npm run start    # Serve production build
npm run lint     # Run ESLint
```
