import fs from 'fs';
import path from 'path';
import { childrenApi, teachingApi } from '../src/api/api';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});

// Warning (2 Jan 2027): "Encountered two children with the same key,
// undefined." Root cause: getAttendanceForCustomer never set
// appointmentId, so QuranTeachingScreen's FlatList keyExtractor
// returned "undefined" for every attendance row.
describe('list keys are never undefined', () => {
  it('attendance rows get unique appointmentId + date even without backend id', async () => {
    global.fetch = jest.fn((url) => {
      const u = String(url);
      if (u.includes('/api/quran/enrollments')) {
        return ok([{ id: 5, studentId: 12, teacherId: 7, childId: 3, status: 'accepted', teacherName: 'Ustad' }]);
      }
      if (u.includes('/api/quran/attendance')) {
        return ok([
          { enrollmentId: 5, attendanceDate: '2027-01-02', status: 'Present' },
          { enrollmentId: 5, attendanceDate: '2027-01-01', status: 'Absent' },
        ]);
      }
      return ok([]);
    });
    const rows = await teachingApi.getAttendanceForCustomer(12, 5, 3);
    const keys = rows.map((r) => String(r.appointmentId));
    expect(keys).not.toContain('undefined');
    expect(new Set(keys).size).toBe(rows.length);
    expect(rows[0].appointmentDate).toBe('2027-01-02');
  });

  it('children/enrollments normalize id + childId/enrollmentId both ways', async () => {
    global.fetch = jest.fn((url) => {
      const u = String(url);
      if (u.includes('/api/quran/parents/')) {
        return ok({
          parent: { id: 12 },
          children: [{
            childId: 3, name: 'Ali', age: 8, gender: 'Boy',
            enrollments: [{ id: 5, teacherId: 7, status: 'accepted', attendance: [{ date: '2027-01-02', status: 'Present' }] }],
          }],
        });
      }
      if (u.includes('/api/quran/children')) {
        return ok([{ id: 3, name: 'Ali', age: 8, gender: 'Boy', enrollments: [{ enrollmentId: 5, teacherId: 7, status: 'accepted' }] }]);
      }
      return ok([]);
    });
    const children = await childrenApi.getChildren(12);
    expect(children[0].id).toBe(3);
    expect(children[0].childId).toBe(3);
    expect(children[0].enrollments[0].id).toBe(5);
    expect(children[0].enrollments[0].enrollmentId).toBe(5);

    const parent = await childrenApi.getParentChildren(7, 12);
    expect(parent.children[0].id).toBe(3);
    expect(parent.children[0].enrollments[0].enrollmentId).toBe(5);
    expect(parent.children[0].enrollments[0].attendance[0].id).toBeTruthy();
  });

  it('no screen uses a bare id key without fallback', () => {
    const root = path.join(__dirname, '..', 'src');
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) files.push(p);
    });
    walk(root);
    // key={x.id} / key={String(x.id)} / keyExtractor String(item.id)
    // with no ?? fallback. Static tab.key/day.key arrays are exempt.
    const bare = /key=\{(?:String\()?[a-zA-Z]+\.(?:id|childId|enrollmentId|appointmentId|requestId|alimId)\)?\}|keyExtractor=\{\(?item\)?\s*=>\s*String\(item\.(?:id|appointmentId)\)\}/;
    const offenders = files.filter((f) => bare.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
    const teaching = fs.readFileSync(path.join(root, 'screens/QuranTeachingScreen.js'), 'utf8');
    expect(teaching).not.toMatch(/keyExtractor=\{\(item\) => String\(item\.appointmentId\)\}/);
  });
});
