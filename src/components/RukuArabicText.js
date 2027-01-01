import React, {useMemo} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors, radius, spacing} from '../theme';
import {QURAN_ARABIC_SOURCE, rukuAyahs} from '../utils/quranArabic';

const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#C9A227';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';

// Arabic-Indic digits for ayah numbers, e.g. 7 -> ٧
const toArabicDigits = (value) =>
  String(value).replace(/\d/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);

/**
 * Exact Arabic ayahs of one ruku, RTL, offline (Tanzil Uthmani).
 * Jo Ruku current/selected hai, usi ki Arabic yahan dikhti hai;
 * ruku badalte hi Arabic bhi badal jati hai.
 */
const RukuArabicText = ({overall, title = 'Arabic of this Ruku'}) => {
  const ayahs = useMemo(() => rukuAyahs(overall), [overall]);
  if (!ayahs.length) return null;
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {ayahs.map((item) => (
        <View key={`${item.surah}-${item.ayah}`}>
          {item.isSurahStart ? (
            <Text style={styles.surahHeading}>
              سُورَةُ {item.surahName} · {item.transliteration} ({item.surah})
            </Text>
          ) : null}
          <Text style={styles.ayah} accessibilityLabel={`Surah ${item.surah} ayah ${item.ayah}`}>
            {item.text} ﴿{toArabicDigits(item.ayah)}﴾
          </Text>
        </View>
      ))}
      <Text style={styles.source}>{QURAN_ARABIC_SOURCE}</Text>
    </View>
  );
};

export default RukuArabicText;

const styles = StyleSheet.create({
  container: {
    marginTop: spacing.medium,
    padding: spacing.large,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: radius.surface,
  },
  title: {color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 0.7},
  surahHeading: {
    color: HERO,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    writingDirection: 'rtl',
    marginTop: spacing.medium,
    marginBottom: 4,
  },
  ayah: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 44,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 6,
  },
  source: {color: colors.muted, fontSize: 10.5, marginTop: spacing.medium},
});
