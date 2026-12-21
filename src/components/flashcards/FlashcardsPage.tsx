import { useEffect, useRef, useState, type FormEvent } from 'react';
import { generateFlashcards, type GeneratedCard } from '../../services/flashcardApi.ts';
import {
  flashStats, isDue, newCard, type Deck, type FlashChange, type FlashLibrary,
  type Flashcard, type Rating, type ReviewGroup,
} from '../../services/flashcards.ts';
import { validLink, type Course, type CourseLink } from '../../services/courses.ts';
import type { SummaryResult } from '../../types/study.ts';
import { CoursePicker } from '../courses/CoursePicker.tsx';
import { Button } from '../ui/Button.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

type Editor = { kind: 'deck'; deck?: Deck } | { kind: 'card'; deckId: string; card?: Flashcard }
  | { kind: 'deleteDeck'; deck: Deck } | { kind: 'deleteCard'; deckId: string; card: Flashcard };
type Item = { deckId: string; cardId: string; course?: CourseLink };
type Study = { id: string; queue: Item[]; index: number; groups: ReviewGroup[]; done: boolean };
const ratings: Rating[] = ['again', 'hard', 'good', 'easy'];

export function FlashcardsPage({ library, change, courses, summaries, storageError, onStudyLink }: {
  library: FlashLibrary; change: (action: FlashChange) => void; courses: Course[];
  summaries: SummaryResult[]; storageError: boolean;
  onStudyLink: (link: CourseLink | null) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [course, setCourse] = useState<CourseLink | null>(null);
  const [study, setStudy] = useState<Study | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [summaryId, setSummaryId] = useState('');
  const [count, setCount] = useState<5 | 10>(5);
  const [generated, setGenerated] = useState<GeneratedCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const deck = library.decks.find((d) => d.id === selected);
  const stats = flashStats(library);

  function openEditor(value: Editor) {
    setFront(value.kind === 'deck' ? value.deck?.name ?? '' : value.kind === 'card' ? value.card?.front ?? '' : '');
    setBack(value.kind === 'deck' ? value.deck?.description ?? '' : value.kind === 'card' ? value.card?.back ?? '' : '');
    setCourse(value.kind === 'deck' ? validLink(value.deck?.course ?? null, courses) : null);
    setEditor(value);
  }
  function saveEditor(e: FormEvent) {
    e.preventDefault();
    if (!editor) return;
    if (editor.kind === 'deck' && front.trim()) {
      change({ type: 'saveDeck', deck: { id: editor.deck?.id ?? crypto.randomUUID(), name: front.trim(),
        description: back.trim(), course: course ?? undefined, cards: editor.deck?.cards ?? [] } });
    } else if (editor.kind === 'card' && front.trim() && back.trim()) {
      const card = editor.card ? { ...editor.card, front: front.trim(), back: back.trim() } : newCard(front, back);
      change({ type: 'saveCard', deckId: editor.deckId, card });
    } else if (editor.kind === 'deleteDeck') {
      change({ type: 'deleteDeck', deckId: editor.deck.id });
      if (selected === editor.deck.id) setSelected(null);
    } else if (editor.kind === 'deleteCard') {
      change({ type: 'deleteCard', deckId: editor.deckId, cardId: editor.card.id });
    } else return;
    setEditor(null);
  }
  function startStudy(daily: boolean, shuffle: boolean) {
    const queue = (daily ? library.decks : deck ? [deck] : []).flatMap((d) =>
      d.cards.filter((c) => !daily || isDue(c)).map((c) => ({ deckId: d.id, cardId: c.id, course: validLink(d.course ?? null, courses) ?? undefined })));
    if (shuffle) for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    if (queue.length) {
      onStudyLink(daily ? null : validLink(deck?.course ?? null, courses));
      setStudy({ id: crypto.randomUUID(), queue, index: 0, groups: [], done: false }); setFlipped(false);
    }
  }
  const item = study?.queue[study.index];
  const currentCard = item && library.decks.find((d) => d.id === item.deckId)?.cards.find((c) => c.id === item.cardId);
  function rate(rating: Rating) {
    if (!study || !item || !currentCard || !flipped) return;
    change({ type: 'review', deckId: item.deckId, cardId: item.cardId, rating, now: new Date() });
    const existing = study.groups.find((g) => g.deckId === item.deckId);
    const groups = existing ? study.groups.map((g) => g === existing
      ? { ...g, count: g.count + 1, correct: g.correct + Number(rating !== 'again') } : g)
      : [...study.groups, { deckId: item.deckId, course: item.course, count: 1, correct: Number(rating !== 'again') }];
    const done = study.index + 1 >= study.queue.length;
    if (done) change({ type: 'finish', session: { id: study.id, endedAt: Date.now(), groups } });
    setStudy({ ...study, groups, done, index: done ? study.index : study.index + 1 });
    setFlipped(false);
  }
  function closeGeneration() {
    request.current?.abort();
    setGenerating(false); setLoading(false); setGenerated([]); setError(''); setSummaryId('');
  }
  async function generate() {
    const summary = summaries.find((s) => s.id === summaryId);
    if (!summary) return;
    const notes = [summary.title, summary.overview, ...summary.keyPoints,
      ...summary.keyTerms.map((t) => t.term + ': ' + t.definition)].join('\n').slice(0, 24000);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setError('');
    try {
      const cards = await generateFlashcards(notes, count, controller.signal);
      if (!controller.signal.aborted) setGenerated(cards);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function saveGenerated() {
    if (!deck || !generated.length || generated.some((c) => !c.front.trim() || !c.back.trim())) return;
    for (const c of generated) change({ type: 'saveCard', deckId: deck.id, card: newCard(c.front, c.back) });
    closeGeneration();
  }
  if (study) {
    const total = study.groups.reduce((n, g) => n + g.count, 0);
    const correct = study.groups.reduce((n, g) => n + g.correct, 0);
    return <section className="flash-page">
      <div className="flash-heading"><h2>{study.done ? 'Session complete' : 'Flashcard study'}</h2>
        <Button onClick={() => { setStudy(null); onStudyLink(null); }}>{study.done ? 'Back to decks' : 'End session'}</Button></div>
      {study.done ? <div className="card flash-panel"><h3>Review results</h3>
        <p>{total} {total === 1 ? 'card' : 'cards'} reviewed · {correct} recalled · {total - correct} again</p></div>
        : currentCard ? <>
          <p>Card {study.index + 1} of {study.queue.length}</p>
          <ProgressBar value={study.index / study.queue.length * 100} />
          <button type="button" className={'flash-study-card ' + (flipped ? 'show-answer' : '')}
            onClick={() => setFlipped(!flipped)} aria-label={(flipped ? 'Show question. Answer: ' + currentCard.back : 'Show answer. Question: ' + currentCard.front)}>
            <span className="flash-rotator">
              <span className="flash-face" aria-hidden={flipped}><small>Question</small><strong>{currentCard.front}</strong><small>Click to flip</small></span>
              <span className="flash-face flash-back" aria-hidden={!flipped}><small>Answer</small><strong>{currentCard.back}</strong><small>Click to flip</small></span>
            </span>
          </button>
          <div className="flash-actions">{ratings.map((r) => <Button key={r} disabled={!flipped}
            variant={r === 'good' ? 'primary' : 'secondary'} onClick={() => rate(r)}>{r[0].toUpperCase() + r.slice(1)}</Button>)}</div>
        </> : <p>This card was removed in another tab. End the session to return to your decks.</p>}
    </section>;
  }
  return <section className="flash-page">
    {storageError && <p role="alert">Browser storage is unavailable. Changes are currently in memory only.</p>}
    <div className="flash-heading"><div><h2>{deck ? deck.name : 'Flashcards'}</h2>
      <p>{deck ? deck.description || 'Manage and study this deck.' : 'Create decks and review cards on schedule.'}</p></div>
      {deck ? <Button onClick={() => setSelected(null)}>All decks</Button>
        : <Button variant="primary" onClick={() => openEditor({ kind: 'deck' })}>Create deck</Button>}</div>
    {deck ? <>
      <div className="flash-actions">
        <Button variant="primary" disabled={!deck.cards.length} onClick={() => startStudy(false, false)}>Study deck</Button>
        <Button disabled={!deck.cards.length} onClick={() => startStudy(false, true)}>Shuffle & study</Button>
        <Button onClick={() => openEditor({ kind: 'card', deckId: deck.id })}>Add card</Button>
        <Button onClick={() => setGenerating(true)}>Generate from summary</Button>
        <Button variant="ghost" onClick={() => openEditor({ kind: 'deck', deck })}>Edit deck</Button>
        <Button variant="danger" onClick={() => openEditor({ kind: 'deleteDeck', deck })}>Delete deck</Button>
      </div>
      {!deck.cards.length && <p className="flash-empty">No cards yet. Add one or generate cards from a saved summary.</p>}
      {deck.cards.map((c) => <article className="card flash-panel" key={c.id}>
        <h3>{c.front}</h3><p>{c.back}</p><small>Next review {c.schedule.nextReview} · {c.schedule.reviews} reviews</small>
        <div className="flash-actions"><Button size="sm" onClick={() => openEditor({ kind: 'card', deckId: deck.id, card: c })}>Edit</Button>
          <Button size="sm" variant="danger" onClick={() => openEditor({ kind: 'deleteCard', deckId: deck.id, card: c })}>Delete</Button></div>
      </article>)}
    </> : <>
      <div className="card flash-panel"><h3>Daily review</h3><p>{stats.due} cards due today · {stats.mastered} mastered</p>
        <Button variant="primary" disabled={!stats.due} onClick={() => startStudy(true, true)}>Review due cards</Button></div>
      {!library.decks.length && <p className="flash-empty">No decks yet. Create a deck to start learning.</p>}
      <div className="flash-grid">{library.decks.map((d) => <article className="card flash-panel" key={d.id}>
        <h3>{d.name}</h3><p>{d.description}</p>
        <small>{d.cards.length} cards · {d.cards.filter((c) => isDue(c)).length} due
          {d.course && ' · ' + (courses.find((c) => c.id === d.course?.courseId)?.name ?? 'Unlinked course')}</small>
        <div className="flash-actions"><Button onClick={() => setSelected(d.id)}>Open deck</Button>
          <Button variant="ghost" onClick={() => openEditor({ kind: 'deck', deck: d })}>Edit</Button>
          <Button variant="danger" onClick={() => openEditor({ kind: 'deleteDeck', deck: d })}>Delete</Button></div>
      </article>)}</div>
    </>}
    <Modal open={!!editor} title={editor?.kind === 'deck' ? 'Deck details' : editor?.kind === 'card' ? 'Flashcard details' : 'Confirm deletion'}
      onClose={() => setEditor(null)}>
      <form className="flash-form" onSubmit={saveEditor}>
        {(editor?.kind === 'deck' || editor?.kind === 'card') ? <>
          <label>{editor.kind === 'deck' ? 'Deck name' : 'Question / front'}
            <textarea className="input" required maxLength={editor.kind === 'deck' ? 120 : 500} value={front} onChange={(e) => setFront(e.target.value)} /></label>
          <label>{editor.kind === 'deck' ? 'Description' : 'Answer / back'}
            <textarea className="input" required={editor.kind === 'card'} maxLength={2000} value={back} onChange={(e) => setBack(e.target.value)} /></label>
          {editor.kind === 'deck' && <CoursePicker courses={courses} value={course} onChange={setCourse} />}
        </> : <p>Delete {editor?.kind === 'deleteDeck' ? 'this deck and all its cards' : 'this card'}? This cannot be undone.</p>}
        <div className="flash-actions"><Button type="submit" variant={editor?.kind.startsWith('delete') ? 'danger' : 'primary'}>
          {editor?.kind.startsWith('delete') ? 'Delete' : 'Save'}</Button><Button onClick={() => setEditor(null)}>Cancel</Button></div>
      </form>
    </Modal>
    <Modal open={generating} title="Generate flashcards" subtitle="Review and edit generated cards before saving." onClose={closeGeneration}>
      <div className="flash-form">
        <label>Saved summary<select className="input" value={summaryId} disabled={loading} onChange={(e) => { setSummaryId(e.target.value); setGenerated([]); }}>
          <option value="">Select a summary</option>{summaries.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select></label>
        {!summaries.length && <p>Save a summary in Notes Summarizer first.</p>}
        <label>Number of cards<select className="input" value={count} disabled={loading} onChange={(e) => setCount(Number(e.target.value) as 5 | 10)}>
          <option value={5}>5</option><option value={10}>10</option></select></label>
        <Button disabled={!summaryId || loading} onClick={generate}>{loading ? 'Generating…' : generated.length ? 'Regenerate' : 'Generate'}</Button>
        {error && <p role="alert">{error} You can try again.</p>}
        {generated.map((c, i) => <div className="flash-form" key={i}>
          <label>Question {i + 1}<textarea className="input" value={c.front} onChange={(e) =>
            setGenerated((prev) => prev.map((v, n) => n === i ? { ...v, front: e.target.value } : v))} /></label>
          <label>Answer<textarea className="input" value={c.back} onChange={(e) =>
            setGenerated((prev) => prev.map((v, n) => n === i ? { ...v, back: e.target.value } : v))} /></label>
          <Button size="sm" variant="ghost" onClick={() => setGenerated((prev) => prev.filter((_, n) => n !== i))}>Remove</Button>
        </div>)}
        {!!generated.length && <Button variant="primary" disabled={loading || generated.some((c) => !c.front.trim() || !c.back.trim())}
          onClick={saveGenerated}>Save to deck</Button>}
      </div>
    </Modal>
  </section>;
}
