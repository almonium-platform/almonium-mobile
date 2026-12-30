import { useQuery } from '@tanstack/react-query';
import { Linking, Pressable, Text, View } from 'react-native';

import { config } from '@/src/config';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import type { ContextGrammar } from '@/src/discover';
import { createThemedStyles, fonts } from '@/src/theme';

export function GrammarNote({ note, language }: { note: ContextGrammar; language: string }) {
  const { profile, firebaseUser } = useAuth();
  const fluent = profile?.fluentLangs;
  const target = fluent?.find(code => code !== language) ?? fluent?.[0] ?? (language === 'EN' ? 'UK' : 'EN');
  const styles = useStyles();
  return <View style={note.groups ? styles.summary : styles.note}>
    {!note.ref || note.index == null || target === 'EN' || (firebaseUser && !fluent?.length)
      ? <Note original={note} />
      : <TranslatedNote original={note} passage={note.ref} index={note.index} target={target} member={!!firebaseUser} />}
    {note.topics?.map(topic => (
      <Pressable key={topic.id} accessibilityRole="link" accessibilityLabel={topic.title}
        onPress={() => void Linking.openURL(`${config.webBaseUrl}/languages/${encodeURIComponent(language.toLowerCase())}/grammar/${encodeURIComponent(topic.id)}`)}>
        <Text style={styles.link}>{topic.title} ↗</Text>
      </Pressable>
    ))}
  </View>;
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
  return <>
    {translated && <>
      <Text accessibilityLanguage={target?.toLowerCase()} style={styles.label}>{translated.label}</Text>
      <Text accessibilityLanguage={target?.toLowerCase()} style={styles.line}>{translated.explanation}</Text>
    </>}
    <Text accessibilityLanguage="en" style={translated ? styles.original : styles.label}>{original.label}</Text>
    <Text accessibilityLanguage="en" style={translated ? styles.secondary : styles.line}>{original.explanation}</Text>
    {original.groups && <View style={styles.groups}>
      {original.groups.map((group, index) => <View key={index} style={styles.group}>
        <Text style={styles.role}>{translated?.roles?.[index] ?? group.label}</Text>
        <Text style={styles.phrase}>{group.text}</Text>
      </View>)}
    </View>}
  </>;
}

const useStyles = createThemedStyles(colors => ({
  summary: { gap: 4, padding: 14, backgroundColor: colors.highlight, borderRadius: 12, marginVertical: 6 },
  groups: { gap: 8, marginTop: 8 },
  group: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  role: { flex: 2, color: colors.primary, fontSize: 13, fontFamily: fonts.sansMedium },
  phrase: { flex: 3, color: colors.ink, fontSize: 16, fontFamily: fonts.serif },
  note: { gap: 3, paddingStart: 10, borderStartWidth: 2, borderColor: colors.primary, marginVertical: 6 },
  link: { color: colors.primary, paddingVertical: 8, fontSize: 14, fontFamily: fonts.sansMedium, textDecorationLine: 'underline' },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  line: { color: colors.ink, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  original: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, marginTop: 4 },
  secondary: { color: colors.muted, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
}));
