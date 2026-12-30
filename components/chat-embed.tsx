import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { GameInviteArt } from '@/components/game-invite-art';
import { api } from '@/src/api';
import type { ChatEmbed } from '@/src/chat-embed';
import { scoreboard } from '@/src/chat-score';
import { bookHook } from '@/src/book-pitch';
import { config } from '@/src/config';
import { displayChapterTitle } from '@/src/reader-chapters';
import { partOfSpeechLabel } from '@/src/entry-shape';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, serifLineHeight, titleLineHeight, useTheme } from '@/src/theme';
import { translationLine } from '@/src/translation-line';
import type { BookDetails, SharedWord } from '@/src/types';

export async function openEmbed(link: ChatEmbed) {
  if (link.kind === 'card') return router.push({ pathname: '/c/[id]', params: { id: link.id } });
  if (link.kind === 'deck') return router.push({ pathname: '/d/[id]', params: { id: link.id } });
  if (link.kind === 'passage') {
    const book = await api.publicBook(link.id);
    return router.push({ pathname: '/reader/[bookId]', params: {
      bookId: book.id, slug: link.id, title: book.title, language: book.language, chapter: String(link.chapter), passage: link.text,
    } });
  }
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
  passage?: { chapter: string; text: string };
  result?: {scores: ReturnType<typeof scoreboard>; seats: number};
  book?: BookDetails;
}

function meaning(word: SharedWord) {
  return word.translations.length ? translationLine(word.translations) : word.selectedSense?.trim().replace(/^\d+:\s+/, '') ?? '';
}

export function ChatPreview({ link, allowRematch = false }: { link: ChatEmbed; allowRematch?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const [failed, setFailed] = useState<string>();
  const labels = {
    quiz: t('Quick quiz'), card: t('Shared card'), deck: t('Shared deck'), game: t('Game invite'),
    passage: t('Book passage'), result: t('Game results'),
    word: t('Dictionary'), sense: t('Meaning'), book: t('Book'),
  };
  const { kind, id, picture } = link;
  const preview = useQuery<Preview>({
    queryKey: ['chat-preview', kind, kind === 'passage' ? link.url : id, i18n.language],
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
        case 'passage': {
          const { book, chapter, text } = await api.publicPassage(id, link.chapter, link.text);
          return { title: book.title, book, label: labels.passage, passage: { chapter: displayChapterTitle(chapter), text } };
        }
        case 'book': {
          const book = await api.publicBook(id);
          return { title: book.title, book };
        }
        case 'result':
        case 'game': {
          const room = await api.cardgameRoom(id);
          if (room.status === 'FINISHED' && room.result) {
            return {
              title: t('Forbidden Library'), label: labels.result,
              result: { scores: scoreboard(room.players, room.result), seats: room.seats },
              detail: room.result.winners.length ? undefined : t('Stopped with no winner'),
            };
          }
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
  if (data?.book || data?.label) return <RichPreview key={link.url} data={data} kind={kind} description={labels[kind]} allowRematch={allowRematch} />;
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

function RichPreview({ data, kind, description, allowRematch }: {
  data: Preview; kind: ChatEmbed['kind']; description: string; allowRematch: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { book, game, sample, passage, result } = data;
  const width = passage ? 54 : 72;
  const label = book && !passage ? languageName(book.language) : data.label;
  const badge = book && !passage && !book.levelProvisional ? book.cefrLevel : data.badge;
  const detail = book ? book.author : data.detail;
  const hook = book && !passage ? bookHook(book) : data.example;
  return (
    <View style={[styles.frame, styles.rich]}>
      {!!passage && (
        <View style={styles.quotation}>
          <Text style={styles.quote}>{passage.text}</Text>
        </View>
      )}
      <View style={book ? styles.body : styles.richBody}>
        {!!book && (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <BookCover {...book} width={width} height={width * 1.5} />
          </View>
        )}
        {(!!game || !!result) && <GameInviteArt results={!!result} />}
        <View style={styles.copy}>
          <View style={styles.edition}>
            {(kind === 'card' || kind === 'deck') && <Ionicons name={kind === 'card' ? 'bookmark-outline' : 'layers-outline'}
              accessibilityLabel={description} color={colors.primary} size={15} />}
            <Text style={styles.label}>{label}</Text>
            {!!badge && <Text style={styles.level}>{badge}</Text>}
            <Ionicons name="arrow-up-outline" style={styles.arrow} color={colors.primary} size={16} />
          </View>
          <Text numberOfLines={3} style={kind === 'card' ? styles.headword : styles.title}>{book?.title ?? data.title}</Text>
          {!!passage && <Text numberOfLines={2} style={styles.chapter}>{passage.chapter}</Text>}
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
      {!!result && (
        <View style={[styles.footer, styles.sample]}>
          {result.scores.map((score, i) => (
            <View key={i} style={[styles.pair, styles.scoreRow, i > 0 && styles.divider]}>
              {score.winner && <Ionicons name="trophy-outline" accessibilityLabel={t('Winner')} color={colors.primary} size={16} />}
              <Text numberOfLines={1} style={[styles.entry, score.winner && styles.winner]}>{score.name}</Text>
              {score.level != null && <Text style={[styles.score, score.winner && styles.winner]}>{t('Level {level}', {level: score.level})}</Text>}
            </View>
          ))}
        </View>
      )}
      {!!result && allowRematch && <Rematch seats={result.seats} />}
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

function Rematch({ seats }: { seats: number }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [table, setTable] = useState<string>();

  async function start() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // If the browser could not open, the next tap reuses the table we just created.
      const id = table ?? (await api.createCardgameRoom(seats)).id;
      setTable(id);
      await Linking.openURL(config.webBaseUrl + '/play/cardgame/' + id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={busy} style={({pressed}) => [styles.rematch, pressed && styles.pressed]}
        onPress={event => { event.stopPropagation(); void start(); }}>
        <Text style={styles.actionLabel}>{busy ? t('Creating table…') : table ? t('Open table') : t('Rematch')}</Text>
      </Pressable>
      {failed && <Text accessibilityRole="alert" style={styles.detail}>{t('Could not open the table. Try again.')}</Text>}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  frame: { width: 260, maxWidth: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
  rich: { width: 300 },
  richBody: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14 },
  headword: { color: colors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24) },
  footer: { backgroundColor: colors.nested, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 14 },
  actions: { paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  rematch: { minHeight: 46, borderRadius: 24, backgroundColor: colors.action, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.actionPressed },
  actionLabel: { color: colors.onPrimary, fontFamily: fonts.sansMedium, fontSize: 14 },
  quotation: { padding: 14, backgroundColor: colors.nested, borderBottomWidth: 1, borderBottomColor: colors.line },
  quote: { borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: 12, color: colors.ink, fontFamily: fonts.serifItalic, fontSize: 16, lineHeight: serifLineHeight(16) },
  chapter: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.muted },
  scoreRow: { alignItems: 'center', justifyContent: 'flex-start' },
  score: { marginLeft: 'auto', fontFamily: fonts.sansMedium, color: colors.ink, fontSize: 13 },
  winner: { color: colors.primary },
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
