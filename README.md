# Sentinel SUV

Real-time 3D vehicle-access, Bay Area corridor navigation, and IDM drive simulation built with Three.js (`r187`), ES modules, strict TypeScript, and Vite.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the development server (port `3000`):
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   ```
4. Typecheck (`strict: true`):
   ```bash
   npm run lint
   ```

## Screen Flow

1. **KEYPAD**: Full-viewport 3×4 keypad overlay over a dark WebGL studio backdrop. Compares the entered 3-digit PIN via Web Crypto `SHA-256` (no plaintext passcode stored in source). Default demo passcode: **`369`**. Wrong passcodes trigger a horizontal shake animation and reset.
2. **HERO**: Displays the original **Sentinel SUV** concept on a reflective studio floor with `RoomEnvironment` PMREM lighting, 3-point + softbox highlights, and polar-angle-limited damped `OrbitControls` turntable. Click **Open Maps** to continue.
3. **MAP**: Renders the San Francisco Bay water plane, extruded Oakland/Yerba Buena/SF land polygons, extruded skyline buildings, Bay Bridge towers, and custom asphalt/lane-marked route ribbons from `/data/oakland-sf.json`.
   - Start & Destination inputs include autocomplete from `localStorage` trip history (`try/catch` guarded, empty-state safe).
   - v1 validates the **Market Street, Oakland, CA → I-80 West → Bay Bridge → Beach Street, San Francisco, CA** corridor (~11.5 mi) and rejects out-of-corridor inputs with a clear error message.
   - **Preview drive** animates a pulsing ghost vehicle in a closed loop along start → end without mutating drive simulation state.
4. **DRIVE**: Splits the viewport (`58%` WebGL chase view / `42%` cockpit telemetry on desktop; stacked on mobile). Runs a decoupled `1/60 s` fixed-timestep Intelligent Driver Model (IDM) loop with `1x / 10x / 30x` time-warp, 30 two-lane `InstancedMesh` AI vehicles, 40s-cycle traffic signals (`24s green / 4s yellow / 12s red`), wheel rotation (`distance / radius`), curvature-derived front steering, suspension pitch/roll, and simulation-driven brake/headlights.

## Swapping in a Real GLB Vehicle (`/models/suv.glb`)

By default, if `/public/models/suv.glb` is absent, `src/vehicle/suv.ts` constructs the original procedural **Sentinel SUV** (`ExtrudeGeometry` stainless-steel exoskin, flush glass, roof light bar, 4 independent wheels) with zero 404 console errors.

To use a custom GLB (with optional Draco geometry compression and KTX2 textures):

1. Place your file at `public/models/suv.glb` (or pass `?modelUrl=/path/to/model.glb` in the URL).
2. Local Draco and Basis/KTX2 decoders are already served from `public/libs/draco/` and `public/libs/basis/`.
3. Name wheel nodes `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (with optional `Steer_FL`, `Steer_FR` parent knuckles) and emissive brake/headlight meshes or materials containing `brake`/`tail` and `head`/`drl` so wheel kinematics and brake lights bind automatically.

## Swapping in a Real `RouteProvider`

All routing logic sits behind the `RouteProvider` interface in `src/route/provider.ts`:

```ts
export interface RouteProvider {
  route(start: string, end: string): Promise<RouteResult>;
}
```

To connect a live routing backend:

1. Create a new class (e.g. `src/route/apiProvider.ts`) implementing `RouteProvider.route(start, end)`.
2. Return `{ polyline, segments, signals, totalLengthM, landPolygons, buildings, bridgeTowers }` matching `RouteResult`.
3. Replace `new StaticOaklandSfProvider()` in `src/main.ts` with your provider instance.
