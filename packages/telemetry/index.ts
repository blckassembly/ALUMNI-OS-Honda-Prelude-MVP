import type { DrivingManeuver, SafetySupervisorState } from '../safety';
import type { ScenarioId } from '../road-memory';

export interface ModelCallTrace {
  id: string;
  timestampIso: string;
  scenarioId: ScenarioId;
  triggerReason: string;
  model: string;
  source: 'muse-ember-remote' | 'deterministic-fallback' | 'safety-override';
  maneuver: DrivingManeuver;
  targetSpeedMph: number;
  confidence: number;
  rationale: string;
  safetyStatus: SafetySupervisorState;
  overridden: boolean;
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  errorNote?: string;
}

export interface DrivingEventRecord {
  id: string;
  timestampIso: string;
  scenarioId: ScenarioId;
  category: 'SCENARIO' | 'CONFLICT' | 'MUSE' | 'SAFETY' | 'CAMERA' | 'ROAD_MEMORY';
  title: string;
  detail: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
}

export interface DataAccessLogEntry {
  id: string;
  timestampIso: string;
  partyRole: 'MUSE_ADAPTER' | 'ROAD_MEMORY_CLIENT' | 'VEHICLE_TELEMETRY' | 'OWNER_CONSOLE';
  dataCategory: 'Scene Snapshot (Compact)' | 'Road Manifest Hash' | 'Vehicle Speed + Gear' | 'Diagnostic Summary';
  consentScope: string;
  decision: 'ALLOWED' | 'BLOCKED_BY_PREFERENCE';
}

export interface BudgetSnapshot {
  projectCeilingUsd: number;
  warningThresholdUsd: number;
  finalTestingReserveUsd: number;
  softCapUsd: number;
  sessionSpendUsd: number;
  projectSpendUsd: number;
  reconciliationBufferPct: number;
  totalCalls: number;
  remoteCalls: number;
  fallbackCalls: number;
  totalPromptTokens: number;
  totalOutputTokens: number;
  status: 'HEALTHY' | 'WARNING' | 'RESERVE_LOCKED';
}

const STORAGE_KEY_PROJECT_SPEND = 'alumni_os_muse_project_spend_usd_v1';

export class TelemetryAndBudgetTracker {
  public readonly projectCeilingUsd = 10.0;
  public readonly warningThresholdUsd = 7.5;
  public readonly finalTestingReserveUsd = 1.5;
  public readonly softCapUsd = 8.5;
  public readonly reconciliationBufferPct = 15;

  private sessionSpendUsd = 0;
  private projectSpendUsd = 0;
  private totalCalls = 0;
  private remoteCalls = 0;
  private fallbackCalls = 0;
  private totalPromptTokens = 0;
  private totalOutputTokens = 0;

  private traces: ModelCallTrace[] = [];
  private events: DrivingEventRecord[] = [];
  private accessLogs: DataAccessLogEntry[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY_PROJECT_SPEND);
        if (stored) {
          const parsed = Number(stored);
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
            this.projectSpendUsd = parsed;
          }
        }
      } catch {
        // Ignore storage errors in sandboxed iframes
      }
    }

    this.recordAccessLog({
      partyRole: 'ROAD_MEMORY_CLIENT',
      dataCategory: 'Road Manifest Hash',
      consentScope: 'Local manifest integrity check',
      decision: 'ALLOWED',
    });
    this.recordAccessLog({
      partyRole: 'VEHICLE_TELEMETRY',
      dataCategory: 'Vehicle Speed + Gear',
      consentScope: 'Simulation cockpit display',
      decision: 'ALLOWED',
    });
  }

  public canCallRemoteMuse(): { allowed: boolean; reason?: string } {
    if (this.projectSpendUsd >= this.softCapUsd) {
      return {
        allowed: false,
        reason: `Project spend ($${this.projectSpendUsd.toFixed(4)}) reached $8.50 soft cap ($1.50 reserved for final testing of $10.00 ceiling).`,
      };
    }
    return { allowed: true };
  }

  public recordModelCall(trace: Omit<ModelCallTrace, 'id' | 'timestampIso'>): ModelCallTrace {
    const entry: ModelCallTrace = {
      ...trace,
      id: `MC-${String(this.totalCalls + 1).padStart(4, '0')}`,
      timestampIso: new Date().toISOString(),
    };

    this.totalCalls += 1;
    if (entry.source === 'muse-ember-remote') {
      this.remoteCalls += 1;
    } else {
      this.fallbackCalls += 1;
    }

    this.totalPromptTokens += entry.promptTokens;
    this.totalOutputTokens += entry.outputTokens;
    this.sessionSpendUsd += entry.estimatedCostUsd;
    this.projectSpendUsd += entry.estimatedCostUsd;

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY_PROJECT_SPEND, this.projectSpendUsd.toFixed(6));
      } catch {
        // Ignore storage errors
      }
    }

    this.traces = [entry, ...this.traces].slice(0, 60);
    return entry;
  }

  public recordEvent(event: Omit<DrivingEventRecord, 'id' | 'timestampIso'>): DrivingEventRecord {
    const entry: DrivingEventRecord = {
      ...event,
      id: `EV-${String(this.events.length + 1).padStart(4, '0')}`,
      timestampIso: new Date().toISOString(),
    };
    this.events = [entry, ...this.events].slice(0, 80);
    return entry;
  }

  public recordAccessLog(log: Omit<DataAccessLogEntry, 'id' | 'timestampIso'>): DataAccessLogEntry {
    const entry: DataAccessLogEntry = {
      ...log,
      id: `LOG-${String(this.accessLogs.length + 1).padStart(4, '0')}`,
      timestampIso: new Date().toISOString(),
    };
    this.accessLogs = [entry, ...this.accessLogs].slice(0, 60);
    return entry;
  }

  public getBudgetSnapshot(): BudgetSnapshot {
    const status: BudgetSnapshot['status'] =
      this.projectSpendUsd >= this.softCapUsd
        ? 'RESERVE_LOCKED'
        : this.projectSpendUsd >= this.warningThresholdUsd
          ? 'WARNING'
          : 'HEALTHY';
    return {
      projectCeilingUsd: this.projectCeilingUsd,
      warningThresholdUsd: this.warningThresholdUsd,
      finalTestingReserveUsd: this.finalTestingReserveUsd,
      softCapUsd: this.softCapUsd,
      sessionSpendUsd: this.sessionSpendUsd,
      projectSpendUsd: this.projectSpendUsd,
      reconciliationBufferPct: this.reconciliationBufferPct,
      totalCalls: this.totalCalls,
      remoteCalls: this.remoteCalls,
      fallbackCalls: this.fallbackCalls,
      totalPromptTokens: this.totalPromptTokens,
      totalOutputTokens: this.totalOutputTokens,
      status,
    };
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

  public resetSessionSpend(): void {
    this.sessionSpendUsd = 0;
  }
}
