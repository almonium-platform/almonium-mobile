import type {StreamChat} from 'stream-chat';

interface Friend {
  id: string;
  username: string;
  avatarUrl: string | null;
  relationshipId: string;
  relationshipStatus: string;
}

export interface Recipient {
  type: 'self' | 'private';
  id: string;
  name: string;
  friend?: Friend;
  recent?: number;
}

export function recipients(userId: string, saved: string, friends: Friend[], recent: string[],
                           privateId: (relationship: string) => string): Recipient[] {
  // Only the current friend list can introduce recipients. Stream supplies the order.
  const rows = friends.filter(friend => friend.relationshipStatus === 'FRIENDS' && friend.id !== userId)
    .map((friend): Recipient => {
      const id = privateId(friend.relationshipId);
      const index = recent.indexOf(id);
      return {type: 'private', id, friend, name: friend.username, recent: index < 0 ? undefined : index};
    })
    .sort((a, b) => (a.recent ?? Infinity) - (b.recent ?? Infinity) || a.name.localeCompare(b.name));
  return [{type: 'self', id: userId, name: saved}, ...rows];
}

export function shareText(caption: string, url: string): string {
  return [caption.trim(), url].filter(Boolean).join('\n');
}

export async function recentChats(client: StreamChat, userId: string): Promise<string[]> {
  const channels = await client.queryChannels(
    {type: 'private', members: {$in: [userId]}}, {last_message_at: -1},
    {watch: false, limit: 30, message_limit: 1},
  );
  return channels.flatMap(channel => channel.id && channel.data?.last_message_at ? [channel.id] : []);
}

/** Send independently. Keep only failures selected so retries cannot repeat a successful invite. */
export async function sendShare(client: StreamChat, userId: string, selected: Recipient[], text: string) {
  const results = await Promise.allSettled(selected.map(async row => {
    if (client.userID !== userId) throw new Error('Chat account changed');
    const channel = row.friend
      ? client.channel('private', row.id, {members: [userId, row.friend.id], created_by_id: userId})
      : client.channel('self', userId);
    if (row.friend && row.recent === undefined) await channel.create();
    if (client.userID !== userId) throw new Error('Chat account changed');
    await channel.sendMessage({text});
  }));
  return selected.filter((_, i) => results[i].status === 'rejected');
}
