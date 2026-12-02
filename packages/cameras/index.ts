export type CameraHealth = 'HEALTHY' | 'DEGRADED' | 'OFFLINE';

export type CameraId =
  | 'CAM_01_FRONT_LONG'
  | 'CAM_02_FRONT_WIDE'
  | 'CAM_03_FRONT_NARROW'
  | 'CAM_04_LEFT_SIDE'
  | 'CAM_05_RIGHT_SIDE'
  | 'CAM_06_LEFT_REAR'
  | 'CAM_07_RIGHT_REAR'
  | 'CAM_08_REAR_CENTER';

export interface VirtualCameraSpec {
  id: CameraId;
  index: number;
  shortCode: string;
  label: string;
  fovDeg: number;
  resolution: string;
  fps: number;
  position: [number, number, number];
  lookOffset: [number, number, number];
  health: CameraHealth;
}

export interface VisibleObject {
  id: string;
  type: 'VEHICLE' | 'PEDESTRIAN' | 'CYCLIST' | 'WORK_CONE' | 'STOP_SIGN';
  distanceMeters: number;
  laneIndex: number;
  threatLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  confidence: number;
  screenBox?: {
    visible: boolean;
    x: number;
    y: number;
    w: number;
    h: number;
  };
}

export interface PerceptionFrame {
  timestampMs: number;
  activeCameraId: CameraId | 'SURROUNDINGS';
  visibleObjects: VisibleObject[];
  laneConfidence: number;
  egoLaneIndex: number;
  laneCount: number;
  leftLaneClear: boolean;
  rightLaneClear: boolean;
  roadCondition: string;
  trafficSignalState: 'NONE' | 'GREEN' | 'YELLOW' | 'RED';
  distanceToSignalMeters: number | null;
  stopSignDistanceMeters: number | null;
  activeStopControlLabel: string | null;
  trafficCongestionLevel: 'LIGHT' | 'MODERATE' | 'HEAVY';
  hazards: string[];
  proximity: {
    frontFt: number;
    rearFt: number;
    leftFt: number;
    rightFt: number;
    nearestZone: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT' | 'CLEAR';
  };
  healthyCameraCount: number;
  totalCameraCount: number;
}

const DEFAULT_CAMERA_SPECS: VirtualCameraSpec[] = [
  {
    id: 'CAM_01_FRONT_LONG',
    index: 1,
    shortCode: 'FL',
    label: 'Front Long-Range',
    fovDeg: 42,
    resolution: '1920x1080',
    fps: 30,
    position: [0, 1.38, 1.2],
    lookOffset: [0, 1.1, 32],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_02_FRONT_WIDE',
    index: 2,
    shortCode: 'FW',
    label: 'Front Wide Fish-Eye',
    fovDeg: 112,
    resolution: '1920x1080',
    fps: 30,
    position: [0, 1.35, 1.65],
    lookOffset: [0, 0.9, 14],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_03_FRONT_NARROW',
    index: 3,
    shortCode: 'FN',
    label: 'Front Signal Telephoto',
    fovDeg: 28,
    resolution: '2560x1440',
    fps: 30,
    position: [0.15, 1.4, 1.15],
    lookOffset: [0, 2.2, 48],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_04_LEFT_SIDE',
    index: 4,
    shortCode: 'LS',
    label: 'Left Repeater Wing',
    fovDeg: 85,
    resolution: '1280x720',
    fps: 30,
    position: [-0.98, 1.05, 0.55],
    lookOffset: [-5.5, 0.9, -4],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_05_RIGHT_SIDE',
    index: 5,
    shortCode: 'RS',
    label: 'Right Repeater Wing',
    fovDeg: 85,
    resolution: '1280x720',
    fps: 30,
    position: [0.98, 1.05, 0.55],
    lookOffset: [5.5, 0.9, -4],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_06_LEFT_REAR',
    index: 6,
    shortCode: 'LR',
    label: 'Left B-Pillar Rear',
    fovDeg: 78,
    resolution: '1280x720',
    fps: 30,
    position: [-0.9, 1.22, -0.45],
    lookOffset: [-2.8, 1.0, -18],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_07_RIGHT_REAR',
    index: 7,
    shortCode: 'RR',
    label: 'Right B-Pillar Rear',
    fovDeg: 78,
    resolution: '1280x720',
    fps: 30,
    position: [0.9, 1.22, -0.45],
    lookOffset: [2.8, 1.0, -18],
    health: 'HEALTHY',
  },
  {
    id: 'CAM_08_REAR_CENTER',
    index: 8,
    shortCode: 'RC',
    label: 'Rear Trunk Center',
    fovDeg: 118,
    resolution: '1920x1080',
    fps: 30,
    position: [0, 1.02, -2.15],
    lookOffset: [0, 0.85, -18],
    health: 'HEALTHY',
  },
];

export function cloneCameraSpecs(): VirtualCameraSpec[] {
  return DEFAULT_CAMERA_SPECS.map((c) => ({
    ...c,
    position: [...c.position] as [number, number, number],
    lookOffset: [...c.lookOffset] as [number, number, number],
  }));
}
