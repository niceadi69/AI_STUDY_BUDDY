import type { SummaryResult } from '../types/study.ts';

export function summaryToMarkdown(summary: SummaryResult): string {
  const sections: string[] = [
    `# ${summary.title}`,
    `**Subject:** ${summary.subject} · **Length:** ${summary.length}${summary.model ? ` · **Model:** ${summary.model}` : ''}`,
    '',
    '## Concise Summary',
    summary.overview,
    '',
    '## Important Points',
    ...summary.keyPoints.map((p) => `- ${p}`),
  ];

  if (summary.keyTerms.length > 0) {
    sections.push(
      '',
      '## Key Definitions',
      ...summary.keyTerms.map((t) => `- **${t.term}:** ${t.definition}`),
    );
  }

  if (summary.takeaways && summary.takeaways.length > 0) {
    sections.push(
      '',
      '## Important Takeaways',
      ...summary.takeaways.map((t) => `- ${t}`),
    );
  }

  if (summary.difficultConcepts && summary.difficultConcepts.length > 0) {
    sections.push(
      '',
      '## Difficult Concepts Explained Simply',
      ...summary.difficultConcepts.map((c) => `- **${c.concept}:** ${c.simpleExplanation}`),
    );
  }

  return sections.join('\n');
}
