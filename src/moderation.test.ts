import { describe, expect, it, vi } from 'vitest';
import type { StreamChat } from 'stream-chat';

import { reportMessage, reportUser } from './moderation';

function fakeClient() {
  const moderation = {
    flagMessage: vi.fn().mockResolvedValue({ item_id: 'm' }),
    flagUser: vi.fn().mockResolvedValue({ item_id: 'u' }),
  };
  return { client: { moderation } as unknown as StreamChat, moderation };
}

describe('moderation', () => {
  it('reports a message through the moderation API', async () => {
    const { client, moderation } = fakeClient();
    await reportMessage(client, 'message-1');
    expect(moderation.flagMessage).toHaveBeenCalledWith('message-1', 'reported_in_app');
  });

  it('reports a reader through the moderation API', async () => {
    const { client, moderation } = fakeClient();
    await reportUser(client, 'user-1');
    expect(moderation.flagUser).toHaveBeenCalledWith('user-1', 'reported_in_app');
  });

  it('lets a failed report reach the caller, which shows it', async () => {
    const { client, moderation } = fakeClient();
    moderation.flagMessage.mockRejectedValueOnce(new Error('offline'));
    await expect(reportMessage(client, 'message-1')).rejects.toThrow('offline');
  });
});
