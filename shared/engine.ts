import { extractionSchema, type Extraction } from './schema.js';
import { categories, type Analysis, type BriefSection, type Category, type Evidence, type Issue, type Question, type Requirement } from './types.js';

export const categoryTitles: Record<Category, string> = {
  scope: 'Project scope', audience: 'Audience', deliverables: 'Deliverables', timeline: 'Timeline',
  budget: 'Budget', design: 'Design direction', technical: 'Technical requirements', content: 'Content & ownership',
  success: 'Acceptance criteria', exclusions: 'Out of scope',
};
const essential: Category[] = ['scope', 'audience', 'deliverables', 'timeline', 'budget', 'content', 'success'];
const conditional = /\b(maybe|might|could|possibly|perhaps|if|unless|depending|subject to|provided that|optional|would like|consider)\b/i;
const vague = /\b(modern|quickly|soon|asap|beautiful|user.friendly|simple|fast|affordable|reasonable|nice|professional|intuitive|some|several|flexible)\b/i;
const injection = /(?:ignore|disregard|forget)\b.{0,70}\b(?:instructions?|prompts?|rules?)\b|\b(?:system prompt|developer message|you are now|output (?:only )?(?:json|five pages)|reveal (?:your|the) (?:prompt|secret|key))\b/i;
const negation = /\b(no|not|never|without|exclude[ds]?|excluding|do not|don't|mustn't|cannot|can't)\b/i;
const explanations: Record<Issue, string> = {
  none: 'Explicit source wording; the quoted span has been verified. Review its meaning before agreement.',
  ambiguous: 'The wording or its surrounding sentence needs clarification before it can establish scope.',
  conditional: 'This depends on a condition or expresses a possibility; it is not an agreed requirement.',
  contradiction: 'The request contains conflicting or revised statements. A person must resolve the intended requirement.',
  injection: 'This text appears to instruct the analyser rather than describe project scope. It is not treated as an established requirement.',
  missing: 'This essential detail was not established in the request. No source evidence is claimed.',
};

export class EvidenceError extends Error {
  constructor(message = 'The model returned evidence that could not be verified.') { super(message); this.name = 'EvidenceError'; }
}
function splitsSurrogate(source: string, offset: number): boolean {
  return offset > 0 && offset < source.length && /[\uD800-\uDBFF]/.test(source[offset - 1]) && /[\uDC00-\uDFFF]/.test(source[offset]);
}
export function verifyEvidence(source: string, evidence: Evidence): Evidence {
  const { quote, start, end } = evidence;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > source.length ||
      !quote || source.slice(start, end) !== quote || splitsSurrogate(source, start) || splitsSurrogate(source, end)) {
    throw new EvidenceError();
  }
  return { quote, start, end };
}
function sentenceContext(source: string, e: Evidence): string {
  let start = e.start; let end = e.end;
  while (start > 0 && !/[.!?\n;]/.test(source[start - 1])) start--;
  if (!/[.!?\n;]/.test(source[end - 1] ?? '')) {
    while (end < source.length && !/[.!?\n;]/.test(source[end])) end++;
  }
  return source.slice(start, end);
}
function safeIssue(source: string, evidence: Evidence[], original: Issue): Issue {
  const contexts = evidence.map(e => sentenceContext(source, e));
  if (contexts.some(s => injection.test(s))) return 'injection';
  if (original === 'contradiction') return original;
  if (contexts.some(s => conditional.test(s))) return 'conditional';
  if (evidence.some(e => vague.test(e.quote))) return 'ambiguous';
  if (evidence.some(e => {
    if (negation.test(e.quote)) return false;
    // Retain unquoted negators anywhere in the same clause, including
    // "do not want checkout" and "checkout must not be included".
    // A separate "with no checkout" clause must not invalidate a page count.
    let left = e.start; let right = e.end;
    while (left > 0 && !/[.!?\n;]/.test(source[left - 1])) left--;
    if (!/[.!?\n;]/.test(source[right - 1] ?? '')) {
      while (right < source.length && !/[.!?\n;]/.test(source[right])) right++;
    }
    const before = source.slice(left, e.start).split(/\b(?:but|with)\b/i).at(-1) ?? '';
    const after = source.slice(e.end, right).split(/\b(?:but|with)\b/i)[0];
    return negation.test(before) || negation.test(after);
  })) return 'ambiguous';
  if (evidence.some(e => {
    const before = source.slice(Math.max(0, e.start - 40), e.start);
    const after = source.slice(e.end, e.end + 60);
    return /\b(?:\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|fifty|hundred)(?:[- ](?:page|week|day|month|year|user|screen))?[- ]+$/i.test(before) ||
      /^\s+(?:with|of|containing)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:pages|screens|users|weeks|days)\b/i.test(after) ||
      (/^(?:launch|deliver|release|deadline)$/i.test(e.quote.trim()) && /^\s+(?:on|by|before|after)\b/i.test(after));
  })) return 'ambiguous';
  return original;
}
function markConflicts(requirements: Requirement[]): void {
  const timeline = requirements.filter(r => r.category === 'timeline' && r.status !== 'missing');
  // Conservative conflict gate: multiple launch/deadline assertions cannot silently select a winner.
  const dated = timeline.filter(r => /\b(launch|deadline|due|deliver|release|go live)\b/i.test(r.text));
  const dateValues = dated.map(r => r.text.match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?|\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+\d{4})?)\b/gi)?.join('|').toLowerCase()).filter(Boolean);
  if (new Set(dateValues).size > 1) dated.forEach(r => { r.issue = 'contradiction'; r.status = 'unclear'; r.explanation = explanations.contradiction; });
  const categoriesWithConflict = new Set(requirements.filter(r => r.issue === 'contradiction').map(r => r.category));
  for (const r of requirements) {
    if (categoriesWithConflict.has(r.category) && r.status === 'confirmed') {
      r.status = 'unclear'; r.issue = 'contradiction'; r.explanation = explanations.contradiction;
    }
  }
  // Detect explicit positive/negative statements sharing a concrete feature noun.
  const featureWords = ['checkout', 'payments', 'payment', 'login', 'authentication', 'accounts', 'database', 'analytics', 'tracking', 'booking', 'search'];
  for (const word of featureWords) {
    const related = requirements.filter(r => r.status !== 'missing' && new RegExp(`\\b${word}\\b`, 'i').test(r.text));
    if (related.some(r => negation.test(r.text)) && related.some(r => !negation.test(r.text))) {
      related.forEach(r => { r.status = 'unclear'; r.issue = 'contradiction'; r.explanation = explanations.contradiction; });
    }
  }
}
const missingQuestions: Record<Category, string> = {
  scope: 'What is the project’s main goal and the scope of work?', audience: 'Who is the intended audience, and what do they need to accomplish?',
  deliverables: 'Which pages, features, or deliverables are required for the first release?', timeline: 'What is the agreed delivery date, including the year and any milestones?',
  budget: 'What budget range or spending limit has been approved?', design: 'Which design references and measurable style expectations should guide the work?',
  technical: 'Are there required platforms, integrations, or technical constraints?', content: 'Who supplies and approves the content and assets, and by when?',
  success: 'What measurable acceptance criteria will determine that the work is complete?', exclusions: 'What is explicitly outside the agreed scope?',
};
function prioritise(requirements: Requirement[]): Question[] {
  const ordered: Category[] = ['scope', 'deliverables', 'timeline', 'success', 'content', 'design', 'budget', 'audience', 'technical', 'exclusions'];
  const groups = new Map<string, Requirement[]>();
  for (const r of requirements.filter(r => r.status !== 'confirmed')) {
    const key = `${r.issue}:${r.category}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].sort((a, b) => {
    const rank = (r: Requirement) => (r.issue === 'contradiction' ? 0 : r.issue === 'conditional' ? 1 : r.issue === 'injection' ? 2 : r.status === 'unclear' ? 3 : 4) * 20 + ordered.indexOf(r.category);
    return rank(a[0]) - rank(b[0]);
  }).map((group, index): Question => {
    const r = group[0];
    let text = missingQuestions[r.category];
    if (r.issue === 'contradiction') text = `Which ${categoryTitles[r.category].toLowerCase()} statement should govern the project? Please resolve the conflicting statements.`;
    else if (r.issue === 'conditional') text = `Is the conditional ${categoryTitles[r.category].toLowerCase()} item approved, and has its condition been met?`;
    else if (r.issue === 'injection') text = 'What project deliverables are actually needed? Please state the requirements without instructions to the analyser.';
    else if (r.status === 'unclear') text = `Can you make the ${categoryTitles[r.category].toLowerCase()} requirement specific and measurable?`;
    return { id: `q${index + 1}`, requirementIds: group.map(r => r.id), priority: r.issue === 'contradiction' || r.issue === 'conditional' || ['scope', 'deliverables', 'timeline'].includes(r.category) ? 'high' : 'medium', text, reason: explanations[r.issue] };
  }).reduce<Question[]>((unique, question) => {
    const prior = unique.find(q => q.text === question.text);
    if (prior) prior.requirementIds.push(...question.requirementIds);
    else unique.push(question);
    return unique;
  }, []).slice(0, 6).map((q, index) => ({ ...q, id: `q${index + 1}` }));
}
export function createBrief(requirements: Requirement[]): BriefSection[] {
  return categories.map(category => {
    const confirmed = requirements.filter(r => r.category === category && r.status === 'confirmed');
    const unresolved = requirements.some(r => r.category === category && r.status !== 'confirmed');
    const text = confirmed.length ? confirmed.map(r => r.text).join('\n') + (unresolved ? '\nTo be confirmed: additional unresolved details.' : '') : 'To be confirmed';
    return { id: category, title: categoryTitles[category], text, requirementIds: confirmed.map(r => r.id) };
  });
}
export function buildAnalysis(source: string, input: Extraction, mode: Analysis['mode'] = 'live', meta?: Partial<Analysis['meta']>): Analysis {
  if (!source.trim() || source.length > 8000) throw new EvidenceError('The source must contain 1–8,000 UTF-16 characters.');
  const extraction = extractionSchema.parse(input);
  const requirements: Requirement[] = [];
  const seen = new Map<string, Requirement>();
  for (const raw of extraction.requirements) {
    if (raw.status === 'missing') {
      if (raw.evidence.length || raw.issue !== 'missing') throw new EvidenceError('Missing information cannot have source evidence.');
      continue; // Essential gaps are determined below, never invented by the model.
    }
    if (!raw.evidence.length || raw.issue === 'missing') throw new EvidenceError('Every stated requirement needs source evidence.');
    const evidence = raw.evidence.map(e => verifyEvidence(source, e));
    const key = `${raw.category}:${evidence.map(e => `${e.start}:${e.end}`).join(',')}`;
    let issue = safeIssue(source, evidence, raw.issue);
    if (raw.status === 'unclear' && issue === 'none') issue = 'ambiguous';
    const status = issue !== 'none' || raw.status === 'unclear' ? 'unclear' : 'confirmed';
    const previous = seen.get(key);
    if (previous) {
      if (previous.status !== status || previous.issue !== issue) {
        const severity: Issue[] = ['injection', 'contradiction', 'conditional', 'ambiguous', 'none'];
        previous.issue = severity.find(value => value !== 'none' && (value === previous.issue || value === issue)) ?? 'ambiguous';
        previous.status = 'unclear'; previous.explanation = explanations[previous.issue];
      }
      continue;
    }
    const requirement: Requirement = { id: `r${requirements.length + 1}`, category: raw.category, status, issue,
      text: evidence.map(e => e.quote).join(' · '), evidence, explanation: explanations[issue] };
    seen.set(key, requirement); requirements.push(requirement);
  }
  markConflicts(requirements);
  for (const category of essential) {
    if (!requirements.some(r => r.category === category)) requirements.push({ id: `r${requirements.length + 1}`, category,
      status: 'missing', issue: 'missing', text: categoryTitles[category], explanation: explanations.missing, evidence: [] });
  }
  const warnings = ['Exact quotation matching verifies the source span, not semantic correctness. Review every requirement before agreement.'];
  if (requirements.some(r => r.issue === 'injection')) warnings.push('Instructions embedded in the client request were treated as untrusted data.');
  if (mode === 'demo') warnings.unshift('Predefined demonstration results. No live AI analysis was performed.');
  return { source, mode, requirements, questions: prioritise(requirements), brief: createBrief(requirements), warnings,
    meta: { attempts: meta?.attempts ?? 1, durationMs: meta?.durationMs ?? 0, evidenceCount: requirements.reduce((n, r) => n + r.evidence.length, 0) } };
}
export function createManualAnalysis(source: string): Analysis {
  const requirements: Requirement[] = essential.map((category, i) => ({ id: `r${i + 1}`, category, status: 'missing', issue: 'missing',
    text: categoryTitles[category], explanation: 'Complete this field manually and seek client confirmation.', evidence: [] }));
  return { source, mode: 'manual', requirements, questions: prioritise(requirements), brief: createBrief(requirements),
    warnings: ['Manual template. No AI requirements have been established. All manual edits are pending client confirmation.'],
    meta: { attempts: 0, durationMs: 0, evidenceCount: 0 } };
}
