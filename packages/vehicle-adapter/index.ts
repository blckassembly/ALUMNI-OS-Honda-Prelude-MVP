export type DriveMode = 'COMFORT' | 'SPORT' | 'ECO';
export type GearPosition = 'P' | 'R' | 'N' | 'D';
export type TurnSignalState = 'OFF' | 'LEFT' | 'RIGHT';

export interface VehicleTelemetryState {
  speedMph: number;
  targetSpeedMph: number;
  gear: GearPosition;
  turnSignal: TurnSignalState;
  driveMode: DriveMode;
  batteryPct: number;
  rangeMiles: number;
  distanceTraveledMeters: number;
  distanceTraveledMiles: number;
  laneOffsetMeters: number;
  steerAngleRad: number;
  braking: boolean;
}

export class HondaPreludeVehicleAdapter {
  public state: VehicleTelemetryState = {
    speedMph: 0,
    targetSpeedMph: 0,
    gear: 'P',
    turnSignal: 'OFF',
    driveMode: 'COMFORT',
    batteryPct: 84,
    rangeMiles: 218,
    distanceTraveledMeters: 0,
    distanceTraveledMiles: 0,
    laneOffsetMeters: 0,
    steerAngleRad: 0,
    braking: false,
  };

  public setDriveMode(mode: DriveMode): void {
    this.state = {
      ...this.state,
      driveMode: mode,
    };
  }

  public reset(): void {
    this.state = {
      ...this.state,
      speedMph: 0,
      targetSpeedMph: 0,
      gear: 'P',
      turnSignal: 'OFF',
      distanceTraveledMeters: 0,
      distanceTraveledMiles: 0,
      laneOffsetMeters: 0,
      steerAngleRad: 0,
      batteryPct: 84,
      rangeMiles: 218,
      braking: false,
    };
  }

  public jumpToDistance(meters: number, speedMph = 0, laneOffsetMeters = 0): void {
    const clampedM = Math.max(0, meters);
    this.state = {
      ...this.state,
      distanceTraveledMeters: clampedM,
      distanceTraveledMiles: clampedM / 1609.344,
      speedMph: Math.max(0, speedMph),
      targetSpeedMph: Math.max(0, speedMph),
      gear: clampedM > 0 || speedMph > 0 ? 'D' : 'P',
      laneOffsetMeters,
      steerAngleRad: 0,
      braking: false,
    };
  }

  public step(params: {
    dtSec: number;
    running: boolean;
    targetSpeedMph: number;
    targetLaneOffsetMeters: number;
    turnSignal: TurnSignalState;
  }): VehicleTelemetryState {
    const { dtSec, running, targetSpeedMph, targetLaneOffsetMeters, turnSignal } = params;
    const accelRate = this.state.driveMode === 'SPORT' ? 14 : this.state.driveMode === 'ECO' ? 7 : 10;
    const decelRate = 18;

    const desiredSpeed = running ? Math.max(0, targetSpeedMph) : 0;
    const diff = desiredSpeed - this.state.speedMph;
    const rate = diff >= 0 ? accelRate : decelRate;
    const maxDelta = rate * dtSec;
    const nextSpeedMph =
      Math.abs(diff) <= maxDelta ? desiredSpeed : this.state.speedMph + Math.sign(diff) * maxDelta;
    const braking = diff < -1.2 && this.state.speedMph > 0.5;

    const metersPerSec = nextSpeedMph * 0.44704;
    const nextDistMeters = this.state.distanceTraveledMeters + metersPerSec * dtSec;
    const nextDistMiles = nextDistMeters / 1609.344;

    const laneDiff = targetLaneOffsetMeters - this.state.laneOffsetMeters;
    const nextLaneOffset = this.state.laneOffsetMeters + laneDiff * Math.min(1, dtSec * 3.2);
    const steerAngleRad = Math.max(-0.35, Math.min(0.35, laneDiff * 0.14));

    const drainPct = (metersPerSec * dtSec) / 1609.344 * 0.42;
    const nextBattery = Math.max(1, this.state.batteryPct - drainPct);
    const nextRange = Math.max(0, Math.round((nextBattery / 100) * 260));

    this.state = {
      ...this.state,
      speedMph: nextSpeedMph,
      targetSpeedMph: desiredSpeed,
      gear: running ? 'D' : nextSpeedMph > 0.2 ? 'D' : 'P',
      turnSignal: running ? turnSignal : 'OFF',
      distanceTraveledMeters: nextDistMeters,
      distanceTraveledMiles: nextDistMiles,
      laneOffsetMeters: nextLaneOffset,
      steerAngleRad,
      batteryPct: Number(nextBattery.toFixed(2)),
      rangeMiles: nextRange,
      braking,
    };

    return this.state;
  }
}
