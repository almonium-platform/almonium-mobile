import { describe, expect, it } from 'vitest';

import { intentInstruction, intentLabel, questionSentence } from './review';

describe('review presentation', () => {
  it('names receptive and confusion intents in product language', () => {
    expect(intentLabel('UNDERSTAND')).toBe('Understand');
    expect(intentLabel('DISAMBIGUATE')).toBe('Tell apart');
  });

  it('asks for the exact form when telling items apart', () => {
    expect(intentInstruction('DISAMBIGUATE')).toContain('exact word');
  });

  it('shows the saved sentence only when the question already names the word', () => {
    const sourceContext = 'It was on a dreary night of November.';
    expect(questionSentence({ promptType: 'MEANING_RECALL', sourceContext })).toBe(sourceContext);
    expect(questionSentence({ promptType: 'FORM_RECALL', sourceContext })).toBeNull();
    expect(questionSentence({ promptType: 'SENSE_DISCRIMINATION', sourceContext })).toBeNull();
  });
});
