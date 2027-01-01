// Quran tutoring course types: parent checkbox se select karta hai ke
// bache ko Alim se kya parhana hai — Qirat, Memorization (Hifz),
// Recitation. Ek, do ya teeno, jo chahe.
export const COURSE_TYPES = [
  {
    id: 'Qirat',
    label: 'Qirat',
    urdu: 'قرات',
    hint: 'Correct reading with Tajweed',
  },
  {
    id: 'Memorization',
    label: 'Memorization (Hifz)',
    urdu: 'حفظ',
    hint: 'Memorizing the Holy Quran',
  },
  {
    id: 'Recitation',
    label: 'Recitation',
    urdu: 'تلاوت',
    hint: 'Daily recitation / reading',
  },
];

const ALIASES = {
  qirat: 'Qirat',
  qiraat: 'Qirat',
  tajweed: 'Qirat',
  memorization: 'Memorization',
  memorisation: 'Memorization',
  hifz: 'Memorization',
  hifdh: 'Memorization',
  recitation: 'Recitation',
  tilawat: 'Recitation',
  nazra: 'Recitation',
  nazira: 'Recitation',
};

// Array ya comma-separated string dono accept; canonical order mein
// deduped ids wapas. Unknown values drop ho jati hain.
export const normalizeCourseTypes = (value) => {
  const raw = Array.isArray(value)
    ? value
    : String(value || '').split(',');
  const picked = new Set();
  raw.forEach((item) => {
    const id = ALIASES[String(item || '').trim().toLowerCase()];
    if (id) picked.add(id);
  });
  return COURSE_TYPES.map((type) => type.id).filter((id) => picked.has(id));
};

export const toggleCourseType = (selected, id) => {
  const current = normalizeCourseTypes(selected);
  return current.includes(id)
    ? current.filter((item) => item !== id)
    : normalizeCourseTypes([...current, id]);
};

export const courseTypeLabel = (id) =>
  COURSE_TYPES.find((type) => type.id === id)?.label || id;

export const courseTypesLabel = (value) =>
  normalizeCourseTypes(value).map(courseTypeLabel).join(' · ');

// Custom / Other: the parent can type anything else,
// for example Qaida, Duas, Namaz. Trimmed, max 100 characters.
export const CUSTOM_COURSE_MAX_LENGTH = 100;

export const normalizeCustomCourse = (value) =>
  String(value || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim()
    .slice(0, CUSTOM_COURSE_MAX_LENGTH);

// At least one selection: a checkbox OR custom text.
export const hasCourseSelection = (courseTypes, customCourse) =>
  normalizeCourseTypes(courseTypes).length > 0
  || normalizeCustomCourse(customCourse).length > 0;

export const courseSelectionLabel = (courseTypes, customCourse) => {
  const parts = normalizeCourseTypes(courseTypes).map(courseTypeLabel);
  const custom = normalizeCustomCourse(customCourse);
  if (custom) parts.push(custom);
  return parts.join(' · ');
};
