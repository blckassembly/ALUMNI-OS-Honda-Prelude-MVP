export interface BudgetSnapshot {
  spentUsd: number;
  limitUsd: number;
  softCapUsd: number;
  remainingUsd: number;
  callCount: number;
  softCapReached: boolean;
}

export interface ModelCallTrace {
  id: string;
  timestampIso: string;
  provider: string;
  model: string;
  latencyMs: number;
  maneuver: string;
  targetSpeedMph: number;
  ok: boolean;
  estimatedCostUsd: number;
}

export interface DrivingEventRecord {
  id: string;
  timestampIso: string;
  category: 'AUTONOMY' | 'HAZARD' | 'SAFETY' | 'NAVIGATION' | 'SYSTEM';
  message: string;
}

export interface DataAccessLogEntry {
  id: string;
  timestampIso: string;
  consumer: string;
  scope: string;
  allowed: boolean;
}

export class TelemetryAndBudgetTracker {
  private budget: BudgetSnapshot = {
    spentUsd: 0.0012,
    limitUsd: 10.0,
    softCapUsd: 8.5,
    remainingUsd: 9.9988,
    callCount: 0,
    softCapReached: false,
  };

  private traces: ModelCallTrace[] = [];
  private events: DrivingEventRecord[] = [
    {
      id: 'EVT-001',
      timestampIso: new Date().toISOString(),
      category: 'SYSTEM',
      message: 'ALUMNI OS initialized Honda Prelude corridor simulation.',
    },
  ];
  private accessLogs: DataAccessLogEntry[] = [
    {
      id: 'LOG-001',
      timestampIso: new Date().toISOString(),
      consumer: 'Safety Supervisor',
      scope: '8-Camera Quorum & Proximity',
      allowed: true,
    },
  ];

  public getBudgetSnapshot(): BudgetSnapshot {
    return { ...this.budget };
  }

  public getTraces(): ModelCallTrace[] {
    return [...this.traces];
  }

  public getEvents(): DrivingEventRecord[] {
    return [...this.events];
  }

  public getAccessLogs(): DataAccessLogEntry[] {
    return [...this.accessLogs];
  }

  public recordTrace(trace: Omit<ModelCallTrace, 'id' | 'timestampIso'>): void {
    this.budget.callCount += 1;
    this.budget.spentUsd = Number((this.budget.spentUsd + trace.estimatedCostUsd).toFixed(5));
    this.budget.remainingUsd = Math.max(0, Number((this.budget.limitUsd - this.budget.spentUsd).toFixed(5)));
    this.budget.softCapReached = this.budget.spentUsd >= this.budget.softCapUsd;

    this.traces = [
      {
        id: `TRC-${String(this.traces.length + 1).padStart(3, '0')}`,
        timestampIso: new Date().toISOString(),
        ...trace,
      },
      ...this.traces,
    ].slice(0, 40);
  }

  public recordEvent(category: DrivingEventRecord['category'], message: string): void {
    this.events = [
      {
        id: `EVT-${String(this.events.length + 1).padStart(3, '0')}`,
        timestampIso: new Date().toISOString(),
        category,
        message,
      },
      ...this.events,
    ].slice(0, 50);
  }

  public recordAccess(consumer: string, scope: string, allowed: boolean): void {
    this.accessLogs = [
      {
        id: `LOG-${String(this.accessLogs.length + 1).padStart(3, '0')}`,
        timestampIso: new Date().toISOString(),
        consumer,
        scope,
        allowed,
      },
      ...this.accessLogs,
    ].slice(0, 40);
  }

  public resetBudget(): void {
    this.budget = {
      spentUsd: 0,
      limitUsd: 10.0,
      softCapUsd: 8.5,
      remainingUsd: 10.0,
      callCount: 0,
      softCapReached: false,
    };
  }
}
