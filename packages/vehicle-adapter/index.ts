import type { DrivingManeuver, MuseDecision } from '../safety';

export type VehicleGear = 'P' | 'R' | 'N' | 'D';
export type DriveMode = 'COMFORT' | 'SPORT' | 'ECO';

export interface VehicleTelemetryState {
  vehicleModel: 'HONDA PRELUDE';
  vehicleId: string;
  adapterMode: 'SIMULATED_OEM_VIRTUAL_BUS';
  speedMph: number;
  targetSpeedMph: number;
  gear: VehicleGear;
  rangeMiles: number;
  batteryPct: number;
  steeringAngleDeg: number;
  throttlePct: number;
  brakePct: number;
  braking: boolean;
  turnSignal: 'OFF' | 'LEFT' | 'RIGHT';
  driveMode: DriveMode;
  laneIndex: number;
  targetLaneIndex: number;
  lateralOffsetMeters: number;
  distanceTraveledMeters: number;
  headingRad: number;
  wheelRotationRad: number;
  activeManeuver: DrivingManeuver;
  connectionStatus: 'CONNECTED_SIM' | 'OFFLINE_LOCAL';
}

export class HondaPreludeVehicleAdapter {
  public state: VehicleTelemetryState;
  private laneCenters: number[] = [-1.85, 1.85];
  // Pre-signal lead-in timer (seconds): vehicle flashes left/right blinker BEFORE moving laterally
  private signalLeadRemainingSec = 0;
  // Post-centering hold timer so turn signal remains cleanly visible as maneuver completes
  private signalHoldRemainingSec = 0;
  private pendingLaneChange = false;

  constructor() {
    this.state = {
      vehicleModel: 'HONDA PRELUDE',
      vehicleId: 'SIM-PRELUDE-01',
      adapterMode: 'SIMULATED_OEM_VIRTUAL_BUS',
      speedMph: 0,
      targetSpeedMph: 0,
      gear: 'P',
      rangeMiles: 294,
      batteryPct: 86,
      steeringAngleDeg: 0,
      throttlePct: 0,
      brakePct: 100,
      braking: true,
      turnSignal: 'OFF',
      driveMode: 'COMFORT',
      laneIndex: 1,
      targetLaneIndex: 1,
      lateralOffsetMeters: 1.85,
      distanceTraveledMeters: 0,
      headingRad: 0,
      wheelRotationRad: 0,
      activeManeuver: 'REQUEST_STOP',
      connectionStatus: 'CONNECTED_SIM',
    };
  }

  public configureLanes(laneCenters: number[], startLaneIndex: number): void {
    this.laneCenters = laneCenters;
    this.state.laneIndex = startLaneIndex;
    this.state.targetLaneIndex = startLaneIndex;
    this.state.lateralOffsetMeters = laneCenters[startLaneIndex] ?? 0;
    this.signalLeadRemainingSec = 0;
    this.signalHoldRemainingSec = 0;
    this.pendingLaneChange = false;
  }

  public reset(startLaneIndex: number): void {
    this.state.speedMph = 0;
    this.state.targetSpeedMph = 0;
    this.state.gear = 'P';
    this.state.steeringAngleDeg = 0;
    this.state.throttlePct = 0;
    this.state.brakePct = 100;
    this.state.braking = true;
    this.state.turnSignal = 'OFF';
    this.state.laneIndex = startLaneIndex;
    this.state.targetLaneIndex = startLaneIndex;
    this.state.lateralOffsetMeters = this.laneCenters[startLaneIndex] ?? 0;
    this.state.distanceTraveledMeters = 0;
    this.state.headingRad = 0;
    this.state.activeManeuver = 'REQUEST_STOP';
    this.signalLeadRemainingSec = 0;
    this.signalHoldRemainingSec = 0;
    this.pendingLaneChange = false;
  }

  public setDriveMode(mode: DriveMode): void {
    this.state.driveMode = mode;
  }

  public isChangingLane(): boolean {
    const targetX = this.laneCenters[this.state.targetLaneIndex] ?? 0;
    return this.pendingLaneChange || Math.abs(targetX - this.state.lateralOffsetMeters) > 0.12;
  }

  public applyValidatedManeuver(decision: MuseDecision): void {
    this.state.activeManeuver = decision.maneuver;
    this.state.targetSpeedMph = decision.targetSpeedMph;

    if (decision.maneuver === 'CHANGE_LANE_LEFT') {
      const nextLane = Math.max(0, this.state.laneIndex - 1);
      if (nextLane !== this.state.targetLaneIndex) {
        this.state.targetLaneIndex = nextLane;
        this.state.turnSignal = 'LEFT';
        this.signalLeadRemainingSec = 1.65; // Flash left signal 1.65s BEFORE shifting lane
        this.signalHoldRemainingSec = 0.5;
        this.pendingLaneChange = true;
      } else if (this.isChangingLane()) {
        this.state.turnSignal = 'LEFT';
      }
    } else if (decision.maneuver === 'CHANGE_LANE_RIGHT') {
      const nextLane = Math.min(this.laneCenters.length - 1, this.state.laneIndex + 1);
      if (nextLane !== this.state.targetLaneIndex) {
        this.state.targetLaneIndex = nextLane;
        this.state.turnSignal = 'RIGHT';
        this.signalLeadRemainingSec = 1.65; // Flash right signal 1.65s BEFORE shifting lane
        this.signalHoldRemainingSec = 0.5;
        this.pendingLaneChange = true;
      } else if (this.isChangingLane()) {
        this.state.turnSignal = 'RIGHT';
      }
    } else if (decision.maneuver === 'TURN_WHEN_PERMITTED') {
      this.state.turnSignal = 'RIGHT';
      this.signalHoldRemainingSec = 1.2;
    } else {
      // Do NOT turn off turn signal while a lane change is still signaling or gliding across lanes
      const targetX = this.laneCenters[this.state.targetLaneIndex] ?? 0;
      const settled =
        !this.pendingLaneChange &&
        this.signalLeadRemainingSec <= 0 &&
        this.signalHoldRemainingSec <= 0 &&
        Math.abs(this.state.lateralOffsetMeters - targetX) < 0.08;
      if (settled) {
        this.state.turnSignal = 'OFF';
      }
    }
  }

  public stepPhysics(dt: number, isRunning: boolean, isFinished: boolean): void {
    const clampedDt = Math.min(dt, 0.1);

    if (!isRunning || isFinished) {
      if (isFinished) {
        this.state.targetSpeedMph = 0;
        const decel = 16 * clampedDt;
        this.state.speedMph = Math.max(0, this.state.speedMph - decel);
        this.state.braking = true;
        this.state.brakePct = this.state.speedMph > 0.2 ? 65 : 100;
        this.state.throttlePct = 0;
        this.state.gear = this.state.speedMph < 0.1 ? 'P' : 'D';
      }
      return;
    }

    this.state.gear = 'D';

    // Calm, natural longitudinal acceleration & braking dynamics
    const speedError = this.state.targetSpeedMph - this.state.speedMph;
    const modeAccelScale =
      this.state.driveMode === 'SPORT' ? 1.15 : this.state.driveMode === 'ECO' ? 0.8 : 0.95;

    if (speedError > 0.35) {
      const accelMphPerSec = Math.min(5.6 * modeAccelScale, Math.max(1.2, speedError * 0.72));
      this.state.speedMph = Math.min(
        this.state.targetSpeedMph,
        this.state.speedMph + accelMphPerSec * clampedDt
      );
      this.state.throttlePct = Math.min(100, Math.round((accelMphPerSec / 8) * 100));
      this.state.brakePct = 0;
      this.state.braking = false;
    } else if (speedError < -0.35) {
      const urgentStop = this.state.activeManeuver === 'REQUEST_STOP' || this.state.targetSpeedMph === 0;
      const maxDecel = urgentStop ? 20 : 9.5;
      const decelMphPerSec = Math.min(maxDecel, Math.max(1.6, Math.abs(speedError) * (urgentStop ? 1.8 : 1.05)));
      this.state.speedMph = Math.max(0, this.state.speedMph - decelMphPerSec * clampedDt);
      this.state.throttlePct = 0;
      this.state.brakePct = Math.min(100, Math.round((decelMphPerSec / 20) * 100));
      this.state.braking = true;
    } else {
      this.state.speedMph = Math.max(0, this.state.targetSpeedMph);
      this.state.throttlePct = this.state.speedMph > 1 ? 16 : 0;
      this.state.brakePct = this.state.speedMph <= 0.2 ? 100 : 0;
      this.state.braking = this.state.speedMph <= 0.2;
    }

    // Distance traveled
    const speedMps = this.state.speedMph * 0.44704;
    const deltaMeters = speedMps * clampedDt;
    this.state.distanceTraveledMeters += deltaMeters;
    this.state.wheelRotationRad += deltaMeters / 0.34;

    // Virtual range depletion
    const milesDelta = deltaMeters / 1609.34;
    this.state.rangeMiles = Math.max(12, this.state.rangeMiles - milesDelta * 1.12);
    this.state.batteryPct = Math.max(5, Math.min(100, Math.round((this.state.rangeMiles / 342) * 100)));

    // Pre-signal lead-in: keep holding current lane while turn indicator flashes cleanly before moving
    if (this.signalLeadRemainingSec > 0) {
      this.signalLeadRemainingSec = Math.max(0, this.signalLeadRemainingSec - clampedDt);
      this.state.headingRad *= 0.9;
      this.state.steeringAngleDeg *= 0.9;
      return;
    }

    // Smooth, unhurried lane-following & lane-change controller (~4.5s glide across 3.7m lane)
    const targetX = this.laneCenters[this.state.targetLaneIndex] ?? 0;
    const lateralError = targetX - this.state.lateralOffsetMeters;
    const maxLateralSpeed = Math.min(0.86, Math.max(0.28, speedMps * 0.085));
    const lateralVel = Math.max(-maxLateralSpeed, Math.min(maxLateralSpeed, lateralError * 0.95));

    if (speedMps > 0.2) {
      this.state.lateralOffsetMeters += lateralVel * clampedDt;
      this.state.headingRad = Math.atan2(-lateralVel, Math.max(5.5, speedMps)) * 0.85;
      this.state.steeringAngleDeg = Math.max(-18, Math.min(18, (lateralVel / 0.9) * 12));
    } else {
      this.state.headingRad *= 0.85;
      this.state.steeringAngleDeg *= 0.85;
    }

    if (Math.abs(lateralError) < 0.08) {
      this.state.laneIndex = this.state.targetLaneIndex;
      this.pendingLaneChange = false;
      if (this.signalHoldRemainingSec > 0) {
        this.signalHoldRemainingSec = Math.max(0, this.signalHoldRemainingSec - clampedDt);
      } else if (this.state.activeManeuver !== 'TURN_WHEN_PERMITTED') {
        this.state.turnSignal = 'OFF';
      }
    }
  }
}
