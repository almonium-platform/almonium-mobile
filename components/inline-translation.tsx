import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { api, ApiError } from '@/src/api';
import type { DiscoverLookup } from '@/src/discover';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts } from '@/src/theme';
import { GoogleTranslateCredit } from './google-translate-credit';

type Props = {
  lookup: DiscoverLookup;
  text: string | null;
  supplied?: string | null;
  privateContext?: boolean;
  onSignIn?: () => void;
};

export function InlineTranslation({ lookup, text, supplied, privateContext, onSignIn }: Props) {
  const { language, translationLanguage: target } = lookup;
  if (!language || !target || language === target || !text?.trim()) return null;
  const saved = supplied?.trim();
  if (!saved && Array.from(text).length > 2000) return null;
  // The encountered sentence may be from a private book or a conversation.
  const mode = onSignIn ? 'cache' : privateContext ? 'reader' : 'discover';
  return <Translation key={JSON.stringify([language, target, text, saved, mode])} mode={mode}
    language={language} target={target} text={text} saved={saved} onSignIn={onSignIn} />;
}

function Translation({ language, target, text, saved, mode, onSignIn }: {
  language: string; target: string; text: string; saved?: string; mode: 'cache' | 'reader' | 'discover'; onSignIn?: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const request = useMutation({
    mutationFn: () => api.translatePassage(language, target, [text], mode),
    retry: false,
    networkMode: 'always',
  });
  const line = saved || request.data?.[0];
  const label = languageName(target);
  const action = saved ? t('Translate into {language}', {language: label})
    : t('Translate into {language} with Google', {language: label});
  return <View style={styles.container}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded: open}}
      accessibilityLabel={target === 'UK' ? `Українською · ${action}` : action}
      onPress={event => {
        event.stopPropagation();
        if (!open && !line && !request.isPending) request.mutate();
        setOpen(!open);
      }}
      style={({pressed}) => [styles.toggle, pressed && styles.pressed]}>
      <Text style={styles.link}>{target === 'UK' ? 'Українською' : t('Translate into {language}', {language: label})}</Text>
      <View style={[styles.arrow, open && styles.up]} />
    </Pressable>
    {open && <View accessibilityLiveRegion="polite" style={styles.result}>
      {line ? <>
        <Text selectable accessibilityLanguage={target.toLowerCase()} style={styles.translation}>{line}</Text>
        {!saved && <GoogleTranslateCredit />}
      </> : request.isPending ? <Text style={styles.note}>{t('Translating…')}</Text>
        : request.isSuccess && onSignIn ? (
          <Pressable accessibilityRole="button" style={styles.toggle} onPress={event => { event.stopPropagation(); onSignIn(); }}>
            <Text style={styles.link}>{t('Sign in to translate with Google')}</Text>
          </Pressable>
        ) : <Text style={styles.note}>{request.error instanceof ApiError && request.error.status === 429
          ? t('Translation limit reached. Try again later.') : t('Translation unavailable. Try again.')}</Text>}
    </View>}
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  container: { marginBottom: 4 },
  toggle: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 9 },
  pressed: { opacity: 0.7 },
  link: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14, flexShrink: 1 },
  arrow: { width: 7, height: 7, borderRightWidth: 1.5, borderBottomWidth: 1.5, borderColor: colors.primary, transform: [{rotate: '45deg'}] },
  up: { transform: [{rotate: '225deg'}] },
  result: { borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 10, marginBottom: 8 },
  translation: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 15, lineHeight: 23 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
