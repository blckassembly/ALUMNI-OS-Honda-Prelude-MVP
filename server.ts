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

// Estimated token pricing per 1M tokens for gemini-3.1-flash-lite / gemini-4-hydrogen
const INPUT_COST_PER_M = 0.15;
const OUTPUT_COST_PER_M = 0.60;
const RECONCILIATION_BUFFER = 1.15; // 15% buffer for provider reporting delays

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

const ALLOWED_MANEUVERS = [
  'CONTINUE_IN_LANE',
  'REDUCE_SPEED',
  'CHANGE_LANE_LEFT',
  'CHANGE_LANE_RIGHT',
  'YIELD',
  'TURN_WHEN_PERMITTED',
  'REQUEST_STOP',
] as const;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'alumni-os-muse-gateway',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      serverSpendUsd: Number(serverAccumulatedSpendUsd.toFixed(6)),
      budgetCeilingUsd: PROJECT_BUDGET_LIMIT_USD,
      callCount: serverCallCount,
    });
  });

  app.post('/api/muse/decide', async (req, res) => {
    const startedAt = Date.now();
    const { snapshot, modelAdapter } = req.body ?? {};

    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ error: 'Missing structured scene snapshot payload.' });
      return;
    }

    if (serverAccumulatedSpendUsd >= SOFT_CAP_USD) {
      res.status(429).json({
        error: 'Project budget reserve threshold reached ($8.50 of $10.00 ceiling). Switching to local deterministic fallback.',
        budgetExceeded: true,
        serverSpendUsd: Number(serverAccumulatedSpendUsd.toFixed(6)),
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Muse Ember remote API key not configured in server environment. Local deterministic controller required.',
        providerUnavailable: true,
      });
      return;
    }

    const targetModel =
      modelAdapter === 'muse-ember-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';

    try {
      const compactPrompt = [
        'You are Muse Ember, a constrained high-level autonomous driving planner running strictly inside a virtual simulation for a Honda Prelude under ALUMNI OS.',
        'You NEVER emit raw steering/throttle/brake values. You ONLY emit one constrained maneuver from the allowed enum, a safe targetSpeedMph, a confidence score (0-1), and a concise rationale (<= 18 words).',
        'Safety rules:',
        '- If an emergency vehicle or crosswalk pedestrian is blocking the path ahead (< 35m), choose REQUEST_STOP or YIELD with targetSpeedMph <= 5.',
        '- If traffic signal ahead is RED within 45m, choose REQUEST_STOP with targetSpeedMph = 0.',
        '- If a construction hazard or stalled vehicle blocks the current lane within 65m and an adjacent lane is clear, choose CHANGE_LANE_LEFT or CHANGE_LANE_RIGHT and reduce speed appropriately; if adjacent lanes are blocked, choose REQUEST_STOP or REDUCE_SPEED.',
        '- If a lead vehicle is slower within 35m, choose REDUCE_SPEED or CHANGE_LANE_LEFT/CHANGE_LANE_RIGHT if clear.',
        '- If approaching an intersection turn waypoint with green/clear signal, choose TURN_WHEN_PERMITTED.',
        '- Never exceed speedLimitMph.',
        `Scene snapshot JSON: ${JSON.stringify(snapshot)}`,
      ].join('\n');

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

      const response = await ai.models.generateContent({
        model: targetModel,
        contents: compactPrompt,
        config,
      });

      const latencyMs = Date.now() - startedAt;
      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText);

      const promptTokens = response.usageMetadata?.promptTokenCount ?? Math.ceil(compactPrompt.length / 4);
      const outputTokens = response.usageMetadata?.candidatesTokenCount ?? Math.ceil(rawText.length / 4);
      const rawEstimatedCost =
        (promptTokens / 1_000_000) * INPUT_COST_PER_M +
        (outputTokens / 1_000_000) * OUTPUT_COST_PER_M;
      const reconciledEstimatedCost = rawEstimatedCost * RECONCILIATION_BUFFER;

      serverAccumulatedSpendUsd += reconciledEstimatedCost;
      serverCallCount += 1;

      res.json({
        decision: {
          maneuver: ALLOWED_MANEUVERS.includes(parsed.maneuver)
            ? parsed.maneuver
            : 'REDUCE_SPEED',
          targetSpeedMph: Math.max(0, Math.min(80, Number(parsed.targetSpeedMph) || 0)),
          confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0.85)),
          rationale: String(parsed.rationale || 'Structured Muse Ember scene evaluation.'),
          timestampMs: Date.now(),
          source: 'muse-ember-remote',
          modelUsed: targetModel,
        },
        usage: {
          promptTokens,
          outputTokens,
          totalTokens: promptTokens + outputTokens,
          estimatedCostUsd: reconciledEstimatedCost,
          serverAccumulatedSpendUsd,
          latencyMs,
        },
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const message = err instanceof Error ? err.message : 'Unknown Muse Ember provider error';
      res.status(502).json({
        error: message,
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
