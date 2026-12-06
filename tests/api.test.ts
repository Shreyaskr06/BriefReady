import { describe, expect, it, vi } from 'vitest';
import { analyse } from '../server/analyse.js';
import { providerConfig } from '../server/provider.js';
import { demoExamples } from '../shared/demo.js';
import type { Analysis, ApiError } from '../shared/types.js';
const source = 'Build a website.';
const extraction = { requirements: [{ category: 'scope', status: 'confirmed', issue: 'none', evidence: [{ quote: source, start: 0, end: source.length }] }] };
const response = (data: unknown = extraction) => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] }), { status: 200 });
const env = { LLM_API_KEY: 'test-only-key', LLM_MODEL: 'test-model' };
const request = { source, mode: 'live' };

describe('analysis API service', () => {
  it.each(['', ' ', 'x'.repeat(8001)])('rejects invalid source length without invoking provider', async bad => {
    const fetchImpl = vi.fn(); const result = await analyse({ ...request, source: bad }, { env, fetchImpl });
    expect(result.status).toBe(400); expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('rejects extra request fields and invalid modes', async () => {
    expect((await analyse({ ...request, key: 'injected' })).status).toBe(400);
    expect((await analyse({ ...request, mode: 'mock' })).status).toBe(400);
  });
  it('accepts the 8000 UTF-16 limit', async () => {
    const input = 'x'.repeat(8000);
    const result = await analyse({ source: input, mode: 'live' }, { env: {} });
    expect(result.status).toBe(503); expect((result.body as ApiError).fallback?.source).toBe(input);
  });
  it('returns labelled demo results without invoking provider', async () => {
    const example = demoExamples[0]; const fetchImpl = vi.fn();
    const result = await analyse({ mode: 'demo', source: example.source, exampleId: example.id }, { env, fetchImpl });
    expect(result.status).toBe(200); expect((result.body as Analysis).mode).toBe('demo'); expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('rejects edited demos', async () => expect((await analyse({ source, mode: 'demo', exampleId: 'studio' })).status).toBe(400));
  it('returns manual fallback when credentials are absent', async () => {
    const result = await analyse(request, { env: {} });
    expect(result.status).toBe(503); const body = result.body as ApiError;
    expect(body.error.code).toBe('NOT_CONFIGURED'); expect(body.fallback?.mode).toBe('manual'); expect(body.fallback?.source).toBe(source);
  });
  it('uses a real structured-output request with secrets server side and no storing', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response());
    const result = await analyse(request, { env, fetchImpl });
    expect(result.status).toBe(200); expect((result.body as Analysis).mode).toBe('live');
    const [url, init] = fetchImpl.mock.calls[0]; expect(url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(init.body); expect(body.store).toBe(false); expect(body.response_format.json_schema.strict).toBe(true);
    expect(JSON.parse(body.messages[1].content)).toEqual({ client_request: source });
    expect(JSON.stringify(result.body)).not.toContain('test-only-key');
  });
  it('retries invalid evidence exactly once and accepts only the verified result', async () => {
    const fabricated = structuredClone(extraction); fabricated.requirements[0].evidence[0].quote = 'Build five pages.';
    const fetchImpl = vi.fn().mockResolvedValueOnce(response(fabricated)).mockResolvedValueOnce(response());
    const result = await analyse(request, { env, fetchImpl });
    expect(result.status).toBe(200); expect(fetchImpl).toHaveBeenCalledTimes(2); expect((result.body as Analysis).meta.attempts).toBe(2);
  });
  it('rejects fabricated quotes after exactly two attempts and preserves source', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ requirements: [{ ...extraction.requirements[0], evidence: [{ quote: 'invented', start: 0, end: 8 }] }] })));
    const result = await analyse(request, { env, fetchImpl });
    expect(result.status).toBe(502); expect(fetchImpl).toHaveBeenCalledTimes(2);
    const body = result.body as ApiError; expect(body.error.code).toBe('INVALID_EVIDENCE'); expect(body.fallback?.source).toBe(source);
    expect(body.fallback?.requirements.every(r => r.status === 'missing')).toBe(true);
  });
  it.each([500, 503, 429])('retries recoverable upstream status %i only once', async status => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(new Response('private upstream detail', { status })));
    const result = await analyse(request, { env, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2); expect(result.status).toBe(status === 429 ? 429 : 503);
    expect(JSON.stringify(result.body)).not.toContain('private upstream detail');
  });
  it.each([400, 401, 403])('does not retry provider configuration error %i', async status => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('secret diagnostics', { status }));
    const result = await analyse(request, { env, fetchImpl }); expect(result.status).toBe(503); expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('does not retry a provider refusal', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { refusal: 'private refusal text' } }] })));
    const result = await analyse(request, { env, fetchImpl }); expect(result.status).toBe(422); expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result.body)).not.toContain('private refusal text');
  });
  it('retries malformed JSON and schema failures', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response('not JSON')).mockResolvedValueOnce(response({ something: 'wrong' }));
    const result = await analyse(request, { env, fetchImpl }); expect(result.status).toBe(502); expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it('retries network failure once and returns manual fallback', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('secret URL/key details'));
    const result = await analyse(request, { env, fetchImpl }); expect(result.status).toBe(503); expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result.body)).not.toContain('secret URL');
  });
  it('enforces total deadline across retry attempts', async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn((_url, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
      const promise = analyse(request, { env: { ...env, LLM_TIMEOUT_MS: '1000' }, fetchImpl: fetchImpl as typeof fetch });
      await vi.advanceTimersByTimeAsync(1100);
      const result = await promise; expect(result.status).toBe(504); expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect((result.body as ApiError).fallback!.meta.durationMs).toBeLessThanOrEqual(1000);
    } finally { vi.useRealTimers(); }
  });
  it('requires HTTPS provider endpoints and prevents embedded URL credentials', () => {
    expect(() => providerConfig({ ...env, LLM_BASE_URL: 'http://example.com' })).toThrow();
    expect(() => providerConfig({ ...env, LLM_BASE_URL: 'https://user:password@example.com' })).toThrow();
    expect(providerConfig({ ...env, LLM_TIMEOUT_MS: 'invalid' })?.timeoutMs).toBe(9000);
    expect(providerConfig({ ...env, LLM_TIMEOUT_MS: '30000' })?.timeoutMs).toBe(12000);
  });
  it('cancels oversized provider streams and falls back after one retry', async () => {
    const cancel = vi.fn();
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(250_001)); }, cancel,
    }))));
    const result = await analyse(request, { env, fetchImpl });
    expect(result.status).toBe(502); expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledTimes(2); expect((result.body as ApiError).fallback?.source).toBe(source);
  });
});
