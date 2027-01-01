import { colors, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


import React, { useCallback, useContext, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  SafeAreaView,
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
  lessonLabel,
  normalizeRukuSummary,
} from '../../utils/quranRuku';
import LessonNoteInput from '../../components/LessonNoteInput';
import {
  attendancePercentOf,
  bestStudentIds,
  filterStudentsByAttendance,
  isBestStudent,
} from '../../utils/bestStudent';

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : date.toLocaleDateString();
};

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : 'Time to be confirmed';
};

const AlimTeachingAttendance = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingAppointmentId, setSavingAppointmentId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [markingRukuId, setMarkingRukuId] = useState(null);
  // appointmentId -> feedback line, once that lesson's ruku is marked.
  const [rukuFeedback, setRukuFeedback] = useState({});
  const [lessonNotes, setLessonNotes] = useState({});
  const [studentFilter, setStudentFilter] = useState('all');
  const savingRef = useRef(null);
  const markingRukuRef = useRef(null);

  const loadLessons = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId) {
      setLessons([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setLoadError('');
      const response = await teachingApi.getAttendanceForAlim(alimId);
      setLessons(Array.isArray(response) ? response : []);
    } catch (error) {
      setLoadError(error.message || 'Could not load Quran lessons.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      loadLessons();
      return () => {};
    }, [loadLessons])
  );

  const markAttendance = async (lesson, status) => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId || !lesson.appointmentId || savingRef.current) return;
    try {
      savingRef.current = lesson.appointmentId;
      setSavingAppointmentId(lesson.appointmentId);
      await teachingApi.updateAttendance(
        lesson.appointmentId, alimId,
        status === 'present' ? 'Present' : 'Absent', lesson.customerId,
      );
      setLessons((current) => current.map((item) => (
        item.appointmentId === lesson.appointmentId
          ? { ...item, attendanceStatus: status }
          : item
      )));
    } catch (error) {
      Alert.alert('Could not save attendance', error.message || 'Try again.');
    } finally {
      savingRef.current = null;
      setSavingAppointmentId(null);
    }
  };

  // Mark the student's next ruku complete from a completed + present
  // lesson. Any ruku may be marked in any order; the ref guard plus
  // per-lesson feedback stop double-taps double-counting.
  const markRukuComplete = async (lesson) => {
    if (!lesson.customerId || !lesson.appointmentId) return;
    if (markingRukuRef.current) return;
    try {
      markingRukuRef.current = lesson.appointmentId;
      setMarkingRukuId(lesson.appointmentId);
      const updated = await teachingApi.markRukuComplete(
        lesson.customerId, null, user?.alimId || user?.userId, lesson.enrollmentId,
        lessonNotes[lesson.appointmentId] || '',
      );
      setLessonNotes((current) => ({ ...current, [lesson.appointmentId]: '' }));
      const summary = normalizeRukuSummary(updated);
      const feedback = summary
        ? summary.isComplete
          ? '✓ Ruku complete · All 556 rukus completed'
          : `✓ Ruku complete · ${summary.completedRukus}/556 done · Next: ${lessonLabel(summary)}`
        : '✓ Ruku marked complete';
      setRukuFeedback((current) => ({
        ...current,
        [lesson.appointmentId]: feedback,
      }));
    } catch (error) {
      Alert.alert(
        'Could not mark ruku complete',
        error.message || 'Try again.',
      );
    } finally {
      markingRukuRef.current = null;
      setMarkingRukuId(null);
    }
  };

  const bestIds = bestStudentIds(lessons);
  const visibleLessons = filterStudentsByAttendance(lessons, studentFilter);

  const renderLesson = ({ item }) => {
    const attendance = String(item.attendanceStatus || '').toLowerCase();
    const saving = savingAppointmentId === item.appointmentId;
    const markingRuku = markingRukuId === item.appointmentId;
    const rukuDone = rukuFeedback[item.appointmentId];
    const schedule = (item.scheduleDays || [])
      .map((d) => `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.dayOfWeek] || ''}${d.scheduleTime ? ` ${String(d.scheduleTime).slice(0, 5)}` : ''}`)
      .join(', ');

    return (
      <View style={styles.lessonRow}>
        <View style={styles.lessonHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(item.studentName || 'Student').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'S'}
            </Text>
          </View>
          <View style={styles.lessonInfo}>
            <Text style={styles.studentName}>{item.studentName || 'Student'}</Text>
            <Text style={styles.lessonSummary}>
              {item.studentAge ? `${item.studentAge} years` : ''}
              {item.studentGender ? ` · ${item.studentGender}` : ''}
              {item.parentName ? ` · Parent: ${item.parentName}` : ''}
            </Text>
            <Text style={styles.lessonDate}>
              Quran Teaching{schedule ? ` · ${schedule}` : ''}
              {item.attendanceStatus ? ` · Today: ${item.attendanceStatus}` : ''}
            </Text>
            {attendancePercentOf(item) !== null ? (
              <Text style={styles.lessonDate}>
                Attendance: {attendancePercentOf(item)}% ({item.presentCount ?? 0} present · {item.absentCount ?? 0} absent)
              </Text>
            ) : null}
            {isBestStudent(item, bestIds) ? (
              <View style={styles.bestBadge}>
                <Text style={styles.bestBadgeText}>★ Best student</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText}>
              {attendance === 'present'
                ? 'Present'
                : attendance === 'absent'
                  ? 'Absent'
                  : 'Not marked'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.profileButton, !item.customerId && styles.buttonDisabled]}
          disabled={!item.customerId}
          accessibilityRole="button"
          onPress={() => navigation.navigate('AlimParentProfile', {
            parentId: item.parentId || item.customerId,
            parentName: item.parentName,
          })}
        >
          <Text style={styles.profileButtonText}>
            Open parent profile{item.parentName ? ` · ${item.parentName}` : ''} (all children)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.profileButton, !item.customerId && styles.buttonDisabled]}
          disabled={!item.customerId}
          accessibilityRole="button"
          onPress={() => navigation.navigate('AlimStudentProfile', {
            customerId: item.customerId,
            parentId: item.parentId || item.customerId,
            enrollmentId: item.enrollmentId,
            childId: item.childId,
            studentName: item.studentName,
          })}
        >
          <Text style={styles.profileButtonText}>View {item.studentName || 'student'} progress</Text>
        </TouchableOpacity>
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.presentButton, attendance === 'present' && styles.selectedButton]}
            onPress={() => markAttendance(item, 'present')}
            disabled={saving}
            accessibilityRole="button"
          >
            <Text style={[styles.actionText, attendance === 'present' && styles.selectedActionText]}>{saving ? 'Saving...' : 'Present'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.absentButton, attendance === 'absent' && styles.selectedAbsentButton]}
            onPress={() => markAttendance(item, 'absent')}
            disabled={saving}
            accessibilityRole="button"
          >
            <Text style={[styles.actionText, styles.absentText, attendance === 'absent' && styles.selectedActionText]}>{saving ? 'Saving...' : 'Absent'}</Text>
          </TouchableOpacity>
        </View>
        <LessonNoteInput
          value={lessonNotes[item.appointmentId] || ''}
          onChangeText={(text) => setLessonNotes((current) => ({
            ...current, [item.appointmentId]: text,
          }))}
        />
        <TouchableOpacity
          style={[styles.rukuButton, markingRuku && styles.buttonDisabled]}
          onPress={() => markRukuComplete(item)}
          disabled={markingRuku}
          accessibilityRole="button"
          accessibilityState={{ disabled: markingRuku, busy: markingRuku }}
        >
          {markingRuku ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.rukuButtonText}>Mark ruku complete · {item.studentName || 'Student'}</Text>
          )}
        </TouchableOpacity>
        {rukuDone ? <Text style={styles.rukuFeedback}>{rukuDone}</Text> : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Teaching Attendance</Text>
        </View>
        <Text style={styles.subtitle}>
          Mark each child's attendance and ruku lesson here.
          Open a parent profile to see all of their children.
        </Text>
      </View>
      {loading && lessons.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : loadError && lessons.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Attendance unavailable</Text>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadLessons} accessibilityRole="button">
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={visibleLessons}
          ListHeaderComponent={(
            <View style={styles.filterRow}>
              {[
                { key: 'all', label: 'All students' },
                { key: 'best', label: '★ Best student' },
                { key: 'attendance', label: 'Highest attendance' },
              ].map((filter) => (
                <TouchableOpacity
                  key={filter.key}
                  style={[styles.filterChip, studentFilter === filter.key && styles.filterChipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: studentFilter === filter.key }}
                  onPress={() => setStudentFilter(filter.key)}>
                  <Text style={[styles.filterChipText, studentFilter === filter.key && styles.filterChipTextActive]}>
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          keyExtractor={(item, index) => String(item.appointmentId ?? item.id ?? item.enrollmentId ?? `item-${index}`)}
          renderItem={renderLesson}
          contentContainerStyle={styles.list}
          onRefresh={loadLessons}
          refreshing={loading}
          ListEmptyComponent={(
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No Quran Teaching bookings</Text>
              <Text style={styles.emptyText}>Accepted Quran Teaching lesson requests will appear here.</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
};

export default AlimTeachingAttendance;


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: preview.canvas },
  headerBlock: {...previewStyles.headerBlock, paddingHorizontal: preview.screenPaddingHorizontal},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  title: {...previewStyles.headerTitle},
  subtitle: {...previewStyles.headerSubtitle},
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: preview.screenPaddingHorizontal, paddingBottom: spacing.large, flexGrow: 1 },
  lessonRow: {...previewStyles.card},
  lessonHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium },
  avatar: {...previewStyles.avatar},
  avatarText: {...previewStyles.avatarText},
  lessonInfo: { flex: 1, minWidth: 0 },
  studentName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  lessonSummary: { color: preview.muted, fontSize: 13, lineHeight: 18, textTransform: 'capitalize' },
  lessonDate: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  statusBadge: {...previewStyles.badge},
  statusBadgeText: {...previewStyles.badgeText, textTransform: 'capitalize'},
  profileButton: {...previewStyles.outlineButton, marginTop: 14},
  profileButtonText: {...previewStyles.outlineButtonText},
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionButton: {...previewStyles.outlineButton, flex: 1, borderColor: preview.border},
  presentButton: { backgroundColor: 'transparent' },
  absentButton: { backgroundColor: 'transparent' },
  selectedButton: { backgroundColor: preview.brand, borderColor: preview.brand },
  selectedAbsentButton: { backgroundColor: preview.rejectText, borderColor: preview.rejectText },
  actionText: {...previewStyles.outlineButtonText},
  absentText: { color: preview.rejectText },
  selectedActionText: { color: colors.surface },
  buttonDisabled: { opacity: 0.5 },
  retryButton: {...previewStyles.primaryButton, marginTop: 14, alignSelf: 'stretch'},
  retryButtonText: {...previewStyles.primaryButtonText},
  completeButton: {...previewStyles.primaryButton, marginTop: 14},
  completeButtonText: {...previewStyles.primaryButtonText},
  rukuButton: {...previewStyles.primaryButton, marginTop: 14},
  rukuButtonText: {...previewStyles.primaryButtonText},
  rukuFeedback: {...previewStyles.rukuFeedback},
  rukuHint: { color: preview.muted, fontSize: 13, lineHeight: 18, marginTop: spacing.medium },
  empty: {...previewStyles.card, alignItems: 'center', justifyContent: 'center', marginHorizontal: preview.screenPaddingHorizontal},
  emptyTitle: { color: preview.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: preview.muted, fontSize: 13, textAlign: 'center', marginTop: 2, lineHeight: 18 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  filterChip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface },
  filterChipActive: { backgroundColor: preview.brand, borderColor: preview.brand },
  filterChipText: { color: preview.text, fontSize: 13, fontWeight: '700' },
  filterChipTextActive: { color: colors.surface },
  bestBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFF3D6', borderWidth: 1, borderColor: preview.gold },
  bestBadgeText: { color: '#8A5A00', fontSize: 12, fontWeight: '800' },
});

