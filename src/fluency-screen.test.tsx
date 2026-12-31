import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {expect, it, vi} from 'vitest';
import FluencyScreen from '../app/fluency';

const api = vi.hoisted(() => ({
  fluencyPrompts: vi.fn(), fluencyFeedback: vi.fn(), fluencyReviews: vi.fn().mockResolvedValue([]), forgetFluencyReview: vi.fn(),
}));
vi.mock('react-native', () => ({Text: 'Text', TextInput: 'Input', View: 'View', ScrollView: 'Scroll', Pressable: 'Pressable'}));
vi.mock('expo-router', () => ({useLocalSearchParams: () => ({language: 'EN'})}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (text: string) => text})}));
vi.mock('@/src/theme', () => ({
  fonts: {}, serifLineHeight: (n: number) => n * 1.5,
  createThemedStyles: (styles: (palette: object) => object) => () => styles({ink: 'dark-ink'}),
}));
vi.mock('@/src/languages', () => ({languageName: () => 'English'}));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({firebaseUser: {uid: 'learner'}, profile: {learners: [{language: 'EN', active: true}], fluentLangs: ['UK']}}),
}));
vi.mock('@/src/api', () => ({api, ApiError: class extends Error {}}));
vi.mock('@/components/ui', () => ({Body: 'Body', Card: 'Card', Button: 'Button', SectionLabel: 'Label'}));

it('keeps the draft on failure, hides the example and checks imitation against it', async () => {
  const first = {source: 'Я зробив фото.', example: 'I took a photo.'};
  api.fluencyPrompts.mockResolvedValue({exercises: [first, {source: 'More', example: 'More'}]});
  let finish!: () => void;
  const pending = new Promise<void>(resolve => finish = resolve);
  api.fluencyFeedback.mockRejectedValueOnce(new Error()).mockImplementation(async (language, body, preview) => {
    preview({natural: first.example, fixes: [{kind: 'Verb', before: 'made', after: 'took', why: 'Collocation', practice: 'Зроби фото в музеї.'}]});
    await pending;
    return {
      natural: first.example, note: 'Good', fixes: [{kind: 'Verb', before: 'made', after: 'took', why: 'Collocation', practice: 'Зроби фото в музеї.'}],
      casual: {text: 'Shot', why: 'Short'}, formal: {text: 'Photograph', why: 'Full'},
    };
  });
  let screen!: ReactTestRenderer;
  await act(async () => {screen = create(<FluencyScreen />);});
  const output = () => JSON.stringify(screen.toJSON());
  const press = async (text: string) => {
    await act(async () => {screen.root.findAll(node => node.props.onPress && node.children.includes(text))[0].props.onPress();});
  };
  const tabs = screen.root.findAllByProps({accessibilityRole: 'tab'});
  expect(tabs[0].props.style({pressed: true})[2]).toEqual({opacity: .65});
  expect(api.fluencyPrompts).not.toHaveBeenCalled();
  await act(async () => tabs[1].props.onPress());
  expect(output()).not.toContain(first.example);
  await act(async () => tabs[2].props.onPress());
  expect(output()).toContain(first.example);
  await press('Hide example');
  expect(output()).not.toContain(first.example);
  const text = 'I made a photo.';
  await act(async () => screen.root.findByProps({maxLength: 400}).props.onChangeText(text));
  await press('Check phrasing');
  expect(output()).toContain('Please try again');
  await press('Check phrasing');
  expect(api.fluencyFeedback).toHaveBeenLastCalledWith('EN', {text, bridge: 'UK', ...first}, expect.any(Function));
  expect(output()).toContain('Checking your phrasing');
  expect(output()).toContain(first.example);
  expect(output()).toContain('Collocation');
  expect(output()).not.toContain('Photograph');
  expect(output()).not.toContain('Edit and retry');
  expect(output()).not.toContain('Practise this');
  await act(async () => finish());
  expect(output()).toContain('Photograph');
  expect(output()).toContain('Collocation');
  await press('Edit and retry');
  await press('Check phrasing');
  expect(api.fluencyFeedback).toHaveBeenCalledTimes(2);
  expect(output()).toContain('Collocation');
  await press('Try from memory');
  const input = () => screen.root.findByProps({maxLength: 400});
  expect(input().props.value).toBe('');
  expect(input().props.autoFocus).toBe(true);
  expect(output()).toContain(first.source);
  expect(output()).not.toContain(first.example);
  await press('Show phrasing');
  expect(output()).toContain(first.example);
  await press('Hide phrasing');
  await act(async () => input().props.onChangeText(first.example));
  await press('Check phrasing');
  expect(output()).toContain('That matches the phrasing');
  expect(output()).not.toContain('Collocation');
  expect(api.fluencyFeedback).toHaveBeenCalledTimes(2);
  await press('Try from memory');
  const alternative = 'I made another photo.';
  await act(async () => input().props.onChangeText(alternative));
  await press('Check phrasing');
  expect(api.fluencyFeedback).toHaveBeenLastCalledWith('EN', {text: alternative, bridge: 'UK', ...first}, expect.any(Function));
  await press('Practise this');
  expect(input().props.value).toBe('');
  expect(output()).toContain('Зроби фото в музеї.');
  expect(output()).not.toContain(first.source);
  expect(output()).not.toContain(first.example);
  expect(api.fluencyFeedback).toHaveBeenCalledTimes(3);
  const answer = 'Take a photo in the museum.';
  await act(async () => input().props.onChangeText(answer));
  api.fluencyFeedback.mockResolvedValueOnce({natural: answer, fixes: [], note: 'Good use of take.'});
  await press('Check phrasing');
  expect(api.fluencyFeedback).toHaveBeenLastCalledWith('EN', {
    text: answer, bridge: 'UK', source: 'Зроби фото в музеї.', focus: 'Verb: made → took. Collocation',
  }, expect.any(Function));
  expect(output()).toContain('Good use of take.');
  expect(output()).not.toContain('Practise this');
  await press('← Back to feedback');
  expect(output()).toContain(first.source);
  expect(output()).toContain('Practise this');
  await press('Edit and retry');
  expect(input().props.value).toBe(alternative);
  await press('Check phrasing');
  await press('Next sentence');
  expect(output()).not.toContain('Show phrasing');
  expect(screen.root.findAllByProps({children: 'More'})).toHaveLength(1);
  await press('Hide example');
  expect(output()).not.toContain('More');
  await press('Show example');
  expect(screen.root.findAllByProps({children: 'More'})).toHaveLength(1);
  await act(async () => screen.unmount());
});

it('offers a returning learner a review without overwriting the current draft', async () => {
  const review = {id: 'one', kind: 'Verb', pattern: 'take-a-photo', source: 'Зроби фото в музеї.'};
  api.fluencyReviews.mockResolvedValueOnce([review]);
  let screen!: ReactTestRenderer;
  await act(async () => {screen = create(<FluencyScreen />);});
  expect(api.fluencyReviews).toHaveBeenCalledWith('EN', 'UK');
  const field = () => screen.root.findByProps({maxLength: 400});
  const press = async (text: string) => {
    await act(async () => {screen.root.findAll(node => node.props.onPress && node.children.includes(text))[0].props.onPress();});
  };
  await act(async () => field().props.onChangeText('Keep this draft'));
  await press('Practise this');
  expect(field().props.value).toBe('');
  await press('← Back to trainer');
  expect(field().props.value).toBe('Keep this draft');
  await press('Practise this');
  const text = 'Take a photo in the museum.';
  api.fluencyFeedback.mockResolvedValueOnce({natural: text, fixes: []});
  await act(async () => field().props.onChangeText(text));
  await press('Check phrasing');
  expect(api.fluencyFeedback).toHaveBeenLastCalledWith('EN', {
    text, bridge: 'UK', source: review.source, focus: 'take a photo', pattern: review.pattern,
  }, expect.any(Function));
  await press('Done');
  expect(field().props.value).toBe('Keep this draft');
  expect(JSON.stringify(screen.toJSON())).not.toContain('Patterns to revisit');
  await act(async () => screen.unmount());
});
