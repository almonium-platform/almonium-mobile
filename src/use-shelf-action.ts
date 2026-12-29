import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { api, type ShelfAction } from './api';
import { useAuth } from './auth-context';
import { useNotice } from './notice-context';

export function useShelfAction(language: string) {
  const client = useQueryClient();
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  const notice = useNotice();
  const { t } = useTranslation();
  const mutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: ShelfAction | 'CLEAR' | 'RESET' | 'UNFAVOURITE' }) => {
      if (action === 'CLEAR') await api.clearRecent(language);
      else if (action === 'UNFAVOURITE') await api.setFavorite(id, language, false);
      else if (action === 'RESET') await api.deleteProgress(id);
      else await api.changeShelf(id, action);
      if (action === 'REREAD' || action === 'RESET' || action === 'FINISH') {
        await AsyncStorage.removeItem(`almonium:pending-progress:${uid}:${id}`);
        client.removeQueries({ queryKey: ['book-info', uid, id] });
      }
    },
    onSuccess: async (_, { id, action }) => {
      if (action === 'REMOVE') {
        notice({ title: t('Removed from shelf'), action: { label: t('Undo'), onPress: () => mutation.mutate({ id, action: 'ADD' }) } });
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['bookshelf', uid] }),
        client.invalidateQueries({ queryKey: ['book', uid, id] }),
      ]);
    },
    onError: () => notice({ title: t('Could not update your books. Try again.'), tone: 'error' }),
  });
  return mutation;
}
