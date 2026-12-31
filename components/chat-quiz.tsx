import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/src/api';
import { quizAnswer, type QuizLink, type QuizQuestion } from '@/src/chat-embed';
import type { QuizPlay } from '@/src/quiz-play';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

export function ChatQuiz({ link, preview, play }: { link: QuizLink; preview?: QuizQuestion; play?: QuizPlay }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const client = useQueryClient();
  const round = useQuery({
    queryKey: ['chat-quiz', link.url],
    enabled: !preview,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async () => (await api.publicCardQuiz(link.id, link.round)) ?? null,
  });
  const question = preview ?? round.data;
  const check = useMutation({
    mutationFn: async (choice: string) => {
      const { word } = await api.publicSharedCard(link.id);
      const answer = question && quizAnswer(question, word);
      if (answer && play) await play.submit(choice);
      return { choice, answer };
    },
  });
  const reply = play?.reply;
  const restored = useQuery({
    queryKey: ['quiz-card', play?.messageId, link.url],
    enabled: !!question && !!reply && !check.data && !check.isPending,
    gcTime: 0,
    retry: false,
    queryFn: () => api.publicSharedCard(link.id),
  });
  const save = useMutation({
    mutationFn: () => api.addSharedCard(link.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['cards'] });
      void client.invalidateQueries({ queryKey: ['shared-viewer'] });
    },
  });
  const open = (
    <Pressable accessibilityRole="link" style={styles.open} onPress={() => router.push({ pathname: '/c/[id]', params: { id: link.id } })}>
      <Text style={styles.label}>{t('Open card')} ↗</Text>
    </Pressable>
  );
  const choiceMade = reply?.choice ?? check.data?.choice;
  const answer = check.data?.answer ?? (reply && question && restored.data && quizAnswer(question, restored.data.word));
  if (!question || (check.isSuccess && !answer)) {
    return (
      <View style={styles.frame}>
        {round.isLoading ? <Text style={styles.note}>{t('Loading quiz…')}</Text>
          : <><Text style={styles.note}>{t('This quiz is unavailable.')}</Text>{open}</>}
      </View>
    );
  }
  return (
    <View style={styles.frame}>
      <Text style={styles.note}><Text style={styles.label}>{t('Quick quiz')}</Text> · {languageName(question.language)}</Text>
      <Text style={[styles.prompt, question.prompt.length > 35 && styles.long]}>{question.prompt}</Text>
      <Text style={styles.note}>{question.reverse ? t('Which word fits?') : t('What does this mean?')}</Text>
      {play && !reply && !check.isPending && !answer && (
        <Text style={styles.notice}>{play.sent ? t('Waiting for an answer') : t('Tap a choice to share your answer in this chat.')}</Text>
      )}
      <View style={[styles.options, preview && styles.preview]}>
        {question.choices.map((choice, i) => {
          const correct = answer === choice;
          const wrong = !!answer && choiceMade === choice && !correct;
          return (
            <Pressable key={choice} accessibilityRole="button" disabled={!!preview || !!play?.sent || !!reply || check.isPending || !!answer}
              onPress={() => check.mutate(choice)}
              style={({ pressed }) => [styles.choice, preview && styles.small,
                (pressed || (check.isPending && check.variables === choice)) && styles.active,
                correct && styles.correct, wrong && styles.wrong]}>
              <Text style={styles.letter}>{correct ? '✓' : wrong ? '×' : 'ABCD'[i]}</Text>
              <Text style={styles.value}>{choice}</Text>
            </Pressable>
          );
        })}
      </View>
      <View accessibilityLiveRegion="polite">
        {reply ? <Text style={styles.reply}>{play?.sent
          ? t('{name} chose {choice}', { name: reply.name || t('Your friend'), choice: reply.choice })
          : t('You chose {choice}', { choice: reply.choice })}</Text>
          : !!answer && !!play && <Text style={styles.notice}>{t('Answer shared')}</Text>}
        {(check.isPending || (!!reply && restored.isLoading)) && <Text style={styles.note}>{t('Checking…')}</Text>}
        {check.isError && !reply && <Text style={styles.note}>{play
          ? t('Could not send your answer. Tap a choice to retry.') : t('Could not check your answer. Try again.')}</Text>}
        {!!reply && restored.isError && <Text style={styles.note}>{t('Could not check the saved answer.')}</Text>}
        {!!answer && (
          <>
            <Text style={styles.result}>{answer === choiceMade ? t('Correct!') : t('The answer is {answer}.', { answer })}</Text>
            {!play?.sent && (save.isSuccess ? <Text style={styles.note}>{save.data.added ? t('Added to my words') : t('Already in my words')}</Text>
              : <Pressable accessibilityRole="button" style={styles.keep} disabled={save.isPending} onPress={() => save.mutate()}>
                <Text style={styles.label}>{save.isPending ? t('Saving…') : t('Add to my words')}</Text>
              </Pressable>)}
            {save.isError && <Text style={styles.note}>{t('Could not save. Open the card to check your learning language.')}</Text>}
            {open}
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  frame: { width: 300, maxWidth: '100%', padding: 12, borderRadius: 16, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.surface },
  note: { color: colors.muted, fontSize: 13 },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  prompt: { fontFamily: fonts.serif, color: colors.ink, marginVertical: 5, fontSize: 23, lineHeight: titleLineHeight(23) },
  long: { fontSize: 17, lineHeight: titleLineHeight(17) },
  options: { gap: 6, marginTop: 12 },
  preview: { flexDirection: 'row', flexWrap: 'wrap' },
  small: { flexBasis: '47%', flexGrow: 1, minHeight: 36, padding: 4 },
  choice: { minHeight: 44, borderWidth: 1, borderColor: colors.line, padding: 8, borderRadius: 12,
    gap: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.nested },
  letter: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 13, textAlign: 'center',
    backgroundColor: colors.surface, borderRadius: 12, width: 24, lineHeight: 24 },
  value: { flex: 1, color: colors.ink, fontSize: 15 },
  active: { backgroundColor: colors.accentSoft, borderColor: colors.primary },
  correct: { backgroundColor: colors.successSoft, borderColor: colors.success },
  wrong: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  notice: { marginTop: 6, color: colors.muted, fontSize: 13 },
  reply: { marginTop: 12, color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 15 },
  result: { marginVertical: 10, color: colors.ink, fontSize: 15 },
  keep: { alignItems: 'center', justifyContent: 'center', minHeight: 44, backgroundColor: colors.accentSoft, borderRadius: 24 },
  open: { justifyContent: 'center', minHeight: 44 },
}));
