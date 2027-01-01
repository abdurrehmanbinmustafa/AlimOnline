import React, { useCallback, useContext, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { childrenApi, teachingApi } from '../api/api';
import LessonHistoryFilter from '../components/LessonHistoryFilter';
import { filterLessonHistory } from '../utils/lessonHistory';
import { ChildForm, childInitials } from '../components/QuranChildCard';
import CourseTypeBadges from '../components/CourseTypeBadges';
import { colors, radius, spacing } from '../theme';

const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#C9A227';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleDateString();
};

// Ek bache ki profile: details, teacher, attendance history, ruku progress.
const QuranChildProfileScreen = ({ navigation, route }) => {
  const { user } = useContext(AuthContext);
  const parentId = user?.customerId || user?.userId;
  const childId = route.params?.childId || route.params?.child?.id;
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [teacherPickerFor, setTeacherPickerFor] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [scheduleFor, setScheduleFor] = useState(null);
  const [scheduleDays, setScheduleDays] = useState([]);
  const [scheduleTime, setScheduleTime] = useState('');

  const load = useCallback(async () => {
    if (!parentId || !childId) {
      setError('Child profile is unavailable.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      setProfile(await childrenApi.getChildProfile(parentId, childId));
    } catch (requestError) {
      setError(requestError.message || 'Could not load this child profile.');
    } finally {
      setLoading(false);
    }
  }, [parentId, childId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const child = profile?.child || route.params?.child || {};
  const enrollments = profile?.enrollments || [];
  const attendancePercent = (enrollment) => {
    const present = enrollment.presentCount ?? 0;
    const absent = enrollment.absentCount ?? 0;
    return present + absent ? Math.round((present / (present + absent)) * 100) : null;
  };
  const saveEdit = async (values) => {
    try {
      setSaving(true);
      await childrenApi.updateChild(parentId, childId, values);
      setEditing(false);
      await load();
    } catch (e) { Alert.alert('Could not update child', e.message || 'Please try again.'); }
    finally { setSaving(false); }
  };
  const toggleActive = () => {
    const deactivate = child.isActive !== false;
    Alert.alert(deactivate ? 'Deactivate child' : 'Reactivate child',
      deactivate ? `${child.name} will be marked inactive. History will be kept.` : `${child.name} will become active again.`,
      [{ text: 'Cancel', style: 'cancel' },
       { text: deactivate ? 'Deactivate' : 'Reactivate', style: deactivate ? 'destructive' : 'default',
         onPress: async () => {
           try {
             if (deactivate) await childrenApi.deleteChild(parentId, childId);
             else await childrenApi.reactivateChild(parentId, childId);
             await load();
           } catch (e) { Alert.alert('Could not update child', e.message || 'Please try again.'); }
         } }]);
  };

  const openTeacherPicker = async (enrollment) => {
    try {
      const list = await teachingApi.getTeachers({});
      setTeachers((list || []).filter((t) => Number(t.id) !== Number(enrollment.teacherId)));
      setTeacherPickerFor(enrollment);
    } catch (e) { Alert.alert('Could not load teachers', e.message || 'Please try again.'); }
  };
  const confirmTeacherChange = (teacher) => {
    const enrollment = teacherPickerFor;
    Alert.alert('Change teacher',
      `${child.name} will move to ${teacher.name}. Lesson and attendance history will stay with ${child.name}.`,
      [{ text: 'Cancel', style: 'cancel' },
       { text: 'Change teacher', onPress: async () => {
           try {
             setSaving(true);
             await teachingApi.transferTeacher(enrollment.enrollmentId ?? enrollment.id, parentId, teacher.id);
             setTeacherPickerFor(null);
             await load();
             Alert.alert('Teacher changed', `${child.name} is now with ${teacher.name}.`);
           } catch (e) { Alert.alert('Could not change teacher', e.message || 'Please try again.'); }
           finally { setSaving(false); }
         } }]);
  };
  const openScheduleEditor = (enrollment) => {
    setScheduleFor(enrollment);
    setScheduleDays((enrollment.scheduleDays || []).map((d) => d.dayOfWeek));
    const firstTime = (enrollment.scheduleDays || []).find((d) => d.scheduleTime)?.scheduleTime;
    setScheduleTime(firstTime ? String(firstTime).slice(0, 5) : '');
  };
  const saveSchedule = async () => {
    if (!scheduleDays.length) { Alert.alert('Select class days', 'Please select at least one class day.'); return; }
    if (scheduleTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)) {
      Alert.alert('Check class time', 'Enter the class time as HH:MM, for example 17:00.');
      return;
    }
    try {
      setSaving(true);
      await teachingApi.updateSchedule(
        scheduleFor.enrollmentId ?? scheduleFor.id, parentId,
        scheduleDays.map((dayOfWeek) => ({ dayOfWeek, scheduleTime: scheduleTime || null })),
      );
      setScheduleFor(null);
      await load();
      Alert.alert('Schedule updated', 'The class schedule has been changed.');
    } catch (e) { Alert.alert('Could not change schedule', e.message || 'Please try again.'); }
    finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>CHILD PROFILE</Text>
          <Text style={styles.headerTitle}>{child.name || 'Child'}</Text>
          <Text style={styles.headerSubtitle}>
            {child.age ? `${child.age} years` : ''}{child.gender ? ` · ${child.gender}` : ''}
          </Text>
        </View>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{childInitials(child.name)}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : error ? (
        <View style={styles.message}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Child details</Text>
              {child.isActive === false ? (
                <View style={styles.statusBadge}><Text style={styles.statusBadgeText}>Inactive</Text></View>
              ) : null}
            </View>
            {editing ? (
              <>
                <ChildForm initial={child} submitLabel="Save changes" saving={saving} onSubmit={saveEdit} />
                <TouchableOpacity style={styles.cancelButton} onPress={() => setEditing(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.actionButton} accessibilityRole="button" onPress={() => setEditing(true)}>
                  <Text style={styles.actionText}>Edit name, age and gender</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionButton} accessibilityRole="button" onPress={toggleActive}>
                  <Text style={[styles.actionText, child.isActive !== false && styles.dangerText]}>
                    {child.isActive === false ? 'Reactivate' : 'Deactivate'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          {!enrollments.length ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>No Quran teacher yet</Text>
              <Text style={styles.hint}>
                Select a teacher for {child.name}; attendance and ruku progress will then appear here.
              </Text>
              <TouchableOpacity
                style={styles.primaryButton}
                accessibilityRole="button"
                onPress={() => navigation.navigate('QuranTutorSearch', { child })}>
                <Text style={styles.primaryButtonText}>Find Quran teacher for {child.name}</Text>
              </TouchableOpacity>
            </View>
          ) : enrollments.map((enrollment, index) => (
            <View key={String(enrollment.enrollmentId ?? enrollment.id ?? `enrollment-${enrollment.teacherId ?? index}-${index}`)} style={styles.section}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>{enrollment.teacherName || 'Quran teacher'}</Text>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>{enrollment.status}</Text>
                </View>
              </View>
              <CourseTypeBadges courseTypes={enrollment.courseTypes} customCourse={enrollment.customCourse} label="Course" />
              {(enrollment.scheduleDays || []).length ? (
                <Text style={styles.hint}>
                  Class: {enrollment.scheduleDays
                    .map((d) => `${DAYS[d.dayOfWeek] || ''}${d.scheduleTime ? ` ${String(d.scheduleTime).slice(0, 5)}` : ''}`)
                    .join(', ')}
                </Text>
              ) : null}
              {String(enrollment.status).toLowerCase() === 'accepted' ? (
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.actionButton} accessibilityRole="button" onPress={() => openTeacherPicker(enrollment)}>
                    <Text style={styles.actionText}>Change teacher</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionButton} accessibilityRole="button" onPress={() => openScheduleEditor(enrollment)}>
                    <Text style={styles.actionText}>Change schedule</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              <View style={styles.statsGrid}>
                <View style={[styles.statTile, styles.presentTile]}>
                  <Text style={styles.statValue}>{enrollment.presentCount ?? 0}</Text>
                  <Text style={styles.statLabel}>Present</Text>
                </View>
                <View style={[styles.statTile, styles.absentTile]}>
                  <Text style={styles.statValue}>{enrollment.absentCount ?? 0}</Text>
                  <Text style={styles.statLabel}>Absent</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statValue}>{enrollment.completedRukuSessions ?? 0}</Text>
                  <Text style={styles.statLabel}>Ruku lessons done</Text>
                </View>
              </View>
              {attendancePercent(enrollment) !== null ? (
                <View style={styles.rateBox}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.rateLabel}>Attendance</Text>
                    <Text style={styles.rateValue}>{attendancePercent(enrollment)}%</Text>
                  </View>
                  <View style={styles.rateTrack}>
                    <View style={[styles.rateFill, { width: `${attendancePercent(enrollment)}%` }]} />
                  </View>
                  <Text style={styles.hint}>
                    {enrollment.presentCount ?? 0} present · {enrollment.absentCount ?? 0} absent
                  </Text>
                </View>
              ) : null}
              {enrollment.todayAttendance ? (
                <Text style={styles.todayText}>Today: {enrollment.todayAttendance}</Text>
              ) : null}

              <Text style={styles.subTitle}>Attendance history</Text>
              {(enrollment.attendance || []).length
                ? enrollment.attendance.map((item, index) => (
                  <View key={String(item.id ?? `${item.date}-${item.status || ''}-${index}`)} style={styles.historyRow}>
                    <Text style={styles.historyDate}>{formatDate(item.date)}</Text>
                    <View style={[
                      styles.attendanceBadge,
                      String(item.status).toLowerCase() === 'present'
                        ? styles.presentBadge : styles.absentBadge,
                    ]}>
                      <Text style={styles.attendanceBadgeText}>{item.status}</Text>
                    </View>
                  </View>
                ))
                : <Text style={styles.hint}>Attendance has not been marked yet.</Text>}

              <Text style={styles.subTitle}>Recent ruku lessons</Text>
              <LessonHistoryFilter value={historyFilter} onChange={setHistoryFilter} />
              {filterLessonHistory(enrollment.recentSessions || [], historyFilter).length
                ? filterLessonHistory(enrollment.recentSessions || [], historyFilter).map((item, index) => (
                  <View key={String(item.id ?? `${item.date}-${item.status || ''}-${index}`)} style={styles.historyRow}>
                    <View style={styles.historyCopy}>
                      <Text style={styles.historyDate}>
                        {formatDate(item.date)} · Surah {item.surahNumber} · Ayah {item.startAyah}–{item.endAyah}
                      </Text>
                      {item.lessonNote ? (
                        <Text style={styles.lessonNote}>{item.lessonNote}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.sessionStatus}>{item.status}</Text>
                  </View>
                ))
                : <Text style={styles.hint}>No ruku lessons in this period.</Text>}
            </View>
          ))}
          <TouchableOpacity
            style={styles.secondaryButton}
            accessibilityRole="button"
            onPress={() => navigation.navigate('QuranTutorSearch', { child })}>
            <Text style={styles.secondaryButtonText}>
              {enrollments.length ? `Find another teacher for ${child.name}` : 'Find a Quran teacher'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
      <Modal visible={Boolean(teacherPickerFor)} transparent animationType="fade" onRequestClose={() => setTeacherPickerFor(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <Text style={styles.sectionTitle}>Change teacher for {child.name}</Text>
            <Text style={styles.hint}>History stays with {child.name}. Unavailable teachers are not shown.</Text>
            <ScrollView>
              {teachers.length ? teachers.map((teacher, index) => (
                <TouchableOpacity
                  key={String(teacher.id ?? teacher.alimId ?? `teacher-${index}`)}
                  style={styles.pickerOption}
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => confirmTeacherChange(teacher)}>
                  <Text style={styles.pickerOptionText}>
                    {teacher.name}{teacher.weekendOff ? ' · Weekend off' : ''}
                  </Text>
                </TouchableOpacity>
              )) : <Text style={styles.hint}>No other available teacher found.</Text>}
            </ScrollView>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setTeacherPickerFor(null)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={Boolean(scheduleFor)} transparent animationType="fade" onRequestClose={() => setScheduleFor(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <Text style={styles.sectionTitle}>Change class schedule</Text>
            <Text style={styles.hint}>Select class days and time for {child.name}.</Text>
            <View style={styles.dayChips}>
              {DAYS.map((day, dayOfWeek) => {
                const selected = scheduleDays.includes(dayOfWeek);
                return (
                  <TouchableOpacity
                    key={day}
                    style={[styles.dayChip, selected && styles.dayChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setScheduleDays((current) => selected
                      ? current.filter((d) => d !== dayOfWeek)
                      : [...current, dayOfWeek].sort())}>
                    <Text style={[styles.dayChipText, selected && styles.dayChipTextActive]}>{day.slice(0, 3)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.timeInput}
              value={scheduleTime}
              onChangeText={setScheduleTime}
              placeholder="Class time (HH:MM), for example 17:00"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
            />
            <TouchableOpacity style={styles.primaryButton} accessibilityRole="button" disabled={saving} onPress={saveSchedule}>
              <Text style={styles.primaryButtonText}>{saving ? 'Saving...' : 'Save schedule'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setScheduleFor(null)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default QuranChildProfileScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.medium,
    backgroundColor: HERO, paddingHorizontal: spacing.large,
    paddingTop: spacing.large, paddingBottom: spacing.xlarge,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  backButton: {
    width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  backText: { color: colors.surface, fontSize: 28, lineHeight: 30, fontWeight: '600' },
  headerCopy: { flex: 1 },
  eyebrow: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  headerTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 3 },
  headerSubtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 4 },
  avatar: {
    width: 52, height: 52, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  avatarText: { color: colors.surface, fontWeight: '800', fontSize: 15 },
  content: { padding: spacing.large, paddingBottom: 30 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.large, gap: 12 },
  errorText: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  retryButton: {
    minHeight: 48, justifyContent: 'center', paddingHorizontal: 20,
    borderRadius: radius.control, backgroundColor: colors.brand,
  },
  retryText: { color: colors.surface, fontWeight: '800' },
  section: {
    padding: spacing.large, marginBottom: spacing.large, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', flex: 1 },
  subTitle: { color: colors.text, fontSize: 14, fontWeight: '800', marginTop: spacing.large, marginBottom: 8 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusBadge: {
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  statusBadgeText: { color: HERO, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  statsGrid: { flexDirection: 'row', gap: 8, marginTop: spacing.medium },
  statTile: {
    flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: radius.surface,
    backgroundColor: colors.canvas, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  presentTile: { backgroundColor: colors.successSoft },
  absentTile: { backgroundColor: colors.dangerSoft },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 3, textAlign: 'center' },
  todayText: { color: colors.brand, fontSize: 13, fontWeight: '800', marginTop: spacing.medium },
  historyRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 9, borderTopWidth: 1, borderTopColor: BORDER_SOFT, gap: 10,
  },
  historyDate: { color: colors.textSecondary, fontSize: 13, flex: 1 },
  historyCopy: { flex: 1 },
  lessonNote: { color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 3 },
  attendanceBadge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  presentBadge: { backgroundColor: colors.successSoft },
  absentBadge: { backgroundColor: colors.dangerSoft },
  attendanceBadgeText: { color: colors.text, fontSize: 11, fontWeight: '800' },
  sessionStatus: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  primaryButton: {
    minHeight: 54, justifyContent: 'center', alignItems: 'center',
    marginTop: spacing.medium, borderRadius: radius.control,
    backgroundColor: colors.brand, padding: 15,
  },
  primaryButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  secondaryButton: {
    minHeight: 52, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.control, borderWidth: 1, borderColor: colors.brand,
    backgroundColor: colors.surface, padding: 14,
  },
  secondaryButtonText: { color: HERO, fontSize: 14, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: spacing.medium },
  actionButton: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, paddingHorizontal: 8 },
  actionText: { color: HERO, fontWeight: '800', fontSize: 13, textAlign: 'center' },
  dangerText: { color: colors.danger },
  cancelButton: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  rateBox: { marginTop: spacing.medium },
  rateLabel: { color: colors.text, fontSize: 14, fontWeight: '800' },
  rateValue: { color: HERO, fontSize: 16, fontWeight: '800' },
  rateTrack: { height: 10, borderRadius: radius.pill, backgroundColor: colors.canvas, borderWidth: 1, borderColor: BORDER_SOFT, overflow: 'hidden', marginTop: 8 },
  rateFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  pickerModal: { maxHeight: '80%', padding: spacing.large, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  pickerOption: { minHeight: 52, justifyContent: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: BORDER_SOFT },
  pickerOptionText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: spacing.medium },
  dayChip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  dayChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayChipText: { color: colors.text, fontWeight: '700' },
  dayChipTextActive: { color: colors.surface },
  timeInput: { minHeight: 52, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: BORDER_SOFT, color: colors.text, fontSize: 15 },
});
