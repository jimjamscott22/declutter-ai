import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import App from '../App';
import { DEMO_ANALYSIS_PRESETS } from '../data/sampleRooms';
import {
  GEMINI_MODEL_STORAGE_KEY,
  LOCAL_MODEL_NAMES_STORAGE_KEY,
} from '../data/models';

vi.mock('./RoomUploader', () => ({
  RoomUploader: ({ onAnalyze }: { onAnalyze: (payload: unknown) => void }) => (
    <button
      onClick={() =>
        onAnalyze({
          imageBase64: 'cGhvdG8=',
          mimeType: 'image/png',
          imageUrl: 'data:image/png;base64,cGhvdG8=',
          roomType: 'Office',
          priority: 'Balanced',
          goal: 'Clear desk',
          presetKey: 'home-office-desk',
        })
      }
    >
      Prepared photo
    </button>
  ),
}));

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('renders the model switcher left of Speed Triage with Gemini free-tier and local LM Studio / Ollama options', () => {
  render(<App />);

  const switcherButton = screen.getByRole('button', { name: /Select AI model/i });
  const speedTriageButton = screen.getByRole('button', { name: /Speed Triage/i });

  expect(
    switcherButton.compareDocumentPosition(speedTriageButton) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();

  expect(switcherButton.textContent).toContain('Hydrogen');

  fireEvent.click(switcherButton);

  const options = screen.getAllByRole('option');
  expect(options).toHaveLength(5);
  expect(options[0].textContent).toContain('Hydrogen');
  expect(options[0].textContent).toContain('gemini-4-hydrogen');
  expect(options[1].textContent).toContain('Helium');
  expect(options[1].textContent).toContain('gemini-helium');
  expect(options[2].textContent).toContain('Flash 3.5-Lite');
  expect(options[2].textContent).toContain('gemini-3.5-flash-lite');
  expect(options[3].textContent).toContain('LM Studio');
  expect(options[4].textContent).toContain('Ollama');
});

it('persists selected Gemini model and sends it to room analysis, chat, and speed triage', async () => {
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      const body = options?.body ? JSON.parse(options.body as string) : {};
      requests.push({ url, body });
      if (url === '/api/analyze-room') {
        return {
          ok: true,
          json: async () => ({
            result: DEMO_ANALYSIS_PRESETS['home-office-desk'],
            modelUsed: body.model,
          }),
        };
      }
      if (url === '/api/quick-triage') {
        return {
          ok: true,
          json: async () => ({ verdict: 'DONATE', modelUsed: body.model }),
        };
      }
      return {
        ok: true,
        json: async () => ({ reply: 'Start with the desk.', modelUsed: body.model }),
      };
    })
  );

  render(<App />);

  // Switch to Helium
  fireEvent.click(screen.getByRole('button', { name: /Select AI model/i }));
  fireEvent.click(screen.getByRole('option', { name: /Helium/i }));
  expect(localStorage.getItem(GEMINI_MODEL_STORAGE_KEY)).toBe('gemini-helium');

  // Trigger room analysis
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Prepared photo' }));
  });
  await waitFor(() =>
    expect(requests.some((r) => r.url === '/api/analyze-room')).toBe(true)
  );
  expect(requests.find((r) => r.url === '/api/analyze-room')?.body.model).toBe(
    'gemini-helium'
  );

  // Switch to Flash 3.5-Lite and test Speed Triage
  fireEvent.click(screen.getByRole('button', { name: /Select AI model/i }));
  fireEvent.click(screen.getByRole('option', { name: /Flash 3\.5-Lite/i }));
  expect(localStorage.getItem(GEMINI_MODEL_STORAGE_KEY)).toBe('gemini-3.5-flash-lite');

  fireEvent.click(screen.getByRole('button', { name: /Speed Triage/i }));
  const itemInput = screen.getByPlaceholderText(/Old college textbook/i);
  fireEvent.change(itemInput, { target: { value: 'Old HDMI cable' } });
  fireEvent.click(screen.getByRole('button', { name: /Get Instant Triage Verdict/i }));
  await screen.findByText('DONATE');
  expect(requests.find((r) => r.url === '/api/quick-triage')?.body.model).toBe(
    'gemini-3.5-flash-lite'
  );

  // Test chat uses active selected model
  fireEvent.click(screen.getByRole('button', { name: 'Declutter AI Chatbot' }));
  const textbox = screen.getByPlaceholderText(/Ask how to declutter/i);
  fireEvent.change(textbox, { target: { value: 'Where should I start?' } });
  fireEvent.keyDown(textbox, { key: 'Enter' });
  await screen.findByText('Start with the desk.');
  expect(requests.find((r) => r.url === '/api/chat')?.body.model).toBe(
    'gemini-3.5-flash-lite'
  );
});

it('discovers local Ollama / LM Studio models and sends localModelName to backend endpoints', async () => {
  const requests: Array<{ url: string; body?: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      const body = options?.body ? JSON.parse(options.body as string) : undefined;
      requests.push({ url, body });
      if (url.startsWith('/api/local-models')) {
        return {
          ok: true,
          json: async () => ({
            provider: 'ollama',
            label: 'Ollama',
            available: true,
            baseUrl: 'http://127.0.0.1:11434/v1',
            models: ['gemma3:12b', 'qwen2.5vl:7b'],
            defaultModel: 'gemma3:12b',
          }),
        };
      }
      if (url === '/api/analyze-room') {
        return {
          ok: true,
          json: async () => ({
            result: DEMO_ANALYSIS_PRESETS['home-office-desk'],
            modelUsed: 'ollama:qwen2.5vl:7b',
          }),
        };
      }
      if (url === '/api/quick-triage') {
        return {
          ok: true,
          json: async () => ({ verdict: 'KEEP', modelUsed: 'ollama:qwen2.5vl:7b' }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          reply: 'Clear the cable tray first.',
          modelUsed: 'ollama:qwen2.5vl:7b',
        }),
      };
    })
  );

  render(<App />);

  // Open switcher and select Ollama
  fireEvent.click(screen.getByRole('button', { name: /Select AI model/i }));
  fireEvent.click(screen.getByRole('option', { name: /Ollama/i }));

  // Discovery populates detected models
  const select = await screen.findByLabelText(/Detected Ollama models/i);
  fireEvent.change(select, { target: { value: 'qwen2.5vl:7b' } });

  expect(localStorage.getItem(GEMINI_MODEL_STORAGE_KEY)).toBe('local:ollama');
  expect(JSON.parse(localStorage.getItem(LOCAL_MODEL_NAMES_STORAGE_KEY) || '{}')).toMatchObject({
    'local:ollama': 'qwen2.5vl:7b',
  });

  // Trigger room analysis
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Prepared photo' }));
  });
  await waitFor(() =>
    expect(requests.some((r) => r.url === '/api/analyze-room')).toBe(true)
  );
  const analyzeReq = requests.find((r) => r.url === '/api/analyze-room');
  expect(analyzeReq?.body?.model).toBe('local:ollama');
  expect(analyzeReq?.body?.localModelName).toBe('qwen2.5vl:7b');

  // Trigger chat
  fireEvent.click(screen.getByRole('button', { name: 'Declutter AI Chatbot' }));
  const textbox = screen.getByPlaceholderText(/Ask how to declutter/i);
  fireEvent.change(textbox, { target: { value: 'What next?' } });
  fireEvent.keyDown(textbox, { key: 'Enter' });
  await screen.findByText('Clear the cable tray first.');
  const chatReq = requests.find((r) => r.url === '/api/chat');
  expect(chatReq?.body?.model).toBe('local:ollama');
  expect(chatReq?.body?.localModelName).toBe('qwen2.5vl:7b');
});
