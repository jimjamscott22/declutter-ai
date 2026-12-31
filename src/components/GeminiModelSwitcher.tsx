import React, { useState, useRef, useEffect } from 'react';
import { Cpu, ChevronDown, Check } from 'lucide-react';
import { GeminiModelId } from '../types';
import { GEMINI_MODELS, getGeminiModelOption } from '../data/models';

interface GeminiModelSwitcherProps {
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
}

export const GeminiModelSwitcher: React.FC<GeminiModelSwitcherProps> = ({
  selectedModel,
  onSelectModel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeModel = getGeminiModelOption(selectedModel);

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

  const handleSelect = (modelId: GeminiModelId) => {
    onSelectModel(modelId);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select Gemini model (current: ${activeModel.fullName})`}
        title={`Active Gemini model: ${activeModel.fullName} (${activeModel.id})`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200/90 bg-teal-50/80 px-2.5 py-1.5 text-xs font-semibold text-teal-900 shadow-xs transition hover:bg-teal-100/80 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/50"
      >
        <Cpu className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        <span className="max-w-[110px] sm:max-w-none truncate">{activeModel.name}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-teal-600/80 dark:text-teal-400/80 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Gemini models"
          className="absolute right-0 mt-2 w-72 rounded-xl border border-stone-200 bg-white p-1.5 shadow-xl dark:border-stone-800 dark:bg-stone-900 z-50"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
            Free Personal Account Models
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
        </div>
      )}
    </div>
  );
};
