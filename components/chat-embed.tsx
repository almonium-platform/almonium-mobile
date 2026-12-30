import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { GameInviteArt } from '@/components/game-invite-art';
import { api } from '@/src/api';
import type { ChatEmbed } from '@/src/chat-embed';
import { bookHook } from '@/src/book-pitch';
import { partOfSpeechLabel } from '@/src/entry-shape';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, serifLineHeight, titleLineHeight, useTheme } from '@/src/theme';
import { translationLine } from '@/src/translation-line';
import type { BookDetails, SharedWord } from '@/src/types';

export function openEmbed(link: ChatEmbed) {
  if (link.kind === 'card') return router.push({ pathname: '/c/[id]', params: { id: link.id } });
  if (link.kind === 'deck') return router.push({ pathname: '/d/[id]', params: { id: link.id } });
  return Linking.openURL(link.url);
}

interface Preview {
  title: string;
  detail?: string;
  label?: string;
  badge?: string;
  example?: string;
  sample?: { entry: string; meaning: string }[];
  game?: { status: string; seats: boolean[] };
  book?: BookDetails;
}

function meaning(word: SharedWord) {
  return word.translations.length ? translationLine(word.translations) : word.selectedSense?.trim().replace(/^\d+:\s+/, '') ?? '';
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
          return {
            title: word.entry, label: languageName(language), badge: partOfSpeechLabel(word.partOfSpeech, t),
            detail: meaning(word), example: word.examples.find(item => item.example.trim())?.example ?? word.sourceContext ?? undefined,
          };
        }
        case 'deck': {
          const deck = await api.publicSharedDeck(id);
          if (deck.status !== 'ACTIVE') return { title: t('This deck is no longer shared') };
          return {
            title: deck.title ?? labels.deck, label: deck.language ? languageName(deck.language) : labels.deck,
            badge: t('{count, plural, one {# word} other {# words}}', { count: deck.words.length }),
            sample: deck.words.slice(0, 3).map(word => ({ entry: word.entry, meaning: meaning(word) })),
          };
        }
        case 'book': {
          const book = await api.publicBook(id);
          return { title: book.title, book };
        }
        case 'game': {
          const room = await api.cardgameRoom(id);
          const status = room.status === 'FINISHED' ? t('Game over') : room.status === 'ACTIVE' ? t('In progress')
            : t('{taken} of {seats} seats taken', { taken: room.players.length, seats: room.seats });
          const seats = room.status === 'LOBBY' ? Array.from({ length: room.seats }, (_, i) => i < room.players.length) : [];
          return { title: t('Forbidden Library'), label: labels.game, game: { status, seats } };
        }
        default:
          return { title: id };
      }
    },
  });
  const data = preview.data;
  if (data?.book || data?.label) return <RichPreview data={data} kind={kind} description={labels[kind]} />;
  const language = link.language;
  const title = picture ? (failed === picture ? id : '') : preview.isError ? t('Preview unavailable') : data?.title;
  return (
    <View style={styles.frame}>
      {!!picture && failed !== picture && (
        <Image accessibilityLabel={id} style={styles.picture} source={{ uri: picture }} onError={() => setFailed(picture)} />
      )}
      <View style={styles.body}>
        <View style={styles.copy}>
          <Text style={styles.label}>{labels[kind]}{language ? ' · ' + language : ''}</Text>
          {!!title && <Text numberOfLines={2} style={styles.title}>{title}</Text>}
        </View>
        <Ionicons name="arrow-forward" color={colors.primary} size={17} />
      </View>
    </View>
  );
}

function RichPreview({ data, kind, description }: {
  data: Preview; kind: ChatEmbed['kind']; description: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { book, game, sample } = data;
  const label = book ? languageName(book.language) : data.label;
  const badge = book && !book.levelProvisional ? book.cefrLevel : data.badge;
  const detail = book ? book.author : data.detail;
  const hook = book ? bookHook(book) : data.example;
  return (
    <View style={[styles.frame, styles.rich]}>
      <View style={book ? styles.body : styles.richBody}>
        {!!book && (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <BookCover {...book} width={72} height={108} />
          </View>
        )}
        {!!game && <GameInviteArt />}
        <View style={styles.copy}>
          <View style={styles.edition}>
            {(kind === 'card' || kind === 'deck') && <Ionicons name={kind === 'card' ? 'bookmark-outline' : 'layers-outline'}
              accessibilityLabel={description} color={colors.primary} size={15} />}
            <Text style={styles.label}>{label}</Text>
            {!!badge && <Text style={styles.level}>{badge}</Text>}
            <Ionicons name="arrow-up-outline" style={styles.arrow} color={colors.primary} size={16} />
          </View>
          <Text numberOfLines={3} style={kind === 'card' ? styles.headword : styles.title}>{book?.title ?? data.title}</Text>
          {!!detail && <Text numberOfLines={2} style={styles.detail}>{detail}</Text>}
        </View>
      </View>
      {!!hook && <Text numberOfLines={book ? undefined : 3} style={styles.hook}>{hook}</Text>}
      {!!sample?.length && (
        <View style={[styles.footer, styles.sample]}>
          {sample.map((word, i) => (
            <View key={i} style={[styles.pair, i > 0 && styles.divider]}>
              <Text numberOfLines={1} style={styles.entry}>{word.entry}</Text>
              {!!word.meaning && <Text numberOfLines={1} style={styles.translation}>{word.meaning}</Text>}
            </View>
          ))}
        </View>
      )}
      {!!game && (
        <View style={[styles.footer, styles.status]}>
          {!!game.seats.length && (
            <View style={styles.seats} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {game.seats.map((taken, i) => <View key={i} style={[styles.seat, taken && styles.taken]} />)}
            </View>
          )}
          <Text style={styles.statusText}>{game.status}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  frame: { width: 260, maxWidth: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
  rich: { width: 300 },
  richBody: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14 },
  headword: { color: colors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24) },
  footer: { backgroundColor: colors.nested, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 14 },
  sample: { paddingVertical: 4 },
  pair: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, paddingVertical: 6 },
  divider: { borderTopColor: colors.line, borderTopWidth: 1 },
  entry: { flexShrink: 1, color: colors.ink, fontFamily: fonts.serif, fontSize: 14, lineHeight: serifLineHeight(14) },
  translation: { maxWidth: '52%', color: colors.muted, fontSize: 13, lineHeight: 19 },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8, paddingVertical: 11 },
  statusText: { fontFamily: fonts.sansMedium, color: colors.ink, fontSize: 13 },
  seats: { flexDirection: 'row', gap: 4 },
  seat: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary },
  taken: { backgroundColor: colors.primary, borderStyle: 'solid' },
  edition: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 4 },
  level: { fontFamily: fonts.sansMedium, color: colors.primary, fontSize: 11, backgroundColor: colors.accentSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 12, overflow: 'hidden' },
  arrow: { marginLeft: 'auto', transform: [{ rotate: '45deg' }] },
  hook: { color: colors.ink, fontFamily: fonts.serifItalic, fontSize: 14, lineHeight: serifLineHeight(14), backgroundColor: colors.nested, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 14, paddingVertical: 11 },
  picture: { width: '100%', aspectRatio: 1200 / 630 },
  body: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10, minHeight: 46 },
  copy: { flex: 1, gap: 3 },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 12 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 18, lineHeight: titleLineHeight(18) },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 19 },
}));
