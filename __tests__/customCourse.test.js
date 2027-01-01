const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

import {
  CUSTOM_COURSE_MAX_LENGTH,
  courseSelectionLabel,
  hasCourseSelection,
  normalizeCustomCourse,
} from '../src/utils/courseTypes';

describe('custom course text box (maslan Qaida)', () => {
  test('normalize: trim, control saaf, max length', () => {
    expect(normalizeCustomCourse('  Qaida  ')).toBe('Qaida');
    expect(normalizeCustomCourse('Noorani Qaida + Duas')).toBe('Noorani Qaida + Duas');
    expect(normalizeCustomCourse('')).toBe('');
    expect(normalizeCustomCourse(null)).toBe('');
    expect(normalizeCustomCourse(undefined)).toBe('');
    expect(normalizeCustomCourse('   ')).toBe('');
    expect(normalizeCustomCourse('x'.repeat(150))).toHaveLength(CUSTOM_COURSE_MAX_LENGTH);
  });

  test('custom-only bhi kam az kam ek selection hai', () => {
    expect(hasCourseSelection([], 'Qaida')).toBe(true);
    expect(hasCourseSelection(['Qirat'], '')).toBe(true);
    expect(hasCourseSelection(['Qirat'], 'Qaida')).toBe(true);
    expect(hasCourseSelection([], '')).toBe(false);
    expect(hasCourseSelection([], '   ')).toBe(false);
    expect(hasCourseSelection(null, null)).toBe(false);
  });

  test('label mein custom exact jaisa type kiya waisa', () => {
    expect(courseSelectionLabel([], 'Qaida')).toBe('Qaida');
    expect(courseSelectionLabel(['Qirat'], 'Qaida')).toBe('Qirat · Qaida');
    expect(courseSelectionLabel(['Memorization'], '')).toBe('Memorization (Hifz)');
  });

  test('tutor search: checkboxes ke neeche Custom text box + validation + payload', () => {
    const screen = read('src/screens/QuranTutorSearchScreen.js');
    expect(screen).toContain('Custom / Other (apni cheez likhein)');
    expect(screen).toContain('accessibilityLabel="Custom course"');
    expect(screen).toContain('Maslan Qaida, Duas, Namaz');
    expect(screen).toContain('hasCourseSelection(courseTypes, customCourse)');
    expect(screen).toContain('customCourse: normalizeCustomCourse(customCourse)');
    // Text box checkboxes ke baad aata hai.
    expect(screen.indexOf('COURSE_TYPES.map'))
      .toBeLessThan(screen.indexOf('Custom / Other (apni cheez likhein)'));
  });

  test('api adapter: payload aur har jagah normalization', () => {
    const api = read('src/api/api.js');
    expect(api).toContain('customCourse: normalizeCustomCourse(data.customCourse)');
    expect(api).toContain('customCourse: normalizeCustomCourse(r.customCourse)');
    expect(api).toContain('customCourse: normalizeCustomCourse(e.customCourse)');
    expect(api).toContain('customCourse: normalizeCustomCourse(s.customCourse)');
    expect(api).toContain('customCourse: normalizeCustomCourse(enrollment?.customCourse)');
  });

  test('badges: custom parent aur Alim dono sides par exact text', () => {
    const badges = read('src/components/CourseTypeBadges.js');
    expect(badges).toContain('normalizeCustomCourse(customCourse)');
    expect(badges).toContain('{custom}');
    [
      'src/screens/QuranChildProfileScreen.js',
      'src/screens/QuranTeachingScreen.js',
      'src/screens/alim/NewRequests.js',
      'src/screens/alim/AlimParentProfile.js',
      'src/screens/alim/AlimStudentProfile.js',
    ].forEach((rel) => {
      expect(read(rel)).toContain('customCourse=');
    });
  });

  test('backend: column auto-upgrade, validation, endpoints return custom', () => {
    const controller = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(controller).toContain('NormalizeCustomCourse(request.CustomCourse)');
    expect(controller).toContain('Custom course must be 100 characters or fewer.');
    expect(controller).toContain('CustomCourse = customCourse');
    expect(controller).toContain('customCourse = x.CustomCourse');
    expect(controller).toContain('request.customCourse');
    expect(read('backend/api/AlimNext.Api/Program.cs'))
      .toContain("COL_LENGTH('dbo.quran_enrollments', 'custom_course')");
    expect(read('backend/api/AlimNext.Api/Models/DomainModels.cs'))
      .toContain('public string? CustomCourse');
    expect(read('backend/api/AlimNext.Api/Dtos/Dtos.cs'))
      .toContain('public string? CustomCourse');
    expect(read('database/sql-server-schema.sql')).toContain('custom_course NVARCHAR(100)');
    expect(read('database/upgrade-features.sql')).toContain('custom_course NVARCHAR(100)');
  });
});
