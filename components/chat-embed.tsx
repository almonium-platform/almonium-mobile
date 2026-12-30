import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { api } from '@/src/api';
import type { ChatEmbed } from '@/src/chat-embed';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { BookDetails } from '@/src/types';

export function openEmbed(link: ChatEmbed) {
  if (link.kind === 'card') return router.push({ pathname: '/c/[id]', params: { id: link.id } });
  if (link.kind === 'deck') return router.push({ pathname: '/d/[id]', params: { id: link.id } });
  return Linking.openURL(link.url);
}

interface Preview {
  title: string;
  detail?: string;
  language?: string;
  book?: BookDetails;
}

export function ChatPreview({ link }: { link: ChatEmbed }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const [failed, setFailed] = useState<string>();
  const labels = {
    card: t('Shared card'), deck: t('Shared deck'), game: t('Game invite'),
    word: t('Dictionary'), sense: t('Meaning'), book: t('Book'),
  };
  const { kind, id, picture } = link;
  const preview = useQuery<Preview>({
    queryKey: ['chat-preview', kind, id, i18n.language],
    retry: false,
    gcTime: 0,
    enabled: !picture,
    queryFn: async () => {
      switch (kind) {
        case 'card': {
          const { word, language } = await api.publicSharedCard(id);
          return { title: word.entry, language, detail: word.selectedSense || word.translations.join(' · ') };
        }
        case 'deck': {
          const deck = await api.publicSharedDeck(id);
          if (deck.status !== 'ACTIVE') return { title: t('This deck is no longer shared') };
          return {
            title: deck.title ?? labels.deck, language: deck.language ?? undefined,
            detail: deck.words.slice(0, 4).map((word) => word.entry).join(' · ') + (deck.words.length > 4 ? ' …' : ''),
          };
        }
        case 'book': {
          const book = await api.publicBook(id);
          return { title: book.title, detail: book.author, language: book.language, book };
        }
        case 'game': {
          const room = await api.cardgameRoom(id);
          const detail = room.status === 'FINISHED' ? t('Game over') : room.status === 'ACTIVE' ? t('In progress')
            : t('{taken} of {seats} seats taken', { taken: room.players.length, seats: room.seats });
          return { title: t('Forbidden Library'), detail };
        }
        default:
          return { title: id };
      }
    },
  });
  const data = preview.data;
  const language = link.language ?? data?.language;
  const title = picture ? (failed === picture ? id : '') : preview.isError ? t('Preview unavailable') : data?.title;
  return (
    <View style={styles.frame}>
      {!!picture && failed !== picture && (
        <Image accessibilityLabel={id} style={styles.picture} source={{ uri: picture }} onError={() => setFailed(picture)} />
      )}
      <View style={styles.body}>
        {data?.book && <BookCover {...data.book} width={44} height={66} />}
        <View style={styles.copy}>
          <Text style={styles.label}>{labels[kind]}{language ? ' · ' + language : ''}</Text>
          {!!title && <Text numberOfLines={2} style={styles.title}>{title}</Text>}
          {!!data?.detail && <Text numberOfLines={2} style={styles.detail}>{data.detail}</Text>}
        </View>
        <Ionicons name="arrow-forward" color={colors.primary} size={17} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  frame: { width: 260, maxWidth: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
  picture: { width: '100%', aspectRatio: 1200 / 630 },
  body: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10, minHeight: 46 },
  copy: { flex: 1, gap: 3 },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 12 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 18, lineHeight: titleLineHeight(18) },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 19 },
}));
