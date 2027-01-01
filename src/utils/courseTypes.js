// Quran tutoring course types: parent checkbox se select karta hai ke
// bache ko Alim se kya parhana hai — Qirat, Memorization (Hifz),
// Recitation. Ek, do ya teeno, jo chahe.
export const COURSE_TYPES = [
  {
    id: 'Qirat',
    label: 'Qirat',
    urdu: 'قرات',
    hint: 'Tajweed ke saath sahi parhna',
  },
  {
    id: 'Memorization',
    label: 'Memorization (Hifz)',
    urdu: 'حفظ',
    hint: 'Quran Pak yaad karwana',
  },
  {
    id: 'Recitation',
    label: 'Recitation',
    urdu: 'تلاوت',
    hint: 'Rozana tilawat / nazra parhna',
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

// Custom / Other: parent apni marzi ki cheez type kar sakta hai,
// maslan Qaida, Duas, Namaz. Trim karke, max 100 characters.
export const CUSTOM_COURSE_MAX_LENGTH = 100;

export const normalizeCustomCourse = (value) =>
  String(value || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim()
    .slice(0, CUSTOM_COURSE_MAX_LENGTH);

// Kam az kam ek selection: checkbox ho YA custom text likha ho.
export const hasCourseSelection = (courseTypes, customCourse) =>
  normalizeCourseTypes(courseTypes).length > 0
  || normalizeCustomCourse(customCourse).length > 0;

export const courseSelectionLabel = (courseTypes, customCourse) => {
  const parts = normalizeCourseTypes(courseTypes).map(courseTypeLabel);
  const custom = normalizeCustomCourse(customCourse);
  if (custom) parts.push(custom);
  return parts.join(' · ');
};
