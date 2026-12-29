import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { analytics } from '@/src/analytics';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { createThemedStyles, darkColors, fonts } from '@/src/theme';
import type { BookSample } from '@/src/types';

/**
 * The end of a level that has only its first chapter so far. The reader has just finished it, so this says plainly
 * that the rest is written for those who ask, and takes the ask: a member in one tap, a guest through a free account.
 */
export function RestAsk({ bookId, sample, level, night, onSignUp, onOriginal }: {
  bookId: string; sample: BookSample; level?: string | null; night: boolean;
  onSignUp(): void; onOriginal?: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();
  const key = ['book-rest', firebaseUser?.uid, bookId];
  // Unknown (offline, say) leaves the button standing: asking twice is one request.
  const asked = useQuery({ queryKey: key, queryFn: () => api.restAsked(bookId), enabled: Boolean(firebaseUser), retry: false }).data?.asked ?? false;
  const change = useMutation({
    mutationFn: (ask: boolean) => ask ? api.askForRest(bookId) : api.takeBackRest(bookId),
    onSuccess: (answer) => {
      queryClient.setQueryData(key, answer);
      if (answer.asked) analytics.track('book_rest_asked', { book_id: bookId });
    },
  });
  const chapters = sample.oneStory
    ? t('{count, plural, one {That was one story from this book.} other {Those were # stories from this book.}}', { count: sample.chapters })
    : t('{count, plural, one {That was chapter 1 of {of}.} other {Those were the first # chapters of {of}.}}', { count: sample.chapters, of: sample.of });
  const missing = !level ? t('The rest is not here yet: we write it when readers ask for it.')
    : sample.oneStory ? t('The rest of its stories is not at {level} yet: we write it when readers ask for it.', { level })
      : t('The rest is not at {level} yet: we write it when readers ask for it.', { level });
  const copy = asked
    ? sample.oneStory ? t('You asked for the other stories. We’ll let you know when the whole book is here.') : t('You asked for the rest. We’ll let you know when the whole book is here, and it will open where this chapter ends.')
    : [
      missing,
      firebaseUser ? t('Ask, and we’ll let you know when it’s ready.') : t('Create a free account to ask for it, and we’ll email you when it’s ready.'),
    ].join(' ');
  return (
    <View style={styles.ask}>
      <Text accessibilityRole="header" style={[styles.title, night && styles.titleNight]}>{chapters}</Text>
      <Text style={[styles.copy, night && styles.copyNight]}>{copy}</Text>
      {change.isError && <Text accessibilityRole="alert" style={styles.error}>{t('That did not go through. Try again in a moment.')}</Text>}
      {!asked && (
        <Button disabled={change.isPending} onPress={() => firebaseUser ? change.mutate(true) : onSignUp()}>
          {firebaseUser ? t('Ask for the rest') : t('Sign up free for the rest')}
        </Button>
      )}
      {(asked || onOriginal) && (
        <View style={styles.links}>
          {asked && (
            <Pressable accessibilityRole="button" disabled={change.isPending} onPress={() => change.mutate(false)} style={styles.link}>
              <Text style={[styles.quiet, night && styles.copyNight]}>{t('I changed my mind')}</Text>
            </Pressable>
          )}
          {onOriginal && (
            <Pressable accessibilityRole="link" onPress={onOriginal} style={styles.link}>
              <Text style={[styles.linkText, night && styles.linkNight]}>{t('Read on in the original')}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  ask: { gap: 10 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: 26 },
  titleNight: { color: darkColors.ink },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  copyNight: { color: darkColors.muted },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  linkNight: { color: darkColors.primary },
  quiet: { color: colors.muted, fontSize: 14 },
}));
