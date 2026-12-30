import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/src/api';
import { quizAnswer, type QuizLink, type QuizQuestion } from '@/src/chat-embed';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

export function ChatQuiz({ link, preview }: { link: QuizLink; preview?: QuizQuestion }) {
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
      return { choice, answer: question && quizAnswer(question, word) };
    },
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
  const answer = check.data?.answer;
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
      <View style={[styles.options, preview && styles.preview]}>
        {question.choices.map((choice, i) => {
          const correct = answer === choice;
          const wrong = !!answer && check.data?.choice === choice && !correct;
          return (
            <Pressable key={choice} accessibilityRole="button" disabled={!!preview || check.isPending || !!answer}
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
        {check.isPending && <Text style={styles.note}>{t('Checking…')}</Text>}
        {check.isError && <Text style={styles.note}>{t('Could not check your answer. Try again.')}</Text>}
        {!!answer && (
          <>
            <Text style={styles.result}>{answer === check.data?.choice ? t('Correct!') : t('The answer is {answer}.', { answer })}</Text>
            {save.isSuccess ? <Text style={styles.note}>{save.data.added ? t('Added to my words') : t('Already in my words')}</Text>
              : <Pressable accessibilityRole="button" style={styles.keep} disabled={save.isPending} onPress={() => save.mutate()}>
                <Text style={styles.label}>{save.isPending ? t('Saving…') : t('Add to my words')}</Text>
              </Pressable>}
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
  result: { marginVertical: 10, color: colors.ink, fontSize: 15 },
  keep: { alignItems: 'center', justifyContent: 'center', minHeight: 44, backgroundColor: colors.accentSoft, borderRadius: 24 },
  open: { justifyContent: 'center', minHeight: 44 },
}));
