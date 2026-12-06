import { extractionJsonSchema, extractionSchema, type Extraction } from '../shared/schema.js';
import { SYSTEM_PROMPT } from './prompt.js';

export class ProviderError extends Error {
  constructor(public code: string, public status: number, public retryable: boolean, message: string) { super(message); this.name = 'ProviderError'; }
}
export type ProviderConfig = { key: string; baseUrl: string; model: string; timeoutMs: number };
export function providerConfig(env: NodeJS.ProcessEnv = process.env): ProviderConfig | null {
  const key = env.LLM_API_KEY || env.OPENAI_API_KEY;
  if (!key) return null;
  const baseUrl = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  let url: URL;
  try { url = new URL(baseUrl); } catch { throw new ProviderError('PROVIDER_CONFIG', 503, false, 'The AI service configuration is invalid. Use the manual template.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new ProviderError('PROVIDER_CONFIG', 503, false, 'The AI endpoint must be a valid HTTPS URL. Use the manual template.');
  }
  const rawTimeout = Number(env.LLM_TIMEOUT_MS || 9000);
  // Leave time for a fallback response inside Vercel's 15-second function budget.
  const timeoutMs = Number.isFinite(rawTimeout) ? Math.min(12000, Math.max(1000, rawTimeout)) : 9000;
  return { key, baseUrl, model: env.LLM_MODEL || 'gpt-4.1-mini', timeoutMs };
}
export async function extract(source: string, config: ProviderConfig, timeoutMs: number, fetchImpl: typeof fetch = fetch, retry = false): Promise<Extraction> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { $schema: _schema, ...jsonSchema } = extractionJsonSchema;
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST', signal: controller.signal, redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.key}` },
      body: JSON.stringify({ model: config.model, store: false,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT + (retry ? '\nA previous attempt failed validation. Re-extract conservatively and check every UTF-16 span. Never invent or repair quotations.' : '') },
          { role: 'user', content: JSON.stringify({ client_request: source }) },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'briefready_extraction', strict: true, schema: jsonSchema } },
        max_completion_tokens: 6000,
      }),
    });
    if (!response.ok) {
      if (response.status === 429) throw new ProviderError('RATE_LIMITED', 429, true, 'The AI service is busy. Your request is preserved; use the manual template or try again.');
      if (response.status >= 500) throw new ProviderError('PROVIDER_UNAVAILABLE', 503, true, 'The AI service is temporarily unavailable. Your request is preserved.');
      throw new ProviderError('PROVIDER_CONFIG', 503, false, 'The AI service rejected this request. Check the server-side provider configuration or use the manual template.');
    }
    const reader = response.body?.getReader();
    if (!reader) throw new ProviderError('INVALID_RESPONSE', 502, true, 'The AI service returned an empty response.');
    const decoder = new TextDecoder();
    let raw = ''; let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 250_000) {
          await reader.cancel();
          throw new ProviderError('INVALID_RESPONSE', 502, true, 'The AI response exceeded the permitted size.');
        }
        raw += decoder.decode(chunk.value, { stream: true });
      }
      raw += decoder.decode();
    } finally { reader.releaseLock(); }
    let envelope: unknown;
    try { envelope = JSON.parse(raw); } catch { throw new ProviderError('INVALID_RESPONSE', 502, true, 'The AI service returned malformed data.'); }
    const choice = (envelope as { choices?: Array<{ finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }> })?.choices?.[0];
    if (choice?.message?.refusal) throw new ProviderError('MODEL_REFUSAL', 422, false, 'The AI service could not analyse this request. You can continue with the manual template.');
    if (choice?.finish_reason !== 'stop' || typeof choice?.message?.content !== 'string') throw new ProviderError('INVALID_RESPONSE', 502, true, 'The AI response was incomplete or malformed.');
    try { return extractionSchema.parse(JSON.parse(choice.message.content)); }
    catch { throw new ProviderError('INVALID_RESPONSE', 502, true, 'The AI response did not match the required schema.'); }
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (controller.signal.aborted) throw new ProviderError('TIMEOUT', 504, true, 'Analysis timed out. Your original request is preserved; continue with the manual template or try again.');
    throw new ProviderError('PROVIDER_UNAVAILABLE', 503, true, 'The AI service could not be reached. Your original request is preserved.');
  } finally { clearTimeout(timeout); }
}
