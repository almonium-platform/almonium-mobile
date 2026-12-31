import {useLocalSearchParams} from 'expo-router';
import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Pressable, ScrollView, Text, TextInput, View} from 'react-native';

import {Body, Button, Card, SectionLabel} from '@/components/ui';
import {api, ApiError} from '@/src/api';
import {useAuth} from '@/src/auth-context';
import type {FluencyExercise, FluencyFeedback, FluencyPreview, FluencyReview} from '@/src/fluency';
import {languageName} from '@/src/languages';
import {createThemedStyles, fonts, serifLineHeight} from '@/src/theme';

export default function FluencyScreen() {
  const {t} = useTranslation();
  const {firebaseUser, profile} = useAuth();
  const {language} = useLocalSearchParams<{language?: string}>();
  const active = profile?.learners.filter(l => l.active);
  const learner = active?.find(l => l.language === language) ?? active?.[0];
  if (!firebaseUser || !learner) return <Body>{t('Choose a learning language')}</Body>;
  const bridge = profile?.fluentLangs.find(l => l !== learner.language) ?? learner.language;
  return <Trainer key={firebaseUser.uid + learner.language + bridge} language={learner.language}
    bridge={bridge} level={learner.selfReportedLevel ?? 'B1'} />;
}

type Mode = 'write' | 'translate' | 'imitate';
type Slot = Mode | 'practice';
type Practice = {source: string; focus: string; kind: string; pattern?: string | null; previous?: FluencyPreview};

function Trainer({language, bridge, level}: {language: string; bridge: string; level: string}) {
  const {t} = useTranslation();
  const styles = useStyles();
  const [mode, setMode] = useState<Mode>('write');
  const [tasks, setTasks] = useState<FluencyExercise[]>([]);
  const [drafts, setDrafts] = useState({write: '', translate: '', imitate: '', practice: ''});
  const [reviews, setReviews] = useState<FluencyReview[]>([]);
  const [forgetting, setForgetting] = useState(false);
  useEffect(() => {
    let active = true;
    void api.fluencyReviews(language, bridge).then(items => {
      if (active && Array.isArray(items)) setReviews(items);
    }).catch(() => {}); // Suggestions are optional. Writing still works when they cannot load.
    return () => {active = false;};
  }, [language, bridge, level]);

  const [practice, setPractice] = useState<Practice>();
  const slot = practice ? 'practice' : mode;
  const [feedback, setFeedback] = useState<FluencyPreview>();
  const [lastCheck, setLastCheck] = useState<{key: string; result: FluencyFeedback}>();
  const [targets, setTargets] = useState<Partial<Record<Slot, string>>>({});
  const [revealing, setRevealing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState<'prepare' | 'check' | ''>('');
  const [error, setError] = useState('');
  const task = mode === 'write' ? undefined : tasks[0];
  const text = drafts[slot].trim();
  const checking = busy === 'check';
  const target = targets[slot];
  const matched = !!feedback && target === text;
  const showSource = task && (target
    ? task.source.trim() !== target && task.source.trim() !== task.example.trim()
    : mode === 'translate' || task.source.trim() !== task.example.trim());

  async function forget(id: string) {
    setForgetting(true);
    setError('');
    try {
      await api.forgetFluencyReview(language, id);
      setReviews(items => items.filter(item => item.id !== id));
    } catch {
      setError(t('Couldn’t forget this pattern. Try again.'));
    } finally {
      setForgetting(false);
    }
  }

  function revisit(item: FluencyReview) {
    setError('');
    setDrafts({...drafts, practice: ''});
    setTargets({...targets, practice: undefined});
    setPractice({...item, focus: item.pattern.replaceAll('-', ' ')});
  }

  function practise(fix: FluencyFeedback['fixes'][number]) {
    if (busy || !feedback || !fix.practice) return;
    setPractice({
      source: fix.practice, kind: fix.kind,
      focus: `${fix.kind}: ${fix.before} → ${fix.after}. ${fix.why}`.slice(0, 800),
      pattern: fix.pattern, previous: practice ? practice.previous : feedback,
    });
    setTargets({...targets, practice: undefined});
    setDrafts({...drafts, practice: ''});
    setFeedback(undefined);
    setRevealing(false);
    setError('');
  }

  function backToFeedback() {
    setFeedback(practice?.previous);
    setPractice(undefined);
    setRevealing(false);
    setError('');
  }

  function retry(fromMemory: boolean) {
    if (busy || !feedback) return;
    setTargets({...targets, [slot]: fromMemory ? feedback.natural.trim() : undefined});
    if (fromMemory) {
      setDrafts({...drafts, [slot]: ''});
      setHidden(true);
    }
    setRevealing(false);
    setFeedback(undefined);
    setError('');
  }

  function newSentence() {
    setPractice(undefined);
    setTargets({...targets, write: undefined, practice: undefined});
    setDrafts({...drafts, write: '', practice: ''});
    setRevealing(false);
    setFeedback(undefined);
    setError('');
  }

  async function run(operation: 'prepare' | 'check', work: () => Promise<void>) {
    if (busy) return;
    setError('');
    setBusy(operation);
    try {
      await work();
    } catch (e) {
      if (operation === 'check') setFeedback(undefined);
      setError(e instanceof ApiError && e.status === 429 ? t('Take a minute, then try again.')
        : t('The trainer couldn’t answer. Please try again.'));
    } finally {
      setBusy('');
    }
  }

  function next() {
    function advance(batch: FluencyExercise[]) {
      setTasks(batch);
      setPractice(undefined);
      setTargets({write: targets.write});
      setRevealing(false);
      setDrafts({...drafts, translate: '', imitate: '', practice: ''});
      setFeedback(undefined);
      setHidden(false);
      setError('');
    }
    if (tasks.length > 1) advance(tasks.slice(1));
    else void run('prepare', async () => advance((await api.fluencyPrompts(language, bridge)).exercises));
  }

  function check() {
    if (!text) return setError(t('Write a phrase first.'));
    setRevealing(false);
    if (target === text) {
      setError('');
      setFeedback({natural: text, fixes: []});
      return;
    }
    const body = practice
      ? {text, bridge, source: practice.source, focus: practice.focus, pattern: practice.pattern ?? undefined}
      : {text, bridge, source: task?.source, example: mode === 'imitate' ? task?.example : undefined};
    const key = JSON.stringify([level, body]);
    void run('check', async () => {
      const result = lastCheck?.key === key ? lastCheck.result : await api.fluencyFeedback(language, body, setFeedback);
      setLastCheck({key, result});
      if (practice) setReviews(items => items.filter(item => item.pattern !== practice.pattern));
      setFeedback(result);
    });
  }

  let cursor = 0;
  const marks = feedback?.fixes.map((fix, i) => {
    const start = text.indexOf(fix.before, cursor);
    const prefix = text.slice(cursor, start);
    cursor = start + fix.before.length;
    return <Text key={i}>{prefix}<Text style={styles.mark}>{fix.before}</Text></Text>;
  });
  const modes = {write: t('Write'), translate: t('Translate'), imitate: t('Imitate')};
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
    automaticallyAdjustKeyboardInsets>
    <SectionLabel>{languageName(language)} · {level}</SectionLabel>
    <View style={styles.tabs}>
      {(Object.keys(modes) as Mode[]).map(key => <Pressable key={key} accessibilityRole="tab" disabled={!!busy}
        accessibilityState={{selected: key === mode, disabled: !!busy}}
        style={({pressed}) => [styles.tab, key === mode && styles.selected, pressed && styles.pressed]}
        onPress={() => {
          if (key === mode) return;
          setMode(key);
          setPractice(undefined);
          setRevealing(false);
          setFeedback(undefined);
          setError('');
          setHidden(false);
          if (key !== 'write' && !tasks.length) next();
        }}><Text style={styles.link}>{modes[key]}</Text></Pressable>)}
    </View>
    {practice ? <View style={styles.row}>
      <SectionLabel>{practice.kind}</SectionLabel>
      {practice.source !== target && <Text style={styles.phrase}>{practice.source}</Text>}
      {!busy && <Button variant="text" onPress={backToFeedback}>{practice.previous ? t('← Back to feedback') : t('← Back to trainer')}</Button>}
    </View> : task && <View style={styles.row}>
      <Body muted>{target ? (feedback ? t('From memory') : t('Say it again from memory'))
        : mode === 'translate' ? t('Translate into {language}', {language: languageName(language)})
        : t('Read it, hide it, then say it your way')}</Body>
      {showSource &&
        <Text style={styles.phrase}>{task.source}</Text>}
      {mode === 'translate' && checking && !feedback && task.source.trim() !== task.example.trim() && <>
        <SectionLabel>{t('Model translation')}</SectionLabel>
        <Text style={styles.phrase}>{task.example}</Text>
      </>}
      {mode === 'imitate' && !target && <>
        {(!hidden || feedback || checking) && <Text style={styles.phrase}>{task.example}</Text>}
        {!feedback && !busy && <Button variant="text" onPress={() => setHidden(!hidden)}>{hidden ? t('Show example') : t('Hide example')}</Button>}
      </>}
    </View>}
    {feedback ? <>
      {matched ? <Card>
        <SectionLabel>{t('That matches the phrasing you practised.')}</SectionLabel>
        <Text style={styles.phrase}>{feedback.natural}</Text>
        {!busy && <Button variant="text" onPress={() => retry(true)}>{t('Try from memory')}</Button>}
      </Card> : <>
        <Card>
          <SectionLabel>{t('Your version')}</SectionLabel>
          <Text style={styles.phrase}>{marks}{text.slice(cursor)}</Text>
          <SectionLabel>{t('Natural')}</SectionLabel>
          <Text style={styles.phrase}>{feedback.natural}</Text>
          {!!feedback.note && <Body>{feedback.note}</Body>}
          {!busy && feedback.natural.trim().length <= 400 &&
            <Button variant="text" onPress={() => retry(true)}>{t('Try from memory')}</Button>}
          {!busy && <Button variant="text" onPress={() => retry(false)}>{t('Edit and retry')}</Button>}
        </Card>
        {feedback.fixes.map((fix, i) => <View key={i} style={styles.row}>
          <SectionLabel>{fix.kind}</SectionLabel>
          <Text style={styles.phrase}><Text style={styles.strike}>{fix.before}</Text>{fix.after && ' → ' + fix.after}</Text>
          <Body>{fix.why}</Body>
          {!busy && !!fix.practice && <Button variant="text" onPress={() => practise(fix)}>{t('Practise this')}</Button>}
        </View>)}
        {!practice && mode === 'translate' && <View style={styles.row}><SectionLabel>{t('Model translation')}</SectionLabel>
          <Text style={styles.phrase}>{task?.example}</Text></View>}
        {feedback.variety && <View style={styles.row}><SectionLabel>{t('Variety')}</SectionLabel>
          <Text style={styles.phrase}>{feedback.variety.clue}</Text><Body>{feedback.variety.why}</Body></View>}
        {[feedback.casual, feedback.formal].map((tone, i) => tone && <View key={i} style={styles.row}>
          <SectionLabel>{i ? t('More formal') : t('More casual')}</SectionLabel>
          <Text style={styles.phrase}>{tone.text}</Text><Body>{tone.why}</Body>
        </View>)}
      </>}
      {!checking && (practice && !practice.previous
        ? <Button onPress={backToFeedback}>{t('Done')}</Button>
        : <Button loading={!!busy} onPress={task ? next : newSentence}>{task ? t('Next sentence') : t('New sentence')}</Button>)}
    </> : mode === 'write' || task ? <Card>
      {target && <>
        {(!task || !!practice) && <SectionLabel>{t('Say it again from memory')}</SectionLabel>}
        {!busy && <Button variant="text" onPress={() => setRevealing(!revealing)}>
          {revealing ? t('Hide phrasing') : t('Show phrasing')}
        </Button>}
        {revealing && <Text style={styles.phrase}>{target}</Text>}
      </>}
      <TextInput key={slot} multiline autoFocus={!!target || !!practice} maxLength={400} editable={!busy} value={drafts[slot]} style={[styles.phrase, styles.field]}
        accessibilityLabel={t('Your sentence')} placeholder={t('Type a phrase or a sentence…')}
        onChangeText={value => {setError(''); setDrafts({...drafts, [slot]: value});}} />
      <Button loading={!!busy} onPress={check}>{t('Check phrasing')}</Button>
      {!practice && task && !busy && <Button variant="text" onPress={next}>{t('Skip')}</Button>}
      {!practice && !task && target && !busy && <Button variant="text" onPress={newSentence}>{t('New sentence')}</Button>}
    </Card> : !busy && <Button onPress={next}>{t('Try again')}</Button>}
    {!!busy && <Body>{checking ? t('Checking your phrasing…') : t('Preparing three sentences…')}</Body>}
    {!!error && <Text accessibilityRole="alert" style={styles.link}>{error}</Text>}
    {reviews.length > 0 && mode === 'write' && !feedback && !busy && !practice && !target && <Card>
      <SectionLabel>{t('Patterns to revisit')}</SectionLabel>
      <Body muted>{t('These came up in more than one sentence.')}</Body>
      {reviews.map(item => <View key={item.id} style={styles.row}>
        <SectionLabel>{item.kind}</SectionLabel>
        <Text style={styles.phrase}>{item.source}</Text>
        <View style={styles.tabs}>
          <Button variant="text" disabled={forgetting} onPress={() => revisit(item)}>{t('Practise this')}</Button>
          <Button variant="text" disabled={forgetting} onPress={() => void forget(item.id)}>{t('Forget pattern')}</Button>
        </View>
      </View>)}
    </Card>}
    <Body muted>{t('AI feedback in {language} can contain mistakes. Leave out private details.', {language: languageName(bridge)})}</Body>
  </ScrollView>;
}

const useStyles = createThemedStyles(colors => ({
  screen: {flex: 1, backgroundColor: colors.canvas},
  content: {padding: 20, gap: 16, paddingBottom: 72},
  tabs: {flexDirection: 'row', flexWrap: 'wrap'},
  tab: {flexGrow: 1, paddingHorizontal: 5, minHeight: 46, justifyContent: 'center', alignItems: 'center'},
  selected: {borderBottomWidth: 2, borderBottomColor: colors.primary},
  pressed: {opacity: .65},
  row: {borderBottomColor: colors.line, borderBottomWidth: 1, paddingBottom: 16, gap: 6},
  link: {color: colors.primary, fontSize: 15, fontFamily: fonts.sansSemibold},
  phrase: {fontFamily: fonts.serifRegular, color: colors.ink, fontSize: 19, lineHeight: serifLineHeight(21)},
  field: {minHeight: 112, textAlignVertical: 'top'},
  mark: {textDecorationLine: 'underline', color: colors.primary},
  strike: {textDecorationLine: 'line-through'},
}));
