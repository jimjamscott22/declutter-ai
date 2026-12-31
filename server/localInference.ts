export type LocalProviderKey = 'local:lm-studio' | 'local:ollama';
export type LocalProviderSlug = 'lm-studio' | 'ollama';

export interface LocalProviderConfig {
  id: LocalProviderKey;
  slug: LocalProviderSlug;
  label: string;
  envUrlKey: 'LM_STUDIO_BASE_URL' | 'OLLAMA_BASE_URL';
  envModelKey: 'LM_STUDIO_MODEL' | 'OLLAMA_MODEL';
  defaultUrl: string;
  fallbackModel: string;
}

export const LOCAL_PROVIDER_CONFIGS: Record<LocalProviderKey, LocalProviderConfig> = {
  'local:lm-studio': {
    id: 'local:lm-studio',
    slug: 'lm-studio',
    label: 'LM Studio',
    envUrlKey: 'LM_STUDIO_BASE_URL',
    envModelKey: 'LM_STUDIO_MODEL',
    defaultUrl: 'http://127.0.0.1:1234/v1',
    fallbackModel: 'local-model',
  },
  'local:ollama': {
    id: 'local:ollama',
    slug: 'ollama',
    label: 'Ollama',
    envUrlKey: 'OLLAMA_BASE_URL',
    envModelKey: 'OLLAMA_MODEL',
    defaultUrl: 'http://127.0.0.1:11434/v1',
    fallbackModel: 'gemma3',
  },
};

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata',
  'fd00:ec2::254',
]);

const SAFE_LOCAL_MODEL_REGEX = /^[a-zA-Z0-9._:/@-]{1,128}$/;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

export class LocalInferenceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'LocalInferenceError';
    this.statusCode = statusCode;
  }
}

export function isLocalProviderKey(value: unknown): value is LocalProviderKey {
  return value === 'local:lm-studio' || value === 'local:ollama';
}

export function getLocalProviderBySlug(slug: unknown): LocalProviderConfig | null {
  if (slug === 'lm-studio') return LOCAL_PROVIDER_CONFIGS['local:lm-studio'];
  if (slug === 'ollama') return LOCAL_PROVIDER_CONFIGS['local:ollama'];
  return null;
}

export function sanitizeImageMimeType(mimeType: unknown): string {
  if (typeof mimeType === 'string') {
    const normalized = mimeType.trim().toLowerCase();
    if (ALLOWED_IMAGE_MIME_TYPES.has(normalized)) {
      return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
    }
  }
  return 'image/jpeg';
}

export function sanitizeLocalModelName(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  if (!trimmed || !SAFE_LOCAL_MODEL_REGEX.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Resolves and validates a local inference server URL from server-side environment
 * variables only (never from untrusted client request input).
 */
export function resolveConfiguredLocalBaseUrl(
  provider: LocalProviderConfig,
  env: NodeJS.ProcessEnv = process.env
): string {
  const raw = env[provider.envUrlKey]?.trim() || provider.defaultUrl;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new LocalInferenceError(
      `Invalid ${provider.envUrlKey} server configuration.`,
      500
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new LocalInferenceError(
      `Unsupported protocol in ${provider.envUrlKey}; use http or https.`,
      500
    );
  }

  const normalizedHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_METADATA_HOSTS.has(normalizedHost)) {
    throw new LocalInferenceError(
      `Blocked host configured in ${provider.envUrlKey}.`,
      500
    );
  }

  return parsed.toString().replace(/\/+$/, '');
}

export interface LocalModelDiscoveryResult {
  provider: LocalProviderSlug;
  label: string;
  available: boolean;
  baseUrl: string;
  models: string[];
  defaultModel: string;
  message?: string;
}

export async function discoverLocalModels(
  provider: LocalProviderConfig,
  env: NodeJS.ProcessEnv = process.env
): Promise<LocalModelDiscoveryResult> {
  const baseUrl = resolveConfiguredLocalBaseUrl(provider, env);
  const envDefaultModel = sanitizeLocalModelName(env[provider.envModelKey]);

  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return {
        provider: provider.slug,
        label: provider.label,
        available: false,
        baseUrl,
        models: [],
        defaultModel: envDefaultModel || provider.fallbackModel,
        message: `${provider.label} responded with HTTP ${response.status} at ${baseUrl}.`,
      };
    }

    const payload: any = await response.json().catch(() => ({}));
    const rawList: unknown[] = Array.isArray(payload?.data)
      ? payload.data.map((entry: any) => entry?.id)
      : Array.isArray(payload?.models)
      ? payload.models.map((entry: any) => entry?.name || entry?.model || entry?.id)
      : [];

    const models = rawList
      .map((item) => sanitizeLocalModelName(item))
      .filter((item): item is string => Boolean(item));

    return {
      provider: provider.slug,
      label: provider.label,
      available: true,
      baseUrl,
      models,
      defaultModel: envDefaultModel || models[0] || provider.fallbackModel,
    };
  } catch {
    return {
      provider: provider.slug,
      label: provider.label,
      available: false,
      baseUrl,
      models: [],
      defaultModel: envDefaultModel || provider.fallbackModel,
      message: `${provider.label} is not reachable at ${baseUrl}. Start ${provider.label} locally or configure ${provider.envUrlKey} in .env.`,
    };
  }
}

export type OpenAIMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

export interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: OpenAIMessageContent;
}

function extractTextFromCompletion(payload: any): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') {
    return content.trim();
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

export async function callLocalChatCompletion(params: {
  providerKey: LocalProviderKey;
  requestedModelName?: unknown;
  messages: OpenAIChatMessage[];
  jsonMode?: boolean;
  env?: NodeJS.ProcessEnv;
}): Promise<{ text: string; modelUsed: string; resolvedLocalModel: string }> {
  const env = params.env ?? process.env;
  const provider = LOCAL_PROVIDER_CONFIGS[params.providerKey];
  const baseUrl = resolveConfiguredLocalBaseUrl(provider, env);

  let targetModel =
    sanitizeLocalModelName(params.requestedModelName) ||
    sanitizeLocalModelName(env[provider.envModelKey]);

  if (!targetModel) {
    const discovery = await discoverLocalModels(provider, env);
    targetModel = discovery.models[0] || provider.fallbackModel;
  }

  const endpoint = `${baseUrl}/chat/completions`;

  const sendRequest = async (includeJsonFormat: boolean) => {
    const body: Record<string, unknown> = {
      model: targetModel,
      messages: params.messages,
      stream: false,
    };
    if (includeJsonFormat) {
      body.response_format = { type: 'json_object' };
    }

    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
    } catch (err: any) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new LocalInferenceError(
        isTimeout
          ? `${provider.label} timed out while running "${targetModel}". Try a smaller local model or shorter request.`
          : `Could not connect to ${provider.label} at ${baseUrl}. Make sure ${provider.label}'s local server is running (or set ${provider.envUrlKey} in .env).`,
        503
      );
    }
  };

  let response = await sendRequest(Boolean(params.jsonMode));

  // Some local runtimes/templates reject OpenAI json_object response_format with 400; retry cleanly without it.
  if (params.jsonMode && response.status === 400) {
    response = await sendRequest(false);
  }

  if (!response.ok) {
    const errPayload: any = await response.json().catch(() => null);
    const providerMsg =
      errPayload?.error?.message ||
      (typeof errPayload?.error === 'string' ? errPayload.error : '') ||
      `HTTP ${response.status}`;
    throw new LocalInferenceError(
      `${provider.label} returned an error for model "${targetModel}": ${providerMsg}`,
      response.status >= 400 && response.status < 500 ? response.status : 502
    );
  }

  const data: any = await response.json();
  const text = extractTextFromCompletion(data);
  if (!text) {
    throw new LocalInferenceError(
      `${provider.label} returned an empty response for model "${targetModel}".`,
      502
    );
  }

  return {
    text,
    modelUsed: `${provider.slug}:${targetModel}`,
    resolvedLocalModel: targetModel,
  };
}

export function extractJsonObject(rawText: string): any {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences or prose around JSON
  }

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    return JSON.parse(fencedMatch[1].trim());
  }

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return JSON.parse(trimmed.slice(start, end + 1));
  }

  throw new LocalInferenceError(
    'Local model did not return valid JSON for room analysis. Try a vision-capable instruction model such as gemma3, qwen2.5vl, or llama3.2-vision.',
    502
  );
}

const VALID_SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function normalizeRoomAnalysisResult(parsed: any, fallbackRoomType: string) {
  const rawHotspots = Array.isArray(parsed?.hotspots) ? parsed.hotspots : [];
  const hotspots = rawHotspots.map((spot: any, idx: number) => {
    const severity =
      typeof spot?.severity === 'string' && VALID_SEVERITIES.has(spot.severity.toLowerCase())
        ? spot.severity.toLowerCase()
        : 'medium';
    const x = typeof spot?.coordinates?.x === 'number' ? Math.max(0, Math.min(100, spot.coordinates.x)) : undefined;
    const y = typeof spot?.coordinates?.y === 'number' ? Math.max(0, Math.min(100, spot.coordinates.y)) : undefined;

    return {
      id: typeof spot?.id === 'string' && spot.id ? spot.id : `hotspot-${idx + 1}`,
      name: typeof spot?.name === 'string' && spot.name ? spot.name : `Clutter Zone ${idx + 1}`,
      severity,
      description: typeof spot?.description === 'string' ? spot.description : '',
      primaryItems: asStringArray(spot?.primaryItems),
      quickFix: typeof spot?.quickFix === 'string' ? spot.quickFix : 'Clear visible loose items first.',
      approxLocation: typeof spot?.approxLocation === 'string' ? spot.approxLocation : 'Center area',
      ...(x !== undefined && y !== undefined ? { coordinates: { x, y } } : {}),
    };
  });

  const rawPhases = Array.isArray(parsed?.declutterPhases) ? parsed.declutterPhases : [];
  const declutterPhases = rawPhases.map((phase: any, pIdx: number) => {
    const rawTasks = Array.isArray(phase?.tasks) ? phase.tasks : [];
    return {
      phaseNumber: typeof phase?.phaseNumber === 'number' ? phase.phaseNumber : pIdx + 1,
      phaseTitle:
        typeof phase?.phaseTitle === 'string' && phase.phaseTitle
          ? phase.phaseTitle
          : `Phase ${pIdx + 1}`,
      goal: typeof phase?.goal === 'string' ? phase.goal : 'Restore clear, functional space.',
      tasks: rawTasks.map((task: any, tIdx: number) => ({
        id:
          typeof task?.id === 'string' && task.id
            ? task.id
            : `phase-${pIdx + 1}-task-${tIdx + 1}`,
        action: typeof task?.action === 'string' ? task.action : 'Declutter this zone',
        tips: typeof task?.tips === 'string' ? task.tips : '',
        estimatedMinutes:
          typeof task?.estimatedMinutes === 'number' && task.estimatedMinutes > 0
            ? Math.round(task.estimatedMinutes)
            : 10,
      })),
    };
  });

  const rawStorage = Array.isArray(parsed?.recommendedStorageSolutions)
    ? parsed.recommendedStorageSolutions
    : [];
  const recommendedStorageSolutions = rawStorage.map((sol: any) => ({
    category: typeof sol?.category === 'string' ? sol.category : 'General Storage',
    recommendation: typeof sol?.recommendation === 'string' ? sol.recommendation : '',
    whyItHelps: typeof sol?.whyItHelps === 'string' ? sol.whyItHelps : '',
    budgetFriendlyDiyAlt: typeof sol?.budgetFriendlyDiyAlt === 'string' ? sol.budgetFriendlyDiyAlt : '',
  }));

  const clutterScoreRaw = Number(parsed?.clutterScore);
  const clutterScore = Number.isFinite(clutterScoreRaw)
    ? Math.max(1, Math.min(100, Math.round(clutterScoreRaw)))
    : 50;

  const estimatedMinutesRaw = Number(parsed?.estimatedTimeMinutes);
  const estimatedTimeMinutes =
    Number.isFinite(estimatedMinutesRaw) && estimatedMinutesRaw > 0
      ? Math.round(estimatedMinutesRaw)
      : 30;

  return {
    roomType:
      typeof parsed?.roomType === 'string' && parsed.roomType
        ? parsed.roomType
        : fallbackRoomType || 'Room',
    roomSummary:
      typeof parsed?.roomSummary === 'string' && parsed.roomSummary
        ? parsed.roomSummary
        : 'Room photo analyzed by local inference model.',
    clutterScore,
    calmnessRating:
      typeof parsed?.calmnessRating === 'string' && parsed.calmnessRating
        ? parsed.calmnessRating
        : 'Moderate Clutter',
    estimatedTimeMinutes,
    hotspots,
    declutterPhases,
    triageMatrix: {
      keep: asStringArray(parsed?.triageMatrix?.keep),
      donateOrSell: asStringArray(parsed?.triageMatrix?.donateOrSell),
      recycleOrTrash: asStringArray(parsed?.triageMatrix?.recycleOrTrash),
      relocate: asStringArray(parsed?.triageMatrix?.relocate),
    },
    recommendedStorageSolutions,
    dailyMaintenanceHabit:
      typeof parsed?.dailyMaintenanceHabit === 'string' && parsed.dailyMaintenanceHabit
        ? parsed.dailyMaintenanceHabit
        : 'Spend 2 minutes each evening returning loose items to their home.',
    ...(typeof parsed?.motivationalSummary === 'string' && parsed.motivationalSummary
      ? { motivationalSummary: parsed.motivationalSummary }
      : {}),
  };
}
