import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { AvatarMark } from '@/components/avatar-mark';
import { Sheet } from '@/components/sheet';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { useChat } from '@/src/chat-client';
import { crestTint } from '@/src/crest';
import { useCrest } from '@/src/crest-context';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, useTheme } from '@/src/theme';

/**
 * Emblem, language, bell, avatar on the page ground over a hairline, like the bar on the web. The language is a
 * pill with its own hue as a dot; it opens only when there is something to switch to, and shows a caret then.
 */
export function AppHeader({
  language,
  onLanguageChange,
}: {
  language: string;
  onLanguageChange?: (language: string) => void;
}) {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const { crestFor } = useCrest();
  const { unreadCount: unreadChats } = useChat();
  const notifications = useQuery({
    queryKey: ['notifications', firebaseUser?.uid],
    queryFn: api.notifications,
    enabled: Boolean(firebaseUser),
  });
  // The bell is the whole discovery path on mobile: chat is not a tab, so a first incoming
  // message has nowhere else to announce itself. One count for everything waiting.
  const waiting = (notifications.data?.filter((item) => !item.readAt).length ?? 0) + unreadChats;
  const [languagesVisible, setLanguagesVisible] = useState(false);
  // Active only: the switcher answers what you are doing now. Set-aside languages live on the profile.
  const learners = profile?.learners.filter((learner) => learner.active) ?? [];
  const crest = crestFor(language);
  const canSwitch = Boolean(onLanguageChange && learners.length > 1);
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.row}>
        <BrandMark size={28} />
        {/* The tap target is 44pt tall around a 32pt pill; the padding is invisible. */}
        <Pressable
          accessibilityRole={canSwitch ? 'button' : 'text'}
          accessibilityLabel={
            canSwitch
              ? t('Current language {name}, switch', { name: languageName(language) })
              : t('Current language {name}', { name: languageName(language) })
          }
          disabled={!canSwitch}
          onPress={() => setLanguagesVisible(true)}
          style={({ pressed }) => [styles.crestTarget, pressed && styles.pressed]}>
          <View style={styles.crest}>
            <View style={[styles.crestDot, { backgroundColor: crest }]} />
            <Text style={styles.crestText}>{languageName(language)}</Text>
            {canSwitch && <Ionicons name="chevron-down" size={13} color={colors.muted} />}
          </View>
        </Pressable>
        <View style={styles.spacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={waiting > 0 ? t('Notifications, {count} waiting', { count: waiting }) : t('Notifications')}
          onPress={() => router.push('/(tabs)/inbox')}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Ionicons
            name={waiting > 0 ? 'notifications' : 'notifications-outline'}
            size={23}
            color={waiting > 0 ? colors.chatMine : colors.muted}
          />
          {waiting > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{waiting > 99 ? '99+' : waiting}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Open settings')}
          onPress={() => router.push('/(tabs)/settings')}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}>
          <AvatarMark avatarUrl={profile?.avatarUrl} username={profile?.username} premium={profile?.premium} size={32} />
        </Pressable>
      </View>
      <Sheet visible={languagesVisible} onClose={() => setLanguagesVisible(false)}>
        <Text style={styles.sheetEyebrow}>{t('Now studying')}</Text>
        <View style={styles.languageList}>
          {learners.map((learner) => {
            const code = learner.language;
            const hue = crestFor(code);
            const selected = code === language;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                key={code}
                onPress={() => {
                  onLanguageChange?.(code);
                  setLanguagesVisible(false);
                }}
                style={[styles.languageRow, selected && { borderColor: hue, backgroundColor: crestTint(hue, isDark ? colors.overlay : colors.canvas) }]}>
                <View style={[styles.languageCode, { borderColor: hue }]}>
                  <Text style={[styles.languageCodeText, { color: hue }]}>{code}</Text>
                </View>
                <Text style={styles.languageName}>{languageName(code)}</Text>
                <Text style={styles.languageLevel}>{learner.selfReportedLevel}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => {
            setLanguagesVisible(false);
            router.push({ pathname: '/(tabs)/settings', params: { tab: 'learning' } });
          }}
          style={styles.manageLanguages}>
          <Ionicons name="add" size={18} color={colors.primary} />
          <Text style={styles.manageLanguagesText}>{t('Add a language')}</Text>
        </Pressable>
      </Sheet>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles((colors) => ({
  safe: { backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.line },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  crestTarget: { minHeight: 44, justifyContent: 'center' },
  crest: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  crestDot: { width: 8, height: 8, borderRadius: 4 },
  crestText: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 13 },
  spacer: { flex: 1 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 6, right: 5, minWidth: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.canvas, borderRadius: 999, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: colors.chatMine },
  badgeText: { color: colors.white, fontFamily: fonts.sansMedium, fontSize: 11 },
  avatar: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  pressed: { opacity: 0.72 },
  sheetEyebrow: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  languageList: { gap: 7 },
  languageRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 13, backgroundColor: colors.surface },
  languageCode: { minWidth: 40, height: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderRadius: 999 },
  languageCodeText: { fontFamily: fonts.sansSemibold, fontSize: 11, letterSpacing: 0.8 },
  languageName: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' },
  languageLevel: { color: colors.metadata, fontSize: 12 },
  manageLanguages: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  manageLanguagesText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
}));
