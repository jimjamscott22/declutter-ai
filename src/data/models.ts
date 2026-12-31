import { GeminiModelId, GeminiModelOption } from '../types';

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-4-hydrogen';

export const GEMINI_MODELS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Hydrogen',
    fullName: 'Gemini 4 Hydrogen',
    badge: 'Latest Free',
    description: 'Newest free-tier model for room vision & detailed planning',
  },
  {
    id: 'gemini-helium',
    name: 'Helium',
    fullName: 'Gemini Helium',
    badge: 'Balanced',
    description: 'Fast, reliable Flash model for everyday organizing & chat',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Flash 3.5-Lite',
    fullName: 'Gemini 3.5 Flash-Lite',
    badge: 'Fastest',
    description: 'Ultra-lightweight model for instant triage & quick tips',
  },
] as const;

export const GEMINI_MODEL_STORAGE_KEY = 'declutter_selected_model';

export function isValidGeminiModel(value: unknown): value is GeminiModelId {
  return (
    typeof value === 'string' &&
    GEMINI_MODELS.some((model) => model.id === value)
  );
}

export function getGeminiModelOption(id: GeminiModelId): GeminiModelOption {
  return GEMINI_MODELS.find((model) => model.id === id) ?? GEMINI_MODELS[0];
}
