import fs from 'fs';
import path from 'path';
import { childrenApi, requestsApi, teachingApi } from '../src/api/api';
import { childInitials, validateChildForm } from '../src/components/QuranChildCard';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});
const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('add child validation (name, age, gender)', () => {
  it('accepts a complete child', () => {
    expect(validateChildForm({ name: 'Ahmed', age: '9', gender: 'Boy' })).toBeNull();
    expect(validateChildForm({ name: 'Fatima', age: 7, gender: 'Girl' })).toBeNull();
  });
  it('rejects missing name, bad age and missing gender', () => {
    expect(validateChildForm({ name: ' ', age: '9', gender: 'Boy' })).toMatch(/name/);
    expect(validateChildForm({ name: 'Ahmed', age: '2', gender: 'Boy' })).toMatch(/age/);
    expect(validateChildForm({ name: 'Ahmed', age: 'abc', gender: 'Boy' })).toMatch(/age/);
    expect(validateChildForm({ name: 'Ahmed', age: '9', gender: '' })).toMatch(/Boy or Girl/);
  });
  it('initials for child avatar', () => {
    expect(childInitials('Ahmed Raza')).toBe('AR');
    expect(childInitials('Fatima')).toBe('F');
  });
});

describe('childrenApi endpoints', () => {
  beforeEach(() => { global.fetch = jest.fn(() => ok({ success: true })); });

  it('lists and adds multiple children for a parent', async () => {
    global.fetch.mockImplementationOnce(() => ok([
      { id: 1, name: 'Ahmed', age: 9, gender: 'Boy', enrollments: [] },
      { id: 2, name: 'Fatima', age: 7, gender: 'Girl', enrollments: [] },
    ]));
    const list = await childrenApi.getChildren(12);
    expect(global.fetch.mock.calls.at(-1)[0]).toContain('/api/quran/children?parentId=12');
    expect(list).toHaveLength(2);

    await childrenApi.addChild(12, { name: 'Ali', age: '11', gender: 'Boy' });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/quran/children');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({
      parentId: 12, name: 'Ali', age: 11, gender: 'Boy',
    });
  });

  it('child profile and Alim parent view hit their endpoints', async () => {
    await childrenApi.getChildProfile(12, 2);
    expect(global.fetch.mock.calls.at(-1)[0])
      .toContain('/api/quran/children/2?parentId=12');
    await childrenApi.getParentChildren(7, 12);
    expect(global.fetch.mock.calls.at(-1)[0])
      .toContain('/api/quran/parents/12/children?teacherId=7');
  });
});

describe('per-child enrollment and progress', () => {
  beforeEach(() => { global.fetch = jest.fn(() => ok({ success: true })); });

  it('tutor request carries childId, name, gender and guardian', async () => {
    await requestsApi.createRequest({
      serviceId: 1001, customerId: 12, alimId: 7, childId: 2,
      studentName: 'Fatima', studentGender: 'Girl', studentAge: 7,
      guardianName: 'Parent Name', studentPhone: '03001234567',
      preferredDays: [1, 3], requestedTime: '17:00',
    });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/quran/enrollments');
    const body = JSON.parse(opts.body);
    expect(body.childId).toBe(2);
    expect(body.studentName).toBe('Fatima');
    expect(body.studentGender).toBe('Girl');
    expect(body.guardianName).toBe('Parent Name');
  });

  it('ruku summary picks the selected child enrollment, not the first', async () => {
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/quran/enrollments')) {
        return ok([
          { id: 21, teacherId: 7, childId: 1, studentName: 'Ahmed', status: 'accepted', teacherName: 'Mufti' },
          { id: 22, teacherId: 7, childId: 2, studentName: 'Fatima', status: 'accepted', teacherName: 'Mufti' },
        ]);
      }
      if (u.includes('/api/quran/lesson-sessions')) {
        expect(u).toContain('enrollmentId=22');
        return ok([]);
      }
      return ok([]);
    });
    const summary = await teachingApi.getRukuSummary(12, 7, null, 2);
    expect(summary.enrollmentId).toBe(22);
    expect(summary.childId).toBe(2);
    expect(summary.studentName).toBe('Fatima');
  });

  it('Alim attendance list is per child with parent name', async () => {
    global.fetch.mockImplementationOnce(() => ok([
      {
        enrollmentId: 21, parentId: 12, parentName: 'Parent', childId: 1,
        studentName: 'Ahmed', studentAge: 9, studentGender: 'Boy',
        todayAttendance: 'Present', scheduleDays: [],
      },
      {
        enrollmentId: 22, parentId: 12, parentName: 'Parent', childId: 2,
        studentName: 'Fatima', studentAge: 7, studentGender: 'Girl',
        todayAttendance: null, scheduleDays: [],
      },
    ]));
    const list = await teachingApi.getAttendanceForAlim(7);
    expect(list).toHaveLength(2);
    expect(list[0].studentName).toBe('Ahmed');
    expect(list[0].attendanceStatus).toBe('present');
    expect(list[1].studentName).toBe('Fatima');
    expect(list[1].parentName).toBe('Parent');
    expect(list[1].status).toBe('accepted');
  });

  it('present/absent marking sends enrollment, teacher and parent ids', async () => {
    await teachingApi.updateAttendance(22, 7, 'Absent', 12);
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/quran/attendance?teacherId=7');
    expect(JSON.parse(opts.body)).toEqual(expect.objectContaining({
      enrollmentId: 22, studentId: 12, status: 'Absent',
    }));
  });
});

describe('multi-child screens wiring', () => {
  it('parent Quran screen has child dropdown that opens child profile', () => {
    const src = read('src/screens/QuranTeachingScreen.js');
    expect(src).toContain('SELECT CHILD');
    expect(src).toContain('showChildPicker');
    expect(src).toContain("navigation.navigate('QuranChildProfile'");
    expect(src).toContain("navigation.navigate('QuranChildren')");
    expect(src).toContain('childrenApi.getChildren');
  });

  it('tutor search selects a child before sending the request', () => {
    const src = read('src/screens/QuranTutorSearchScreen.js');
    expect(src).toContain('Select child');
    expect(src).toContain('childId: selectedChild.id');
    expect(src).toContain('studentGender: selectedChild.gender');
  });

  it('Alim parent profile shows all children with present/absent + ruku', () => {
    const src = read('src/screens/alim/AlimParentProfile.js');
    expect(src).toContain('childrenApi.getParentChildren');
    expect(src).toContain("'Present'");
    expect(src).toContain("'Absent'");
    expect(src).toContain('Mark ruku complete');
    expect(src).toContain('teachingApi.updateAttendance');
  });

  it('navigator registers children, child profile and parent profile', () => {
    const src = read('src/navigation/AppNavigator.js');
    expect(src).toContain('name="QuranChildren"');
    expect(src).toContain('name="QuranChildProfile"');
    expect(src).toContain('name="AlimParentProfile"');
  });

  it('no Ask/Answer Question service anywhere in new screens', () => {
    for (const file of [
      'src/screens/QuranChildrenScreen.js',
      'src/screens/QuranChildProfileScreen.js',
      'src/screens/alim/AlimParentProfile.js',
    ]) {
      expect(read(file)).not.toMatch(/Ask Question|Answer Questions/);
    }
  });
});
