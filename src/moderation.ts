import type { StreamChat } from 'stream-chat';

/**
 * Reports go to Stream's moderation queue, which is where a flagged message or reader gets looked
 * at. Both stores ask that a reader can report the people and content they meet, and that the
 * report is acknowledged; the copy for the acknowledgement lives with the buttons that raise it.
 * The chat client is the only channel to that queue, so nothing is reported while it is down.
 *
 * They go through Stream's moderation API (`client.moderation`), which stream-chat 9 already has
 * and the only one stream-chat 10 keeps: 10 removed the older `client.flagMessage`/`flagUser`.
 * The reader gives no reason in the app, so every report carries the same one.
 */
const appReportReason = 'reported_in_app';

export async function reportMessage(client: StreamChat, messageId: string) {
  await client.moderation.flagMessage(messageId, appReportReason);
}

export async function reportUser(client: StreamChat, userId: string) {
  await client.moderation.flagUser(userId, appReportReason);
}
