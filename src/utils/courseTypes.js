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
