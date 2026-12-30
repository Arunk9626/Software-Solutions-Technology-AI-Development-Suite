import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export async function generateStructuredJson<T>(options: {
  prompt: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: options.prompt,
    system_instruction: options.systemInstruction,
    generation_config: {
      thinking_level: options.thinkingLevel ?? 'medium',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: options.schema,
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI engine returned an empty response.');
  }
  return JSON.parse(text) as T;
}

export async function generateText(options: {
  prompt: string;
  systemInstruction: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<string> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: options.prompt,
    system_instruction: options.systemInstruction,
    generation_config: {
      thinking_level: options.thinkingLevel ?? 'low',
    },
    store: false,
  });

  return interaction.output_text?.trim() ?? '';
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 400,
      message: 'Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please retry in a moment or check your billing tier in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to communicate with the AI coding engine.',
  };
}
