import { AIModelId, AIModelOption, LocalModelNames, LocalProviderId } from '../types';

export const DEFAULT_GEMINI_MODEL: AIModelId = 'gemini-4-hydrogen';

export const GEMINI_MODELS: readonly AIModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    provider: 'gemini',
    name: 'Hydrogen',
    fullName: 'Gemini 4 Hydrogen',
    badge: 'Latest Free',
    description: 'Newest free-tier model for room vision & detailed planning',
  },
  {
    id: 'gemini-helium',
    provider: 'gemini',
    name: 'Helium',
    fullName: 'Gemini Helium',
    badge: 'Balanced',
    description: 'Fast, reliable Flash model for everyday organizing & chat',
  },
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    name: 'Flash 3.5-Lite',
    fullName: 'Gemini 3.5 Flash-Lite',
    badge: 'Fastest',
    description: 'Ultra-lightweight model for instant triage & quick tips',
  },
] as const;

export const LOCAL_MODELS: readonly AIModelOption[] = [
  {
    id: 'local:lm-studio',
    provider: 'local',
    name: 'LM Studio',
    fullName: 'LM Studio (Local)',
    badge: 'Local',
    description: 'Run vision & chat models locally via LM Studio OpenAI server',
    defaultLocalModel: 'local-model',
  },
  {
    id: 'local:ollama',
    provider: 'local',
    name: 'Ollama',
    fullName: 'Ollama (Local)',
    badge: 'Local',
    description: 'Run local Ollama models (e.g. gemma3, qwen2.5vl, llama3.2-vision)',
    defaultLocalModel: 'gemma3',
  },
] as const;

export const ALL_AI_MODELS: readonly AIModelOption[] = [
  ...GEMINI_MODELS,
  ...LOCAL_MODELS,
] as const;

export const DEFAULT_LOCAL_MODEL_NAMES: LocalModelNames = {
  'local:lm-studio': '',
  'local:ollama': '',
};

export const GEMINI_MODEL_STORAGE_KEY = 'declutter_selected_model';
export const LOCAL_MODEL_NAMES_STORAGE_KEY = 'declutter_local_model_names';

export function isLocalProviderModel(value: unknown): value is LocalProviderId {
  return value === 'local:lm-studio' || value === 'local:ollama';
}

export function isValidAIModel(value: unknown): value is AIModelId {
  return (
    typeof value === 'string' &&
    ALL_AI_MODELS.some((model) => model.id === value)
  );
}

// Backwards-compatible alias
export const isValidGeminiModel = isValidAIModel;

export function getAIModelOption(id: AIModelId): AIModelOption {
  return ALL_AI_MODELS.find((model) => model.id === id) ?? ALL_AI_MODELS[0];
}

// Backwards-compatible alias
export const getGeminiModelOption = getAIModelOption;

export function getLocalProviderSlug(id: LocalProviderId): 'lm-studio' | 'ollama' {
  return id === 'local:lm-studio' ? 'lm-studio' : 'ollama';
}

export function formatActiveModelLabel(
  modelId: AIModelId,
  localModelName?: string
): string {
  const option = getAIModelOption(modelId);
  if (option.provider === 'local') {
    const trimmed = localModelName?.trim();
    return trimmed ? `${option.name} (${trimmed})` : option.fullName;
  }
  return option.fullName;
}
