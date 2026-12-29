import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { BookCover } from '@/components/book-cover';
import type { CefrLevel } from '@/src/types';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

export const tileGap = 16;

/** Two covers a row on a phone, more on a wide screen, each never under 150pt. */
export function useTileGrid(padding = 16) {
  const { width } = useWindowDimensions();
  const inner = width - padding * 2;
  const columns = Math.max(2, Math.floor((inner + tileGap) / (170 + tileGap)));
  return { columns, tile: Math.floor((inner - tileGap * (columns - 1)) / columns) };
}

export function levelRange(levels: readonly CefrLevel[]) {
  if (!levels.length) return '';
  return levels.length === 1 ? levels[0] : `${levels[0]}–${levels[levels.length - 1]}`;
}

export function LevelChip({ children }: { children: string }) {
  const styles = useStyles();
  return <View style={styles.chip}><Text style={styles.chipText}>{children}</Text></View>;
}

/** A book on the library's grid: the cover, who wrote it, the levels it can be read at and the line that sells it. */
export function BookTile({ title, author, workSlug, coverUrl, levels, note, hook, width, onPress }: {
  title: string;
  author: string;
  workSlug: string;
  coverUrl: string | null;
  levels: readonly CefrLevel[];
  note?: string | null;
  hook?: string | null;
  width: number;
  onPress(): void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('{title} by {author}', { title, author })} onPress={onPress}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      <BookCover title={title} author={author} workSlug={workSlug} coverUrl={coverUrl} width={width} height={Math.round(width * 1.5)} />
      <View style={styles.caption}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <Text style={styles.author} numberOfLines={1}>{author}</Text>
        <View style={styles.meta}>
          {levels.length > 0 && <LevelChip>{levelRange(levels)}</LevelChip>}
          {!!note && <Text style={styles.note} numberOfLines={1}>{note}</Text>}
        </View>
        {!!hook && <Text style={styles.hook} numberOfLines={3}>{hook}</Text>}
      </View>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  pressed: { opacity: 0.75 },
  caption: { gap: 3, paddingTop: 10 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 15, lineHeight: titleLineHeight(15) },
  author: { color: colors.muted, fontSize: 13 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 1 },
  chip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.accentSoft },
  chipText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 11 },
  note: { flex: 1, color: colors.muted, fontSize: 12 },
  hook: { color: colors.muted, fontFamily: fonts.serifItalic, fontSize: 13, lineHeight: 18 },
}));
