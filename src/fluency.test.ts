import {expect, it, vi} from 'vitest';
import {readFeedback} from './fluency';

const draft = {natural: 'Привіт!', fixes: []};
const line = JSON.stringify({draft}) + '\n';

it('preserves UTF-8 and complete corrections across arbitrary chunk boundaries', async () => {
  const feedback = {...draft, note: 'Good', formal: {text: 'Вітаю!', why: 'Formal'}, casual: {text: 'Привіт!', why: 'Casual'}};
  const bytes = new TextEncoder().encode(line + JSON.stringify({feedback}) + '\n');
  const stream = new ReadableStream({start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  }});
  const preview = vi.fn();
  expect(await readFeedback(stream, preview)).toEqual(feedback);
  expect(preview).toHaveBeenCalledExactlyOnceWith(draft);
});

it('never promotes a preview after the connection closes early', async () => {
  const preview = vi.fn();
  await expect(readFeedback(new Response(line).body!, preview)).rejects.toThrow('Missing final feedback');
  expect(preview).toHaveBeenCalledExactlyOnceWith(draft);
});
