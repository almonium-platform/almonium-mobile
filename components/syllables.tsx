import { Fragment } from 'react';
import { Text } from 'react-native';

import type { WrittenSyllable } from '@/src/entry-details';
import { createThemedStyles, fonts } from '@/src/theme';

export function Syllables({ parts }: { parts: WrittenSyllable[] }) {
  const styles = useStyles();
  return (
    <Text style={styles.word}>
      {parts.map(({ text, stress }, i) => (
        <Fragment key={i}>
          {i > 0 && '·'}
          <Text style={stress && styles[stress]}>{text}</Text>
        </Fragment>
      ))}
    </Text>
  );
}

const useStyles = createThemedStyles(colors => ({
  word: { fontFamily: fonts.sans, color: colors.muted, fontSize: 15 },
  primary: { fontFamily: fonts.sansSemibold, color: colors.primary },
  secondary: { fontFamily: fonts.sansMedium, color: colors.ink },
}));
