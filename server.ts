import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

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

function getValidatedExternalMuseConfig(): {
  configured: boolean;
  url: string | null;
  isChatCompletions: boolean;
  host: string | null;
  apiKey: string | null;
  model: string;
  configError?: string;
} {
  const rawUrl = (
    process.env.MODEL_BASE_URL ??
    process.env.MUSE_API_URL ??
    DEFAULT_MUSE_BASE_URL
  ).trim() || DEFAULT_MUSE_BASE_URL;
  const rawKey = (process.env.MODEL_API_KEY ?? process.env.MUSE_API_KEY ?? '').trim();
  const model =
    (process.env.MODEL_ID ?? process.env.MUSE_API_MODEL ?? DEFAULT_MUSE_MODEL).trim() ||
    DEFAULT_MUSE_MODEL;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      configured: false,
      url: null,
      isChatCompletions: true,
      host: null,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL is not a valid URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      configured: false,
      url: null,
      isChatCompletions: true,
      host: parsed.hostname,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL must use https://.',
    };
  }

  if (isPrivateOrRestrictedHost(parsed.hostname)) {
    return {
      configured: false,
      url: null,
      isChatCompletions: true,
      host: null,
      apiKey: null,
      model,
      configError: 'MODEL_BASE_URL / MUSE_API_URL cannot target private or loopback network addresses.',
    };
  }

  const { endpointUrl, isChatCompletions } = normalizeExternalMuseEndpoint(parsed);

  if (!rawKey || rawKey === 'MY_MODEL_API_KEY' || rawKey === 'MY_MUSE_API_KEY') {
    return {
      configured: false,
      url: endpointUrl,
      isChatCompletions,
      host: parsed.hostname,
      apiKey: null,
      model,
    };
  }

  return {
    configured: true,
    url: endpointUrl,
    isChatCompletions,
    host: parsed.hostname,
    apiKey: rawKey,
    model,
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

async function resolveMuseDecision(
  snapshot: Record<string, unknown>,
  requestedAdapter: RequestedAdapter,
  startedAt: number
) {
  const ext = getValidatedExternalMuseConfig();

  if (requestedAdapter === 'muse-ember-api') {
    if (!ext.configured || !ext.url || !ext.apiKey) {
      const err = new Error(
        ext.configError ??
          `External Muse API (${ext.host ?? 'api.meta.ai'} · ${ext.model}) requires MODEL_API_KEY in Settings > Secrets.`
      ) as Error & { statusCode?: number; providerUnavailable?: boolean };
      err.statusCode = 503;
      err.providerUnavailable = true;
      throw err;
    }
    return invokeExternalMuseApi({
      endpointUrl: ext.url,
      isChatCompletions: ext.isChatCompletions,
      apiKey: ext.apiKey,
      model: ext.model,
      snapshot,
      startedAt,
    });
  }

  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      'Muse Ember gateway API key not configured in server environment. Check Settings > Secrets.'
    ) as Error & { statusCode?: number; providerUnavailable?: boolean };
    err.statusCode = 503;
    err.providerUnavailable = true;
    throw err;
  }

  const targetModel =
    requestedAdapter === 'muse-ember-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';

  return invokeGeminiMuseGateway({
    ai,
    targetModel,
    snapshot,
    startedAt,
  });
}

function buildGatewayStatusPayload() {
  const ext = getValidatedExternalMuseConfig();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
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
    geminiConfigured,
    serverSpendUsd: Number(serverAccumulatedSpendUsd.toFixed(6)),
    budgetCeilingUsd: PROJECT_BUDGET_LIMIT_USD,
    softCapUsd: SOFT_CAP_USD,
    callCount: serverCallCount,
    lastProbe: lastProbeSummary,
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
      const result = await resolveMuseDecision(calibrationSnapshot, adapter, startedAt);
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
      const result = await resolveMuseDecision(validation.sanitized, adapter, startedAt);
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ALUMNI OS MVP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
