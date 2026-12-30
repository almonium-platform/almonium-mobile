export type FluencyExercise = {source: string; example: string};
export type FluencyAttempt = {bridge: string; text: string} & Partial<FluencyExercise>;
type Tone = {text: string; why: string};
export type FluencyFeedback = {
  natural: string;
  note: string;
  fixes: {kind: string; before: string; after: string; why: string}[];
  casual: Tone;
  formal: Tone;
  variety?: {clue: string; why: string};
};
