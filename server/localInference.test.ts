import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCAL_PROVIDER_CONFIGS,
  LocalInferenceError,
  callLocalChatCompletion,
  extractJsonObject,
  normalizeRoomAnalysisResult,
  resolveConfiguredLocalBaseUrl,
  sanitizeImageMimeType,
  sanitizeLocalModelName,
} from './localInference';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('localInference security and validation', () => {
  it('blocks cloud metadata hosts and unsupported protocols in server URL config', () => {
    const provider = LOCAL_PROVIDER_CONFIGS['local:ollama'];

    expect(() =>
      resolveConfiguredLocalBaseUrl(provider, {
        OLLAMA_BASE_URL: 'http://169.254.169.254/latest/meta-data',
      })
    ).toThrow(LocalInferenceError);

    expect(() =>
      resolveConfiguredLocalBaseUrl(provider, {
        OLLAMA_BASE_URL: 'http://metadata.google.internal/computeMetadata/v1',
      })
    ).toThrow(LocalInferenceError);

    expect(() =>
      resolveConfiguredLocalBaseUrl(provider, {
        OLLAMA_BASE_URL: 'file:///etc/passwd',
      })
    ).toThrow(LocalInferenceError);

    expect(
      resolveConfiguredLocalBaseUrl(provider, {
        OLLAMA_BASE_URL: 'http://127.0.0.1:11434/v1/',
      })
    ).toBe('http://127.0.0.1:11434/v1');
  });

  it('sanitizes local model names and image MIME types', () => {
    expect(sanitizeLocalModelName('qwen2.5vl:7b')).toBe('qwen2.5vl:7b');
    expect(sanitizeLocalModelName('lmstudio-community/gemma-3-12b-it')).toBe(
      'lmstudio-community/gemma-3-12b-it'
    );
    expect(sanitizeLocalModelName('bad model; rm -rf /')).toBeUndefined();
    expect(sanitizeLocalModelName('')).toBeUndefined();

    expect(sanitizeImageMimeType('image/png')).toBe('image/png');
    expect(sanitizeImageMimeType('image/jpg')).toBe('image/jpeg');
    expect(sanitizeImageMimeType('text/html')).toBe('image/jpeg');
  });
});

describe('localInference JSON extraction and completion', () => {
  it('extracts JSON wrapped in markdown fences and normalizes missing fields', () => {
    const raw = 'Here is your plan:\n```json\n{"roomType":"Desk","clutterScore":140,"hotspots":[{"name":"Cables"}]}\n```';
    const parsed = extractJsonObject(raw);
    const normalized = normalizeRoomAnalysisResult(parsed, 'Office');

    expect(normalized.roomType).toBe('Desk');
    expect(normalized.clutterScore).toBe(100);
    expect(normalized.hotspots).toHaveLength(1);
    expect(normalized.hotspots[0].severity).toBe('medium');
    expect(normalized.declutterPhases).toEqual([]);
    expect(normalized.triageMatrix.keep).toEqual([]);
  });

  it('retries without json_object response_format if local runtime rejects it with 400', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: { message: 'response_format json_object not supported' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '{"roomType":"Office"}' } }],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLocalChatCompletion({
      providerKey: 'local:lm-studio',
      requestedModelName: 'gemma-3-12b',
      jsonMode: true,
      messages: [{ role: 'user', content: 'Analyze room' }],
      env: { LM_STUDIO_BASE_URL: 'http://127.0.0.1:1234/v1' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.text).toBe('{"roomType":"Office"}');
    expect(result.modelUsed).toBe('lm-studio:gemma-3-12b');
  });
});
