export const categories = ['scope', 'audience', 'deliverables', 'timeline', 'budget', 'design', 'technical', 'content', 'success', 'exclusions'] as const;
export type Category = typeof categories[number];
export type Status = 'confirmed' | 'unclear' | 'missing';
export type Issue = 'none' | 'ambiguous' | 'conditional' | 'contradiction' | 'injection' | 'missing';
export type Evidence = { quote: string; start: number; end: number };
export type Requirement = {
  id: string; category: Category; status: Status; text: string;
  explanation: string; issue: Issue; evidence: Evidence[];
};
export type Question = { id: string; requirementIds: string[]; priority: 'high' | 'medium' | 'low'; text: string; reason: string };
export type BriefSection = { id: Category; title: string; text: string; requirementIds: string[] };
export type Analysis = {
  source: string; mode: 'live' | 'demo' | 'manual'; requirements: Requirement[];
  questions: Question[]; brief: BriefSection[]; warnings: string[];
  meta: { attempts: number; durationMs: number; evidenceCount: number };
};
export type AnalyseRequest = { source: string; mode: 'live' | 'demo'; exampleId?: string };
export type ApiError = { error: { code: string; message: string; retryable: boolean }; fallback?: Analysis };
export type DemoExample = { id: string; label: string; source: string; description: string };
