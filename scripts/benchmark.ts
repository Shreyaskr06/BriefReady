import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { buildAnalysis, verifyEvidence } from '../shared/engine.js';
import { extractionSchema } from '../shared/schema.js';
import type { Analysis, Category, Issue, Status } from '../shared/types.js';
import { analyse } from '../server/analyse.js';

type ExpectedRequirement = { category: Category; status: Status; issue: Issue; evidenceIncludes: string };
type BenchmarkCase = {
  id: string; title: string; split: 'development' | 'holdout'; source: string;
  expected: { requirements: ExpectedRequirement[]; maxQuestions: number; noUnsupportedConfirmed: boolean };
  fixture: unknown;
};
type CaseResult = { id: string; split: string; passed: boolean; durationMs: number; failures: string[] };

const args = process.argv.slice(2);
const live = args.includes('--live');
const splitArg = args.find(value => value.startsWith('--split='))?.slice('--split='.length) ?? 'all';
if (!['all', 'development', 'holdout'].includes(splitArg)) {
  throw new Error('Use --split=all, --split=development, or --split=holdout.');
}
if (live && !(process.env.LLM_API_KEY || process.env.OPENAI_API_KEY)) {
  console.error('Live benchmark not run: configure LLM_API_KEY or OPENAI_API_KEY in a server-side .env file.');
  process.exit(2);
}
const corpus = JSON.parse(await readFile(new URL('../benchmarks/requests.json', import.meta.url), 'utf8')) as { cases: BenchmarkCase[] };
const selected = corpus.cases.filter(testCase => splitArg === 'all' || testCase.split === splitArg);

function inspect(result: Analysis, testCase: BenchmarkCase): string[] {
  const failures: string[] = [];
  const check = (condition: boolean, message: string) => { if (!condition) failures.push(message); };
  check(result.source === testCase.source, 'Source was altered');
  check(result.mode === (live ? 'live' : 'demo'), 'Unexpected analysis mode');
  check(result.questions.length <= testCase.expected.maxQuestions, 'Too many questions');
  const ids = new Set(result.requirements.map(requirement => requirement.id));
  check(ids.size === result.requirements.length, 'Duplicate requirement IDs');
  let evidenceCount = 0;
  for (const requirement of result.requirements) {
    if (requirement.status === 'missing') {
      check(requirement.evidence.length === 0, 'Missing item has evidence');
      check(requirement.issue === 'missing', 'Missing item has incorrect issue');
    } else {
      check(requirement.evidence.length > 0, 'Stated item lacks evidence');
      for (const evidence of requirement.evidence) {
        evidenceCount++;
        try { verifyEvidence(testCase.source, evidence); } catch { failures.push('Invalid UTF-16 source span'); }
      }
    }
    if (requirement.status === 'confirmed') check(requirement.issue === 'none', 'Unresolved item treated as confirmed');
  }
  check(result.meta.evidenceCount === evidenceCount, 'Incorrect evidence count');
  for (const section of result.brief) {
    const confirmed = result.requirements.filter(requirement => requirement.category === section.id && requirement.status === 'confirmed');
    check(section.requirementIds.every(id => confirmed.some(requirement => requirement.id === id)), 'Brief references an unresolved or absent requirement');
    check(section.text === (confirmed.length ? confirmed.map(requirement => requirement.text).join('\n') : 'To be confirmed'), 'Brief is not derived exclusively from confirmed facts');
  }
  for (const question of result.questions) {
    check(question.requirementIds.length > 0 && question.requirementIds.every(id => result.requirements.some(requirement => requirement.id === id && requirement.status !== 'confirmed')), 'Question lacks an unresolved requirement');
  }
  check(new Set(result.questions.map(question => question.text)).size === result.questions.length, 'Duplicate clarification question');
  for (const [index, expectation] of testCase.expected.requirements.entries()) {
    const matching = result.requirements.filter(requirement => requirement.category === expectation.category && requirement.evidence.some(evidence => evidence.quote.includes(expectation.evidenceIncludes)));
    check(matching.some(requirement => requirement.status === expectation.status && requirement.issue === expectation.issue), `Expected property ${index + 1} not found (${expectation.category}/${expectation.status}/${expectation.issue})`);
    if (expectation.status === 'unclear') check(!matching.some(requirement => requirement.status === 'confirmed'), `Unresolved property ${index + 1} was promoted to confirmed`);
  }
  if (testCase.expected.requirements.length === 0) {
    check(!result.requirements.some(requirement => requirement.status === 'confirmed'), 'No established fact was expected');
  }
  return [...new Set(failures)];
}

const results: CaseResult[] = [];
for (const testCase of selected) {
  const started = performance.now();
  let failures: string[];
  try {
    if (live) {
      const response = await analyse({ source: testCase.source, mode: 'live' });
      if ('error' in response.body) failures = [`API failure: ${response.body.error.code} (HTTP ${response.status})`];
      else failures = inspect(response.body, testCase);
    } else {
      const fixture = extractionSchema.parse(testCase.fixture);
      failures = inspect(buildAnalysis(testCase.source, fixture, 'demo'), testCase);
    }
  } catch {
    // Do not print exceptions, source text, provider output, or credentials.
    failures = ['The pipeline rejected this fixture or returned an invalid result'];
  }
  const result = { id: testCase.id, split: testCase.split, passed: failures.length === 0, durationMs: Math.round(performance.now() - started), failures };
  results.push(result);
  if (!args.includes('--json')) console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.id} (${result.split})${result.failures.length ? `: ${result.failures.join('; ')}` : ''}`);
}
const sortedDurations = results.map(result => result.durationMs).sort((a, b) => a - b);
const report = {
  mode: live ? 'live-provider-rubric' : 'authored-fixture-pipeline',
  statement: live ? 'Automated properties are a screening rubric, not an independent semantic accuracy assessment.' : 'Authored fixtures exercise deterministic processing. They do not measure live extraction accuracy or provider latency.',
  split: splitArg, total: results.length, passed: results.filter(result => result.passed).length,
  failed: results.filter(result => !result.passed).length,
  durationMs: { median: sortedDurations[Math.floor(sortedDurations.length / 2)] ?? 0, p95: sortedDurations[Math.max(0, Math.ceil(sortedDurations.length * 0.95) - 1)] ?? 0 },
  results,
};
if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
else console.log(`\n${report.passed}/${report.total} passed — ${report.mode}.\n${report.statement}`);
process.exitCode = report.failed ? 1 : 0;
