export type FluencyExercise = {source: string; example: string};
export type FluencyReview = {id: string; kind: string; source: string; pattern: string};
export type FluencyAttempt = {bridge: string; text: string; focus?: string; pattern?: string} & Partial<FluencyExercise>;
type Tone = {text: string; why: string};
export type FluencyFeedback = {
  natural: string;
  note: string;
  fixes: {kind: string; before: string; after: string; why: string; practice?: string | null; pattern?: string | null}[];
  casual: Tone;
  formal: Tone;
  variety?: {clue: string; why: string};
};

export type FluencyPreview = Pick<FluencyFeedback, 'natural' | 'fixes'> & Partial<FluencyFeedback>;

export async function readFeedback(stream: ReadableStream<Uint8Array>, preview: (draft: FluencyPreview) => void) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) throw new Error('Missing final feedback');
      const lines = (pending + decoder.decode(value, {stream: true})).split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const frame = JSON.parse(line) as {draft?: FluencyPreview; feedback?: FluencyFeedback};
        if (frame.feedback) return frame.feedback;
        if (!frame.draft) throw new Error('Feedback interrupted');
        preview(frame.draft);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
