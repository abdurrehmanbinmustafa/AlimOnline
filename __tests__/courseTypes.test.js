const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

import {
  COURSE_TYPES,
  courseTypeLabel,
  courseTypesLabel,
  normalizeCourseTypes,
  toggleCourseType,
} from '../src/utils/courseTypes';

describe('course types (Qirat / Memorization / Recitation)', () => {
  test('teen options hain, sahi labels ke saath', () => {
    expect(COURSE_TYPES.map((t) => t.id)).toEqual(['Qirat', 'Memorization', 'Recitation']);
    expect(courseTypeLabel('Memorization')).toBe('Memorization (Hifz)');
    expect(courseTypeLabel('Qirat')).toBe('Qirat');
  });

  test('normalize: array, CSV, alias, dedupe, canonical order', () => {
    expect(normalizeCourseTypes(['Recitation', 'Qirat'])).toEqual(['Qirat', 'Recitation']);
    expect(normalizeCourseTypes('Memorization,Qirat')).toEqual(['Qirat', 'Memorization']);
    expect(normalizeCourseTypes(['hifz', 'Hifz', 'tilawat'])).toEqual(['Memorization', 'Recitation']);
    expect(normalizeCourseTypes(['Qirat', 'Qirat', 'bogus'])).toEqual(['Qirat']);
    expect(normalizeCourseTypes(null)).toEqual([]);
    expect(normalizeCourseTypes(undefined)).toEqual([]);
    expect(normalizeCourseTypes('')).toEqual([]);
  });

  test('checkbox toggle: ek, do, teeno — phir uncheck', () => {
    let selected = [];
    selected = toggleCourseType(selected, 'Qirat');
    expect(selected).toEqual(['Qirat']);
    selected = toggleCourseType(selected, 'Memorization');
    selected = toggleCourseType(selected, 'Recitation');
    expect(selected).toEqual(['Qirat', 'Memorization', 'Recitation']);
    selected = toggleCourseType(selected, 'Qirat');
    expect(selected).toEqual(['Memorization', 'Recitation']);
    expect(courseTypesLabel(selected)).toBe('Memorization (Hifz) · Recitation');
  });

  test('tutor search mein checkboxes + kam az kam ek ki validation + payload', () => {
    const screen = read('src/screens/QuranTutorSearchScreen.js');
    expect(screen).toContain('COURSE_TYPES.map');
    expect(screen).toContain('accessibilityRole="checkbox"');
    expect(screen).toContain('toggleCourseType');
    expect(screen).toContain('Select course type');
    expect(screen).toContain('courseTypes,');
  });

  test('api adapter payload aur normalization', () => {
    const api = read('src/api/api.js');
    expect(api).toContain('courseTypes: normalizeCourseTypes(data.courseTypes)');
    expect(api).toContain('courseTypes: normalizeCourseTypes(r.courseTypes)');
    expect(api).toContain('courseTypes: normalizeCourseTypes(e.courseTypes)');
  });

  test('badges parent aur Alim dono sides par', () => {
    [
      'src/screens/QuranChildProfileScreen.js',
      'src/screens/QuranTeachingScreen.js',
      'src/screens/alim/NewRequests.js',
      'src/screens/alim/AlimParentProfile.js',
      'src/screens/alim/AlimStudentProfile.js',
    ].forEach((rel) => {
      expect(read(rel)).toContain('CourseTypeBadges');
    });
  });

  test('backend: column auto-upgrade, validation, endpoints return types', () => {
    const controller = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(controller).toContain('AllowedCourseTypes = ["Qirat", "Memorization", "Recitation"]');
    expect(controller).toContain('Course type must be Qirat, Memorization (Hifz) or Recitation.');
    expect(controller).toContain('CourseTypes = courseTypesCsv');
    expect(controller).toContain('CourseTypeList(e.CourseTypes)');
    expect(controller).toContain('CourseTypeList(request.courseTypes)');
    expect(read('backend/api/AlimNext.Api/Program.cs'))
      .toContain("COL_LENGTH('dbo.quran_enrollments', 'course_types')");
    expect(read('backend/api/AlimNext.Api/Models/DomainModels.cs'))
      .toContain('public string? CourseTypes');
    expect(read('database/sql-server-schema.sql')).toContain('course_types NVARCHAR(100)');
    expect(read('database/upgrade-features.sql')).toContain('course_types NVARCHAR(100)');
  });
});
