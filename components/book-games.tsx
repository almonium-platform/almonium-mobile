import { useQuery } from '@tanstack/react-query';
import { useReducer, useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LoadingMark } from '@/components/loading-mark';
import { api } from '@/src/api';
import { Button, Field } from '@/components/ui';
import { classicGames, type Game, Round, sampleBook, type Story, storyGames } from '@/src/book-games';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

export function BookGames({ story, onClose }: { story?: Story; onClose(): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [games, setGames] = useState(() => story ? storyGames(story) : classicGames());
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState(story);
  const [practice] = useState(() => storyGames(sampleBook));
  const [round, setRound] = useState<Round>();
  const [, redraw] = useReducer(value => value + 1, 0);

  function menu(items: Game[]) {
    return items.map(game => (
      <Button key={game.name} variant="secondary" onPress={() => setRound(new Round(game))}>{t(game.name)}</Button>
    ));
  }

  function answer(value: string | number) {
    round?.answer(value);
    redraw();
  }

  function back() {
    if (round) setRound(undefined);
    else if (picking) setPicking(false);
    else if (selected && !story) {
      setSelected(undefined);
      setGames(classicGames());
    } else onClose();
  }

  if (picking) return (
    <GuidePicker back={back} choose={book => {
      setSelected(book);
      setGames(storyGames(book));
      setPicking(false);
    }} />
  );

  return (
    <View style={styles.stack}>
      <Button variant="text" onPress={back}>
        {round || (selected && !story) ? t('← Book games') : t('Close')}
      </Button>
      <Text style={styles.heading}>{round ? t(round.game.name) : selected?.title || t('Book games')}</Text>
      {!round ? (
        <>
          {menu(games)}
          {!games.length && <Text style={styles.body}>{t('Play after meeting more characters or reading two chapters with descriptions.')}</Text>}
          {!selected && <>
            <Button variant="text" onPress={() => setPicking(true)}>{t('Choose a book · includes spoilers')}</Button>
            <Text style={styles.heading}>{t('Pride and Prejudice · includes spoilers')}</Text>
            {menu(practice)}
          </>}
        </>
      ) : (
        <>
          <Text style={styles.label}>{round.index + 1} / {round.game.cards.length} · {round.score} pts</Text>
          {round.hints.map((hint, index) => <Text key={index} style={styles.body}>{hint}</Text>)}
          {!!round.feedback && <Text style={styles.label}>{t(round.feedback)}</Text>}
          {round.game.anchors && <>
            {round.timeline.map((scene, index) => (
              <View key={scene.number} style={styles.stack}>
                {!round.result && <Button variant="secondary" onPress={() => answer(index)}>{index ? t('Between') : t('Before')}</Button>}
                <Text style={scene === round.card.scene ? styles.label : styles.body}>{scene.number} · {scene.text}</Text>
              </View>
            ))}
            {!round.result && <Button variant="secondary" onPress={() => answer(round.timeline.length)}>{t('After')}</Button>}
          </>}
          {round.result ? <>
            {!!round.game.total && round.card.scene && (
              <View style={styles.slider}>
                <View style={styles.track}>
                  <View style={[styles.guessed, { left: `${round.position(round.guess)}%` }]} />
                  <View style={[styles.thumb, { left: `${round.position(round.card.scene.number)}%` }]} />
                </View>
              </View>
            )}
            <Text accessibilityLiveRegion="polite" style={styles.heading}>{round.result}</Text>
            <Text style={styles.body}>{round.card.detail}</Text>
            {round.card.source && <Button variant="text" onPress={() => Linking.openURL('https://www.gutenberg.org/ebooks/' + round.card.source)}>{t('Source text')}</Button>}
            {round.last && <Text style={styles.label}>{t('Score')} · {round.score} / {round.game.cards.length * 100}</Text>}
            {round.game.date && <Button variant="secondary" onPress={() => Share.share({ message: round.share })}>{t('Share result')}</Button>}
            <Button onPress={() => {
              if (round.last) setRound(undefined);
              else { round.next(); redraw(); }
            }}>{round.last ? t('Play another') : t('Next')}</Button>
          </> : round.game.total ? <>
            <ChapterSlider total={round.game.total} value={round.guess} change={value => { round.guess = value; redraw(); }} />
            <Button onPress={() => answer(round.guess)}>{t('Check my guess')}</Button>
          </> : !round.game.anchors && <>
            {round.card.choices.filter(choice => !round.missed.includes(choice)).map(choice => (
              <Button key={choice} variant="secondary" onPress={() => answer(choice)}>{choice}</Button>
            ))}
            {round.visible < round.card.clues.length && (
              <Button variant="text" onPress={() => { round.visible++; redraw(); }}>{t('Another clue · −25')}</Button>
            )}
          </>}
        </>
      )}
    </View>
  );
}

function GuidePicker({ back, choose }: { back(): void; choose(story: Story): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [term, setTerm] = useState('');
  const [limit, setLimit] = useState(12);
  const [selection, setSelection] = useState<{ work: string; language?: string }>();
  const books = useQuery({ queryKey: ['game-books'], queryFn: api.gameBooks });
  const guide = useQuery({
    queryKey: ['game-guide', selection],
    queryFn: () => api.gameGuide(selection!.work, selection!.language),
    enabled: !!selection,
  });
  const results = books.data?.filter(book =>
    (book.title + ' ' + book.author).toLowerCase().includes(term.trim().toLowerCase()));
  const data = guide.data;
  const request = selection ? guide : books;
  return (
    <View style={styles.stack}>
      <Button variant="text" onPress={() => selection ? setSelection(undefined) : back()}>{t('Back')}</Button>
      <Text style={styles.heading}>{t('Choose a book · includes spoilers')}</Text>
      {request.isError ? <Button variant="secondary" onPress={() => request.refetch()}>{t('Try again')}</Button>
        : request.isPending ? <LoadingMark />
        : data ? <Button onPress={() => choose({
          title: data.book.title,
          total: data.chapters.length,
          scenes: data.chapters.map((chapter, index) => ({ number: index + 1, text: chapter.recap })),
          people: (data.characters ?? []).map(person => ({ name: person.label, reminder: person.explanation })),
        })}>{data.book.title}</Button>
        : <>
          <Field value={term} onChangeText={text => { setTerm(text); setLimit(12); }} placeholder={t('Title or author')} />
          {!results?.length && <Text style={styles.body}>{t('No matching books')}</Text>}
          {results?.slice(0, limit).map(book => (
            <View key={book.workSlug}>
              <Text style={styles.body}>{book.title} · {book.author}</Text>
              <View style={styles.languages}>
                {[book.language, ...(book.translations ?? [])].map(language => (
                  <Button variant="text" key={language} onPress={() => setSelection({
                    work: book.workSlug, language: language === book.language ? undefined : language,
                  })}>{language?.toUpperCase() || t('Original')}</Button>
                ))}
              </View>
            </View>
          ))}
          {results && results.length > limit && <Button variant="text" onPress={() => setLimit(limit + 12)}>{t('Show more')}</Button>}
        </>}
    </View>
  );
}

function ChapterSlider({ total, value, change }: { total: number; value: number; change(value: number): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [width, setWidth] = useState(1);
  const select = (x: number) => change(1 + Math.round(Math.min(1, Math.max(0, x / width)) * (total - 1)));
  return (
    <View>
      <Text style={styles.label}>{t('Chapter')} {value} / {total}</Text>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={t('Chapter')}
        accessibilityValue={{ min: 1, max: total, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => change(Math.max(1, Math.min(total, value + (event.nativeEvent.actionName === 'increment' ? 1 : -1))))}
        style={styles.slider} onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => select(event.nativeEvent.locationX)}
        onResponderMove={event => select(event.nativeEvent.locationX)}>
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.thumb, { left: `${100 * (value - 1) / (total - 1)}%` }]} />
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  stack: { gap: 12 },
  languages: { flexDirection: 'row', flexWrap: 'wrap' },
  heading: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  label: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  slider: { height: 48, justifyContent: 'center', marginHorizontal: 12 },
  track: { height: 4, backgroundColor: colors.line },
  guessed: { position: 'absolute', top: -6, marginLeft: -8, width: 16, height: 16, borderRadius: 8, borderColor: colors.metadata, borderWidth: 2 },
  thumb: { position: 'absolute', top: -9, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary },
}));
