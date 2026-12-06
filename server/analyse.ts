import { analyseRequestSchema } from '../shared/schema.js';
import { buildAnalysis, createManualAnalysis, EvidenceError } from '../shared/engine.js';
import { getDemoAnalysis } from '../shared/demo.js';
import type { Analysis, ApiError } from '../shared/types.js';
import { extract, providerConfig, ProviderError } from './provider.js';

export type AnalyseResult = { status: number; body: Analysis | ApiError };
export type AnalyseOptions = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; now?: () => number };
export async function analyse(input: unknown, options: AnalyseOptions = {}): Promise<AnalyseResult> {
  const parsed = analyseRequestSchema.safeParse(input);
  if (!parsed.success) return { status: 400, body: { error: { code: 'INVALID_INPUT', message: 'Enter a request of 1–8,000 characters and choose live or demo mode.', retryable: false } } };
  const { source, mode, exampleId } = parsed.data;
  if (mode === 'demo') {
    const analysis = getDemoAnalysis(exampleId ?? '', source);
    return analysis ? { status: 200, body: analysis } : { status: 400, body: { error: { code: 'INVALID_DEMO', message: 'Demo mode supports only the unchanged predefined examples. Choose live analysis for your own text.', retryable: false } } };
  }
  const now = options.now ?? Date.now;
  const start = now();
  let attempts = 0;
  let failure = new ProviderError('NOT_CONFIGURED', 503, false, 'Live analysis is not configured. Choose a labelled demo example or continue with the manual template.');
  try {
    const config = providerConfig(options.env);
    if (config) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const remaining = config.timeoutMs - (now() - start);
        if (remaining < 50) break;
        attempts++;
        try {
          const extraction = await extract(source, config, Math.max(1, Math.min(remaining, attempt === 0 ? config.timeoutMs / 2 : remaining)), options.fetchImpl, attempt > 0);
          const analysis = buildAnalysis(source, extraction, 'live', { attempts, durationMs: Math.max(0, now() - start) });
          return { status: 200, body: analysis };
        } catch (error) {
          failure = error instanceof ProviderError ? error : error instanceof EvidenceError ? new ProviderError('INVALID_EVIDENCE', 502, true, 'Source evidence could not be verified. No AI requirements have been accepted.') : new ProviderError('INVALID_RESPONSE', 502, true, 'The AI response could not be validated. No AI requirements have been accepted.');
          if (!failure.retryable) break;
        }
      }
    }
  } catch (error) {
    failure = error instanceof ProviderError ? error : new ProviderError('UNAVAILABLE', 503, false, 'Analysis is unavailable. Continue with the manual template.');
  }
  const fallback = createManualAnalysis(source);
  fallback.meta = { attempts, durationMs: Math.max(0, now() - start), evidenceCount: 0 };
  return { status: failure.status, body: { error: { code: failure.code, message: failure.message, retryable: failure.retryable }, fallback } };
}
