import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarMark } from '@/components/avatar-mark';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { channelTypes, privateChannelId } from '@/src/chat';
import { msg } from '@/src/i18n';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { PublicUserSummary, RelatedUserSummary, RelationshipAction } from '@/src/types';

type Section = 'friends' | 'requests' | 'blocked';

const sectionLabels: Record<Section, string> = {
  friends: msg('Friends'),
  requests: msg('Requests'),
  blocked: msg('Blocked'),
};

export default function PeopleScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser } = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Section>('friends');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const friends = useQuery({ queryKey: ['relationships', 'friends', firebaseUser?.uid], queryFn: api.friends, enabled: Boolean(firebaseUser) });
  const incoming = useQuery({ queryKey: ['relationships', 'incoming', firebaseUser?.uid], queryFn: api.receivedFriendRequests, enabled: Boolean(firebaseUser) });
  const outgoing = useQuery({ queryKey: ['relationships', 'outgoing', firebaseUser?.uid], queryFn: api.sentFriendRequests, enabled: Boolean(firebaseUser) });
  const blocked = useQuery({ queryKey: ['relationships', 'blocked', firebaseUser?.uid], queryFn: api.blockedUsers, enabled: Boolean(firebaseUser) });
  const results = useQuery({
    queryKey: ['relationships', 'search', submittedSearch],
    queryFn: () => api.searchUsers(submittedSearch),
    enabled: submittedSearch.length >= 3,
  });
  const mutate = useMutation({
    mutationFn: ({ relationshipId, action }: { relationshipId: string; action: RelationshipAction }) => api.manageRelationship(relationshipId, action),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['relationships'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const data: RelatedUserSummary[] =
    section === 'friends' ? friends.data ?? [] :
      section === 'blocked' ? blocked.data ?? [] : [...(incoming.data ?? []), ...(outgoing.data ?? [])];
  const activeQuery = section === 'friends' ? friends : section === 'blocked' ? blocked : incoming;
  const requestCount = (incoming.data?.length ?? 0) + (outgoing.data?.length ?? 0);

  function action(user: RelatedUserSummary, value: RelationshipAction) {
    mutate.mutate({ relationshipId: user.relationshipId, action: value });
  }

  function confirmRemove(user: RelatedUserSummary) {
    Alert.alert(`@${user.username}`, undefined, [
      { text: t('Remove friend'), style: 'destructive', onPress: () => action(user, 'UNFRIEND') },
      { text: t('Cancel'), style: 'cancel' },
    ]);
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <FlatList
        data={data}
        keyExtractor={(item) => `${item.relationshipId}-${item.id}`}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Pressable onPress={() => router.back()} accessibilityLabel={t('Go back')} hitSlop={8} style={styles.back}>
                <Ionicons name="chevron-back" size={24} color={colors.ink} />
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>{t('People')}</Text>
            </View>
            <View style={styles.tabs}>
              {(['friends', 'requests', 'blocked'] as const).map((item) => (
                <Pressable key={item} onPress={() => setSection(item)} style={[styles.tab, section === item && styles.tabActive]}>
                  <Text style={[styles.tabText, section === item && styles.tabTextActive]}>
                    {item === 'requests' && requestCount ? t('Requests {count}', { count: requestCount }) : t(sectionLabels[item])}
                  </Text>
                </Pressable>
              ))}
            </View>
            {section === 'friends' && (
              <View style={styles.searchBlock}>
                <View style={styles.searchRow}>
                  <Ionicons name="search" size={19} color={colors.muted} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    onSubmitEditing={() => setSubmittedSearch(search.trim())}
                    accessibilityLabel={t('Find someone by @handle')}
                    placeholder={width / fontScale < 360 ? t('Username') : t('Find someone by @handle')}
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    returnKeyType="search"
                    style={styles.searchInput}
                  />
                  <Pressable onPress={() => setSubmittedSearch(search.trim())} disabled={search.trim().length < 3}>
                    <Text style={[styles.searchAction, search.trim().length < 3 && styles.searchDisabled]}>{t('Search')}</Text>
                  </Pressable>
                </View>
                {submittedSearch.length >= 3 && (
                  <View style={styles.results}>
                    {results.isPaused && !results.data ? <Text style={styles.emptyCopy}>{t('You’re offline.')}</Text> :
                      results.isLoading ? <ActivityIndicator color={colors.primary} /> :
                      results.data?.length ? results.data.map((user) => <SearchResult key={user.id} user={user} />) :
                        <Text style={styles.emptyCopy}>{t('No reader matched @{handle}.', { handle: submittedSearch })}</Text>}
                  </View>
                )}
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.personRow}>
            <Pressable style={styles.identity} onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: item.id } })}>
              <Avatar user={item} />
              <View style={styles.personCopy}>
                <Text style={styles.username}>@{item.username}</Text>
                {section === 'requests' && <Text style={styles.relationship}>{t(relationshipCopy(item))}</Text>}
              </View>
            </Pressable>
            <View style={styles.actions}>
              {item.relationshipStatus === 'PENDING_INCOMING' && <><SmallAction label={t('Accept')} primary onPress={() => action(item, 'ACCEPT')} /><SmallAction label={t('Decline')} onPress={() => action(item, 'REJECT')} /></>}
              {item.relationshipStatus === 'PENDING_OUTGOING' && <SmallAction label={t('Cancel')} onPress={() => action(item, 'CANCEL')} />}
              {item.relationshipStatus === 'FRIENDS' && <>
                <IconAction icon="chatbubble-outline" label={t('Message @{username}', { username: item.username })} onPress={() => openPrivateChat(item)} />
                <IconAction icon="ellipsis-horizontal" label={t('More for @{username}', { username: item.username })} onPress={() => confirmRemove(item)} />
              </>}
              {item.relationshipStatus === 'BLOCKED' && <SmallAction label={t('Unblock')} onPress={() => action(item, 'UNBLOCK')} />}
            </View>
          </View>
        )}
        ListEmptyComponent={activeQuery.isPaused && !activeQuery.data ?
          <View style={styles.empty}><Text style={styles.emptyTitle}>{t('You’re offline.')}</Text></View> :
          activeQuery.isLoading ? <ActivityIndicator style={styles.loader} color={colors.primary} /> : (
          <View style={styles.empty}>
            <Ionicons name={section === 'blocked' ? 'shield-outline' : 'people-outline'} size={40} color={colors.primary} />
            <Text style={styles.emptyTitle}>{section === 'friends' ? t('No friends here yet') : section === 'requests' ? t('No open requests') : t('Nobody is blocked')}</Text>
            <Text style={styles.emptyCopy}>{section === 'friends' ? t('Search by handle to find another reader.') : t('This list will update when something changes.')}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function SearchResult({ user }: { user: PublicUserSummary }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const queryClient = useQueryClient();
  const request = useMutation({
    mutationFn: () => api.requestFriendship(user.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['relationships'] }),
  });
  return (
    <View style={styles.resultRow}>
      <Pressable style={styles.identity} onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: user.id } })}>
        <Avatar user={user} />
        <Text style={styles.username}>@{user.username}</Text>
      </Pressable>
      <SmallAction label={request.isSuccess ? t('Asked') : t('Add')} primary={!request.isSuccess} disabled={request.isPending || request.isSuccess} onPress={() => request.mutate()} />
    </View>
  );
}

function Avatar({ user }: { user: PublicUserSummary }) {
  // Ring, not star, beside other people: the tier shows where someone else is looking.
  return <AvatarMark avatarUrl={user.avatarUrl} username={user.username} premium={user.premium} size={40} ring={user.premium ? 'member' : undefined} />;
}

function IconAction({ icon, label, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress(): void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}><Ionicons name={icon} size={20} color={colors.primary} /></Pressable>;
}

function SmallAction({ label, primary = false, disabled = false, onPress }: { label: string; primary?: boolean; disabled?: boolean; onPress(): void }) {
  const styles = useStyles();
  return <Pressable accessibilityRole="button" disabled={disabled} hitSlop={4} onPress={onPress} style={[styles.smallAction, primary && styles.smallActionPrimary]}><Text style={[styles.smallActionText, primary && styles.smallActionTextPrimary]}>{label}</Text></Pressable>;
}

/**
 * A DM is addressed by the friendship it belongs to, so both sides open the same room. The
 * recipient rides along because opening the chat is also what creates it the first time.
 */
function openPrivateChat(user: RelatedUserSummary) {
  router.push({
    pathname: '/chat/[type]/[id]',
    params: {
      type: channelTypes.private,
      id: privateChannelId(user.relationshipId),
      recipientId: user.id,
      title: user.username,
    },
  });
}

function relationshipCopy(user: RelatedUserSummary) {
  if (user.relationshipStatus === 'FRIENDS') return msg('Friend');
  if (user.relationshipStatus === 'PENDING_INCOMING') return msg('Wants to be friends');
  if (user.relationshipStatus === 'PENDING_OUTGOING') return msg('You asked');
  if (user.relationshipStatus === 'BLOCKED') return msg('Blocked');
  return msg('Reader');
}

const useStyles = createThemedStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.canvas },
  list: { flexGrow: 1, padding: 16, paddingBottom: 36, backgroundColor: colors.canvas },
  header: { gap: 12, paddingBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -12 },
  title: { flex: 1, color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26) },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, justifyContent: 'space-between' },
  tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 14 },
  tabTextActive: { color: colors.primary, fontFamily: fonts.sansSemibold },
  searchBlock: { gap: 9 },
  searchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 15, backgroundColor: colors.surface },
  searchInput: { flex: 1, color: colors.ink, fontSize: 15, paddingVertical: 0 },
  searchAction: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  searchDisabled: { color: colors.disabledText },
  results: { paddingBottom: 6 },
  resultRow: { minHeight: 60, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  personRow: { minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  identity: { flex: 1, minWidth: '60%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  personCopy: { flex: 1, gap: 1 },
  username: { flexShrink: 1, color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 15 },
  relationship: { color: colors.muted, fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: 'auto', gap: 6 },
  iconAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  smallAction: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14 },
  smallActionPrimary: { backgroundColor: colors.action, borderColor: colors.action },
  smallActionText: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 13 },
  smallActionTextPrimary: { color: colors.onPrimary },
  loader: { marginTop: 50 },
  empty: { minHeight: 310, alignItems: 'center', justifyContent: 'center', gap: 9, padding: 24 },
  emptyTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, fontWeight: '600', textAlign: 'center' },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
}));
