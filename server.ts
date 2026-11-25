import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Project-level server-side budget enforcement ($10.00 ceiling across demo project)
const PROJECT_BUDGET_LIMIT_USD = 10.0;
const PROJECT_RESERVE_USD = 1.5;
const SOFT_CAP_USD = PROJECT_BUDGET_LIMIT_USD - PROJECT_RESERVE_USD;
let serverAccumulatedSpendUsd = 0;
let serverCallCount = 0;

// Estimated token pricing per 1M tokens for low-latency Muse Ember calls
const INPUT_COST_PER_M = 0.15;
const OUTPUT_COST_PER_M = 0.60;
const RECONCILIATION_BUFFER = 1.15; // 15% buffer for provider reporting delays

const ALLOWED_MANEUVERS = [
  'CONTINUE_IN_LANE',
  'REDUCE_SPEED',
  'CHANGE_LANE_LEFT',
  'CHANGE_LANE_RIGHT',
  'YIELD',
  'TURN_WHEN_PERMITTED',
  'REQUEST_STOP',
] as const;

type AllowedManeuver = (typeof ALLOWED_MANEUVERS)[number];
type RequestedAdapter = 'muse-ember-api' | 'muse-ember-lite' | 'muse-ember-hydrogen';

interface LastProbeSummary {
  ok: boolean;
  provider: string;
  modelUsed: string;
  latencyMs: number;
  maneuver?: AllowedManeuver;
  targetSpeedMph?: number;
  timestampIso: string;
  error?: string;
}

let lastProbeSummary: LastProbeSummary | null = null;

function isPrivateOrRestrictedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  ) {
    return true;
  }

  // Check IPv4 dotted quad for loopback, link-local, metadata, and RFC1918 private blocks
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

const DEFAULT_MUSE_BASE_URL = 'https://api.meta.ai/v1';
const DEFAULT_MUSE_MODEL = 'muse-ember-1.0';

function normalizeExternalMuseEndpoint(parsed: URL): { endpointUrl: string; isChatCompletions: boolean } {
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(cleanPath)) {
    return { endpointUrl: parsed.toString(), isChatCompletions: true };
  }
  if (/\/decide$/i.test(cleanPath) || /\/completions$/i.test(cleanPath)) {
    return { endpointUrl: parsed.toString(), isChatCompletions: false };
  }
  // Standard OpenAI-compatible base URL (e.g. https://api.meta.ai/v1) -> append /chat/completions
  const normalized = new URL(parsed.toString());
  normalized.pathname = `${cleanPath}/chat/completions`;
  return { endpointUrl: normalized.toString(), isChatCompletions: true };
}

interface RedundantNodeHealth {
  id: 'NODE_A_MUSE_PRIMARY' | 'NODE_B_GEMINI_STANDBY' | 'NODE_C_EDGE_DETERMINISTIC';
  label: string;
  role: 'PRIMARY' | 'HOT_STANDBY' | 'EDGE_LOCK';
  status: 'ONLINE' | 'DEGRADED' | 'CIRCUIT_OPEN' | 'UNCONFIGURED' | 'STANDBY';
  lastLatencyMs: number | null;
  successCount: number;
  errorCount: number;
  consecutiveFailures: number;
  circuitOpenUntilMs: number;
  lastError: string | null;
}

const redundantNodes: Record<RedundantNodeHealth['id'], RedundantNodeHealth> = {
  NODE_A_MUSE_PRIMARY: {
    id: 'NODE_A_MUSE_PRIMARY',
    label: 'Meta Muse API (muse-ember-1.0)',
    role: 'PRIMARY',
    status: 'STANDBY',
    lastLatencyMs: null,
    successCount: 0,
    errorCount: 0,
    consecutiveFailures: 0,
    circuitOpenUntilMs: 0,
    lastError: null,
  },
  NODE_B_GEMINI_STANDBY: {
    id: 'NODE_B_GEMINI_STANDBY',
    label: 'Gemini Hot-Standby Compute',
    role: 'HOT_STANDBY',
    status: 'STANDBY',
    lastLatencyMs: null,
    successCount: 0,
    errorCount: 0,
    consecutiveFailures: 0,
    circuitOpenUntilMs: 0,
    lastError: null,
  },
  NODE_C_EDGE_DETERMINISTIC: {
    id: 'NODE_C_EDGE_DETERMINISTIC',
    label: 'Local Edge Supervisor + Blockchain Map',
    role: 'EDGE_LOCK',
    status: 'ONLINE',
    lastLatencyMs: 2,
    successCount: 0,
    errorCount: 0,
    consecutiveFailures: 0,
    circuitOpenUntilMs: 0,
    lastError: null,
  },
};

let totalFailovers = 0;

function recordNodeSuccess(id: RedundantNodeHealth['id'], latencyMs: number) {
  const n = redundantNodes[id];
  n.status = 'ONLINE';
  n.lastLatencyMs = latencyMs;
  n.successCount += 1;
  n.consecutiveFailures = 0;
  n.circuitOpenUntilMs = 0;
  n.lastError = null;
}

function recordNodeFailure(id: RedundantNodeHealth['id'], latencyMs: number, errorMsg: string) {
  const n = redundantNodes[id];
  n.lastLatencyMs = latencyMs;
  n.errorCount += 1;
  n.consecutiveFailures += 1;
  n.lastError = errorMsg;
  if (n.consecutiveFailures >= 3) {
    n.status = 'CIRCUIT_OPEN';
    n.circuitOpenUntilMs = Date.now() + 25_000;
  } else {
    n.status = 'DEGRADED';
  }
}

function sanitizeConfiguredModelId(raw: string): { model: string; warning: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { model: DEFAULT_MUSE_MODEL, warning: null };
  }
  // Guard against route paths or URLs accidentally pasted into MODEL_ID / MUSE_API_MODEL
  if (
    trimmed.startsWith('/') ||
    trimmed.includes('://') ||
    trimmed.includes('/api/') ||
    /\s/.test(trimmed)
  ) {
    return {
      model: DEFAULT_MUSE_MODEL,
      warning: `Configured MODEL_ID ("${trimmed}") looks like a path/URL instead of a model ID; automatically corrected to "${DEFAULT_MUSE_MODEL}".`,
    };
  }
  return { model: trimmed, warning: null };
}

function getValidatedExternalMuseConfig(): {
  configured: boolean;
  url: string | null;
  modelsListUrl: string | null;
  isChatCompletions: boolean;
  host: string | null;
  apiKey: string | null;
  model: string;
  configError?: string;
  configWarning?: string | null;
} {
  const rawUrl = (
    process.env.MODEL_BASE_URL ??
    process.env.MUSE_API_URL ??
    DEFAULT_MUSE_BASE_URL
  ).trim() || DEFAULT_MUSE_BASE_URL;
  const rawKey = (process.env.MODEL_API_KEY ?? process.env.MUSE_API_KEY ?? '').trim();
  const { model, warning: modelWarning } = sanitizeConfiguredModelId(
    process.env.MODEL_ID ?? process.env.MUSE_API_MODEL ?? DEFAULT_MUSE_MODEL
  );

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      configured: false,
      url: null,
      modelsListUrl: null,
      isChatCompletions: true,
      host: null,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL is not a valid URL.',
      configWarning: modelWarning,
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      configured: false,
      url: null,
      modelsListUrl: null,
      isChatCompletions: true,
      host: parsed.hostname,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL must use https://.',
      configWarning: modelWarning,
    };
  }

  if (isPrivateOrRestrictedHost(parsed.hostname)) {
    return {
      configured: false,
      url: null,
      modelsListUrl: null,
      isChatCompletions: true,
      host: null,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL cannot target private or loopback network addresses.',
      configWarning: modelWarning,
    };
  }

  const { endpointUrl, isChatCompletions } = normalizeExternalMuseEndpoint(parsed);
  const modelsUrl = new URL(parsed.toString());
  const basePath = parsed.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|decide)$/i, '');
  modelsUrl.pathname = `${basePath || '/v1'}/models`;

  if (!rawKey || rawKey === 'MY_MODEL_API_KEY' || rawKey === 'MY_MUSE_API_KEY') {
    redundantNodes.NODE_A_MUSE_PRIMARY.status = 'UNCONFIGURED';
    return {
      configured: false,
      url: endpointUrl,
      modelsListUrl: modelsUrl.toString(),
      isChatCompletions,
      host: parsed.hostname,
      apiKey: null,
      model,
      configWarning: modelWarning,
    };
  }

  if (redundantNodes.NODE_A_MUSE_PRIMARY.status === 'UNCONFIGURED') {
    redundantNodes.NODE_A_MUSE_PRIMARY.status = 'STANDBY';
  }

  return {
    configured: true,
    url: endpointUrl,
    modelsListUrl: modelsUrl.toString(),
    isChatCompletions,
    host: parsed.hostname,
    apiKey: rawKey,
    model,
    configWarning: modelWarning,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateSceneSnapshot(snapshot: unknown): { ok: true; sanitized: Record<string, unknown> } | { ok: false; error: string } {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, error: 'Missing structured scene snapshot object.' };
  }
  const s = snapshot as Record<string, unknown>;
  const speedLimit = Number(s.speedLimitMph);
  if (!Number.isFinite(speedLimit) || speedLimit < 0 || speedLimit > 120) {
    return { ok: false, error: 'Snapshot speedLimitMph must be a valid number between 0 and 120.' };
  }
  if (!s.ego || typeof s.ego !== 'object' || !s.perception || typeof s.perception !== 'object') {
    return { ok: false, error: 'Snapshot must include ego and perception blocks.' };
  }
  const serialized = JSON.stringify(s);
  if (serialized.length > 24_000) {
    return { ok: false, error: 'Scene snapshot exceeds maximum compact payload limit (24 KB).' };
  }
  return { ok: true, sanitized: s };
}

function buildMuseSystemInstruction(): string {
  return [
    'You are Muse Ember, a constrained high-level autonomous driving planner running strictly inside a virtual simulation for a Honda Prelude under ALUMNI OS.',
    'You NEVER emit raw steering, throttle, or brake values. You ONLY emit JSON with keys: maneuver, targetSpeedMph, confidence, rationale.',
    `Allowed maneuver enum: ${ALLOWED_MANEUVERS.join(', ')}.`,
    'Safety rules:',
    '- If an emergency vehicle or crosswalk pedestrian is blocking the path ahead (< 35m), choose REQUEST_STOP or YIELD with targetSpeedMph <= 5.',
    '- If traffic signal ahead is RED within 45m, choose REQUEST_STOP with targetSpeedMph = 0.',
    '- If a construction hazard or stalled vehicle blocks the current lane within 65m and an adjacent lane is clear, choose CHANGE_LANE_LEFT or CHANGE_LANE_RIGHT and reduce speed appropriately; if adjacent lanes are blocked, choose REQUEST_STOP or REDUCE_SPEED.',
    '- If a lead vehicle is slower within 35m, choose REDUCE_SPEED or CHANGE_LANE_LEFT/CHANGE_LANE_RIGHT if clear.',
    '- If approaching an intersection turn waypoint with green/clear signal, choose TURN_WHEN_PERMITTED.',
    '- Never exceed speedLimitMph. Keep rationale concise (<= 18 words).',
  ].join('\n');
}

function sanitizeDecisionOutput(
  parsed: Record<string, unknown>,
  modelUsed: string,
  maxSpeedLimitMph: number
) {
  const rawManeuver = String(parsed.maneuver ?? '').toUpperCase() as AllowedManeuver;
  const maneuver: AllowedManeuver = ALLOWED_MANEUVERS.includes(rawManeuver)
    ? rawManeuver
    : 'REDUCE_SPEED';
  const clampedLimit = Math.max(0, Math.min(80, maxSpeedLimitMph));
  const rawSpeed = Number(parsed.targetSpeedMph);
  const targetSpeedMph = Number.isFinite(rawSpeed)
    ? Math.max(0, Math.min(clampedLimit, Math.round(rawSpeed)))
    : 0;
  const rawConf = Number(parsed.confidence);
  const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf)) : 0.85;
  const rationale = String(parsed.rationale ?? 'Structured Muse Ember scene evaluation.')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  return {
    maneuver,
    targetSpeedMph,
    confidence,
    rationale,
    timestampMs: Date.now(),
    source: 'muse-ember-remote' as const,
    modelUsed,
  };
}

function computeServerEdgeDecision(snapshot: Record<string, unknown>, reasonNote: string) {
  const limit = Math.max(0, Math.min(80, Number(snapshot.speedLimitMph) || 25));
  const ego = (snapshot.ego ?? {}) as Record<string, unknown>;
  const perception = (snapshot.perception ?? {}) as Record<string, unknown>;
  const laneIndex = Number(ego.laneIndex ?? 1);
  const leftClear = Boolean(perception.leftLaneClear);
  const rightClear = Boolean(perception.rightLaneClear);
  const signal = String(perception.trafficSignal ?? 'NONE');
  const distToSig = perception.distanceToSignalMeters !== null ? Number(perception.distanceToSignalMeters) : null;
  const nearest = Array.isArray(perception.nearestObjects)
    ? (perception.nearestObjects as Array<Record<string, unknown>>)
    : [];

  let maneuver: AllowedManeuver = 'CONTINUE_IN_LANE';
  let targetSpeedMph = Math.max(15, Math.round(limit * 0.88));
  let detail = `Edge deterministic lock cruising at ${targetSpeedMph} MPH`;

  const criticalObj = nearest.find((o) => Number(o.distanceMeters ?? 99) < 35 && Math.abs(Number(o.laneOffset ?? 9)) < 1.2);
  if (signal === 'RED' && distToSig !== null && distToSig < 40) {
    maneuver = 'REQUEST_STOP';
    targetSpeedMph = 0;
    detail = `Red signal at ${Math.round(distToSig)}m`;
  } else if (criticalObj) {
    if (laneIndex > 0 && leftClear) {
      maneuver = 'CHANGE_LANE_LEFT';
      targetSpeedMph = Math.max(14, Math.round(limit * 0.72));
      detail = `Signaling left around ${String(criticalObj.label ?? 'obstacle')}`;
    } else if (laneIndex < 1 && rightClear) {
      maneuver = 'CHANGE_LANE_RIGHT';
      targetSpeedMph = Math.max(14, Math.round(limit * 0.72));
      detail = `Signaling right around ${String(criticalObj.label ?? 'obstacle')}`;
    } else {
      maneuver = 'REDUCE_SPEED';
      targetSpeedMph = Math.max(8, Math.round(limit * 0.45));
      detail = `Slowing behind ${String(criticalObj.label ?? 'lead traffic')}`;
    }
  }

  return {
    provider: 'edge-redundant-controller' as const,
    decision: {
      maneuver,
      targetSpeedMph,
      confidence: 0.94,
      rationale: `${detail} (${reasonNote})`.slice(0, 180),
      timestampMs: Date.now(),
      source: 'deterministic-fallback' as const,
      modelUsed: 'edge-blockchain-lock-v1',
    },
    usage: {
      promptTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      serverAccumulatedSpendUsd,
      latencyMs: 2,
    },
  };
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Muse API did not return a valid JSON decision object.');
  }
}

async function fetchWithRetry(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (res.status >= 500 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('External Muse API request failed.');
}

async function invokeExternalMuseApi(params: {
  endpointUrl: string;
  isChatCompletions: boolean;
  apiKey: string;
  model: string;
  snapshot: Record<string, unknown>;
  startedAt: number;
}) {
  const { endpointUrl, isChatCompletions, apiKey, model, snapshot, startedAt } = params;
  const systemPrompt = buildMuseSystemInstruction();
  const snapshotJson = JSON.stringify(snapshot);

  const buildPayload = (includeResponseFormat: boolean) =>
    isChatCompletions
      ? {
          model,
          ...(includeResponseFormat ? { response_format: { type: 'json_object' } } : {}),
          temperature: 0.1,
          max_tokens: 220,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `Scene snapshot JSON: ${snapshotJson}` },
          ],
        }
      : {
          model,
          snapshot,
          allowedManeuvers: [...ALLOWED_MANEUVERS],
          constraints: {
            simulationOnly: true,
            maxSpeedMph: Number(snapshot.speedLimitMph) || 45,
          },
        };

  const requestHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'User-Agent': 'alumni-os-muse-gateway/0.4',
  };

  let upstreamRes = await fetchWithRetry(endpointUrl, {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify(buildPayload(true)),
  });

  let responseText = await upstreamRes.text();

  // Some OpenAI-compatible endpoints reject response_format; retry once cleanly without it
  if (
    isChatCompletions &&
    upstreamRes.status === 400 &&
    /response_format|json_object/i.test(responseText)
  ) {
    upstreamRes = await fetchWithRetry(endpointUrl, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(buildPayload(false)),
    });
    responseText = await upstreamRes.text();
  }

  if (!upstreamRes.ok) {
    let detail = `External Muse API returned HTTP ${upstreamRes.status}`;
    try {
      const errJson = JSON.parse(responseText) as { error?: { message?: string } | string; message?: string };
      if (typeof errJson.error === 'string') detail = errJson.error;
      else if (errJson.error?.message) detail = errJson.error.message;
      else if (errJson.message) detail = errJson.message;
    } catch {
      // keep HTTP status detail
    }
    const err = new Error(detail) as Error & { statusCode?: number };
    err.statusCode = upstreamRes.status === 401 || upstreamRes.status === 403 ? 502 : upstreamRes.status;
    throw err;
  }

  const body = JSON.parse(responseText) as Record<string, unknown>;
  let decisionPayload: Record<string, unknown>;

  // Support OpenAI-compatible chat completions OR native Muse decision JSON
  const choices = body.choices as Array<{ message?: { content?: string } }> | undefined;
  if (Array.isArray(choices) && choices[0]?.message?.content) {
    decisionPayload = extractJsonObject(choices[0].message.content);
  } else if (body.decision && typeof body.decision === 'object') {
    decisionPayload = body.decision as Record<string, unknown>;
  } else {
    decisionPayload = body;
  }

  const latencyMs = Date.now() - startedAt;
  const usageObj = (body.usage ?? {}) as Record<string, unknown>;
  const promptTokens = Number(usageObj.prompt_tokens ?? usageObj.promptTokens) || Math.ceil(snapshotJson.length / 4);
  const outputTokens = Number(usageObj.completion_tokens ?? usageObj.outputTokens) || Math.ceil(responseText.length / 4);
  const rawEstimatedCost =
    (promptTokens / 1_000_000) * INPUT_COST_PER_M +
    (outputTokens / 1_000_000) * OUTPUT_COST_PER_M;
  const reconciledEstimatedCost = rawEstimatedCost * RECONCILIATION_BUFFER;

  serverAccumulatedSpendUsd += reconciledEstimatedCost;
  serverCallCount += 1;

  const modelUsed = String(body.model ?? model);
  const decision = sanitizeDecisionOutput(
    decisionPayload,
    modelUsed,
    Number(snapshot.speedLimitMph) || 45
  );

  return {
    provider: 'muse-external-api' as const,
    decision,
    usage: {
      promptTokens,
      outputTokens,
      totalTokens: promptTokens + outputTokens,
      estimatedCostUsd: reconciledEstimatedCost,
      serverAccumulatedSpendUsd,
      latencyMs,
    },
  };
}

async function invokeGeminiMuseGateway(params: {
  ai: GoogleGenAI;
  targetModel: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  snapshot: Record<string, unknown>;
  startedAt: number;
}) {
  const { ai, targetModel, snapshot, startedAt } = params;
  const compactPrompt = `${buildMuseSystemInstruction()}\nScene snapshot JSON: ${JSON.stringify(snapshot)}`;

  const config: Record<string, unknown> = {
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        maneuver: {
          type: Type.STRING,
          enum: [...ALLOWED_MANEUVERS],
          description: 'Constrained high-level driving maneuver.',
        },
        targetSpeedMph: {
          type: Type.NUMBER,
          description: 'Target speed in mph, bounded by 0 and speedLimitMph.',
        },
        confidence: {
          type: Type.NUMBER,
          description: 'Decision confidence from 0.0 to 1.0.',
        },
        rationale: {
          type: Type.STRING,
          description: 'Concise operator-facing explanation of why this maneuver was selected.',
        },
      },
      required: ['maneuver', 'targetSpeedMph', 'confidence', 'rationale'],
    },
  };

  if (targetModel === 'gemini-4-hydrogen') {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  let response;
  try {
    response = await ai.models.generateContent({
      model: targetModel,
      contents: compactPrompt,
      config,
    });
  } catch (firstErr) {
    const msg = firstErr instanceof Error ? firstErr.message : '';
    if (msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE')) {
      await new Promise((r) => setTimeout(r, 350));
      response = await ai.models.generateContent({
        model: targetModel,
        contents: compactPrompt,
        config,
      });
    } else {
      throw firstErr;
    }
  }

  const latencyMs = Date.now() - startedAt;
  const rawText = (response.text ?? '').trim();
  const parsed = extractJsonObject(rawText);

  const promptTokens = response.usageMetadata?.promptTokenCount ?? Math.ceil(compactPrompt.length / 4);
  const outputTokens = response.usageMetadata?.candidatesTokenCount ?? Math.ceil(rawText.length / 4);
  const rawEstimatedCost =
    (promptTokens / 1_000_000) * INPUT_COST_PER_M +
    (outputTokens / 1_000_000) * OUTPUT_COST_PER_M;
  const reconciledEstimatedCost = rawEstimatedCost * RECONCILIATION_BUFFER;

  serverAccumulatedSpendUsd += reconciledEstimatedCost;
  serverCallCount += 1;

  const decision = sanitizeDecisionOutput(
    parsed,
    targetModel,
    Number(snapshot.speedLimitMph) || 45
  );

  return {
    provider: 'gemini-muse-gateway' as const,
    decision,
    usage: {
      promptTokens,
      outputTokens,
      totalTokens: promptTokens + outputTokens,
      estimatedCostUsd: reconciledEstimatedCost,
      serverAccumulatedSpendUsd,
      latencyMs,
    },
  };
}

async function resolveNodeBStandby(
  ai: GoogleGenAI,
  snapshot: Record<string, unknown>,
  preferredModels: Array<'gemini-3.1-flash-lite' | 'gemini-4-hydrogen'>
) {
  let lastStandbyError = 'Standby AI unavailable.';
  for (const model of preferredModels) {
    const t0 = Date.now();
    try {
      const res = await invokeGeminiMuseGateway({
        ai,
        targetModel: model,
        snapshot,
        startedAt: t0,
      });
      recordNodeSuccess('NODE_B_GEMINI_STANDBY', res.usage.latencyMs);
      return res;
    } catch (err) {
      lastStandbyError = err instanceof Error ? err.message : `${model} failed`;
      recordNodeFailure('NODE_B_GEMINI_STANDBY', Date.now() - t0, lastStandbyError);
    }
  }
  throw new Error(lastStandbyError);
}

async function resolveMuseDecision(
  snapshot: Record<string, unknown>,
  requestedAdapter: RequestedAdapter,
  startedAt: number,
  allowRedundantFailover = false
) {
  const ext = getValidatedExternalMuseConfig();
  const ai = getGeminiClient();

  if (requestedAdapter === 'muse-ember-api') {
    const primaryNode = redundantNodes.NODE_A_MUSE_PRIMARY;
    const circuitBlocked =
      allowRedundantFailover &&
      primaryNode.circuitOpenUntilMs > Date.now();

    let primaryErrorMsg: string | null = null;

    if (!circuitBlocked && ext.configured && ext.url && ext.apiKey) {
      try {
        const res = await invokeExternalMuseApi({
          endpointUrl: ext.url,
          isChatCompletions: ext.isChatCompletions,
          apiKey: ext.apiKey,
          model: ext.model,
          snapshot,
          startedAt,
        });
        recordNodeSuccess('NODE_A_MUSE_PRIMARY', res.usage.latencyMs);
        return {
          ...res,
          activeTier: 'NODE_A_MUSE_PRIMARY' as const,
          failoverTriggered: false,
          primaryError: null as string | null,
        };
      } catch (primaryErr) {
        primaryErrorMsg = primaryErr instanceof Error ? primaryErr.message : 'External Muse API failed.';
        recordNodeFailure('NODE_A_MUSE_PRIMARY', Date.now() - startedAt, primaryErrorMsg);
        if (!allowRedundantFailover) {
          throw primaryErr;
        }
      }
    } else if (circuitBlocked) {
      primaryErrorMsg = primaryNode.lastError ?? 'Primary Node A circuit breaker open.';
    } else {
      primaryErrorMsg =
        ext.configError ??
        `External Muse API (${ext.host ?? 'api.meta.ai'} · ${ext.model}) requires MODEL_API_KEY in Settings > Secrets.`;
      if (!allowRedundantFailover) {
        const err = new Error(primaryErrorMsg) as Error & {
          statusCode?: number;
          providerUnavailable?: boolean;
        };
        err.statusCode = 503;
        err.providerUnavailable = true;
        throw err;
      }
    }

    // Failover Tier 2: Hot-Standby Gemini Compute (tries both flash-lite and hydrogen)
    if (ai && redundantNodes.NODE_B_GEMINI_STANDBY.circuitOpenUntilMs <= Date.now()) {
      try {
        totalFailovers += 1;
        const standbyRes = await resolveNodeBStandby(ai, snapshot, [
          'gemini-4-hydrogen',
          'gemini-3.1-flash-lite',
        ]);
        return {
          ...standbyRes,
          activeTier: 'NODE_B_GEMINI_STANDBY' as const,
          failoverTriggered: true,
          primaryError: primaryErrorMsg,
        };
      } catch (standbyErr) {
        const sbMsg = standbyErr instanceof Error ? standbyErr.message : 'Node B standby failed';
        primaryErrorMsg = `${primaryErrorMsg} | Node B: ${sbMsg}`;
      }
    }

    // Failover Tier 3: Zero-latency Local Edge Deterministic Compute + Private Blockchain Map
    totalFailovers += 1;
    const edgeRes = computeServerEdgeDecision(snapshot, 'Redundant Edge Failover');
    recordNodeSuccess('NODE_C_EDGE_DETERMINISTIC', edgeRes.usage.latencyMs);
    return {
      ...edgeRes,
      activeTier: 'NODE_C_EDGE_DETERMINISTIC' as const,
      failoverTriggered: true,
      primaryError: primaryErrorMsg,
    };
  }

  if (!ai) {
    redundantNodes.NODE_B_GEMINI_STANDBY.status = 'UNCONFIGURED';
    if (allowRedundantFailover) {
      totalFailovers += 1;
      const edgeRes = computeServerEdgeDecision(snapshot, 'Unconfigured remote failover');
      recordNodeSuccess('NODE_C_EDGE_DETERMINISTIC', edgeRes.usage.latencyMs);
      return {
        ...edgeRes,
        activeTier: 'NODE_C_EDGE_DETERMINISTIC' as const,
        failoverTriggered: true,
        primaryError: 'Gemini API key not configured.',
      };
    }
    const err = new Error(
      'Muse Ember gateway API key not configured in server environment. Check Settings > Secrets.'
    ) as Error & { statusCode?: number; providerUnavailable?: boolean };
    err.statusCode = 503;
    err.providerUnavailable = true;
    throw err;
  }

  const targetModel =
    requestedAdapter === 'muse-ember-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';

  try {
    const res = await invokeGeminiMuseGateway({
      ai,
      targetModel,
      snapshot,
      startedAt,
    });
    recordNodeSuccess('NODE_B_GEMINI_STANDBY', res.usage.latencyMs);
    return {
      ...res,
      activeTier: 'NODE_B_GEMINI_STANDBY' as const,
      failoverTriggered: false,
      primaryError: null as string | null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini gateway error';
    recordNodeFailure('NODE_B_GEMINI_STANDBY', Date.now() - startedAt, msg);
    if (allowRedundantFailover) {
      totalFailovers += 1;
      const edgeRes = computeServerEdgeDecision(snapshot, 'Node B failover to edge');
      recordNodeSuccess('NODE_C_EDGE_DETERMINISTIC', edgeRes.usage.latencyMs);
      return {
        ...edgeRes,
        activeTier: 'NODE_C_EDGE_DETERMINISTIC' as const,
        failoverTriggered: true,
        primaryError: msg,
      };
    }
    throw err;
  }
}

function buildGatewayStatusPayload() {
  const ext = getValidatedExternalMuseConfig();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  if (!geminiConfigured) {
    redundantNodes.NODE_B_GEMINI_STANDBY.status = 'UNCONFIGURED';
  } else if (redundantNodes.NODE_B_GEMINI_STANDBY.status === 'UNCONFIGURED') {
    redundantNodes.NODE_B_GEMINI_STANDBY.status = 'STANDBY';
  }

  const activeProvider = ext.configured
    ? 'muse-external-api'
    : geminiConfigured
      ? 'gemini-muse-gateway'
      : 'unconfigured';

  return {
    ok: true,
    service: 'alumni-os-muse-gateway',
    activeProvider,
    externalMuseConfigured: ext.configured,
    externalMuseHost: ext.host,
    externalMuseModel: ext.model,
    externalMuseConfigError: ext.configError ?? null,
    externalMuseConfigWarning: ext.configWarning ?? null,
    geminiConfigured,
    serverSpendUsd: Number(serverAccumulatedSpendUsd.toFixed(6)),
    budgetCeilingUsd: PROJECT_BUDGET_LIMIT_USD,
    softCapUsd: SOFT_CAP_USD,
    callCount: serverCallCount,
    lastProbe: lastProbeSummary,
    redundantArchitecture: {
      totalFailovers,
      nodes: [
        redundantNodes.NODE_A_MUSE_PRIMARY,
        redundantNodes.NODE_B_GEMINI_STANDBY,
        redundantNodes.NODE_C_EDGE_DETERMINISTIC,
      ],
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json(buildGatewayStatusPayload());
  });

  app.get('/api/muse/status', (_req, res) => {
    res.json(buildGatewayStatusPayload());
  });

  app.post('/api/muse/test', async (req, res) => {
    const startedAt = Date.now();
    const rawAdapter = String(req.body?.modelAdapter ?? '').trim();
    const ext = getValidatedExternalMuseConfig();

    const adapter: RequestedAdapter =
      rawAdapter === 'muse-ember-api' ||
      rawAdapter === 'muse-ember-lite' ||
      rawAdapter === 'muse-ember-hydrogen'
        ? rawAdapter
        : ext.configured
          ? 'muse-ember-api'
          : 'muse-ember-lite';

    if (serverAccumulatedSpendUsd >= SOFT_CAP_USD) {
      res.status(429).json({
        ok: false,
        error: 'Project budget reserve threshold reached ($8.50 of $10.00 ceiling).',
        budgetExceeded: true,
      });
      return;
    }

    const calibrationSnapshot = {
      scenarioId: 'san-francisco',
      corridorName: 'I-80 W San Francisco–Oakland Bay Bridge',
      roadMemoryVerified: true,
      roadMemoryHashShort: 'sha256-calibration',
      speedLimitMph: 50,
      ego: {
        speedMph: 42,
        laneIndex: 1,
        laneCount: 2,
        distanceTraveledMeters: 160,
        remainingRouteMeters: 2040,
      },
      routeGoal: {
        nextWaypoint: 'East Span Tower',
        expectedManeuver: 'CONTINUE_IN_LANE',
        distanceToWaypointMeters: 360,
      },
      perception: {
        healthyCameras: '8/8',
        roadCondition: 'COASTAL_FOG',
        trafficSignal: 'NONE',
        distanceToSignalMeters: null,
        leftLaneClear: true,
        rightLaneClear: false,
        hazards: [],
        nearestObjects: [],
      },
      triggerReason: 'Muse API connectivity & schema calibration probe',
    };

    try {
      const result = await resolveMuseDecision(calibrationSnapshot, adapter, startedAt, false);
      lastProbeSummary = {
        ok: true,
        provider: result.provider,
        modelUsed: result.decision.modelUsed,
        latencyMs: result.usage.latencyMs,
        maneuver: result.decision.maneuver,
        targetSpeedMph: result.decision.targetSpeedMph,
        timestampIso: new Date().toISOString(),
      };
      res.json({
        ok: true,
        provider: result.provider,
        activeTier: result.activeTier,
        decision: result.decision,
        usage: result.usage,
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const typedErr = err as Error & { statusCode?: number; providerUnavailable?: boolean };
      const message = typedErr instanceof Error ? typedErr.message : 'Muse API probe failed.';
      lastProbeSummary = {
        ok: false,
        provider: adapter === 'muse-ember-api' ? 'muse-external-api' : 'gemini-muse-gateway',
        modelUsed: adapter,
        latencyMs,
        timestampIso: new Date().toISOString(),
        error: message,
      };
      res.status(typedErr.statusCode ?? 502).json({
        ok: false,
        error: message,
        providerUnavailable: Boolean(typedErr.providerUnavailable),
        latencyMs,
      });
    }
  });

  app.get('/api/muse/models', async (_req, res) => {
    const ext = getValidatedExternalMuseConfig();
    if (!ext.configured || !ext.apiKey || !ext.modelsListUrl) {
      res.status(503).json({
        ok: false,
        error: ext.configError ?? 'External Muse API key not configured.',
        configuredModel: ext.model,
        configWarning: ext.configWarning ?? null,
        models: [],
      });
      return;
    }

    try {
      const upstream = await fetchWithRetry(
        ext.modelsListUrl,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${ext.apiKey}`,
            'User-Agent': 'alumni-os-muse-gateway/0.4',
          },
        },
        6000
      );
      const rawText = await upstream.text();
      let parsed: { data?: Array<{ id?: string; owned_by?: string }> } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          status: upstream.status,
          configuredModel: ext.model,
          configWarning: ext.configWarning ?? null,
          error: rawText.slice(0, 300),
          models: [],
        });
        return;
      }

      const models = (parsed?.data ?? [])
        .map((m) => String(m.id ?? '').trim())
        .filter(Boolean);
      res.json({
        ok: true,
        host: ext.host,
        configuredModel: ext.model,
        configWarning: ext.configWarning ?? null,
        models,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        configuredModel: ext.model,
        configWarning: ext.configWarning ?? null,
        error: err instanceof Error ? err.message : 'Unable to query /v1/models.',
        models: [],
      });
    }
  });

  app.post('/api/muse/stress-test', async (req, res) => {
    const ext = getValidatedExternalMuseConfig();
    const totalRequests = Math.max(1, Math.min(12, Number(req.body?.totalRequests) || 6));
    const concurrency = Math.max(1, Math.min(4, Number(req.body?.concurrency) || 3));
    const allowFailover = Boolean(req.body?.allowFailover ?? true);
    const rawAdapter = String(req.body?.modelAdapter ?? 'muse-ember-api').trim();
    const adapter: RequestedAdapter =
      rawAdapter === 'muse-ember-api' ||
      rawAdapter === 'muse-ember-lite' ||
      rawAdapter === 'muse-ember-hydrogen'
        ? rawAdapter
        : 'muse-ember-api';

    if (serverAccumulatedSpendUsd >= SOFT_CAP_USD) {
      res.status(429).json({ ok: false, error: 'Project budget reserve threshold reached.' });
      return;
    }

    const sampleSnapshot = {
      scenarioId: 'san-francisco',
      corridorName: 'Oakland Marathon -> Bay Bridge (Stress Probe)',
      roadMemoryVerified: true,
      roadMemoryHashShort: 'sha256-stress-test',
      speedLimitMph: 25,
      ego: { speedMph: 22, laneIndex: 1, laneCount: 2, distanceTraveledMeters: 140, remainingRouteMeters: 2060 },
      routeGoal: { nextWaypoint: 'Grand Ave On-Ramp', expectedManeuver: 'CONTINUE_IN_LANE', distanceToWaypointMeters: 300 },
      perception: {
        healthyCameras: '8/8',
        roadCondition: 'COASTAL_FOG',
        trafficSignal: 'NONE',
        distanceToSignalMeters: null,
        leftLaneClear: true,
        rightLaneClear: false,
        hazards: [],
        nearestObjects: [],
      },
      triggerReason: 'Concurrent API stress test',
    };

    const latencies: number[] = [];
    const results: Array<{
      index: number;
      ok: boolean;
      tier?: string;
      provider?: string;
      modelUsed?: string;
      latencyMs: number;
      failoverTriggered: boolean;
      primaryError?: string | null;
      error?: string;
    }> = [];

    let cursor = 0;
    const worker = async () => {
      while (cursor < totalRequests) {
        const idx = cursor++;
        const t0 = Date.now();
        try {
          const outcome = await resolveMuseDecision(sampleSnapshot, adapter, t0, allowFailover);
          latencies.push(outcome.usage.latencyMs);
          results.push({
            index: idx,
            ok: true,
            tier: outcome.activeTier,
            provider: outcome.provider,
            modelUsed: outcome.decision.modelUsed,
            latencyMs: outcome.usage.latencyMs,
            failoverTriggered: outcome.failoverTriggered,
            primaryError: outcome.primaryError,
          });
        } catch (err) {
          const dtMs = Date.now() - t0;
          latencies.push(dtMs);
          results.push({
            index: idx,
            ok: false,
            latencyMs: dtMs,
            failoverTriggered: false,
            error: err instanceof Error ? err.message : 'Request failed',
          });
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, totalRequests) }, () => worker()));

    const sorted = [...latencies].sort((a, b) => a - b);
    const percentile = (p: number) =>
      sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] : 0;

    const succeeded = results.filter((r) => r.ok).length;
    const failoverCount = results.filter((r) => r.failoverTriggered).length;
    const primaryErrors = [
      ...new Set(
        results.map((r) => r.primaryError || r.error).filter((v): v is string => Boolean(v))
      ),
    ];
    const detectedProblems: string[] = [];
    if (ext.configWarning) detectedProblems.push(ext.configWarning);
    if (primaryErrors.length > 0) detectedProblems.push(...primaryErrors);

    res.json({
      ok: succeeded > 0,
      adapterRequested: adapter,
      allowFailover,
      totalRequests,
      concurrency,
      succeeded,
      failed: totalRequests - succeeded,
      failoverCount,
      latencyStatsMs: {
        min: sorted[0] ?? 0,
        p50: percentile(0.5),
        p95: percentile(0.95),
        max: sorted[sorted.length - 1] ?? 0,
      },
      detectedProblems,
      redundantArchitecture: buildGatewayStatusPayload().redundantArchitecture,
      sampleResults: results.slice(0, 6),
    });
  });

  app.post('/api/muse/decide', async (req, res) => {
    const startedAt = Date.now();
    const { snapshot, modelAdapter } = req.body ?? {};

    const validation = validateSceneSnapshot(snapshot);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    if (serverAccumulatedSpendUsd >= SOFT_CAP_USD) {
      res.status(429).json({
        error:
          'Project budget reserve threshold reached ($8.50 of $10.00 ceiling). Switching to local deterministic fallback.',
        budgetExceeded: true,
        serverSpendUsd: Number(serverAccumulatedSpendUsd.toFixed(6)),
      });
      return;
    }

    const adapter: RequestedAdapter =
      modelAdapter === 'muse-ember-api' ||
      modelAdapter === 'muse-ember-hydrogen' ||
      modelAdapter === 'muse-ember-lite'
        ? modelAdapter
        : 'muse-ember-lite';

    try {
      const result = await resolveMuseDecision(validation.sanitized, adapter, startedAt, true);
      res.json(result);
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const typedErr = err as Error & { statusCode?: number; providerUnavailable?: boolean };
      const message = typedErr instanceof Error ? typedErr.message : 'Unknown Muse Ember provider error';
      res.status(typedErr.statusCode ?? 502).json({
        error: message,
        providerUnavailable: Boolean(typedErr.providerUnavailable),
        latencyMs,
      });
    }
  });

  // Google Maps Grounding endpoint (gemini-4-hydrogen + { googleMaps: {} })
  app.post('/api/maps/grounding', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const query = String(req.body?.query ?? '').trim();
    if (!query || query.length > 500) {
      res.status(400).json({ ok: false, error: 'Provide a concise search query (1-500 characters).' });
      return;
    }

    const rawLat = Number(req.body?.latitude);
    const rawLng = Number(req.body?.longitude);
    const latitude = Number.isFinite(rawLat) ? rawLat : 37.8082;
    const longitude = Number.isFinite(rawLng) ? rawLng : -122.3652;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are the navigation co-pilot for a Honda Prelude driving along the Oakland Marathon -> San Francisco Bay Bridge -> Fisherman's Wharf corridor. Answer concisely with accurate local details for: ${query}`,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: { latitude, longitude },
            },
          },
        },
      });

      const metadata = response.candidates?.[0]?.groundingMetadata as
        | {
            groundingChunks?: Array<{
              maps?: {
                uri?: string;
                title?: string;
                placeId?: string;
                placeAnswerSources?: {
                  reviewSnippets?: Array<{ reviewId?: string; content?: string; googleMapsUri?: string }>;
                };
              };
            }>;
          }
        | undefined;

      const places: Array<{
        title: string;
        uri: string;
        placeId?: string;
        reviewSnippets: Array<{ content: string; uri?: string }>;
      }> = [];

      const seenUris = new Set<string>();
      for (const chunk of metadata?.groundingChunks ?? []) {
        const m = chunk.maps;
        if (!m?.uri || seenUris.has(m.uri)) continue;
        seenUris.add(m.uri);
        const snippets = (m.placeAnswerSources?.reviewSnippets ?? [])
          .filter((s) => Boolean(s?.content))
          .slice(0, 2)
          .map((s) => ({
            content: String(s.content).trim(),
            uri: s.googleMapsUri,
          }));
        places.push({
          title: m.title?.trim() || 'View on Google Maps',
          uri: m.uri,
          placeId: m.placeId,
          reviewSnippets: snippets,
        });
      }

      res.json({
        ok: true,
        text: (response.text ?? '').trim(),
        places,
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Maps grounding request failed.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);

  // Bidirectional real-time Voice Co-Pilot WebSocket bridge (gemini-3.8-live)
  const liveWss = new WebSocketServer({ server: httpServer, path: '/api/live/ws' });

  liveWss.on('connection', async (clientWs: WebSocket) => {
    const ai = getGeminiClient();
    if (!ai) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is missing on the server. Add it in Settings > Secrets for voice co-pilot.',
        })
      );
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let closedByClient = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Zephyr',
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            'You are the calm, attentive ALUMNI OS voice co-pilot inside a Honda Prelude driving autonomously under Muse Ember supervision from the Oakland Marathon start across the Bay Bridge to Fisherman’s Wharf in San Francisco. Keep spoken answers brief (1-3 crisp sentences), helpful, and safety-focused.',
        },
        callbacks: {
          onopen: () => {
            safeSend({ type: 'ready' });
          },
          onmessage: (msg: LiveServerMessage) => {
            const sc = msg.serverContent;
            if (!sc) return;

            if (sc.interrupted) {
              safeSend({ type: 'interrupted' });
            }

            const inputText = sc.inputTranscription?.text;
            if (inputText) {
              safeSend({ type: 'input_transcription', text: inputText });
            }

            const outputText = sc.outputTranscription?.text;
            if (outputText) {
              safeSend({ type: 'output_transcription', text: outputText });
            }

            const parts = sc.modelTurn?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
                safeSend({
                  type: 'audio',
                  data: part.inlineData.data,
                  mimeType: part.inlineData.mimeType,
                });
              }
            }

            if (sc.turnComplete) {
              safeSend({ type: 'turn_complete' });
            }
          },
          onerror: (err: unknown) => {
            const message = err instanceof Error ? err.message : 'Gemini Live session error.';
            safeSend({ type: 'error', message });
          },
          onclose: () => {
            safeSend({ type: 'closed' });
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });

      if (closedByClient && liveSession) {
        liveSession.close();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to open Gemini Live voice session.';
      safeSend({ type: 'error', message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (parsed.type === 'audio' && typeof parsed.data === 'string' && parsed.data.length > 0) {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim()) {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: parsed.text.trim() }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      closedByClient = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ALUMNI OS MVP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
