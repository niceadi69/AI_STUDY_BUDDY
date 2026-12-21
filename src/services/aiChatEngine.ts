import type { TutorMode } from '../types/study.ts';

function formatModeIntro(mode: TutorMode): string {
  switch (mode) {
    case 'socratic':
      return '**Socratic Mode** — Let’s reason through this together rather than jumping straight to the answer.\n\n';
    case 'exam':
      return '**Exam Prep Mode** — Here are the high-yield points instructors love to test.\n\n';
    case 'quick':
      return '**Quick Summary** — ';
    default:
      return '';
  }
}

function formatModeOutro(mode: TutorMode, topicHint: string): string {
  switch (mode) {
    case 'socratic':
      return `\n\n> **Your turn:** Before we go deeper on *${topicHint}*, how would you explain the core mechanism in one sentence of your own?`;
    case 'exam':
      return `\n\n> **Common Exam Trap:** Students often confuse definitions with mechanisms in *${topicHint}*. Try writing one contrast statement from memory.`;
    case 'quick':
      return '';
    default:
      return `\n\n> **Next Step:** Want me to turn *${topicHint}* into flashcards, give a real-world analogy, or switch to the Quiz Generator?`;
  }
}

export function generateAiTutorReply(prompt: string, mode: TutorMode): string {
  const clean = prompt.trim();
  const q = clean.toLowerCase();
  const intro = formatModeIntro(mode);

  // Overfitting / ML / Neural Networks
  if (/(overfit|neural|backprop|gradient|machine learning|regulariz|dropout|adam|sgd)/.test(q)) {
    const body =
      mode === 'quick'
        ? '**Overfitting** happens when a model memorizes training noise instead of learning general patterns—great training accuracy, weak test accuracy. Fix it with **more data, dropout, L2 weight decay, or early stopping**.'
        : `#### Understanding Generalization & Overfitting
Think of **overfitting** like memorizing last year's exact exam answer key without learning the underlying subject. You ace the practice sheet (**low training loss**), then freeze when the numbers change on the real test (**high validation loss**).

- **High Variance (Overfitting):** Model is too complex and fits random noise.
- **High Bias (Underfitting):** Model is too simple to capture real patterns.
- **Key Fixes:** Dropout, L2 weight decay, early stopping, cross-validation, and data augmentation.

\`\`\`text
Healthy fit:   train_acc ≈ 91%  |  val_acc ≈ 89%
Overfitting:   train_acc ≈ 99%  |  val_acc ≈ 68%
\`\`\``;
    return intro + body + formatModeOutro(mode, 'generalization vs overfitting');
  }

  // Study plan / schedule
  if (/(study plan|schedule|timetable|5-day|week plan|exam prep|cram|roadmap)/.test(q)) {
    const body = `#### 5-Day Active Recall Study Blueprint
Instead of passive re-reading, structure each day around **retrieval practice + spaced review**:

1. **Day 1 — Map & Condense:** Paste lecture notes into the *Notes Summarizer* and list the 10 core concepts.
2. **Day 2 — Deep Concept Blocks:** Run two 45-minute focus sprints (10 min break). Explain weak spots aloud using the Feynman method.
3. **Day 3 — Active Testing:** Take a **Medium** quiz from your notes. Flag every missed explanation.
4. **Day 4 — Interleaved Review:** Mix topics from different lectures so your brain learns *when* to apply each formula.
5. **Day 5 — Light Simulation:** One timed **Hard** quiz in the morning, flip through flashcards, then protect 7–8 hours of sleep.

\`\`\`text
Session rhythm: 45m focus → 10m break → 5m memory dump (no notes!)
\`\`\``;
    return intro + body + formatModeOutro(mode, 'your study schedule');
  }

  // Active recall / spaced repetition / memory
  if (/(active recall|spaced repetition|flashcard|memory|pomodoro|feynman|retention)/.test(q)) {
    const body =
      mode === 'quick'
        ? '**Active recall** tests *what* you retrieve (self-quizzing instead of re-reading); **spaced repetition** schedules *when* you review it (expanding intervals like 1d → 3d → 7d → 21d). Together they dramatically outperform highlighting.'
        : `#### Active Recall vs. Spaced Repetition
They are complementary partners—not competitors:

- **Active Recall (How):** Close the textbook and force your brain to pull the answer out. Retrieving strengthens the memory trace far more than re-reading.
- **Spaced Repetition (When):** Review each concept *right before* you are about to forget it. Optimal gaps grow over time: \`1 day → 3 days → 7 days → 14 days\`.
- **The Feynman Check:** Explain the concept like you're teaching a curious 12-year-old. Wherever you stumble or use jargon, that's your real knowledge gap.`;
    return intro + body + formatModeOutro(mode, 'active recall and spacing');
  }

  // Chain rule / derivative / calculus / stats
  if (/(chain rule|derivative|integral|calculus|variance|p-value|bayes|theorem|statistics|math)/.test(q)) {
    const body = `#### Step-by-Step: The Chain Rule
Think of composite functions like **nested Russian dolls**—you differentiate from the *outside in*, multiplying as you peel each layer.

\`\`\`text
If y = f(g(x)):
  dy/dx = f'(g(x)) · g'(x)

Example: y = (3x + 2)^4
  Outer: f(u) = u^4      →  f'(u) = 4u^3
  Inner: g(x) = 3x + 2   →  g'(x) = 3
  Result: dy/dx = 4(3x + 2)^3 · 3 = 12(3x + 2)^3
\`\`\`

- **Rule of thumb:** Leave the *inside* untouched while differentiating the *outside*, then multiply by the derivative of the inside.
- **Why it matters in AI:** Backpropagation is literally the chain rule applied backward through neural network layers.`;
    return intro + body + formatModeOutro(mode, 'the chain rule');
  }

  // Biology / ATP / respiration / DNA / cells
  if (/(atp|respiration|glycolysis|krebs|mitochondria|cell|biology|enzyme|dna|photosynthesis)/.test(q)) {
    const body = `#### Energy Flow in Cellular Respiration
Cells convert glucose into usable **ATP** in three linked stages:

- **Glycolysis (Cytoplasm):** Glucose → 2 Pyruvate + **2 net ATP** + 2 NADH *(anaerobic)*.
- **Citric Acid Cycle (Matrix):** Completes oxidation → CO₂, 2 ATP, NADH & FADH₂.
- **Oxidative Phosphorylation (Inner membrane):** Electron transport chain pumps H⁺ protons; **ATP synthase** generates ~**26–28 ATP**.

\`\`\`text
C6H12O6 + 6 O2  →  6 CO2 + 6 H2O + ~30–32 ATP
\`\`\`

Remember: **oxygen** acts as the final electron acceptor to keep the chain flowing.`;
    return intro + body + formatModeOutro(mode, 'cellular respiration');
  }

  // Psychology / economics / prospect theory / bias
  if (/(bias|prospect|loss aversion|anchoring|psychology|economics|working memory|cognitive|endowment)/.test(q)) {
    const body = `#### Behavioral Insights: How Minds Decide Under Risk
Classical models assume humans are purely rational calculators. **Prospect theory** shows we systematically deviate in predictable ways:

- **Loss Aversion:** Losing $100 stings roughly *twice* as much as winning $100 delights.
- **Framing Effect:** "90% survival rate" feels safer than "10% mortality rate," even though they are identical.
- **Anchoring Bias:** Initial reference numbers skew later estimates—even arbitrary ones.
- **Endowment Effect:** We attach extra value to things simply because we already own them.`;
    return intro + body + formatModeOutro(mode, 'cognitive biases');
  }

  // Greeting
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(q)) {
    return `${intro}Hi! I'm **Lumina**, running locally in demo mode with zero API setup needed. Try asking me about:

- **Concepts:** *"Explain backpropagation intuitively"* or *"Walk through the chain rule"*
- **Comparisons:** *"Compare active recall vs spaced repetition"*
- **Planning:** *"Build me a 5-day exam study plan"*
- Or paste any paragraph from your notes and ask me to break it down!`;
  }

  // Generic intelligent breakdown of whatever the user asked
  const keywords = extractPromptKeywords(clean);
  const focusLabel = keywords.length > 0 ? keywords.slice(0, 3).join(', ') : 'this topic';

  const genericBody =
    mode === 'quick'
      ? `Here’s a fast structured angle on **${focusLabel}**: define the core term in one sentence, identify the cause-and-effect mechanism, and test yourself with one concrete example or edge case.`
      : `#### Structured Breakdown: "${clean.length > 68 ? `${clean.slice(0, 68)}…` : clean}"
I'm running with a local study engine right now (no paid API connected yet), so here is a practical framework to master **${focusLabel}** right away:

1. **Core Definition:** Write down in one plain sentence what *${keywords[0] ?? 'the concept'}* actually does or measures.
2. **Mechanism / Why It Works:** Trace the inputs → transformation → output step by step.
3. **Contrast & Boundaries:** Name one similar concept it is often confused with, and state the single rule that separates them.
4. **Concrete Example:** Attach one real scenario, diagram, or mini calculation so it sticks in long-term memory.

> **Tip:** For instant automated notes parsing, paste a full lecture excerpt into the **Notes Summarizer** or generate a custom quiz from it in the **Quiz Generator**.`;

  return intro + genericBody + formatModeOutro(mode, focusLabel);
}

function extractPromptKeywords(text: string): string[] {
  const stop = new Set([
    'what', 'when', 'where', 'which', 'how', 'why', 'explain', 'about', 'with', 'from',
    'that', 'this', 'into', 'your', 'help', 'give', 'tell', 'make', 'build', 'please',
    'could', 'would', 'should', 'does', 'have', 'like', 'some', 'more', 'very', 'step',
    'compare', 'between', 'difference', 'need', 'want', 'understand', 'can', 'for', 'the',
    'and', 'are', 'you',
  ]);
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 4);
}
