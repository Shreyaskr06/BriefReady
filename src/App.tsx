import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, CheckCheck, ChevronDown, Circle, CircleCheck, CircleHelp, Clipboard, Code2, FileCheck2, FileText, Highlighter, ListChecks, LoaderCircle, LockKeyhole, MessageSquareText, Moon, Pencil, Plus, RotateCcw, ScanText, ShieldCheck, Sun, X } from 'lucide-react';
import { Button } from './components/ui/button';
import { analyseOnPages } from './lib/pages-analysis';
import { demoExamples } from '../shared/demo';
import { createManualAnalysis } from '../shared/engine';
import type { Analysis, ApiError, Evidence, Requirement, Status } from '../shared/types';

const isPages = import.meta.env.MODE === 'pages';
const statusNames = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' };
const statusIcons = { confirmed: CircleCheck, unclear: CircleHelp, missing: Circle };
const modeNames = { live: 'Live AI analysis', demo: 'Demo · predefined example', manual: 'Manual template · no AI result' };
const categoryNames: Record<string, string> = { scope: 'Project scope', audience: 'Audience', deliverables: 'Deliverables', timeline: 'Timeline', budget: 'Budget', design: 'Design direction', technical: 'Technical requirements', content: 'Content & assets', success: 'Acceptance criteria', exclusions: 'Out of scope' };

function ModeBadge({ mode }: { mode: Analysis['mode'] }) {
  return <span className={`mode-badge mode-${mode}`}><span className="mode-dot" />{modeNames[mode]}</span>;
}
function StatusBadge({ status }: { status: Status }) {
  const Icon = statusIcons[status];
  return <span className={`status-badge status-${status}`}><Icon size={13} />{statusNames[status]}</span>;
}
function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = ref.current; if (open && node && !node.open) node.showModal(); else if (!open && node?.open) node.close(); }, [open]);
  return <dialog ref={ref} className="modal" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby={`dialog-${title.replaceAll(' ', '-')}`}>
    <div className="modal-heading"><h2 id={`dialog-${title.replaceAll(' ', '-')}`}>{title}</h2><Button size="icon" variant="ghost" aria-label="Close dialog" onClick={onClose}><X size={20} /></Button></div>
    {children}
  </dialog>;
}

export default function App() {
  const [source, setSource] = useState('');
  const [mode, setMode] = useState<'live' | 'demo'>('live');
  const [exampleId, setExampleId] = useState('');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [activeEvidence, setActiveEvidence] = useState<Evidence | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [reply, setReply] = useState('');
  const [rightTab, setRightTab] = useState<'brief' | 'questions'>('brief');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [copied, setCopied] = useState('');
  const [dim, setDim] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState<boolean | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [clipboardFallback, setClipboardFallback] = useState('');
  const controller = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const highlight = useRef<HTMLElement | null>(null);
  const resultHeading = useRef<HTMLHeadingElement | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    if (!isPages) fetch('/api/config', { signal: abort.signal }).then(r => r.ok ? r.json() : null).then(data => { if (typeof data?.liveAvailable === 'boolean') setLiveAvailable(data.liveAvailable); }).catch(() => {});
    return () => { abort.abort(); controller.current?.abort(); if (copyTimer.current) clearTimeout(copyTimer.current); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dim ? 'dim' : 'light'; }, [dim]);
  useEffect(() => { if (activeEvidence) highlight.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [activeEvidence]);

  function clearResults() {
    sequence.current += 1;
    controller.current?.abort();
    setBusy(false); setAnalysis(null); setActiveEvidence(null); setEdits({}); setReviewed(new Set()); setError(''); setReply(''); setFilter('all');
  }
  function chooseExample(id: string) {
    const example = demoExamples.find(item => item.id === id);
    if (!example) return;
    clearResults(); setSource(example.source); setExampleId(id); setMode('demo'); setToast('Example loaded. Run the demo to explore the review workspace.');
  }
  function changeMode(next: 'live' | 'demo') {
    if (next === mode) return;
    clearResults();
    if (next === 'demo') chooseExample(exampleId || demoExamples[0]?.id || '');
    else { setMode('live'); setExampleId(''); }
  }
  function changeSource(value: string) {
    setSource(value); setError('');
    if (mode === 'demo') { setMode('live'); setExampleId(''); }
  }
  function newRequest() {
    if (source && !window.confirm('Clear this request and its in-memory draft? Copy anything you want to keep first.')) return;
    clearResults(); setSource(''); setMode('live'); setExampleId(''); setToast('Started a new request.');
  }
  async function analyse(nextSource = source, nextMode = mode, nextExampleId = exampleId) {
    if (!nextSource.trim() || nextSource.length > 8000 || busy) return;
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    const requestId = ++sequence.current;
    setBusy(true); setError(''); setAnalysis(null); setSource(nextSource); setActiveEvidence(null); setEdits({}); setReviewed(new Set()); setFilter('all'); setRightTab('brief'); setToast('');
    const timeout = setTimeout(() => abort.abort('timeout'), 15000);
    try {
      if (isPages) {
        const result = analyseOnPages(nextSource, nextMode, nextExampleId);
        setAnalysis(result);
        setToast(result.mode === 'demo' ? 'Predefined demo ready. No live AI was used.' : 'Manual template ready. No AI analysis was performed; all fields need confirmation.');
      } else {
        const response = await fetch('/api/analyse', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: nextSource, mode: nextMode, ...(nextMode === 'demo' ? { exampleId: nextExampleId } : {}) }), signal: abort.signal,
        });
        const data: Analysis | ApiError = await response.json();
        if (requestId !== sequence.current) return;
        if (!response.ok || 'error' in data) {
          const failure = data as ApiError;
          setError(failure.error?.message || 'Analysis could not be completed. Your request is preserved.');
          setAnalysis(failure.fallback || createManualAnalysis(nextSource));
        } else {
          setAnalysis(data as Analysis);
          setToast(nextMode === 'demo' ? 'Predefined demo ready. No live AI was used.' : 'Analysis ready for human review.');
        }
      }
      setReply('');
    } catch {
      if (requestId !== sequence.current) return;
      setError(abort.signal.aborted ? 'Analysis timed out. Your request is preserved; continue with the manual template or try again.' : 'The analysis service could not be reached. Your request is preserved; continue with the manual template or try again.');
      setAnalysis(createManualAnalysis(nextSource));
    } finally {
      clearTimeout(timeout);
      if (requestId === sequence.current) { setBusy(false); setTimeout(() => resultHeading.current?.focus(), 50); }
    }
  }
  function cancelAnalysis() { sequence.current += 1; controller.current?.abort(); setBusy(false); setToast('Analysis cancelled. Your request is preserved.'); }
  function includeReply() {
    const combined = `${source}\n\nClient reply:\n${reply}`;
    if (!reply.trim() || combined.length > 8000) return;
    setMode('live'); setExampleId(''); void analyse(combined, 'live', '');
  }
  const pendingEdits = analysis?.brief.filter(section => edits[section.id] !== undefined && edits[section.id] !== section.text).length ?? 0;
  function briefText() {
    if (!analysis) return '';
    return `BRIEFREADY — PROJECT BRIEF\nUnapproved draft · ${modeNames[analysis.mode]}\n\n${analysis.brief.map(section => {
      const edited = edits[section.id] !== undefined && edits[section.id] !== section.text;
      return `${section.title}\n${edited ? 'User edited — pending confirmation\n' : ''}${edits[section.id] ?? section.text}`;
    }).join('\n\n')}\n\nFinal scope requires client confirmation. Exact quotation matching verifies text, not semantic correctness.\nPrepared with BriefReady · Team Mezzanine`;
  }
  function checklistText() {
    if (!analysis) return '';
    return `BRIEFREADY — EVIDENCE CHECKLIST\n${modeNames[analysis.mode]} · Unapproved draft\n\n${analysis.requirements.map(item => `[${statusNames[item.status]}] ${item.text}\n${item.explanation}${item.evidence.map(e => `\nEvidence [${e.start}, ${e.end}) UTF-16: “${e.quote}”`).join('')}${reviewed.has(item.id) ? '\nMarked reviewed by user; status unchanged.' : ''}`).join('\n\n')}\n\nExact quotation matching does not guarantee semantic correctness.`;
  }
  function questionsText() {
    if (!analysis) return '';
    return `BRIEFREADY — CLARIFICATION QUESTIONS\n${modeNames[analysis.mode]}\n\n${analysis.questions.map((question, i) => `${i + 1}. [${question.priority}] ${question.text}\nWhy: ${question.reason}`).join('\n\n') || 'No clarification questions generated. Human review is still required.'}`;
  }
  async function copy(text: string, kind: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind); setToast(`${kind} copied.`);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(''), 2200);
    } catch { setClipboardFallback(text); setToast('Clipboard access is unavailable. Select and copy the text in the dialog.'); }
  }
  function copyButton(kind: 'Brief' | 'Checklist' | 'Questions', variant: 'ghost' | 'outline' = 'ghost') {
    const value = kind === 'Brief' ? briefText : kind === 'Checklist' ? checklistText : questionsText;
    return <Button size="sm" variant={variant} onClick={() => void copy(value(), kind)} aria-label={`Copy ${kind.toLowerCase()}`}>{copied === kind ? <Check size={15} /> : <Clipboard size={15} />}<span>{copied === kind ? 'Copied' : `Copy ${kind.toLowerCase()}`}</span></Button>;
  }
  const counts = { confirmed: analysis?.requirements.filter(r => r.status === 'confirmed').length ?? 0, unclear: analysis?.requirements.filter(r => r.status === 'unclear').length ?? 0, missing: analysis?.requirements.filter(r => r.status === 'missing').length ?? 0 };
  const filtered = analysis?.requirements.filter(item => filter === 'all' || item.status === filter) ?? [];
  const validInput = source.trim().length > 0 && source.length <= 8000;
  const replyLength = source.length + '\n\nClient reply:\n'.length + reply.length;

  function requirementCard(item: Requirement) {
    const isActive = item.evidence.some(e => activeEvidence?.start === e.start && activeEvidence?.end === e.end);
    return <article className={`requirement-card ${isActive ? 'requirement-active' : ''}`} key={item.id}>
      <div className="requirement-meta"><StatusBadge status={item.status} /><span className="eyebrow">{categoryNames[item.category] || item.category}</span><button type="button" className={`review-toggle ${reviewed.has(item.id) ? 'is-reviewed' : ''}`} aria-label={`${reviewed.has(item.id) ? 'Unmark' : 'Mark'} reviewed: ${item.text}`} aria-pressed={reviewed.has(item.id)} onClick={() => setReviewed(current => { const next = new Set(current); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next; })}>{reviewed.has(item.id) ? <CheckCheck size={17} /> : <Check size={17} />}</button></div>
      <h3>{item.text}</h3>
      <p className="explanation">{item.explanation}</p>
      {item.evidence.length > 0 ? <div className="evidence-list">{item.evidence.map((e, i) => <button type="button" className="evidence-button" key={`${e.start}-${e.end}-${i}`} onClick={() => { setActiveEvidence(e); setToast('Evidence highlighted in the original request.'); }} aria-label={`Highlight evidence: ${e.quote}`}><Highlighter size={14} /><span>“{e.quote}”</span><span className="evidence-range">{e.start}–{e.end}</span></button>)}</div> : <span className="missing-note">Not found in the request</span>}
    </article>;
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to workspace</a>
    <header className="site-header">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); if (analysis || busy) newRequest(); else window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="BriefReady home"><span className="brand-mark"><FileCheck2 size={23} /><i /></span><span>Brief<span className="brand-light">Ready</span><span className="brand-dot">.</span></span></a>
      <span className="header-caption">CLARITY BEFORE COMMITMENT</span>
      <nav className="header-actions" aria-label="Application controls"><Button variant="ghost" size="sm" aria-label="How it works" onClick={() => setHelpOpen(true)}><CircleHelp size={16} /><span>How it works</span></Button><span className="header-divider" /><Button variant="ghost" size="icon" aria-label={dim ? 'Switch to light mode' : 'Switch to dim mode'} onClick={() => setDim(!dim)}>{dim ? <Sun size={18} /> : <Moon size={18} />}</Button></nav>
    </header>
    <main id="main-content" className={analysis ? 'main-review' : 'main-compose'}>
      <div className="workflow" aria-label="Workflow progress">{['Paste', 'Analyse', 'Review', 'Share'].map((step, i) => <div key={step} className={`workflow-step ${(analysis ? 2 : busy ? 1 : 0) === i ? 'current' : ''} ${((analysis ? 2 : busy ? 1 : 0) > i) ? 'complete' : ''}`}><span className="step-symbol">{((analysis ? 2 : busy ? 1 : 0) > i) ? <Check size={12} /> : i + 1}</span><span>{step}</span>{i < 3 && <span className="step-line" />}</div>)}</div>
      {isPages && <div className="demo-notice" role="note"><span className="mode-badge mode-demo"><span className="mode-dot" />GitHub Pages · demo &amp; manual</span><p>This static edition runs predefined examples and manual templates in your browser. Live AI needs the server deployment. Your request is not sent to an AI provider.</p></div>}
      {!analysis && !busy && <section className="intro"><span className="eyebrow intro-kicker"><span />THE BRIEF BEFORE THE BUILD</span><h1>Good projects start<br />with <em>clear expectations.</em></h1><p>{isPages ? <>Explore a predefined example, or start a manual brief.<br className="desktop-break" /> Every unknown stays open for confirmation.</> : <>Turn a messy client message into a brief you can stand behind.<br className="desktop-break" /> Every fact traced. Every unknown made visible.</>}</p></section>}
      {!analysis && !busy && <div className="compose-grid">
        <section className="input-card">
          <div className="card-title"><div><span className="eyebrow">START WITH THEIR WORDS</span><h2>The client request</h2></div><ScanText size={23} className="muted-icon" /></div>
          <div className="input-tools"><div className="segmented" aria-label="Analysis mode"><button className={mode === 'live' ? 'selected' : ''} onClick={() => changeMode('live')} aria-pressed={mode === 'live'}><Code2 size={14} />{isPages ? 'Manual brief' : 'Live AI'}</button><button className={mode === 'demo' ? 'selected' : ''} onClick={() => changeMode('demo')} aria-pressed={mode === 'demo'}><FileText size={14} />Demo examples</button></div><span className="input-private"><LockKeyhole size={12} />Session only</span></div>
          <label className="sr-only" htmlFor="client-request">Client request</label>
          <textarea id="client-request" className="request-textarea" placeholder={'Paste a client email, a message, or a rough idea…\n\n“We need a website. Something modern. Maybe add payments if there’s budget.”'} value={source} onChange={event => changeSource(event.target.value)} maxLength={8001} spellCheck={false} aria-describedby="input-limit input-disclosure" />
          <div className="input-bottom"><span id="input-limit" className={source.length > 8000 ? 'text-danger' : ''}>{source.length.toLocaleString()} / 8,000 characters</span>{source && <button className="text-button" onClick={() => { setSource(''); setExampleId(''); setMode('live'); }}>Clear text</button>}</div>
          <div className="example-select"><label htmlFor="example">Try an example</label><div className="select-wrap"><select id="example" aria-label="Choose an example" value={exampleId} onChange={event => chooseExample(event.target.value)}><option value="" disabled>Choose a client request</option>{demoExamples.map(example => <option key={example.id} value={example.id}>{example.label}</option>)}</select><ChevronDown size={16} /></div></div>
          {mode === 'demo' && <div className="demo-notice"><ModeBadge mode="demo" /><p>Predefined results for this exact example. No live AI call.</p></div>}
          <div className="analyse-row"><p id="input-disclosure">{mode === 'demo' ? 'Explore the workflow with a predefined example.' : isPages ? 'Your text stays in this browser. A manual template contains no AI-confirmed facts.' : 'Analysing sends this text to the configured AI provider. BriefReady does not save your request.'}</p><Button disabled={!validInput || (mode === 'demo' && !exampleId)} onClick={() => void analyse()}><ScanText size={17} />{mode === 'demo' ? 'Analyse demo' : isPages ? 'Open manual brief' : 'Analyse request'}</Button></div>
          {!isPages && liveAvailable === false && mode === 'live' && <p className="availability-note"><AlertCircle size={14} />Live AI is not configured on this server. Try a demo, or open a manual template by analysing your request.</p>}
        </section>
        <aside className="principles"><div className="editorial-line" /><span className="eyebrow">A LITTLE LESS GUESSWORK</span><h2>No proof,<br /><em>no claim.</em></h2><p className="principles-lead">AI should spot what’s missing.<br />Not fill it in for you.</p><div className="principle-item"><span className="principle-icon green"><CircleCheck size={19} /></span><div><h3>Know what’s stated</h3><p>Confirmed facts, linked to the client’s exact words.</p></div></div><div className="principle-item"><span className="principle-icon orange"><CircleHelp size={19} /></span><div><h3>Surface the uncertainty</h3><p>Vague language, conditions, and contradictions stay visible.</p></div></div><div className="principle-item"><span className="principle-icon navy"><MessageSquareText size={19} /></span><div><h3>Ask the next right question</h3><p>Prioritised clarifications before scope becomes a promise.</p></div></div><div className="human-note"><ShieldCheck size={19} /><p>A thoughtful starting point.<br /><strong>Your judgement has the final word.</strong></p></div></aside>
      </div>}
      {busy && <section className="loading-workspace" aria-live="polite"><div className="loading-mark"><ScanText size={32} /><span /></div><span className="eyebrow">{mode === 'demo' ? 'PREPARING A PREDEFINED EXAMPLE' : 'READING BETWEEN THE LINES'}</span><h1>Making room for clarity.</h1><p>{mode === 'demo' ? 'Loading the labelled demo and checking its source evidence.' : 'Extracting claims, checking evidence, and making uncertainty visible.'}</p><LoaderCircle className="spin" size={22} aria-label="Analysis in progress" /><div className="loading-steps" aria-label="Analysis pipeline">{['Extract requirements', 'Validate structure', 'Verify source evidence', 'Prepare your draft'].map(step => <div key={step}><Circle size={15} />{step}</div>)}</div><p className="loading-footnote">{mode === 'demo' ? 'No live AI is used for this demo.' : 'Target: under 10 seconds. Provider response times can vary.'}</p><Button variant="ghost" size="sm" onClick={cancelAnalysis}>Cancel analysis</Button></section>}
      {analysis && <>
        <div className="review-heading"><div><div className="review-eyebrow"><span className="eyebrow">FROM REQUEST TO SHARED UNDERSTANDING</span><ModeBadge mode={analysis.mode} /></div><h1 ref={resultHeading} tabIndex={-1}>A clearer starting point<span>.</span></h1><p>Review the evidence. Resolve the gaps. Make the brief yours.</p></div><div className="review-actions"><Button variant="outline" size="sm" onClick={newRequest}><Plus size={15} />New request</Button><Button size="sm" onClick={() => setShareOpen(true)}><Clipboard size={15} />Share draft</Button></div></div>
        {error && <div className="error-banner" role="alert"><AlertCircle size={19} /><div><strong>We couldn’t complete the analysis.</strong><p>{error}</p><span>Your original request is intact. The manual template below contains no AI-confirmed facts.</span></div><Button variant="outline" size="sm" onClick={() => void analyse()}><RotateCcw size={14} />Try again</Button></div>}
        <div className="review-summary"><div className="summary-counts">{(['confirmed', 'unclear', 'missing'] as const).map(status => <span key={status} className={`summary-count ${status}`}><span className="count-dot" /><strong>{counts[status]}</strong>{statusNames[status]}</span>)}</div><span className="summary-note"><ShieldCheck size={15} />Unapproved draft · human review required</span></div>
        <div className="review-grid">
          <section className="review-panel source-panel" aria-labelledby="source-heading"><div className="panel-heading"><div><span className="panel-label"><FileText size={16} />SOURCE</span><h2 id="source-heading">The original request</h2></div><Button variant="ghost" size="icon" aria-label="Edit request" onClick={() => { clearResults(); setMode('live'); setExampleId(''); }}><Pencil size={15} /></Button></div><div className="source-body"><div className="source-document"><span className="document-label">CLIENT’S WORDS</span><p className="source-text">{activeEvidence ? <>{analysis.source.slice(0, activeEvidence.start)}<mark data-testid="source-highlight" ref={highlight}>{analysis.source.slice(activeEvidence.start, activeEvidence.end)}</mark>{analysis.source.slice(activeEvidence.end)}</> : analysis.source}</p></div><div className="source-footnote"><Highlighter size={15} /><span>Click any evidence quote to find it here.</span></div>{activeEvidence && <button className="text-button clear-highlight" onClick={() => setActiveEvidence(null)}>Clear highlight</button>}<div className="reply-box"><span className="eyebrow">KEEP THE CONVERSATION MOVING</span><h3>Heard back from the client?</h3><p>{isPages ? 'Add their reply to the original request and open a fresh manual template.' : 'Add their reply to the original request and run a fresh analysis.'}</p><label className="sr-only" htmlFor="client-reply">Client reply</label><textarea id="client-reply" value={reply} onChange={event => setReply(event.target.value)} placeholder="Paste the client’s clarification…" maxLength={8000} rows={4} /><div className="reply-limit"><span className={replyLength > 8000 ? 'text-danger' : ''}>{reply ? `${replyLength.toLocaleString()} / 8,000 combined characters` : 'Original request stays intact'}</span></div><Button size="sm" variant="outline" disabled={!reply.trim() || replyLength > 8000} onClick={includeReply}><Plus size={14} />{isPages ? 'Include reply & reset template' : 'Include reply & reanalyse'}</Button><p className="reply-disclosure">{isPages ? 'Replies stay in this browser. This resets the draft to an unconfirmed manual template; copy any edits you want to keep first.' : <>Replies use live AI and are sent to the configured provider. {analysis.mode === 'demo' ? 'This leaves demo mode.' : ''}</>}</p></div></div><div className="panel-footer"><LockKeyhole size={13} />Kept in this session only</div></section>
          <section className="review-panel requirements-panel" aria-labelledby="requirements-heading"><div className="panel-heading"><div><span className="panel-label"><ListChecks size={16} />EVIDENCE CHECKLIST</span><h2 id="requirements-heading">What we know</h2></div>{copyButton('Checklist')}</div><div className="filters" aria-label="Filter requirements">{(['all', 'confirmed', 'unclear', 'missing'] as const).map(status => <button type="button" className={filter === status ? 'active' : ''} key={status} onClick={() => setFilter(status)} aria-pressed={filter === status}>{status === 'all' ? 'All' : statusNames[status]}<span>{status === 'all' ? analysis.requirements.length : counts[status]}</span></button>)}</div><div className="requirements-scroll">{filtered.length ? filtered.map(requirementCard) : <div className="empty-filter"><ListChecks size={28} /><h3>{analysis.mode === 'manual' ? 'Ready for your review' : `No ${filter === 'all' ? '' : filter + ' '}requirements`}</h3><p>{analysis.mode === 'manual' ? 'Add your knowledge to the manual brief. All edits remain pending client confirmation.' : 'Try another status filter to see the rest of this request.'}</p></div>}</div><div className="panel-footer"><CheckCheck size={14} />{reviewed.size} of {analysis.requirements.length} marked reviewed<span className="review-note">Review marks do not change status.</span></div></section>
          <section className="review-panel output-panel" aria-labelledby="output-heading"><div className="panel-heading"><div><span className="panel-label"><FileCheck2 size={16} />WORKING DRAFT</span><h2 id="output-heading">Your project brief</h2></div><span className="draft-label">UNAPPROVED</span></div><div className="output-tabs" aria-label="Draft content"><button className={rightTab === 'brief' ? 'active' : ''} onClick={() => setRightTab('brief')} aria-pressed={rightTab === 'brief'}><FileText size={14} />Brief</button><button className={rightTab === 'questions' ? 'active' : ''} onClick={() => setRightTab('questions')} aria-pressed={rightTab === 'questions'}><MessageSquareText size={14} />Questions<span>{analysis.questions.length}</span></button></div><div className="output-scroll">{rightTab === 'brief' ? <><div className="draft-intro"><span className="eyebrow">PROJECT BRIEF</span><h3>Built on what’s known.</h3><p>Confirmed facts appear below. Everything else stays open for confirmation.</p></div>{analysis.brief.map(section => {
          const edited = edits[section.id] !== undefined && edits[section.id] !== section.text;
          const value = edits[section.id] ?? section.text;
          return <div className={`brief-section ${edited ? 'brief-edited' : ''}`} key={section.id}><label htmlFor={`brief-${section.id}`}>{section.title}<Pencil size={12} /></label>{edited && <span className="edited-label">User edited — pending confirmation</span>}<textarea id={`brief-${section.id}`} aria-label={`Edit ${section.title}`} value={value} rows={Math.max(2, Math.min(8, Math.ceil(value.length / 43)))} onChange={event => setEdits(current => ({ ...current, [section.id]: event.target.value }))} className={value === 'To be confirmed' ? 'unresolved-field' : ''} />{edited && <button className="text-button restore-button" onClick={() => setEdits(current => { const next = { ...current }; delete next[section.id]; return next; })}>Restore generated text</button>}</div>;
        })}<p className="brief-endnote">A project brief is a starting point for agreement. Final sign-off happens with your client.</p></> : <><div className="questions-intro"><h3>Resolve the important things first.</h3><p>Up to six questions, prioritised by what could change the project.</p></div>{analysis.questions.map((question, index) => <article className="question-card" key={question.id}><div className="question-top"><span className="question-number">{String(index + 1).padStart(2, '0')}</span><span className={`priority priority-${question.priority}`}>{question.priority} priority</span></div><h3>{question.text}</h3><p>{question.reason}</p></article>)}{analysis.questions.length === 0 && <div className="empty-filter"><CircleCheck size={28} /><h3>No questions generated</h3><p>Review the brief carefully before asking your client to confirm it.</p></div>}</>}</div><div className="output-footer"><span>{rightTab === 'brief' ? pendingEdits ? `${pendingEdits} edited · pending confirmation` : 'Editable · not client approved' : 'Ready for your client conversation'}</span>{copyButton(rightTab === 'brief' ? 'Brief' : 'Questions')}</div></section>
        </div>
        <div className="trust-note"><ShieldCheck size={17} /><p><strong>Evidence is a reference, not a guarantee.</strong> Exact quotation matching checks that words appear in the source. It does not prove the interpretation is correct.</p></div>
        {analysis.warnings.length > 0 && <details className="analysis-notes"><summary>Analysis notes ({analysis.warnings.length})</summary><ul>{analysis.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
      </>}
    </main>
    <footer className="site-footer"><span>Made with intention by <strong>Team Mezzanine</strong></span><span>CodeAstra India 2026<span className="footer-dot">·</span><a href="https://github.com/Shreyaskr06/BriefReady" target="_blank" rel="noreferrer">View source</a></span></footer>
    <div className="sr-only" role="status" aria-live="polite">{toast}</div>
    <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Clarity, one step at a time"><p className="modal-lead">No proof, no claim. BriefReady helps you review what a client actually asked for.</p><ol className="help-steps"><li><strong>Paste</strong><p>{isPages ? 'Choose a predefined demo, or paste your own request for a manual template. Your text stays in this browser.' : 'Start with the original request. Live analysis sends it to your configured AI provider.'}</p></li><li><strong>Analyse</strong><p>{isPages ? 'Demo examples use predefined results with verified source quotes. Custom requests create a manual template without extracted claims.' : 'Claims are extracted, validated, and checked against exact source quotations.'}</p></li><li><strong>Review</strong><p>Inspect confirmed, unclear, and missing information. Edit the brief and add client replies.</p></li><li><strong>Share</strong><p>Copy the brief, evidence checklist, and clarification questions separately.</p></li></ol><div className="modal-note"><ShieldCheck size={18} /><p>Quotes verify text, not meaning. Every draft is unapproved until you and your client agree. Manual edits stay pending confirmation.</p></div><p className="modal-small">No accounts, database, or project history. Your content remains in memory until you clear or reload this page. {isPages ? 'This GitHub Pages edition makes no AI requests.' : 'AI provider retention policies may apply to live requests.'}</p></Modal>
    <Modal open={shareOpen} onClose={() => setShareOpen(false)} title="Ready for a conversation"><p className="modal-lead">Share the pieces your client needs. Every export keeps uncertainty and edit labels intact.</p>{analysis && <ModeBadge mode={analysis.mode} />}<div className="share-options"><div><FileText size={22} /><div><h3>Project brief</h3><p>The editable scope, with unresolved fields clearly marked.</p></div>{copyButton('Brief', 'outline')}</div><div><ListChecks size={22} /><div><h3>Evidence checklist</h3><p>Requirements, statuses, and exact source quotations.</p></div>{copyButton('Checklist', 'outline')}</div><div><MessageSquareText size={22} /><div><h3>Clarification questions</h3><p>The most important gaps to resolve with your client.</p></div>{copyButton('Questions', 'outline')}</div></div><p className="modal-small">Sharing copies text to your clipboard. BriefReady does not publish your request or create a public link.</p></Modal>
    <Modal open={!!clipboardFallback} onClose={() => setClipboardFallback('')} title="Copy your text"><p className="modal-lead">Clipboard access is unavailable. Select the text below and use your keyboard’s copy command.</p><textarea className="clipboard-text" aria-label="Text to copy manually" readOnly value={clipboardFallback} onFocus={event => event.target.select()} rows={12} /><Button variant="outline" onClick={() => { const element = document.querySelector<HTMLTextAreaElement>('.clipboard-text'); element?.focus(); element?.select(); }}>Select all text</Button></Modal>
  </div>;
}
