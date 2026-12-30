import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Chip } from '@/components/library-controls';
import { languageName } from '@/src/languages';

export function LibraryLanguages({ languages, selected, onChange }: {
  languages: string[];
  selected: string;
  onChange(code: string): void;
}) {
  const { t } = useTranslation();
  const choices = [...new Set([selected, ...languages])].filter(Boolean);
  if (!choices.length) return null;
  return (
    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      <Chip label={t('Any language')} selected={!selected} onPress={() => onChange('')} />
      {choices.map(code => (
        <Chip key={code} label={languageName(code)} selected={code === selected} onPress={() => onChange(code === selected ? '' : code)} />
      ))}
    </ScrollView>
  );
}
