// Profile gender (user + Alim). Female Alim ko Aalima kaha jata hai,
// taake parent bachche ke liye female teacher dhoond sake.
export const GENDER_OPTIONS = ['Male', 'Female'];

export const normalizeGender = (value) =>
  GENDER_OPTIONS.find(
    (option) => option.toLowerCase() === String(value || '').trim().toLowerCase(),
  ) || '';

export const alimTitle = (gender) =>
  normalizeGender(gender) === 'Female' ? 'Aalima' : 'Alim';

// Search filter: 'All' | 'Male' | 'Female'. Gender na set ho to
// specific filter mein nahi aata (Aalima dhoondne par sirf Female).
export const matchesGenderFilter = (gender, filter) => {
  const wanted = normalizeGender(filter);
  if (!wanted) return true;
  return normalizeGender(gender) === wanted;
};
