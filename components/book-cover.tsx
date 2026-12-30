import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/src/api';
import { bookInk, coverImageUrl, titleFit, titleInitial } from '@/src/cover-art';
import { fonts, radii } from '@/src/theme';

/** Printed matter keeps its paper in the dark: a cover does not invert. */
const paper = '#F4EEE6';
const authorInk = '#5F5560';

/**
 * The cover the web prints (Book Covers 1a, 2a): a picture over a title block, one ink on one paper. The
 * picture is a public-domain period illustration; a work without one carries its title's initial on the ink.
 * Under 44pt the picture is the whole cover, because the row beside it already says the title.
 */
export function BookCover({ title, author, workSlug, coverUrl, width, height }: {
  title: string;
  author: string;
  workSlug: string;
  coverUrl: string | null;
  width: number;
  height: number;
}) {
  const { t } = useTranslation();
  const [imageFailed, setImageFailed] = useState(false);
  const covers = useQuery({ queryKey: ['cover-art'], queryFn: api.coverArt, staleTime: 60 * 60_000 });
  useEffect(() => setImageFailed(false), [coverUrl]);
  const label = t('{title} by {author} cover', { title, author });
  const art = covers.data?.find((cover) => cover.workSlug === workSlug);
  const ink = bookInk(workSlug);
  const size = { width, height, borderRadius: width < 60 ? 3 : radii.paper };
  const small = width <= 44;

  if (!art && coverUrl && !imageFailed) {
    return <Image source={coverUrl} style={[styles.cover, size]} contentFit="cover" transition={180} onError={() => setImageFailed(true)} accessibilityLabel={label} />;
  }

  // The lettering is part of the artwork. The caption and accessibility label carry the scalable text.
  const fit = titleFit(title);
  const titleSize = Math.max(6, width * { large: 0.0816, medium: 0.0714, small: 0.0612, line: 0.0612 }[fit] * (width < 80 ? 1.3 : 1));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.shadow, size]}>
      <View style={[styles.cover, size]}>
        <View style={[styles.plate, { backgroundColor: art ? paper : ink }]}>
          {art ? (
            <>
              <Image source={coverImageUrl(art)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: `${art.focusX}%`, top: `${art.focusY}%` }} transition={180} />
              {/* Any picture turns grey, then paper where it was white and the book's ink where it was black. */}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: '#808080', mixBlendMode: 'saturation' }]} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: paper, mixBlendMode: 'multiply' }]} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: ink, mixBlendMode: 'screen' }]} />
            </>
          ) : (
            <Text allowFontScaling={false} style={[styles.initial, { fontSize: width * 0.56, lineHeight: width * 0.7 }]}>{titleInitial(title)}</Text>
          )}
        </View>
        {!small && (
          <View style={[styles.block, { borderTopColor: ink, borderTopWidth: Math.max(1, width / 100), paddingHorizontal: width * 0.0765, paddingTop: width * 0.055, paddingBottom: width * 0.06 }]}>
            <Text allowFontScaling={false} numberOfLines={fit === 'line' ? 1 : width < 80 ? 2 : 3} style={[styles.title, { color: ink, fontSize: titleSize, lineHeight: Math.ceil(titleSize * 1.2) }]}>{title}</Text>
            {width >= 80 && <Text allowFontScaling={false} numberOfLines={1} style={[styles.author, { fontSize: Math.max(6, width * 0.051) }]}>{author.toUpperCase()}</Text>}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { backgroundColor: paper, boxShadow: '1px 1px 1px rgba(44, 37, 48, 0.14), 2px 3px 6px rgba(44, 37, 48, 0.13), 3px 7px 14px rgba(44, 37, 48, 0.12)' },
  cover: { overflow: 'hidden', backgroundColor: paper },
  plate: { flex: 1, overflow: 'hidden', isolation: 'isolate', alignItems: 'center', justifyContent: 'center' },
  initial: { color: paper, fontFamily: fonts.serifItalic },
  block: { minHeight: '33.333%', justifyContent: 'space-between' },
  title: { fontFamily: fonts.serif, includeFontPadding: false },
  author: { includeFontPadding: false, color: authorInk, fontFamily: fonts.sansMedium, letterSpacing: 0.4 },
});
