/**
 * Exact Arabic (Uthmani) text of the Quran, bundled offline.
 *
 * Source: Tanzil Project (tanzil.net) Uthmani text, Creative Commons
 * Attribution 3.0, copied verbatim (see notice inside the data file).
 * 114 surahs, 6236 ayahs. No runtime network fetch — the JSON is
 * required lazily on first use so app startup does not parse it.
 */
import {rukuAyahRange} from './quranRuku';

let cached = null;

const loadData = () => {
  if (!cached) {
    // eslint-disable-next-line global-require
    cached = require('../data/quranUthmani.json');
  }
  return cached;
};

export const QURAN_ARABIC_SOURCE =
  'Arabic text: Tanzil Project (tanzil.net), Uthmani, CC BY 3.0';

export const surahCount = () => loadData().surahs.length;

export const totalAyahCount = () =>
  loadData().surahs.reduce((sum, surah) => sum + surah.ayahs.length, 0);

export const surahInfo = (surah) => {
  const entry = loadData().surahs[Number(surah) - 1];
  if (!entry) return null;
  return {
    surah: Number(surah),
    name: entry.name,
    transliteration: entry.transliteration,
    ayahCount: entry.ayahs.length,
  };
};

export const ayahText = (surah, ayah) => {
  const entry = loadData().surahs[Number(surah) - 1];
  if (!entry) return null;
  return entry.ayahs[Number(ayah) - 1] || null;
};

/**
 * Ayahs of one overall ruku (1..556), exact Arabic, in reading order.
 * Returns [{surah, ayah, text, surahName, transliteration,
 *           isSurahStart}] or [] for an invalid ruku. Cross-surah
 * rukus carry isSurahStart on the first ayah of each new surah so
 * the UI can show a surah heading where the surah changes.
 */
export const ayahsInRange = (range) => {
  if (!range) return [];
  const data = loadData();
  const result = [];
  for (let surah = range.startSurah; surah <= range.endSurah; surah += 1) {
    const entry = data.surahs[surah - 1];
    if (!entry) continue;
    const from = surah === range.startSurah ? range.startAyah : 1;
    const to = surah === range.endSurah ? range.endAyah : entry.ayahs.length;
    for (let ayah = from; ayah <= to; ayah += 1) {
      result.push({
        surah,
        ayah,
        text: entry.ayahs[ayah - 1],
        surahName: entry.name,
        transliteration: entry.transliteration,
        isSurahStart: ayah === from,
      });
    }
  }
  return result;
};

export const rukuAyahs = (overall) => ayahsInRange(rukuAyahRange(overall));
