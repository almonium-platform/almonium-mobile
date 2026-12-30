import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { PronunciationButton, accentName } from '@/components/pronunciation-button';
import { Syllables } from '@/components/syllables';
import { orderedPronunciations, readingSelection, type DiscoverLookup, type DiscoverSense } from '@/src/discover';
import { partOfSpeechLabel, readingLabel } from '@/src/entry-shape';
import { leadsWithTranscription, readingGroups, saidOnOneLine, syllablesFor, transcriptionShown } from '@/src/said';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';
import { usePronunciation } from '@/src/use-pronunciation';

export function ReaderWordHeading({ lookup, sense, preferred, plainLetters }: {
  lookup: DiscoverLookup;
  sense?: DiscoverSense;
  preferred?: string | null;
  plainLetters: boolean;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const word = sense?.headword || lookup.entry;
  const player = usePronunciation(word, preferred || lookup.language.toLowerCase(), lookup);
  const { applicable, highlighted } = readingSelection(
    orderedPronunciations(lookup.pronunciations, preferred), lookup.senses, sense?.index,
  );
  const simple = applicable.length <= 1 && !highlighted.length && !applicable[0]?.context;
  const syllables = simple && syllablesFor(applicable, sense?.transcription);
  const said = simple && saidOnOneLine(lookup, sense?.transcription, plainLetters);
  const details = [partOfSpeechLabel(sense?.partOfSpeech ?? null, t), said, lookup.frequency?.band].filter(Boolean).join(' · ');

  return (
    <View style={styles.heading}>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.entry}>{word}</Text>
          {!!details && <Text style={styles.meta}>{details}</Text>}
          {syllables && <Syllables parts={syllables} />}
        </View>
        {simple && <PronunciationButton player={player} reading={applicable[0]} compact />}
      </View>
      {!simple && readingGroups(applicable, plainLetters).map(({ accents, common }, index) => {
        const reading = accents[0];
        const selected = highlighted.includes(reading);
        // Share identical guides, keeping the accent name next to its own speaker.
        const showIpa = leadsWithTranscription(lookup.pronunciationGuide) || !reading.reading;
        const separate = common && !common.sound;
        const guide = [readingLabel(reading, lookup.lexemes, t), reading.reading,
          !separate && showIpa && transcriptionShown(reading, plainLetters), reading.context].filter(Boolean).join(' · ');
        return (
          <View key={index} accessibilityState={{ selected }} style={[styles.row, selected && styles.matched]}>
            {(!!guide || !!reading.syllables) && <View style={styles.guide}>
              {reading.syllables && <Syllables parts={reading.syllables} />}
              {!!guide && <Text style={styles.meta}>{guide}</Text>}
            </View>}
            {accents.map((accent, at) => (
              <View key={at} style={styles.row}>
                {separate && showIpa && <Text style={styles.meta}>{transcriptionShown(accent, plainLetters)}</Text>}
                <PronunciationButton player={player} reading={accent} accent={accentName(lookup.language, accent.variety, t)} />
              </View>
            ))}
          </View>
        );
      })}
      {lookup.contextGrammar && <View>
        <Text style={styles.grammar}>{lookup.contextGrammar.label}</Text>
        <Text style={styles.meta}>{lookup.contextGrammar.explanation}</Text>
      </View>}
      {player.failed && <Text accessibilityRole="alert" style={styles.meta}>{t('The clip could not be played. Please try again.')}</Text>}
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  heading: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  copy: { flex: 1, gap: 4 },
  guide: { flexGrow: 1, gap: 4 },
  entry: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26) },
  matched: { backgroundColor: colors.highlight, borderRadius: 12, padding: 4 },
  grammar: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  meta: { color: colors.metadata, fontSize: 13 },
}));
