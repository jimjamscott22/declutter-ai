import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import App from '../App';
import { DEMO_ANALYSIS_PRESETS } from '../data/sampleRooms';
import { GEMINI_MODEL_STORAGE_KEY } from '../data/models';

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

it('renders the Gemini model switcher to the left of Speed Triage with Hydrogen, Helium, and Flash 3.5-Lite', () => {
  render(<App />);

  const switcherButton = screen.getByRole('button', { name: /Select Gemini model/i });
  const speedTriageButton = screen.getByRole('button', { name: /Speed Triage/i });

  // Switcher precedes Speed Triage in DOM order inside the top bar actions
  expect(
    switcherButton.compareDocumentPosition(speedTriageButton) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();

  expect(switcherButton.textContent).toContain('Hydrogen');

  fireEvent.click(switcherButton);

  const options = screen.getAllByRole('option');
  expect(options).toHaveLength(3);
  expect(options[0].textContent).toContain('Hydrogen');
  expect(options[0].textContent).toContain('gemini-4-hydrogen');
  expect(options[1].textContent).toContain('Helium');
  expect(options[1].textContent).toContain('gemini-helium');
  expect(options[2].textContent).toContain('Flash 3.5-Lite');
  expect(options[2].textContent).toContain('gemini-3.5-flash-lite');
});

it('persists selected model and sends it to room analysis, chat, and speed triage', async () => {
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      const body = JSON.parse(options.body as string);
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
  fireEvent.click(screen.getByRole('button', { name: /Select Gemini model/i }));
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
  fireEvent.click(screen.getByRole('button', { name: /Select Gemini model/i }));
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
