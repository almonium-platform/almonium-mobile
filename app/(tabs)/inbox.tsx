import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Button } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { useChat } from '@/src/chat-client';
import { relativeTime } from '@/src/card-utils';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { AppNotification, NotificationType } from '@/src/types';

const iconForType: Record<NotificationType, keyof typeof Ionicons.glyphMap> = {
  FRIENDSHIP_REQUESTED: 'person-add-outline',
  FRIENDSHIP_ACCEPTED: 'people-outline',
  TRANSLATION_ORDER_COMPLETED: 'book-outline',
  AUTHOR_BOOK_PUBLISHED: 'book-outline',
  BOOK_IMPORT_READY: 'document-text-outline',
  BOOK_IMPORT_FAILED: 'document-text-outline',
};

export default function InboxScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['notifications', firebaseUser?.uid],
    queryFn: api.notifications,
    enabled: Boolean(firebaseUser),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications', firebaseUser?.uid] });
  const readMutation = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      read ? api.markNotificationRead(id) : api.markNotificationUnread(id),
    onSuccess: refresh,
  });
  const allReadMutation = useMutation({
    mutationFn: api.markAllNotificationsRead,
    onSuccess: refresh,
  });
  const deleteMutation = useMutation({
    mutationFn: api.deleteNotification,
    onSuccess: refresh,
  });
  const relationshipMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'ACCEPT' | 'REJECT' }) =>
      api.manageRelationship(id, action),
    onSuccess: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['relationships'] });
    },
  });
  const unread = query.data?.filter((item) => !item.readAt).length ?? 0;
  const { unreadCount: unreadChats } = useChat();
  const orders = useQuery({ queryKey: ['translation-orders', firebaseUser?.uid], queryFn: api.translationOrders, enabled: Boolean(firebaseUser) });
  const openOrders = (orders.data ?? []).filter((order) => order.status !== 'DECLINED');
  const withdrawMutation = useMutation({
    mutationFn: ({ bookId, language }: { bookId: string; language: string }) => api.withdrawTranslation(bookId, language),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['translation-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['translation-quota'] }),
    ]),
  });

  function openNotification(notification: AppNotification) {
    if (notification.type === 'AUTHOR_BOOK_PUBLISHED' && notification.referenceId) {
      if (!notification.readAt) readMutation.mutate({ id: notification.id, read: true });
      router.push({ pathname: '/book/[bookId]', params: { bookId: notification.referenceId } });
      return;
    }
    readMutation.mutate({ id: notification.id, read: !notification.readAt });
  }

  function confirmDelete(notification: AppNotification) {
    Alert.alert(t('Delete notification?'), notification.title, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => deleteMutation.mutate(notification.id),
      },
    ]);
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <FlatList
        data={query.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <Text accessibilityRole="header" style={styles.hero}>{t('Inbox')}</Text>
              {unread > 0 && (
                <Pressable
                  disabled={allReadMutation.isPending}
                  onPress={() => allReadMutation.mutate()}
                  style={styles.markAll}>
                  <Text style={styles.markAllText}>{t('Mark all read')}</Text>
                </Pressable>
              )}
            </View>
            {/* The bell counts waiting messages, so its destination has to lead to them. */}
            {unreadChats > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/chat')}
                style={({ pressed }) => [styles.messagesRow, pressed && styles.pressed]}>
                <View style={styles.icon}><Ionicons name="chatbubbles-outline" size={20} color={colors.primary} /></View>
                <View style={styles.copy}>
                  <Text style={styles.title}>{t('Messages')}</Text>
                  <Text style={styles.message}>
                    {t('{count, plural, one {# unread in Chats} other {# unread in Chats}}', { count: unreadChats })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color={colors.muted} />
              </Pressable>
            )}
            {/* The list carries two states only: asked and ready. A declined request disappears quietly. */}
            {openOrders.length > 0 && (
              <View style={styles.requests}>
                <Text style={styles.requestsLabel}>{t('Your requests')}</Text>
                {openOrders.map((order) => (
                  <View key={order.id} style={styles.requestRow}>
                    <View style={styles.copy}>
                      <Text style={styles.title}>{order.bookTitle} → {languageName(order.language)}</Text>
                      <Text style={styles.message}>
                        {order.status === 'READY' ? t('Ready') : order.paid ? t('Paid, being made') : t('Asked {date}', { date: new Date(order.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })}
                      </Text>
                    </View>
                    {order.status === 'READY' && order.fulfilledBookId ? (
                      <Pressable
                        onPress={() => router.push({ pathname: '/reader/[bookId]', params: { bookId: order.fulfilledBookId!, title: order.bookTitle, parallel: order.language } })}
                        style={styles.acceptAction}>
                        <Text style={styles.acceptText}>{t('Read')}</Text>
                      </Pressable>
                    ) : order.paid ? null : (
                      <Pressable disabled={withdrawMutation.isPending} onPress={() => withdrawMutation.mutate({ bookId: order.bookId, language: order.language })} hitSlop={8}>
                        <Text style={styles.profileLink}>{t('Withdraw')}</Text>
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}
            {query.isError && query.data && (
              <Text style={styles.offline}>{t('Showing saved notifications. Reconnect to refresh.')}</Text>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openNotification(item)}
            onLongPress={() => confirmDelete(item)}
            accessibilityHint={item.readAt ? t('Marks it unread. Hold to delete.') : t('Marks it read. Hold to delete.')}
            style={({ pressed }) => [
              styles.notification,
              pressed && styles.pressed,
            ]}>
            <View style={styles.icon}>
              <Ionicons
                name={iconForType[item.type] ?? 'notifications-outline'}
                size={20}
                color={item.readAt ? colors.muted : colors.primary}
              />
            </View>
            <View style={styles.copy}>
              <View style={styles.titleRow}>
                <Text style={[styles.title, item.readAt && styles.titleRead]} numberOfLines={2}>{calmText(item.title)}</Text>
                {!item.readAt && <View accessibilityLabel={t('Unread')} style={styles.dot} />}
                <Text style={styles.time}>{relativeTime(item.createdAt)}</Text>
              </View>
              {!!item.message && <Text style={styles.message}>{calmText(item.message)}</Text>}
              {item.type === 'FRIENDSHIP_REQUESTED' && item.referenceId && !item.readAt && (
                <View style={styles.friendActions}>
                  <Pressable
                    onPress={() => relationshipMutation.mutate({ id: item.referenceId!, action: 'ACCEPT' })}
                    style={styles.acceptAction}>
                    <Text style={styles.acceptText}>{t('Accept')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => relationshipMutation.mutate({ id: item.referenceId!, action: 'REJECT' })}
                    style={styles.declineAction}>
                    <Text style={styles.declineText}>{t('Decline')}</Text>
                  </Pressable>
                  {item.senderId && (
                    <Pressable onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: item.senderId! } })}>
                      <Text style={styles.profileLink}>{t('Profile')}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={query.isPaused && !query.data ?
          <View style={styles.empty}><Text style={styles.emptyTitle}>{t('You’re offline.')}</Text></View> :
          <View style={styles.empty}>
            <Ionicons
              name={query.isError ? 'cloud-offline-outline' : 'notifications-off-outline'}
              size={43}
              color={colors.primary}
            />
            <Text style={styles.emptyTitle}>
              {query.isError ? t('Inbox unavailable') : t('All quiet for now')}
            </Text>
            <Text style={styles.emptyText}>
              {query.isError
                ? query.error instanceof Error ? query.error.message : t('Check your connection.')
                : t('New friendship and translation updates will appear here.')}
            </Text>
            {query.isError && <Button onPress={() => query.refetch()}>{t('Try again')}</Button>}
          </View>
      }
    />
    </SafeAreaView>
  );
}

function calmText(value: string) {
  return value.replace(/!+/g, '').trim();
}

const useStyles = createThemedStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.canvas },
  list: { flexGrow: 1, padding: 16, paddingBottom: 36, backgroundColor: colors.canvas },
  header: { gap: 10, paddingBottom: 6 },
  headerRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  hero: { flex: 1, color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26) },
  markAll: { minHeight: 44, justifyContent: 'center' },
  markAllText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  requests: { paddingTop: 6 },
  requestsLabel: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, paddingBottom: 6 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 12 },
  offline: { color: colors.primaryDark, fontSize: 12, fontWeight: '600', backgroundColor: colors.accentSoft, borderRadius: 10, padding: 10 },
  notification: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border },
  messagesRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  icon: { width: 24, alignItems: 'center', paddingTop: 1 },
  copy: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' },
  titleRead: { fontFamily: fonts.sans },
  time: { color: colors.muted, fontSize: 12 },
  message: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  friendActions: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 4 },
  acceptAction: { minHeight: 40, justifyContent: 'center', borderRadius: 20, paddingHorizontal: 13, backgroundColor: colors.action },
  acceptText: { color: colors.onPrimary, fontSize: 12, fontWeight: '600' },
  declineAction: { minHeight: 40, justifyContent: 'center', borderRadius: 20, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line },
  declineText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  profileLink: { color: colors.primary, fontSize: 12, fontWeight: '600', paddingHorizontal: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, },
  pressed: { opacity: 0.78 },
  empty: { flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyTitle: { color: colors.ink, fontWeight: '600', fontSize: 20 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 300 },
}));
