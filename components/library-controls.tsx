import { Ionicons } from '@expo/vector-icons';
import { useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, SectionLabel } from '@/components/ui';
import type { Directory } from '@/src/directory';
import { allEditions, type EditionFilter, type LengthFilter, type LibraryFilters } from '@/src/shelf';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { CefrLevel } from '@/src/types';

interface Props {
  directory?: Directory;
  filters: LibraryFilters;
  levels: CefrLevel[];
  onChange(filters: LibraryFilters): void;
}

export function LibraryControls({ directory, filters, levels, onChange }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const update = (patch: Partial<LibraryFilters>) => onChange({ ...filters, ...patch });
  const authors = directory?.authors.filter(a => filters.author === a.slug || (filters.search.trim() && [a.name, ...a.aliases].some(n => n.toLowerCase().includes(filters.search.trim().toLowerCase())))).slice(0, 8);
  const types: [EditionFilter, string][] = [
    ['all', t('All editions')], ['original', t('Originals')], ['adaptation', t('Adaptations')],
    ['translation', t('Translations')], ['machine_translation', t('Machine translations')],
    ['human_translation', t('Human translations')],
  ];
  const lengths: [LengthFilter, string][] = [['SHORT', t('Short')], ['MEDIUM', t('Medium')], ['LONG', t('Long')]];
  const [open, setOpen] = useState(false);
  const chosen = [filters.type !== 'all', filters.parallel, filters.level, filters.length].filter(Boolean).length;
  return (
    <View style={styles.controls}>
      <View style={styles.bar}>
        <View style={styles.search}>
          <Ionicons name="search-outline" size={17} color={colors.muted} />
          <TextInput
            value={filters.search}
            onChangeText={search => update({ search })}
            placeholder={width / fontScale < 300 ? t('Search') : t('Title or author')}
            accessibilityHint={t('Title or author')}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={t('Search the library')}
            style={styles.searchInput}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.filters, chosen > 0 && styles.chipActive, pressed && styles.pressed]}>
          <Text style={[styles.filtersText, chosen > 0 && styles.chipTextActive]}>{chosen ? t('Filters · {count}', { count: chosen }) : t('Filters')}</Text>
        </Pressable>
      </View>
      {!!authors?.length && (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {authors.map(a => <Chip key={a.slug} selected={filters.author === a.slug} label={a.name} onPress={() => update({ author: filters.author === a.slug ? undefined : a.slug, search: '' })} />)}
        </ScrollView>
      )}
      {/* One button and one sheet, as on the web's phone page (N6): the shelf keeps the screen. */}
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>{t('Filters')}</Text>
        <Group label={t('Level')}>
          <Chip label={t('Any level')} selected={filters.level === null} onPress={() => update({ level: null })} />
          {levels.map(level => (
            <Chip key={level} label={level} selected={filters.level === level} onPress={() => update({ level: filters.level === level ? null : level })} />
          ))}
        </Group>
        <Group label={t('Edition')}>
          {types.map(([type, label]) => (
            <Chip key={type} label={label} selected={filters.type === type} onPress={() => update({ type })} />
          ))}
        </Group>
        <Group label={t('Length')}>
          {lengths.map(([length, label]) => (
            <Chip key={length} label={label} selected={filters.length === length} onPress={() => update({ length: filters.length === length ? null : length })} />
          ))}
        </Group>
        <Group label={t('Translation')}>
          <Chip label={t('Parallel text')} selected={filters.parallel} onPress={() => update({ parallel: !filters.parallel })} />
        </Group>
        <Button onPress={() => setOpen(false)}>{t('Show books')}</Button>
        {chosen > 0 && <Button variant="text" onPress={() => { onChange({ ...allEditions, search: filters.search, author: filters.author }); setOpen(false); }}>{t('Clear filters')}</Button>}
      </Sheet>
    </View>
  );
}

function Group({ label, children }: PropsWithChildren<{ label: string }>) {
  const styles = useStyles();
  return <View style={styles.group}><SectionLabel>{label}</SectionLabel><View style={styles.groupChips}>{children}</View></View>;
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} hitSlop={4} onPress={onPress} style={({ pressed }) => [styles.chip, selected && styles.chipActive, pressed && styles.pressed]}>
      <Text style={[styles.chipText, selected && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles(colors => ({
  controls: { gap: 10 },
  bar: { flexDirection: 'row', gap: 8 },
  search: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchInput: { flex: 1, color: colors.ink, fontSize: 15, paddingVertical: 0 },
  filters: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  filtersText: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 13 },
  sheetTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  group: { gap: 8 },
  groupChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chips: { gap: 8 },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  chipText: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  chipTextActive: { color: colors.primary, fontFamily: fonts.sansSemibold },
  pressed: { opacity: 0.7 },
}));
