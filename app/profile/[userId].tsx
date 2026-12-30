import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingMark } from '@/components/loading-mark';
import { Button } from '@/components/ui';
import { AvatarMark } from '@/components/avatar-mark';
import { ShareIcon } from '@/components/share-icon';
import { api } from '@/src/api';
import { channelTypes, privateChannelId } from '@/src/chat';
import { chatUnavailableCopy, useChat } from '@/src/chat-client';
import { config } from '@/src/config';
import { useNotice } from '@/src/notice-context';
import { languageName } from '@/src/languages';
import { reportUser } from '@/src/moderation';
import { createThemedStyles, fonts, titleLineHeight, shadows, useTheme } from '@/src/theme';
import type { RelationshipAction, UserProfile } from '@/src/types';

export default function UserProfileScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { userId = '' } = useLocalSearchParams<{ userId: string }>();
  const queryClient = useQueryClient();
  const showNotice = useNotice();
  const chat = useChat();
  const profile = useQuery({ queryKey: ['profile', userId], queryFn: () => api.userProfile(userId), enabled: Boolean(userId) });
  const relationship = useMutation({
    mutationFn: ({ id, action }: { id: string; action: RelationshipAction }) => api.manageRelationship(id, action),
    onSuccess: async () => {
      await profile.refetch();
      await queryClient.invalidateQueries({ queryKey: ['relationships'] });
    },
  });
  const request = useMutation({ mutationFn: () => api.requestFriendship(userId), onSuccess: () => profile.refetch() });

  function manage(action: RelationshipAction) {
    if (!profile.data?.relationshipId) return;
    relationship.mutate({ id: profile.data.relationshipId, action });
  }

  if (profile.isLoading) return <SafeAreaView style={styles.center}><LoadingMark size={48} accessibilityLabel={t('Loading reader…')} /></SafeAreaView>;
  if (profile.isPaused && !profile.data) return <SafeAreaView style={styles.center}><Text style={styles.meta}>{t('You’re offline.')}</Text></SafeAreaView>;
  if (profile.isError || !profile.data) return (
    <SafeAreaView style={styles.center}>
      <Ionicons name="person-outline" size={42} color={colors.primary} />
      <Text style={styles.title}>{t('Profile unavailable')}</Text>
      <Text style={styles.copy}>{profile.error instanceof Error ? profile.error.message : t('This profile could not be opened.')}</Text>
      <Button onPress={() => profile.refetch()}>{t('Try again')}</Button>
    </SafeAreaView>
  );

  const user = profile.data;
  // A DM is addressed by the friendship, so it only exists once the two of you are friends.
  const friendshipId = user.relationshipStatus === 'FRIENDS' ? user.relationshipId : null;
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Avatar profile={user} />
          <View style={styles.identity}>
            <View style={styles.nameRow}>
              <Text style={styles.title}>@{user.username}</Text>
            </View>
            <Text style={styles.meta}>{joinedCopy(user.registeredAt, t)}</Text>
          </View>

          {user.hidden ? (
            <View style={styles.privateBlock}>
              <Ionicons name="lock-closed-outline" size={24} color={colors.primary} />
              <Text style={styles.subtitle}>{t('This reader keeps their profile private')}</Text>
              <Text style={styles.copy}>{t('Their learning languages and interests are visible to friends.')}</Text>
            </View>
          ) : (
            <>
              {!!user.fluentLangs?.length && <ProfileSection label={t('Speaks')}><Text style={styles.value}>{user.fluentLangs.map(languageName).join(', ')}</Text></ProfileSection>}
              {!!user.targetLangs?.length && (
                <ProfileSection label={t('Learning')}>
                  <View style={styles.chips}>{user.targetLangs.map((target) => <View key={target.language} style={styles.chip}><Text style={styles.chipText}>{languageName(target.language)} · {target.cefrLevel}</Text></View>)}</View>
                </ProfileSection>
              )}
              {!!user.interests?.length && (
                <ProfileSection label={t('Likes')}><View style={styles.chips}>{user.interests.map((interest) => <View key={interest} style={styles.neutralChip}><Text style={styles.neutralChipText}>{interest}</Text></View>)}</View></ProfileSection>
              )}
            </>
          )}

          <View style={styles.actions}>
            {user.relationshipStatus === 'STRANGER' && user.acceptsRequests !== false && <Button loading={request.isPending} onPress={() => request.mutate()}>{t('Add friend')}</Button>}
            {user.relationshipStatus === 'PENDING_INCOMING' && <><Button loading={relationship.isPending} onPress={() => manage('ACCEPT')}>{t('Accept request')}</Button><Button variant="secondary" onPress={() => manage('REJECT')}>{t('Decline')}</Button></>}
            {user.relationshipStatus === 'PENDING_OUTGOING' && <Button variant="secondary" onPress={() => manage('CANCEL')}>{t('Cancel request')}</Button>}
            {!!friendshipId && (
              <Button
                onPress={() =>
                  router.push({
                    pathname: '/chat/[type]/[id]',
                    params: {
                      type: channelTypes.private,
                      id: privateChannelId(friendshipId),
                      recipientId: user.id,
                      title: user.username,
                    },
                  })
                }>
                {t('Message')}
              </Button>
            )}
            {user.relationshipStatus === 'FRIENDS' && <Button variant="secondary" onPress={() => manage('UNFRIEND')}>{t('Remove friend')}</Button>}
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                try {
                  await Share.share({ message: `${config.webBaseUrl}/users/${encodeURIComponent(user.username)}` });
                } catch {
                  showNotice({ title: t('Could not share profile'), message: t('Try again.'), tone: 'error' });
                }
              }}
              style={styles.share}>
              <ShareIcon />
              <Text style={styles.shareText}>{t('Share profile')}</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={() => Alert.alert(t('Report this reader?'), t('Their profile goes to the Almonium team for review. They are not told.'), [
            { text: t('Cancel'), style: 'cancel' },
            {
              text: t('Report'),
              style: 'destructive',
              onPress: async () => {
                if (!chat.client) {
                  showNotice({ title: t('Could not report reader'), message: chatUnavailableCopy(chat.status, chat.error), tone: 'error' });
                  return;
                }
                try {
                  await reportUser(chat.client, user.id);
                  showNotice({ title: t('Reported'), message: t('Thank you. We will take a look.'), tone: 'success' });
                } catch (error) {
                  showNotice({ title: t('Could not report reader'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' });
                }
              },
            },
          ])}
          style={styles.blockAction}>
          <Text style={styles.reportText}>{t('Report reader')}</Text>
        </Pressable>
        {user.relationshipStatus !== 'BLOCKED' && (
          <Pressable
            onPress={() => Alert.alert(t('Block this reader?'), t('They will no longer be able to find or contact you.'), [
              { text: t('Cancel'), style: 'cancel' },
              {
                text: t('Block'),
                style: 'destructive',
                onPress: async () => {
                  try {
                    await api.blockUser(user.id);
                    await profile.refetch();
                  } catch (error) {
                    showNotice({ title: t('Could not block reader'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' });
                  }
                },
              },
            ])}
            style={styles.blockAction}>
            <Text style={styles.blockText}>{t('Block reader')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Avatar({ profile }: { profile: UserProfile }) {
  return <AvatarMark avatarUrl={profile.avatarUrl} username={profile.username} premium={profile.premium} size={92} />;
}

function ProfileSection({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.section}><Text style={styles.eyebrow}>{label}</Text>{children}</View>;
}

function joinedCopy(value: string, t: TFunction) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('Joined recently')
    : t('Joined {month}', { month: date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) });
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 20, paddingBottom: 38, gap: 13 },
  center: { flex: 1, padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.canvas },
  card: { alignItems: 'center', gap: 18, borderRadius: 16, padding: 24, backgroundColor: colors.surface, ...shadows.card },
  identity: { alignItems: 'center', gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24), fontWeight: '600', textAlign: 'center' },
  subtitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 19, lineHeight: titleLineHeight(19), fontWeight: '600', textAlign: 'center' },
  meta: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  value: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  privateBlock: { alignItems: 'center', gap: 8, borderRadius: 18, padding: 17, backgroundColor: colors.canvas },
  section: { width: '100%', gap: 9, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16 },
  eyebrow: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: 16, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: colors.accentSoft },
  chipText: { color: colors.primaryDark, fontSize: 12, fontWeight: '600' },
  neutralChip: { borderRadius: 16, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderColor: colors.line },
  neutralChipText: { color: colors.ink, fontSize: 12, fontWeight: '500' },
  actions: { width: '100%', gap: 9 },
  share: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  shareText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  blockAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  blockText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  reportText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
}));
