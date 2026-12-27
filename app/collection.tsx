import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { LibraryLink, openEdition, useDirectory } from '@/components/book-connections';
import { Chip, LibraryControls } from '@/components/library-controls';
import { Screen } from '@/components/screen';
import { Card } from '@/components/ui';
import { api } from '@/src/api';
import { config } from '@/src/config';
import { startingPoint } from '@/src/directory';
import { languageName } from '@/src/languages';
import { allEditions, editionKind, editionLabel, filterLibrary, libraryEntries, presentLevels } from '@/src/shelf';
import { createThemedStyles, fonts } from '@/src/theme';

export default function CollectionScreen() {
  const params = useLocalSearchParams<{ author?: string; series?: string }>();
  const directory = useDirectory();
  const shelf = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 60000 });
  const [filters, setFilters] = useState(allEditions);
  const [language, setLanguage] = useState('');
  const { t } = useTranslation();
  const styles = useStyles();
  const author = directory.data?.authors.find(a => a.slug === params.author);
  const series = directory.data?.series.find(s => s.slug === params.series);
  const group = author ?? series;
  const books = shelf.data?.filter(b => group?.works.includes(b.workSlug)) ?? [];
  const languages = [...new Set(books.map(b => b.language))].sort();
  const inLanguage = books.filter(b => !language || b.language === language);
  const editions = filterLibrary(inLanguage, filters);
  const start = startingPoint(editions);
  return <Screen>
    <Stack.Screen options={{ title: group?.name ?? t('Library') }} />
    {directory.isPending || shelf.isPending ? <ActivityIndicator /> : !group || !books.length ? (
      <Text style={styles.body}>{t('This collection is unavailable.')}</Text>
    ) : <>
      <Card>
        {author?.portrait && <Pressable accessibilityRole="link" accessibilityLabel={t('Portrait source on Wikimedia Commons')}
          onPress={() => { if (author.credit) void Linking.openURL(author.credit); }}>
          <Image style={styles.photo} source={{ uri: config.apiBaseUrl + '/public/library/portraits/' + author.portrait }} />
        </Pressable>}
        <Text style={styles.name}>{group.name}</Text>
        {!!author?.description && <Text style={styles.note}>{author.description}</Text>}
        {!!author?.guide && <Text style={styles.body}>{author.guide}</Text>}
        {series && <Text style={styles.body}>{series.order === 'ordered' ? t('Read these books in order.') :
          series.order === 'independent' ? t('Shown in publication order. You can start anywhere.') : t('Available books in catalogue order.')}</Text>}
      </Card>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choices}>
        <Chip label={t('All languages')} selected={!language} onPress={() => setLanguage('')} />
        {languages.map(l => <Chip key={l} label={languageName(l)} selected={language === l} onPress={() => { setLanguage(l); setFilters({ ...filters, level: null }); }} />)}
      </ScrollView>
      <LibraryControls filters={filters} onChange={setFilters} levels={presentLevels(libraryEntries(inLanguage))} />
      {author && start && new Set(editions.map(b => b.workSlug)).size > 1 && <Card>
        <Text style={styles.title}>{t('Where to start')}</Text>
        <LibraryLink label={start.title + ' · ' + start.language + ' · ' + start.cefrLevel} onPress={() => openEdition(start)} />
        <Text style={styles.note}>{t('A short, accessible choice. Choose a language to compare editions in it.')}</Text>
      </Card>}
      {group.works.map((slug, i) => {
        const titles = editions.filter(b => b.workSlug === slug).sort((a, b) => Number(b.editionType === 'original') - Number(a.editionType === 'original'));
        return titles.length ? <View key={slug}>
          <Text style={styles.title}>{series ? (i + 1) + '. ' : ''}{titles[0].title}</Text>
          {titles.map(b => <LibraryLink key={b.id} onPress={() => openEdition(b)} label={languageName(b.language) + ' · ' + (b.levelProvisional ? t('Edition') : editionLabel(t, {
            kind: editionKind(b.editionType, b.isTranslation, b.literaryRegister), level: b.cefrLevel,
          }))} />)}
        </View> : null;
      })}
      {!editions.length && <Text style={styles.body}>{t('No editions match these filters.')}</Text>}
    </>}
  </Screen>;
}

const useStyles = createThemedStyles(colors => ({
  photo: { width: 100, height: 125, borderRadius: 20 },
  choices: { gap: 8 },
  name: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  note: { color: colors.muted, fontSize: 14 },
}));
