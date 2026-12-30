import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import type { ContextGrammar } from '@/src/discover';
import { createThemedStyles, fonts } from '@/src/theme';

export function GrammarNote({ note, language }: { note: ContextGrammar; language: string }) {
  const { profile, firebaseUser } = useAuth();
  const fluent = profile?.fluentLangs;
  const target = fluent?.find(code => code !== language) ?? fluent?.[0] ?? (language === 'EN' ? 'UK' : 'EN');
  if (!note.ref || note.index == null || target === 'EN' || (firebaseUser && !fluent?.length)) {
    return <Note original={note} />;
  }
  return <TranslatedNote original={note} passage={note.ref} index={note.index} target={target} member={!!firebaseUser} />;
}

function TranslatedNote({ original, passage, index, target, member }: {
  original: ContextGrammar; passage: string; index: number; target: string; member: boolean;
}) {
  const { data } = useQuery({
    queryKey: ['grammar', passage, target, member],
    queryFn: () => api.grammarTranslation(passage, target),
    staleTime: query => query.state.data?.status === 'completed' ? Infinity : 0,
    refetchInterval: query => query.state.data?.status === 'pending' && query.state.dataUpdateCount < 60 ? 2000 : false,
    retry: 1,
  });
  return <Note original={original} translated={data?.notes?.[index]} target={target} />;
}

function Note({ original, translated, target }: {
  original: ContextGrammar; translated?: ContextGrammar; target?: string;
}) {
  const styles = useStyles();
  return <View style={styles.note}>
    {translated && <>
      <Text accessibilityLanguage={target?.toLowerCase()} style={styles.label}>{translated.label}</Text>
      <Text accessibilityLanguage={target?.toLowerCase()} style={styles.line}>{translated.explanation}</Text>
    </>}
    <Text accessibilityLanguage="en" style={translated ? styles.original : styles.label}>{original.label}</Text>
    <Text accessibilityLanguage="en" style={translated ? styles.secondary : styles.line}>{original.explanation}</Text>
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  note: { gap: 3, paddingStart: 10, borderStartWidth: 2, borderColor: colors.primary, marginVertical: 6 },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  line: { color: colors.ink, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  original: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, marginTop: 4 },
  secondary: { color: colors.muted, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
}));
