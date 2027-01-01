import { colors, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


import React, { useCallback, useContext, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../../context/AuthContext';
import { teachingApi } from '../../api/api';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  RUKU_PER_JUZ,
  TOTAL_RUKUS,
  estimateLabel,
  formatRukuDate,
  lessonLabel,
  nextRukuNumber,
  normalizeRukuSummary,
  rukuRangeLabel,
} from '../../utils/quranRuku';
import RukuArabicText from '../../components/RukuArabicText';
import CourseTypeBadges from '../../components/CourseTypeBadges';
import LessonNoteInput from '../../components/LessonNoteInput';
import LessonHistoryFilter from '../../components/LessonHistoryFilter';
import { filterLessonHistory } from '../../utils/lessonHistory';

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString();
};

const getInitials = (name) => (name || 'Student')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0])
  .join('')
  .toUpperCase() || 'S';

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : '';
};

const AlimStudentProfile = ({ navigation, route }) => {
  const { user } = useContext(AuthContext);
  const { customerId, studentName, enrollmentId, parentId } = route.params || {};
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingRuku, setMarkingRuku] = useState(false);
  const [lastMarkedLabel, setLastMarkedLabel] = useState('');
  const markingRef = useRef(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [todayAttendance, setTodayAttendance] = useState('');
  const [lessonNote, setLessonNote] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadProfile = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId || !customerId) {
      setError('Student profile is unavailable.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const result = await teachingApi.getStudentProfile(alimId, customerId, enrollmentId);
      const nextProfile = result && typeof result === 'object' ? result : {};
      // Student profile carries rukuSummary; fall back to the summary
      // endpoint if an older backend response does not include it.
      if (!nextProfile.rukuSummary) {
        try {
          nextProfile.rukuSummary = await teachingApi.getRukuSummary(customerId, alimId, enrollmentId);
        } catch (summaryError) {
          nextProfile.rukuSummary = null;
        }
      }
      setProfile(nextProfile);
    } catch (requestError) {
      setError(requestError.message || 'Could not load this student profile.');
    } finally {
      setLoading(false);
    }
  }, [customerId, enrollmentId, user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
      return () => {};
    }, [loadProfile])
  );

  const markAttendance = async (status) => {
    const alimId = user?.alimId || user?.userId;
    const targetEnrollmentId = enrollmentId || profile?.enrollmentId;
    if (!alimId || !targetEnrollmentId || savingAttendance) return;
    try {
      setSavingAttendance(true);
      await teachingApi.updateAttendance(
        targetEnrollmentId, alimId, status, customerId,
      );
      setTodayAttendance(status);
    } catch (requestError) {
      Alert.alert('Could not save attendance', requestError.message || 'Try again.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const recentLessons = Array.isArray(profile?.recentLessons) ? profile.recentLessons : [];
  const lastCompletedLesson = recentLessons.find(
    (lesson) => ['completed', 'present'].includes(lesson.status?.toLowerCase()),
  );
  const rukuSummary = normalizeRukuSummary(profile?.rukuSummary);

  const markRukuComplete = async () => {
    // Double-submit guard: one tap = one ruku.
    if (markingRef.current || !customerId || !rukuSummary) {
      return;
    }
    const rukuNumber = nextRukuNumber(rukuSummary);
    if (rukuNumber === null) {
      Alert.alert('Quran completed', 'All 556 rukus are already completed.');
      return;
    }
    try {
      markingRef.current = true;
      setMarkingRuku(true);
      const updated = await teachingApi.markRukuComplete(
        customerId, rukuNumber, user?.alimId || user?.userId,
        enrollmentId || profile?.enrollmentId, lessonNote,
      );
      setLessonNote('');
      setProfile((current) => ({
        ...(current || {}),
        rukuSummary: normalizeRukuSummary(updated) || current?.rukuSummary,
      }));
      loadProfile();
      setLastMarkedLabel(`✓ Ruku ${rukuNumber} complete · ${lessonLabel(rukuNumber)}`);
    } catch (requestError) {
      Alert.alert(
        'Could not mark ruku complete',
        requestError.message || 'Please try again.',
      );
      loadProfile();
    } finally {
      markingRef.current = false;
      setMarkingRuku(false);
    }
  };

  const saveLessonNote = async (lesson) => {
    if (!lesson?.id || savingNote) return;
    try {
      setSavingNote(true);
      await teachingApi.updateLessonNote(
        lesson.id, user?.alimId || user?.userId, editingNoteText,
      );
      setEditingNoteId(null);
      setEditingNoteText('');
      loadProfile();
    } catch (requestError) {
      Alert.alert('Could not save lesson description', requestError.message || 'Try again.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Student Profile</Text>
        </View>
        <Text style={styles.subtitle}>Quran learning details · ruku-wise</Text>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : error ? (
        <View style={styles.messageContainer}>
          <Text style={styles.errorText}>{error}</Text>
          {customerId ? (
            <TouchableOpacity style={styles.retryButton} onPress={loadProfile} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()} accessibilityRole="button">
              <Text style={styles.retryText}>Go back</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(profile?.fullName || studentName)}</Text>
            </View>
            <Text style={styles.name}>{profile?.fullName || studentName || 'Student'}</Text>
            <View style={styles.studentBadge}>
              <Text style={styles.studentBadgeText}>Quran Teaching student</Text>
            </View>
            {profile?.studentAge || profile?.studentGender ? (
              <Text style={styles.contact}>
                {profile.studentAge ? `${profile.studentAge} years` : ''}
                {profile.studentGender ? ` · ${profile.studentGender}` : ''}
              </Text>
            ) : null}
            {profile?.parentName ? (
              <Text style={styles.contact}>Parent: {profile.parentName}</Text>
            ) : null}
            <CourseTypeBadges courseTypes={profile?.courseTypes} customCourse={profile?.customCourse} label="Parent wants" />
            {profile?.phoneNumber ? <Text style={styles.contact}>{profile.phoneNumber}</Text> : null}
            {profile?.city ? <Text style={styles.contact}>{profile.city}</Text> : null}
            <View style={styles.attendanceActions}>
              <TouchableOpacity
                style={[styles.attendanceButton, styles.presentButton, todayAttendance === 'Present' && styles.selectedPresent]}
                onPress={() => markAttendance('Present')}
                disabled={savingAttendance}
                accessibilityRole="button">
                <Text style={[styles.attendanceButtonText, todayAttendance === 'Present' && styles.selectedAttendanceText]}>
                  {savingAttendance ? 'Saving...' : 'Present'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.attendanceButton, styles.absentButton, todayAttendance === 'Absent' && styles.selectedAbsent]}
                onPress={() => markAttendance('Absent')}
                disabled={savingAttendance}
                accessibilityRole="button">
                <Text style={[styles.attendanceButtonText, styles.absentButtonText, todayAttendance === 'Absent' && styles.selectedAttendanceText]}>
                  {savingAttendance ? 'Saving...' : 'Absent'}
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.parentButton}
              accessibilityRole="button"
              onPress={() => navigation.navigate('AlimParentProfile', {
                parentId: parentId || profile?.parentId || customerId,
                parentName: profile?.parentName,
              })}>
              <Text style={styles.parentButtonText}>Open parent profile (all children)</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.section}>
            <Text style={styles.progressEyebrow}>RUKU-WISE QURAN PROGRESS</Text>
            {rukuSummary ? (
              <>
                <Text style={styles.currentLessonTitle}>
                  {rukuSummary.isComplete
                    ? 'All 556 rukus completed'
                    : `Current lesson:\nJuz ${rukuSummary.currentJuz} — Ruku ${rukuSummary.currentRukuInJuz} of ${RUKU_PER_JUZ[rukuSummary.currentJuz - 1] || '—'} · جز ${rukuSummary.currentJuz} · رکوع ${rukuSummary.currentRukuInJuz}`}
                </Text>
                <Text style={styles.rukuOverallText}>
                  {rukuSummary.completedRukus} of {rukuSummary.totalRukus || TOTAL_RUKUS} rukus completed
                  {rukuSummary.isComplete ? '' : ` · overall ruku ${rukuSummary.currentRukuOverall} next`}
                  {` · ${rukuSummary.remainingRukus} remaining`}
                </Text>
                {!rukuSummary.isComplete ? (
                  <Text style={styles.rukuOverallText}>
                    Lesson portion: {rukuRangeLabel(rukuSummary.currentRukuOverall)}
                    {rukuSummary.repeatCounts?.[rukuSummary.currentRukuOverall]
                      ? ` · Repeated ${rukuSummary.repeatCounts[rukuSummary.currentRukuOverall]} ${rukuSummary.repeatCounts[rukuSummary.currentRukuOverall] === 1 ? 'time' : 'times'}`
                      : ''}
                  </Text>
                ) : null}
                <Text style={styles.rukuOverallText}>
                  Total repeats (revision): {rukuSummary.totalRepeats || 0}
                </Text>
                {!rukuSummary.isComplete ? (
                  <RukuArabicText overall={rukuSummary.currentRukuOverall} title="ARABIC OF THE CURRENT RUKU" />
                ) : null}
                <View style={styles.rateLabelRow}>
                  <Text style={styles.detailCaption}>Quran progress</Text>
                  <Text style={styles.rateValue}>
                    {rukuSummary.completedRukus} / {rukuSummary.totalRukus || TOTAL_RUKUS} rukus ·{' '}
                    {Number.isInteger(rukuSummary.percentComplete)
                      ? rukuSummary.percentComplete
                      : Number(rukuSummary.percentComplete || 0).toFixed(1)}%
                  </Text>
                </View>
                <View style={styles.rateTrack}>
                  <View
                    style={[
                      styles.rateFill,
                      { width: `${Math.max(0, Math.min(100, rukuSummary.percentComplete || 0))}%` },
                    ]}
                  />
                </View>
                <View style={styles.statsGrid}>
                  <View style={styles.statTile}>
                    <Text style={styles.statValue}>{rukuSummary.totalStudyDays}</Text>
                    <Text style={styles.statLabel}>Days studied</Text>
                  </View>
                  <View style={[styles.statTile, styles.absentTile]}>
                    <Text style={[styles.statValue, styles.absentStat]}>{rukuSummary.absentDays}</Text>
                    <Text style={[styles.statLabel, styles.absentStat]}>Holidays / absent days</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={styles.statValue}>{rukuSummary.presentLessons}</Text>
                    <Text style={styles.statLabel}>Present lessons</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={styles.statValue}>
                      {rukuSummary.estimatedStudyDaysRemaining === null
                        ? '—'
                        : Math.ceil(rukuSummary.estimatedStudyDaysRemaining)}
                    </Text>
                    <Text style={styles.statLabel}>Est. study days to complete</Text>
                  </View>
                </View>
                <View style={styles.dateRow}>
                  <Text style={styles.dateLabel}>Start date</Text>
                  <Text style={styles.dateValue}>{formatRukuDate(rukuSummary.startDate)}</Text>
                </View>
                <View style={styles.dateRow}>
                  <Text style={styles.dateLabel}>Last lesson</Text>
                  <Text style={styles.dateValue}>{formatRukuDate(rukuSummary.lastLessonDate)}</Text>
                </View>
                <View style={[styles.dateRow, styles.dateRowLast]}>
                  <Text style={styles.dateLabel}>Estimated completion</Text>
                  <Text style={styles.dateValue}>
                    {rukuSummary.isComplete ? 'Completed' : formatRukuDate(rukuSummary.expectedCompletionDate)}
                  </Text>
                </View>
                {estimateLabel(rukuSummary) ? (
                  <Text style={styles.estimateText}>{estimateLabel(rukuSummary)}</Text>
                ) : null}
                {lastMarkedLabel ? (
                  <Text style={styles.markedFeedback}>{lastMarkedLabel}</Text>
                ) : null}
                {!rukuSummary.isComplete ? (
                  <LessonNoteInput value={lessonNote} onChangeText={setLessonNote} />
                ) : null}
                {!rukuSummary.isComplete ? (
                  <TouchableOpacity
                    style={[styles.markRukuButton, markingRuku && styles.buttonDisabled]}
                    disabled={markingRuku}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: markingRuku, busy: markingRuku }}
                    onPress={markRukuComplete}>
                    {markingRuku ? (
                      <ActivityIndicator color={colors.surface} />
                    ) : (
                      <Text style={styles.markRukuText}>Mark ruku complete</Text>
                    )}
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <Text style={styles.emptyText}>No ruku progress has been recorded yet.</Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Last completed lesson</Text>
            {lastCompletedLesson ? (
              <>
                <Text style={styles.detailValue}>{formatDate(lastCompletedLesson.appointmentDate)}</Text>
                <Text style={styles.detailCaption}>
                  {lastCompletedLesson.attendanceStatus
                    ? `Attendance: ${lastCompletedLesson.attendanceStatus}`
                    : 'Attendance has not been marked'}
                </Text>
              </>
            ) : (
              <Text style={styles.emptyText}>No completed lesson has been recorded yet.</Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent lessons</Text>
            <LessonHistoryFilter value={historyFilter} onChange={setHistoryFilter} />
            {filterLessonHistory(recentLessons, historyFilter).length > 0 ? filterLessonHistory(recentLessons, historyFilter).map((lesson, index) => (
              <View key={String(lesson.id ?? lesson.appointmentId ?? `lesson-${lesson.appointmentDate || lesson.date || index}-${index}`)} style={styles.lessonRow}>
                <View style={styles.lessonCopy}>
                  <Text style={styles.detailValue}>{formatDate(lesson.lessonDate || lesson.date || lesson.appointmentDate)}</Text>
                  <Text style={styles.detailCaption}>
                    {lesson.surahNumber ? `Surah ${lesson.surahNumber} · Ayah ${lesson.startAyah}–${lesson.endAyah}` : formatTime(lesson.appointmentTime)}
                    {lesson.attendanceStatus ? ` · ${lesson.attendanceStatus}` : ''}
                  </Text>
                  {lesson.lessonNote ? (
                    <Text style={styles.lessonNote}>{lesson.lessonNote}</Text>
                  ) : null}
                  {editingNoteId === lesson.id ? (
                    <>
                      <LessonNoteInput value={editingNoteText} onChangeText={setEditingNoteText} />
                      <TouchableOpacity
                        style={styles.noteActionButton}
                        disabled={savingNote}
                        accessibilityRole="button"
                        onPress={() => saveLessonNote(lesson)}>
                        <Text style={styles.noteActionText}>{savingNote ? 'Saving...' : 'Save description'}</Text>
                      </TouchableOpacity>
                    </>
                  ) : lesson.id ? (
                    <TouchableOpacity
                      style={styles.noteActionButton}
                      accessibilityRole="button"
                      onPress={() => {
                        setEditingNoteId(lesson.id);
                        setEditingNoteText(lesson.lessonNote || '');
                      }}>
                      <Text style={styles.noteActionText}>
                        {lesson.lessonNote ? 'Edit description' : 'Add description'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <View style={styles.lessonStatusBadge}><Text style={styles.lessonStatus}>{lesson.status || 'Scheduled'}</Text></View>
              </View>
            )) : (
              <Text style={styles.emptyText}>No lessons in this period.</Text>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default AlimStudentProfile;


const styles = StyleSheet.create({
  attendanceActions: { flexDirection: 'row', gap: 8, marginTop: spacing.medium, alignSelf: 'stretch' },
  attendanceButton: {
    flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center',
    borderRadius: 12, borderWidth: 1,
  },
  presentButton: { borderColor: colors.brand, backgroundColor: colors.successSoft },
  absentButton: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  selectedPresent: { backgroundColor: colors.brand },
  selectedAbsent: { backgroundColor: colors.danger },
  attendanceButtonText: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  absentButtonText: { color: colors.danger },
  selectedAttendanceText: { color: colors.surface },
  parentButton: {
    minHeight: 46, justifyContent: 'center', alignItems: 'center',
    marginTop: 8, alignSelf: 'stretch', borderRadius: 12, borderWidth: 1,
    borderColor: colors.borderSoft || '#D8E8DD', backgroundColor: colors.surface,
  },
  parentButtonText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  container: { flex: 1, backgroundColor: preview.canvas },
  headerBlock: {...previewStyles.headerBlock, paddingHorizontal: preview.screenPaddingHorizontal},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  title: {...previewStyles.headerTitle},
  subtitle: {...previewStyles.headerSubtitle},
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: preview.screenPaddingHorizontal, paddingBottom: 96 },
  profileCard: {...previewStyles.card, alignItems: 'center'},
  avatar: {...previewStyles.avatarLarge},
  avatarText: {...previewStyles.avatarLargeText},
  name: { color: preview.text, fontSize: 19, fontWeight: '800', textAlign: 'center', marginTop: 10, marginBottom: 2 },
  studentBadge: {...previewStyles.badge, marginTop: 6},
  studentBadgeText: {...previewStyles.badgeText},
  contact: { color: preview.muted, fontSize: 13, lineHeight: 18, marginTop: 4, textAlign: 'center' },
  section: {...previewStyles.card},
  sectionTitle: { color: preview.text, fontSize: 17, fontWeight: '800', marginBottom: spacing.medium },
  progressEyebrow: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  detailValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  currentLessonTitle: { color: preview.hero, fontSize: 24, lineHeight: 32, fontWeight: '800', marginTop: 6, marginBottom: 4 },
  rukuOverallText: { color: '#234636', fontSize: 15.5, lineHeight: 23, fontWeight: '700' },
  rateLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 9 },
  rateValue: { color: preview.hero, fontSize: 16, fontWeight: '800' },
  rateTrack: { height: 6, overflow: 'hidden', marginTop: 10, marginBottom: 18, borderRadius: 9, backgroundColor: preview.border },
  rateFill: { height: '100%', backgroundColor: preview.brand },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 12 },
  statTile: { width: '48.5%', minHeight: 86, borderRadius: preview.metricRadius, backgroundColor: preview.surface, borderWidth: 1, borderColor: preview.border, padding: spacing.medium },
  absentTile: { backgroundColor: preview.surface },
  statValue: { color: preview.text, fontSize: 23, lineHeight: 28, fontWeight: '800', marginTop: 4 },
  statLabel: { color: preview.muted, fontSize: 11, lineHeight: 15, fontWeight: '600' },
  absentStat: { color: preview.text },
  estimateText: { color: preview.muted, fontSize: 13, lineHeight: 18, marginTop: spacing.small },
  dateRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.medium, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: preview.divider },
  dateRowLast: { borderBottomWidth: 0 },
  dateLabel: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  dateValue: { color: preview.text, fontSize: 14, fontWeight: '700', textAlign: 'right' },
  markedFeedback: {...previewStyles.rukuFeedback},
  markRukuButton: {...previewStyles.primaryButton, marginTop: 14},
  markRukuText: {...previewStyles.primaryButtonText},
  buttonDisabled: { opacity: 0.45 },
  detailCaption: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  emptyText: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  lessonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.medium, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: preview.divider },
  lessonCopy: { flex: 1 },
  lessonNote: { color: preview.text, fontSize: 14, lineHeight: 20, marginTop: 4 },
  noteActionButton: { alignSelf: 'flex-start', marginTop: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.brand },
  noteActionText: { color: colors.brand, fontSize: 12, fontWeight: '800' },
  lessonStatusBadge: {...previewStyles.badge},
  lessonStatus: {...previewStyles.badgeText, textTransform: 'capitalize'},
  messageContainer: {...previewStyles.card, alignItems: 'center', justifyContent: 'center', marginHorizontal: preview.screenPaddingHorizontal},
  errorText: { color: colors.danger, textAlign: 'center', fontSize: 15, lineHeight: 21 },
  retryButton: {...previewStyles.primaryButton, marginTop: 14, alignSelf: 'stretch'},
  retryText: {...previewStyles.primaryButtonText},
});

