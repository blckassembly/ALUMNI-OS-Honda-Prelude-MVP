export type CameraId =
  | 'CAM_01_FRONT_LONG'
  | 'CAM_02_FRONT_LEFT'
  | 'CAM_03_FRONT_RIGHT'
  | 'CAM_04_LEFT_SIDE'
  | 'CAM_05_RIGHT_SIDE'
  | 'CAM_06_REAR_LEFT'
  | 'CAM_07_REAR_RIGHT'
  | 'CAM_08_REAR_CENTER';

export type CameraHealth = 'HEALTHY' | 'DEGRADED' | 'OFFLINE';

export interface VirtualCameraSpec {
  id: CameraId;
  index: number;
  shortCode: string;
  label: string;
  fovDeg: number;
  resolution: string;
  fps: number;
  /** Vehicle-relative pose in meters (+X right, +Y up, -Z forward in Three.js vehicle local frame) */
  position: [number, number, number];
  /** Look-at target in vehicle-relative local frame */
  lookAtOffset: [number, number, number];
  health: CameraHealth;
  parkingZone?: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT';
}

export interface DetectedObject2D {
  id: string;
  type: 'VEHICLE' | 'TAXI' | 'TRUCK' | 'EMERGENCY' | 'PEDESTRIAN' | 'HAZARD' | 'SIGNAL';
  label: string;
  distanceMeters: number;
  laneOffset: number;
  relativeSpeedMph: number;
  confidence: number;
  /** Normalized viewport screen coordinates (0..1) when projected in active camera */
  screenBox?: {
    x: number;
    y: number;
    w: number;
    h: number;
    visible: boolean;
  };
  threatLevel: 'NOMINAL' | 'CAUTION' | 'CRITICAL';
}

export interface ProximityReadings {
  frontFt: number;
  rearFt: number;
  leftFt: number;
  rightFt: number;
  nearestZone: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT' | 'CLEAR';
}

export interface PerceptionFrame {
  timestampMs: number;
  activeCameraId: CameraId | 'SURROUNDINGS';
  visibleObjects: DetectedObject2D[];
  laneConfidence: number;
  egoLaneIndex: number;
  laneCount: number;
  leftLaneClear: boolean;
  rightLaneClear: boolean;
  roadCondition: 'DRY_CLEAR' | 'COASTAL_FOG' | 'URBAN_CONGESTED' | 'WORK_ZONE';
  trafficSignalState: 'NONE' | 'GREEN' | 'YELLOW' | 'RED';
  distanceToSignalMeters: number | null;
  hazards: string[];
  proximity: ProximityReadings;
  healthyCameraCount: number;
  totalCameraCount: number;
}

export const DEFAULT_EIGHT_CAMERAS: VirtualCameraSpec[] = [
  {
    id: 'CAM_01_FRONT_LONG',
    index: 1,
    shortCode: 'FLR',
    label: 'Front Long-Range',
    fovDeg: 42,
    resolution: '2880×1860',
    fps: 36,
    position: [0, 1.38, -0.45],
    lookAtOffset: [0, 1.12, -32],
    health: 'HEALTHY',
    parkingZone: 'FRONT',
  },
  {
    id: 'CAM_02_FRONT_LEFT',
    index: 2,
    shortCode: 'FL',
    label: 'Front-Left',
    fovDeg: 78,
    resolution: '1920×1200',
    fps: 36,
    position: [-0.82, 1.18, -0.95],
    lookAtOffset: [-8.5, 0.8, -16],
    health: 'HEALTHY',
    parkingZone: 'FRONT',
  },
  {
    id: 'CAM_03_FRONT_RIGHT',
    index: 3,
    shortCode: 'FR',
    label: 'Front-Right',
    fovDeg: 78,
    resolution: '1920×1200',
    fps: 36,
    position: [0.82, 1.18, -0.95],
    lookAtOffset: [8.5, 0.8, -16],
    health: 'HEALTHY',
    parkingZone: 'FRONT',
  },
  {
    id: 'CAM_04_LEFT_SIDE',
    index: 4,
    shortCode: 'LS',
    label: 'Left Side',
    fovDeg: 92,
    resolution: '1920×1200',
    fps: 36,
    position: [-0.94, 1.05, 0.15],
    lookAtOffset: [-14, 0.65, 2.5],
    health: 'HEALTHY',
    parkingZone: 'LEFT',
  },
  {
    id: 'CAM_05_RIGHT_SIDE',
    index: 5,
    shortCode: 'RS',
    label: 'Right Side',
    fovDeg: 92,
    resolution: '1920×1200',
    fps: 36,
    position: [0.94, 1.05, 0.15],
    lookAtOffset: [14, 0.65, 2.5],
    health: 'HEALTHY',
    parkingZone: 'RIGHT',
  },
  {
    id: 'CAM_06_REAR_LEFT',
    index: 6,
    shortCode: 'RL',
    label: 'Rear-Left',
    fovDeg: 74,
    resolution: '1920×1200',
    fps: 36,
    position: [-0.86, 1.12, 1.25],
    lookAtOffset: [-7.5, 0.75, 18],
    health: 'HEALTHY',
    parkingZone: 'REAR',
  },
  {
    id: 'CAM_07_REAR_RIGHT',
    index: 7,
    shortCode: 'RR',
    label: 'Rear-Right',
    fovDeg: 74,
    resolution: '1920×1200',
    fps: 36,
    position: [0.86, 1.12, 1.25],
    lookAtOffset: [7.5, 0.75, 18],
    health: 'HEALTHY',
    parkingZone: 'REAR',
  },
  {
    id: 'CAM_08_REAR_CENTER',
    index: 8,
    shortCode: 'RC',
    label: 'Rear Center',
    fovDeg: 105,
    resolution: '1920×1200',
    fps: 36,
    position: [0, 1.06, 2.25],
    lookAtOffset: [0, 0.75, 20],
    health: 'HEALTHY',
    parkingZone: 'REAR',
  },
];

export function cloneCameraSpecs(): VirtualCameraSpec[] {
  return DEFAULT_EIGHT_CAMERAS.map((c) => ({
    ...c,
    position: [...c.position] as [number, number, number],
    lookAtOffset: [...c.lookAtOffset] as [number, number, number],
  }));
}

export function getCameraById(cameras: VirtualCameraSpec[], id: CameraId): VirtualCameraSpec {
  return cameras.find((c) => c.id === id) ?? cameras[0];
}
