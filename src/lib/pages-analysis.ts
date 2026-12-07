import { getDemoAnalysis } from '../../shared/demo';
import { createManualAnalysis } from '../../shared/engine';
import type { Analysis } from '../../shared/types';

/** Static hosting never sends source text to a server or infers new facts. */
export function analyseOnPages(source: string, mode: 'live' | 'demo', exampleId: string): Analysis {
  const result = mode === 'demo' ? getDemoAnalysis(exampleId, source) : null;
  const analysis = result ?? createManualAnalysis(source);
  analysis.warnings.unshift('GitHub Pages edition: predefined demos and manual templates run in your browser. Live AI requires the server deployment.');
  return analysis;
}
