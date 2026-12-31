import type {StreamChat} from 'stream-chat';
import type {QuizLink} from './chat-embed';

interface QuizReaction {
  type: string;
  message_id?: string;
  user_id?: string;
  user?: {id?: string; name?: string} | null;
  quiz_url?: unknown;
  quiz_choice?: unknown;
}

export interface QuizMessage {
  id?: string;
  cid?: string;
  user?: {id?: string} | null;
  latest_reactions?: QuizReaction[] | null;
  own_reactions?: QuizReaction[] | null;
}

export interface QuizPlay {
  messageId: string;
  sent: boolean;
  reply?: {name?: string; choice: string};
  submit(choice: string): Promise<void>;
}

/** Only a friendship DM shares guesses. Stream supplies the author of the reaction. */
export function quizPlay(link: QuizLink, message: QuizMessage | undefined, client?: StreamChat | null): QuizPlay | undefined {
  const viewer = client?.userID;
  const author = message?.user?.id;
  const messageId = message?.id;
  const cid = message?.cid;
  if (!viewer || !author || !messageId || !cid?.startsWith('private:private_')) return undefined;
  const sent = viewer === author;
  const reactions = sent ? message.latest_reactions ?? [] : [...(message.own_reactions ?? []), ...(message.latest_reactions ?? [])];
  const reaction = reactions.find(item => {
    const who = item.user_id ?? item.user?.id;
    return item.type === 'quiz_answer' && item.message_id === messageId && item.quiz_url === link.url &&
      who && who !== author && (sent || who === viewer) &&
      typeof item.quiz_choice === 'string' && item.quiz_choice.length > 0;
  });
  const reply = reaction && typeof reaction.quiz_choice === 'string'
    ? {name: reaction.user?.name, choice: reaction.quiz_choice} : undefined;
  return {
    messageId, sent, reply,
    async submit(choice) {
      if (sent || reply || client.userID !== viewer) throw new Error('Quiz cannot be answered');
      // Save the actual text. The dictionary can change the order of the options later.
      const data = {type: 'quiz_answer', quiz_url: link.url, quiz_choice: choice};
      await client.channel('private', cid.slice('private:'.length)).sendReaction(messageId, data);
    },
  };
}
