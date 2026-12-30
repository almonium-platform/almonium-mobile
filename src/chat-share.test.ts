import { describe, expect, it } from 'vitest';
import type {StreamChat} from 'stream-chat';
import {recipients, sendShare, shareText} from './chat-share';

describe('Share to chat', () => {
  const friend = (name: string, status = 'FRIENDS') => ({
    username: name, id: name, relationshipId: 'link-' + name, avatarUrl: null, relationshipStatus: status,
  });
  const rows = recipients('me', 'Saved', [friend('Anna'), friend('Ben'), friend('Cara', 'BLOCKED')],
    ['private_link-Cara', 'private_link-Ben'], key => 'private_' + key);

  it('orders friends by recent chat, leaves out blocked people and keeps friends with no history', () => {
    expect(rows.map(row => row.name)).toEqual(['Saved', 'Ben', 'Anna']);
    expect(shareText('  Join me ', 'url')).toBe('Join me\nurl');
    expect(shareText('   ', 'url')).toBe('url');
  });

  it('creates missing DMs only, sends separately and returns just failures for retry', async () => {
    const created: string[] = [];
    const sent: string[] = [];
    const client = {
      userID: 'me',
      channel: (type: string, id: string) => ({
        create: () => created.push(id),
        sendMessage: ({text}: {text: string}) => {
          if (id === 'private_link-Ben') throw new Error('offline');
          sent.push(type + ':' + id + ' ' + text);
        },
      }),
    } as unknown as StreamChat;
    const failed = await sendShare(client, 'me', rows, 'url');
    expect(failed).toEqual([rows[1]]);
    expect(created).toEqual(['private_link-Anna']);
    expect(sent).toEqual(['self:me url', 'private:private_link-Anna url']);
    expect(await sendShare(client, 'different', rows, 'url')).toEqual(rows);
    expect(sent.length).toBe(2);
  });
});
