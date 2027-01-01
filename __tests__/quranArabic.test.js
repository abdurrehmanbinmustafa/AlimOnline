import fs from 'fs';
import path from 'path';
import {
  ayahText,
  ayahsInRange,
  rukuAyahs,
  surahCount,
  surahInfo,
  totalAyahCount,
} from '../src/utils/quranArabic';
import {SURAH_AYAH_COUNTS, rukuAyahRange} from '../src/utils/quranRuku';

describe('bundled Uthmani Arabic data (Tanzil, offline)', () => {
  it('has 114 surahs and 6236 ayahs matching canonical counts', () => {
    expect(surahCount()).toBe(114);
    expect(totalAyahCount()).toBe(6236);
    for (let surah = 1; surah <= 114; surah += 1) {
      expect(surahInfo(surah).ayahCount).toBe(SURAH_AYAH_COUNTS[surah - 1]);
    }
  });

  it('Al-Fatiha 1:1-7 exact text', () => {
    expect(ayahText(1, 1)).toBe('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
    expect(ayahText(1, 2)).toContain('ٱلْحَمْدُ لِلَّهِ');
    expect(ayahText(1, 7)).toContain('وَلَا ٱلضَّآلِّينَ');
    expect(surahInfo(1).name).toBe('الفاتحة');
  });

  it('last ayahs exact text', () => {
    expect(ayahText(114, 1)).toContain('قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ');
    expect(ayahText(114, 6)).toBe('مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ');
    expect(ayahText(112, 1)).toContain('قُلْ هُوَ ٱللَّهُ أَحَدٌ');
    expect(ayahText(9, 1)).toContain('بَرَآءَةٌ');
  });

  it('ruku 1 is exactly Surah 1:1-7 Arabic', () => {
    const ayahs = rukuAyahs(1);
    expect(ayahs).toHaveLength(7);
    expect(ayahs.map((a) => `${a.surah}:${a.ayah}`)).toEqual([
      '1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7',
    ]);
    expect(ayahs[0].text).toBe(ayahText(1, 1));
    expect(ayahs[6].text).toBe(ayahText(1, 7));
    expect(ayahs[0].isSurahStart).toBe(true);
  });

  it('last ruku 556 is exactly Surah 114:1-6 Arabic', () => {
    const ayahs = rukuAyahs(556);
    expect(ayahs).toHaveLength(6);
    expect(ayahs[0]).toMatchObject({surah: 114, ayah: 1, isSurahStart: true});
    expect(ayahs[5]).toMatchObject({surah: 114, ayah: 6});
    expect(ayahs[5].text).toBe('مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ');
  });

  it('every ruku returns exactly its ayah range, all with Arabic text', () => {
    for (let overall = 1; overall <= 556; overall += 1) {
      const range = rukuAyahRange(overall);
      const ayahs = rukuAyahs(overall);
      expect(ayahs).toHaveLength(range.ayahCount);
      expect(ayahs[0]).toMatchObject({surah: range.startSurah, ayah: range.startAyah});
      expect(ayahs[ayahs.length - 1]).toMatchObject({
        surah: range.endSurah, ayah: range.endAyah,
      });
      ayahs.forEach((a) => expect(a.text.length).toBeGreaterThan(0));
    }
  });

  it('cross-surah range carries surah heading flags where surah changes', () => {
    const ayahs = ayahsInRange({startSurah: 1, startAyah: 6, endSurah: 2, endAyah: 2});
    expect(ayahs.map((a) => `${a.surah}:${a.ayah}`)).toEqual(['1:6', '1:7', '2:1', '2:2']);
    expect(ayahs.filter((a) => a.isSurahStart).map((a) => a.surah)).toEqual([1, 2]);
    expect(ayahs[2].surahName).toBe('البقرة');
  });

  it('invalid ruku returns empty', () => {
    expect(rukuAyahs(0)).toEqual([]);
    expect(rukuAyahs(557)).toEqual([]);
  });
});

describe('screen wiring', () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

  it('Quran teaching shows current and selected ruku Arabic', () => {
    const screen = read('src/screens/QuranTeachingScreen.js');
    expect(screen).toContain('RukuArabicText overall={summary.currentRukuOverall}');
    expect(screen).toContain('RukuArabicText overall={selectedRuku}');
  });

  it('Alim student profile shows current ruku Arabic', () => {
    const screen = read('src/screens/alim/AlimStudentProfile.js');
    expect(screen).toContain('RukuArabicText overall={rukuSummary.currentRukuOverall}');
  });

  it('component is RTL with ayah numbers and attribution, no network fetch', () => {
    const component = read('src/components/RukuArabicText.js');
    expect(component).toContain("writingDirection: 'rtl'");
    expect(component).toContain('QURAN_ARABIC_SOURCE');
    const util = read('src/utils/quranArabic.js');
    expect(util).not.toContain('fetch(');
    expect(util).toContain("require('../data/quranUthmani.json')");
  });
});
