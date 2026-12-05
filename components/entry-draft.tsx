import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { DiscoverWanted } from '@/src/discover';
import { createThemedStyles, fonts } from '@/src/theme';

export function EntryDraft({ wanted }: { wanted?: DiscoverWanted | null }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const senses = wanted?.state === 'WRITING' ? wanted.draft?.senses : undefined;
  if (!senses?.length) return null;
  return (
    <View style={styles.draft}>
      <Text style={styles.label}>{t('Draft preview')}</Text>
      {senses.map((sense, index) => (
        <View key={index}>
          {!!sense.definition && <Text style={styles.definition}>{sense.definition}</Text>}
          {!!sense.example && <Text style={styles.example}>{sense.example}</Text>}
        </View>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  draft: { gap: 8, marginVertical: 8 },
  label: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  definition: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 22 },
  example: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 14, lineHeight: 21, fontStyle: 'italic' },
}));
