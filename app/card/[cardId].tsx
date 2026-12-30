import * as Clipboard from 'expo-clipboard';
import { config } from '@/src/config';
import { useNotice } from '@/src/notice-context';
import { ContextPreview } from '@/components/context-preview';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { PaywallModal } from '@/components/paywall-modal';
import { Button, Card, Field } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { createCardDraft } from '@/src/card-utils';
import { partOfSpeechLabel } from '@/src/entry-shape';
import { freeSavedItemLimit } from '@/src/limits';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

/**
 * An item is read on the phone and edited on the web: editing senses and translations wants a
 * keyboard and two panes. Here the detail shows what is known and
 * the item can be removed. Creating a word by hand keeps the small form.
 */
export default function LearningItemScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const showNotice = useNotice();
  const { cardId, itemId, language: languageParam } = useLocalSearchParams<{ cardId?: string; itemId?: string; language: string }>();
  const resolvedItemId = itemId || cardId;
  const editing = Boolean(resolvedItemId && resolvedItemId !== 'new');
  const language = languageParam || '';
  const { firebaseUser, profile } = useAuth();
  const queryClient = useQueryClient();
  const [entry, setEntry] = useState('');
  const [translations, setTranslations] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showItemCap, setShowItemCap] = useState(false);
  const cardQuery = useQuery({
    queryKey: ['card', firebaseUser?.uid, resolvedItemId],
    queryFn: () => api.card(resolvedItemId as string),
    enabled: Boolean(editing && firebaseUser),
  });
  const itemsQuery = useQuery({
    queryKey: ['cards', firebaseUser?.uid, language],
    queryFn: () => api.cards(language),
    enabled: Boolean(!editing && firebaseUser && language),
  });

  async function create() {
    const draft = createCardDraft(entry, language, translations, '', '');
    if (!draft.entry || !draft.translations.length) return;
    if (!profile?.premium && (itemsQuery.data?.length ?? 0) >= freeSavedItemLimit) {
      setShowItemCap(true);
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      await api.createCard(draft);
      await queryClient.invalidateQueries({ queryKey: ['cards'] });
      router.back();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('The item could not be saved. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!cardQuery.data) return;
    setSaving(true);
    setErrorMessage('');
    try {
      await api.deleteCard(cardQuery.data.id);
      await queryClient.invalidateQueries({ queryKey: ['cards'] });
      router.back();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t('The item could not be deleted. Try again.'));
      setConfirmingDelete(false);
    } finally {
      setSaving(false);
    }
  }

  if (cardQuery.isPaused && !cardQuery.data) {
    return <Screen contentStyle={styles.center}><Text style={styles.caption}>{t('You’re offline.')}</Text></Screen>;
  }
  if (cardQuery.isError) {
    return (
      <Screen contentStyle={styles.center}>
        <Text style={styles.errorTitle}>{t('This word could not be opened')}</Text>
        <Text style={styles.caption}>{cardQuery.error instanceof Error ? cardQuery.error.message : t('Check your connection.')}</Text>
        <Button onPress={() => cardQuery.refetch()}>{t('Try again')}</Button>
      </Screen>
    );
  }

  const card = cardQuery.data;
  const keptOn = card?.createdAt ? new Date(card.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : '';

  if (!editing) {
    const valid = Boolean(entry.trim() && translations.trim() && language);
    return (
      <Screen>
        <Card>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('Word or phrase')}</Text>
            <Field value={entry} onChangeText={setEntry} placeholder={t('verlassen')} autoCapitalize="sentences" maxLength={200} />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('Meaning')}</Text>
            <Text style={styles.caption}>{t('One translation per line.')}</Text>
            <Field value={translations} onChangeText={setTranslations} placeholder={t('to leave\nto abandon')} autoCapitalize="sentences" multiline textAlignVertical="top" style={styles.multiline} />
          </View>
        </Card>
        {!!errorMessage && <View accessibilityRole="alert" style={styles.errorSurface}><Text style={styles.errorText}>{errorMessage}</Text></View>}
        <Button loading={saving} disabled={!valid} onPress={() => void create()}>{t('Keep this word')}</Button>
        <PaywallModal context="item-cap" visible={showItemCap} onClose={() => setShowItemCap(false)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.heading}>
        <Text style={styles.entry} accessibilityRole="header">{card?.entry ?? '…'}</Text>
        {!!card?.partOfSpeech && <Text style={styles.caption}>{partOfSpeechLabel(card.partOfSpeech, t)}</Text>}
        {!!card?.createdAt && (
          <Text style={styles.caption}>
            {card.iteration ? t('Kept {date} · seen {count}×', { date: keptOn, count: card.iteration }) : t('Kept {date}', { date: keptOn })}
          </Text>
        )}
      </View>

      {card && (
        <>
          <View style={styles.plate}>
            {card.translations.map((translation, index) => (
              <View key={translation.id ?? index} style={[styles.sense, index > 0 && styles.senseDivider]}>
                <Text style={styles.senseIndex}>{index + 1}</Text>
                <Text style={styles.senseText}>{translation.translation}</Text>
              </View>
            ))}
            {!!card.selectedSense && <Text style={styles.senseNote}>{t('Sense kept: {sense}', { sense: card.selectedSense })}</Text>}
          </View>

          {!!card.publicId && (
            <Pressable accessibilityRole="button" onPress={async () => {
              try {
                await Clipboard.setStringAsync(config.webBaseUrl + '/c/' + card.publicId);
                showNotice({ title: t('Link copied') });
              } catch {
                showNotice({ title: t('Couldn’t copy the link') });
              }
            }} style={({ pressed }) => [styles.share, pressed && { opacity: 0.65 }]}>
              <Text style={styles.link}>{t('Copy card link')}</Text>
              <Text style={styles.caption}>{t('Anyone with the link can see your username, avatar and examples.')}</Text>
            </Pressable>
          )}

          {(!!card.sourceContext || !!card.examples?.length) && (
            <View style={styles.section}>
              <Text style={styles.eyebrow}>{t('Where you met it')}</Text>
              {!!card.sourceContext && <ContextPreview style={styles.context} text={card.sourceContext} entry={card.entry} />}
              {card.examples?.filter((example) => example.example !== card.sourceContext).map((example, index) => (
                <ContextPreview key={example.id ?? index} style={styles.context} text={example.example} entry={card.entry} />
              ))}
            </View>
          )}

          {(card.falseFriend || card.irregularPlural || card.irregularSpelling) && (
            <View style={styles.section}>
              <Text style={styles.eyebrow}>{t('Watch out')}</Text>
              <Text style={styles.caption}>
                {[card.falseFriend && t('false friend'), card.irregularPlural && t('irregular plural'), card.irregularSpelling && t('irregular spelling')].filter(Boolean).join(' · ')}
              </Text>
            </View>
          )}

          <Text style={styles.caption}>{t('Editing senses and translations happens on the web, where there is room for two panes.')}</Text>
          {!!errorMessage && <View accessibilityRole="alert" style={styles.errorSurface}><Text style={styles.errorText}>{errorMessage}</Text></View>}
          {confirmingDelete ? (
            <View style={styles.deleteConfirm}>
              <Text style={styles.deleteTitle}>{t('Remove “{entry}”?', { entry: card.entry })}</Text>
              <Text style={styles.caption}>{t('Its review history goes with it.')}</Text>
              <Button variant="destructive" loading={saving} onPress={() => void confirmRemove()}>{t('Remove')}</Button>
              <Button variant="secondary" disabled={saving} onPress={() => setConfirmingDelete(false)}>{t('Keep it')}</Button>
            </View>
          ) : (
            <Pressable onPress={() => setConfirmingDelete(true)} style={styles.deleteLink}>
              <Text style={styles.deleteText}>{t('Remove this word')}</Text>
            </Pressable>
          )}
        </>
      )}
    </Screen>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  heading: { gap: 6, paddingVertical: 3 },
  share: { minHeight: 44, gap: 4 },
  link: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 15 },
  eyebrow: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24), fontWeight: '600' },
  entry: { color: colors.ink, fontFamily: fonts.serif, fontSize: 28, lineHeight: titleLineHeight(28) },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  fieldGroup: { gap: 7 },
  label: { color: colors.ink, fontWeight: '600', fontSize: 14 },
  multiline: { minHeight: 112, paddingTop: 14 },
  plate: { borderRadius: 16, paddingHorizontal: 18, paddingVertical: 6, backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : { shadowColor: '#000000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }) },
  sense: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  senseDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  senseIndex: { width: 16, color: colors.primary, fontSize: 12, paddingTop: 3 },
  senseText: { flex: 1, color: colors.ink, fontSize: 16, lineHeight: 23 },
  senseNote: { color: colors.metadata, fontSize: 12, paddingBottom: 10 },
  section: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14 },
  context: { color: colors.reader, fontFamily: fonts.serifRegular, fontSize: 15, lineHeight: 23 },
  errorSurface: { borderRadius: 16, padding: 14, backgroundColor: colors.dangerSoft },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  deleteConfirm: { gap: 10, borderRadius: 16, padding: 16, backgroundColor: colors.nested },
  deleteTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  deleteLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  center: { justifyContent: 'center' },
  errorTitle: { color: colors.ink, fontSize: 22, fontWeight: '600' },
}));
