import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Cpu, Server, ChevronDown, Check, RefreshCw } from 'lucide-react';
import { AIModelId, LocalModelNames, LocalProviderId } from '../types';
import {
  GEMINI_MODELS,
  LOCAL_MODELS,
  formatActiveModelLabel,
  getAIModelOption,
  getLocalProviderSlug,
  isLocalProviderModel,
} from '../data/models';

interface LocalDiscoveryState {
  loading: boolean;
  available: boolean | null;
  models: string[];
  baseUrl?: string;
  message?: string;
}

interface GeminiModelSwitcherProps {
  selectedModel: AIModelId;
  onSelectModel: (model: AIModelId) => void;
  localModelNames: LocalModelNames;
  onChangeLocalModelName: (provider: LocalProviderId, modelName: string) => void;
}

export const GeminiModelSwitcher: React.FC<GeminiModelSwitcherProps> = ({
  selectedModel,
  onSelectModel,
  localModelNames,
  onChangeLocalModelName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [discovery, setDiscovery] = useState<LocalDiscoveryState>({
    loading: false,
    available: null,
    models: [],
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const activeModel = getAIModelOption(selectedModel);
  const isLocalSelected = isLocalProviderModel(selectedModel);
  const activeLocalName = isLocalSelected ? localModelNames[selectedModel] : '';
  const activeFullLabel = formatActiveModelLabel(selectedModel, activeLocalName);

  const fetchLocalModels = useCallback(async (providerId: LocalProviderId) => {
    const slug = getLocalProviderSlug(providerId);
    setDiscovery((prev) => ({ ...prev, loading: true, message: undefined }));
    try {
      const response = await fetch(`/api/local-models?provider=${encodeURIComponent(slug)}`);
      const data = await response.json();
      if (!response.ok) {
        setDiscovery({
          loading: false,
          available: false,
          models: [],
          message: data?.error || 'Could not inspect local inference server.',
        });
        return;
      }
      setDiscovery({
        loading: false,
        available: Boolean(data.available),
        models: Array.isArray(data.models) ? data.models : [],
        baseUrl: typeof data.baseUrl === 'string' ? data.baseUrl : undefined,
        message: typeof data.message === 'string' ? data.message : undefined,
      });
    } catch {
      setDiscovery({
        loading: false,
        available: false,
        models: [],
        message: 'Local server check failed. Start your local runtime and try refreshing.',
      });
    }
  }, []);

  useEffect(() => {
    if (isOpen && isLocalSelected) {
      fetchLocalModels(selectedModel);
    }
  }, [isOpen, isLocalSelected, selectedModel, fetchLocalModels]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (modelId: AIModelId) => {
    onSelectModel(modelId);
    if (!isLocalProviderModel(modelId)) {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select AI model (current: ${activeFullLabel})`}
        title={`Active model: ${activeFullLabel}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-xs transition ${
          isLocalSelected
            ? 'border-indigo-200/90 bg-indigo-50/80 text-indigo-900 hover:bg-indigo-100/80 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-900/50'
            : 'border-teal-200/90 bg-teal-50/80 text-teal-900 hover:bg-teal-100/80 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/50'
        }`}
      >
        {isLocalSelected ? (
          <Server className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        ) : (
          <Cpu className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        )}
        <span className="max-w-[115px] sm:max-w-[150px] truncate">{activeModel.name}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            isLocalSelected
              ? 'text-indigo-600/80 dark:text-indigo-400/80'
              : 'text-teal-600/80 dark:text-teal-400/80'
          } ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="AI models"
          className="absolute right-0 mt-2 w-80 max-h-[80vh] overflow-y-auto rounded-xl border border-stone-200 bg-white p-1.5 shadow-xl dark:border-stone-800 dark:bg-stone-900 z-50"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
            Gemini Free Personal Account
          </div>
          <div className="space-y-0.5">
            {GEMINI_MODELS.map((model) => {
              const isSelected = model.id === selectedModel;
              return (
                <button
                  key={model.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(model.id)}
                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'bg-teal-50 text-teal-950 dark:bg-teal-950/60 dark:text-teal-100'
                      : 'text-stone-800 hover:bg-stone-100/80 dark:text-stone-200 dark:hover:bg-stone-800/70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">{model.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          isSelected
                            ? 'bg-teal-600 text-white'
                            : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                        }`}
                      >
                        {model.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-stone-500 dark:text-stone-400">
                      {model.description}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-stone-400 dark:text-stone-500">
                      {model.id}
                    </p>
                  </div>
                  <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                    {isSelected && <Check className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="my-1.5 border-t border-stone-200/80 dark:border-stone-800" />

          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
            Local Inference
          </div>
          <div className="space-y-0.5">
            {LOCAL_MODELS.map((model) => {
              const isSelected = model.id === selectedModel;
              return (
                <button
                  key={model.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(model.id)}
                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                      : 'text-stone-800 hover:bg-stone-100/80 dark:text-stone-200 dark:hover:bg-stone-800/70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">{model.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                        }`}
                      >
                        {model.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-stone-500 dark:text-stone-400">
                      {model.description}
                    </p>
                  </div>
                  <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                    {isSelected && <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
                  </div>
                </button>
              );
            })}
          </div>

          {isLocalSelected && (
            <div className="mt-2 rounded-lg border border-indigo-200/80 bg-indigo-50/50 p-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="local-model-name-input"
                  className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200"
                >
                  {activeModel.name} Model ID
                </label>
                <button
                  type="button"
                  onClick={() => fetchLocalModels(selectedModel)}
                  disabled={discovery.loading}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-900/50 disabled:opacity-50"
                  title="Detect loaded local models"
                >
                  <RefreshCw className={`h-3 w-3 ${discovery.loading ? 'animate-spin' : ''}`} />
                  <span>Detect</span>
                </button>
              </div>

              {discovery.models.length > 0 && (
                <select
                  aria-label={`Detected ${activeModel.name} models`}
                  value={discovery.models.includes(activeLocalName) ? activeLocalName : ''}
                  onChange={(e) => onChangeLocalModelName(selectedModel, e.target.value)}
                  className="mb-1.5 w-full rounded-md border border-indigo-200 bg-white px-2 py-1 text-xs text-stone-800 focus:border-indigo-500 focus:outline-hidden dark:border-indigo-800 dark:bg-stone-900 dark:text-stone-100"
                >
                  <option value="">Auto-select first loaded ({discovery.models[0]})</option>
                  {discovery.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}

              <input
                id="local-model-name-input"
                type="text"
                value={activeLocalName}
                onChange={(e) => onChangeLocalModelName(selectedModel, e.target.value)}
                placeholder={
                  selectedModel === 'local:ollama'
                    ? 'e.g. gemma3, qwen2.5vl, llama3.2-vision'
                    : 'Auto-detect loaded model or enter ID'
                }
                className="w-full rounded-md border border-indigo-200 bg-white px-2 py-1 text-xs text-stone-800 placeholder-stone-400 focus:border-indigo-500 focus:outline-hidden dark:border-indigo-800 dark:bg-stone-900 dark:text-stone-100"
              />

              {discovery.message && (
                <p className="mt-1.5 text-[10px] leading-snug text-stone-500 dark:text-stone-400">
                  {discovery.message}
                </p>
              )}

              {discovery.available && discovery.baseUrl && (
                <p className="mt-1.5 text-[10px] leading-snug text-indigo-700 dark:text-indigo-300">
                  Connected to {discovery.baseUrl} ({discovery.models.length} model{discovery.models.length === 1 ? '' : 's'} detected)
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
