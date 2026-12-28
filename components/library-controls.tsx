import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import type { Directory } from '@/src/directory';
import type { EditionFilter, LengthFilter, LibraryFilters } from '@/src/shelf';
import { createThemedStyles, fonts, useTheme } from '@/src/theme';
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
  const update = (patch: Partial<LibraryFilters>) => onChange({ ...filters, ...patch });
  const authors = directory?.authors.filter(a => filters.author === a.slug || (filters.search.trim() && [a.name, ...a.aliases].some(n => n.toLowerCase().includes(filters.search.trim().toLowerCase())))).slice(0, 8);
  const types: [EditionFilter, string][] = [
    ['all', t('All editions')], ['original', t('Originals')], ['adaptation', t('Adaptations')],
    ['translation', t('Translations')], ['machine_translation', t('Machine translations')],
    ['human_translation', t('Human translations')],
  ];
  const lengths: [LengthFilter, string][] = [['SHORT', t('Short')], ['MEDIUM', t('Medium')], ['LONG', t('Long')]];
  return (
    <View style={styles.controls}>
      <View style={styles.search}>
        <Ionicons name="search-outline" size={16} color={colors.muted} />
        <TextInput
          value={filters.search}
          onChangeText={search => update({ search })}
          placeholder={t('Title or author')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t('Search the library')}
          style={styles.searchInput}
        />
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {authors?.map(a => <Chip key={a.slug} selected={filters.author === a.slug} label={a.name} onPress={() => update({ author: filters.author === a.slug ? undefined : a.slug, search: '' })} />)}
        {types.map(([type, label]) => (
          <Chip key={type} label={label} selected={filters.type === type} onPress={() => update({ type })} />
        ))}
      </ScrollView>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label={t('Parallel text')} selected={filters.parallel} onPress={() => update({ parallel: !filters.parallel })} />
        <View style={styles.divider} />
        <Chip label={t('Any level')} selected={filters.level === null} onPress={() => update({ level: null })} />
        {levels.map(level => (
          <Chip key={level} label={level} selected={filters.level === level} onPress={() => update({ level: filters.level === level ? null : level })} />
        ))}
        <View style={styles.divider} />
        {lengths.map(([length, label]) => (
          <Chip key={length} label={label} selected={filters.length === length} onPress={() => update({ length: filters.length === length ? null : length })} />
        ))}
      </ScrollView>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.chip, selected && styles.chipActive, pressed && styles.pressed]}>
      <Text style={[styles.chipText, selected && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles(colors => ({
  controls: { gap: 8 },
  search: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchInput: { flex: 1, color: colors.ink, fontSize: 15, paddingVertical: 0 },
  chips: { gap: 7 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  chipText: { color: colors.muted, fontFamily: fonts.sansSemibold, fontSize: 12.5 },
  chipTextActive: { color: colors.primary },
  divider: { width: 1, marginVertical: 4, marginHorizontal: 4, backgroundColor: colors.border },
  pressed: { opacity: 0.7 },
}));
