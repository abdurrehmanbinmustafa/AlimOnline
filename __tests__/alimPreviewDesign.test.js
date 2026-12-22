const fs = require('fs');
const path = require('path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const ALIM_SCREENS = [
  'AlimDashboard',
  'NewRequests',
  'AlimAppointments',
  'AlimAvailability',
  'AlimHistory',
  'AlimProfile',
  'AlimTeachingAttendance',
  'AlimStudentProfile',
];

// The Alim side must look like the approved visual preview
// (alimonline-preview.html Alim screens): light #E8F4EB canvas, simple
// back + 18px title + muted subtitle headers (NOT dark hero header
// bars), white radius-14 cards with #D8E8DD border, #11734E radius-12
// buttons, #DFF0E5 pill badges, green circle avatars.
describe('alim preview design tokens', () => {
  const {preview, previewStyles} = require('../src/screens/alim/alimPreviewStyles');

  it('matches the preview palette and radii', () => {
    expect(preview.canvas).toBe('#E8F4EB');
    expect(preview.brand).toBe('#11734E');
    expect(preview.hero).toBe('#0B4D33');
    expect(preview.badgeBackground).toBe('#DFF0E5');
    expect(preview.border).toBe('#D8E8DD');
    expect(preview.cardRadius).toBe(14);
    expect(preview.buttonRadius).toBe(12);
    expect(preview.metricRadius).toBe(9);
    expect(preview.tileRadius).toBe(10);
  });

  it('header is back chevron + 18px title + muted subtitle', () => {
    expect(previewStyles.headerTitle.fontSize).toBe(18);
    expect(previewStyles.headerSubtitle.color).toBe(preview.muted);
    expect(previewStyles.headerBlock.backgroundColor).toBeUndefined();
  });

  it('card, badge, avatar and buttons match the preview', () => {
    expect(previewStyles.card).toMatchObject({
      backgroundColor: '#FFFFFF',
      borderWidth: 1,
      borderColor: '#D8E8DD',
      borderRadius: 14,
      padding: 16,
    });
    expect(previewStyles.badge.backgroundColor).toBe('#DFF0E5');
    expect(previewStyles.avatar).toMatchObject({
      width: 46,
      height: 46,
      backgroundColor: '#11734E',
    });
    expect(previewStyles.avatarLarge).toMatchObject({width: 72, height: 72});
    expect(previewStyles.primaryButton).toMatchObject({
      backgroundColor: '#11734E',
      borderRadius: 12,
      padding: 15,
    });
    expect(previewStyles.outlineButton).toMatchObject({
      backgroundColor: '#FFFFFF',
      borderWidth: 1.5,
      borderColor: '#11734E',
      borderRadius: 12,
    });
    expect(previewStyles.rejectButton.borderColor).toBe('#E5B4AE');
    expect(previewStyles.rukuFeedback).toMatchObject({
      color: '#0B4D33',
      fontSize: 14.5,
      fontWeight: '700',
    });
    expect(previewStyles.rukuFeedback.backgroundColor).toBeUndefined();
  });
});

describe('every alim screen uses the preview design', () => {
  it.each(ALIM_SCREENS)('%s imports the shared preview styles', name => {
    const src = read(`src/screens/alim/${name}.js`);
    expect(src).toContain("from './alimPreviewStyles'");
    expect(src).toContain('previewStyles.');
  });

  it.each(ALIM_SCREENS)('%s has no dark hero header bar', name => {
    const src = read(`src/screens/alim/${name}.js`);
    expect(src).not.toContain('styles.topBar');
    expect(src).not.toContain('ALIM WORKSPACE');
    expect(src).not.toContain('barStyle="light-content"');
    // No header/topBar style painted with the dark hero colour; the
    // dashboard hero card is the only dark surface.
    expect(src).not.toMatch(/(header|topBar)\w*: \{[^}]*backgroundColor: (HERO|preview\.hero)/);
  });

  it('sub-screens use the light back + title + subtitle header', () => {
    for (const name of ALIM_SCREENS.filter(n => n !== 'AlimDashboard')) {
      const src = read(`src/screens/alim/${name}.js`);
      expect(src).toContain('styles.headerBlock');
      expect(src).toContain('styles.headerTitleRow');
      expect(src).toContain('name="chevron-left"');
    }
  });

  it('dashboard keeps the dark hero card and preview tiles', () => {
    const src = read('src/screens/alim/AlimDashboard.js');
    expect(src).toContain('backgroundColor: preview.hero');
    expect(src).toContain('Your work, at a glance.');
    for (const tile of [
      'New requests',
      'Appointments',
      'Availability',
      'History',
      'Quran attendance',
    ]) {
      expect(src).toContain(`title="${tile}"`);
    }
    expect(src).toContain('Attendance & ruku progress');
    expect(src).toContain("navigation.navigate('AlimHistory')");
  });
});

describe('marked ruku + view profile flow (preview order)', () => {
  it('attendance card: view profile outline, then mark ruku solid, then feedback', () => {
    const src = read('src/screens/alim/AlimTeachingAttendance.js');
    const viewProfile = src.indexOf('View student profile');
    const markRuku = src.indexOf("'Mark ruku complete'");
    const feedback = src.indexOf('styles.rukuFeedback');
    expect(viewProfile).toBeGreaterThan(-1);
    expect(markRuku).toBeGreaterThan(viewProfile);
    expect(feedback).toBeGreaterThan(markRuku);
    expect(src).toContain("navigation.navigate('AlimStudentProfile'");
    expect(src).toContain('profileButton: {...previewStyles.outlineButton');
    expect(src).toContain('rukuButton: {...previewStyles.primaryButton');
    expect(src).toContain('rukuFeedback: {...previewStyles.rukuFeedback}');
    expect(src).toContain('Ruku marked complete ✓');
  });

  it('student profile: badge, big current lesson, counts, rows, mark ruku', () => {
    const src = read('src/screens/alim/AlimStudentProfile.js');
    expect(src).toContain('Quran Teaching student');
    expect(src).toContain('RUKU-WISE QURAN PROGRESS');
    expect(src).toMatch(/currentLessonTitle: \{[^}]*fontSize: 24/);
    expect(src).toContain('rukus ·');
    for (const label of ['Start date', 'Last lesson', 'Estimated completion']) {
      expect(src).toContain(`>${label}<`);
    }
    expect(src).toContain('>Mark ruku complete</Text>');
    expect(src).toContain('markedFeedback: {...previewStyles.rukuFeedback}');
    // Progress card comes before last-completed / recent sections.
    expect(src.indexOf('RUKU-WISE QURAN PROGRESS')).toBeLessThan(
      src.indexOf('Last completed lesson'),
    );
  });
});
