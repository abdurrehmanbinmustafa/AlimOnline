import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const HERO_SOFT_TEXT = '#BFE3CF';
const CARD_SHADOW = (shadows && shadows.card) || {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};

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
import { appointmentsApi, teachingApi } from '../../api/api';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  lessonLabel,
  normalizeRukuSummary,
} from '../../utils/quranRuku';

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
    if (String(lesson.status || '').toLowerCase() !== 'completed') return;
    try {
      savingRef.current = lesson.appointmentId;
      setSavingAppointmentId(lesson.appointmentId);
      await teachingApi.updateAttendance(lesson.appointmentId, alimId, status);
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

  const completeLesson = async (lesson) => {
    if (!lesson.appointmentId || savingRef.current) return;
    // Only scheduled/accepted lessons can be completed; cancelled or
    // rejected ones must not be flipped to completed from here.
    if (!['scheduled', 'accepted'].includes(String(lesson.status || '').toLowerCase())) return;
    try {
      savingRef.current = lesson.appointmentId;
      setSavingAppointmentId(lesson.appointmentId);
      await appointmentsApi.markComplete(lesson.appointmentId);
      setLessons((current) => current.map((item) => (
        item.appointmentId === lesson.appointmentId ? { ...item, status: 'completed' } : item
      )));
    } catch (error) {
      Alert.alert('Could not complete lesson', error.message || 'Try again.');
    } finally {
      savingRef.current = null;
      setSavingAppointmentId(null);
    }
  };

  // Mark the student's next ruku complete from a completed + present
  // lesson. Sequential on the backend (409 if out of sequence); the
  // ref guard plus per-lesson feedback stop double-taps double-counting.
  const markRukuComplete = async (lesson) => {
    if (!lesson.customerId || !lesson.appointmentId) return;
    if (markingRukuRef.current || rukuFeedback[lesson.appointmentId]) return;
    if (String(lesson.status || '').toLowerCase() !== 'completed') return;
    if (String(lesson.attendanceStatus || '').toLowerCase() !== 'present') return;
    try {
      markingRukuRef.current = lesson.appointmentId;
      setMarkingRukuId(lesson.appointmentId);
      const updated = await teachingApi.markRukuComplete(lesson.customerId);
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
        error.status === 409
          ? 'This ruku is out of sequence. Refresh and mark the current ruku from the student profile.'
          : error.message || 'Try again.',
      );
    } finally {
      markingRukuRef.current = null;
      setMarkingRukuId(null);
    }
  };

  const renderLesson = ({ item }) => {
    const status = String(item.status || '').toLowerCase();
    const completed = status === 'completed';
    const canComplete = ['scheduled', 'accepted'].includes(status);
    const attendance = String(item.attendanceStatus || '').toLowerCase();
    const saving = savingAppointmentId === item.appointmentId;
    const markingRuku = markingRukuId === item.appointmentId;
    const rukuDone = rukuFeedback[item.appointmentId];
    const canMarkRuku = completed && attendance === 'present' && Boolean(item.customerId);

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
          <Text style={styles.lessonDate}>
            {formatDate(item.appointmentDate)} · {formatTime(item.appointmentTime)}
          </Text>
          <Text style={styles.lessonStatus}>Lesson: {item.status || 'Scheduled'}</Text>
          <Text style={styles.attendanceStatus}>
            Attendance: {item.attendanceStatus || 'Not marked'}
          </Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.profileButton, !item.customerId && styles.buttonDisabled]}
          disabled={!item.customerId}
          accessibilityRole="button"
          onPress={() => navigation.navigate('AlimStudentProfile', {
            customerId: item.customerId,
            studentName: item.studentName,
          })}
        >
          <Text style={styles.profileButtonText}>View student profile</Text>
        </TouchableOpacity>
        {completed ? (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.actionButton, styles.presentButton, attendance === 'present' && styles.selectedButton]}
              onPress={() => markAttendance(item, 'present')}
              disabled={saving}
            >
              <Text style={[styles.actionText, attendance === 'present' && styles.selectedActionText]}>{saving ? 'Saving...' : 'Present'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.absentButton, attendance === 'absent' && styles.selectedAbsentButton]}
              onPress={() => markAttendance(item, 'absent')}
              disabled={saving}
            >
              <Text style={[styles.actionText, styles.absentText, attendance === 'absent' && styles.selectedActionText]}>{saving ? 'Saving...' : 'Absent'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {canMarkRuku ? (
          <>
            <TouchableOpacity
              style={[styles.rukuButton, (markingRuku || rukuDone) && styles.buttonDisabled]}
              onPress={() => markRukuComplete(item)}
              disabled={markingRuku || Boolean(rukuDone)}
              accessibilityRole="button"
              accessibilityState={{ disabled: markingRuku || Boolean(rukuDone), busy: markingRuku }}
            >
              {markingRuku ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.rukuButtonText}>
                  {rukuDone ? 'Ruku marked complete ✓' : 'Mark ruku complete'}
                </Text>
              )}
            </TouchableOpacity>
            {rukuDone ? <Text style={styles.rukuFeedback}>{rukuDone}</Text> : null}
          </>
        ) : completed && attendance !== 'present' ? (
          <Text style={styles.rukuHint}>
            Mark the student Present to complete this lesson's ruku.
          </Text>
        ) : null}
        {completed ? null : canComplete ? (
          <TouchableOpacity
            style={styles.completeButton}
            onPress={() => completeLesson(item)}
            disabled={saving}
          >
            <Text style={styles.completeButtonText}>{saving ? 'Saving...' : 'Mark lesson complete'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
          <Text style={styles.title}>Teaching Attendance</Text>
          <Text style={styles.subtitle}>Mark attendance for completed Quran lessons</Text>
        </View>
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
          data={lessons}
          keyExtractor={(item, index) => String(item.appointmentId ?? index)}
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
  container: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingHorizontal: spacing.large, paddingVertical: spacing.large, backgroundColor: HERO },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: colors.surface, fontSize: 20, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  subtitle: { color: HERO_SOFT_TEXT, fontSize: 12, marginTop: 2 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: spacing.large, flexGrow: 1 },
  lessonRow: { padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  lessonHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.medium, marginBottom: spacing.medium },
  avatar: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
  lessonInfo: { flex: 1 },
  studentName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  lessonDate: { color: colors.textSecondary, fontSize: 13, marginTop: spacing.xsmall },
  lessonStatus: { color: colors.muted, fontSize: 12, marginTop: 3, textTransform: 'capitalize' },
  attendanceStatus: { color: colors.brand, backgroundColor: colors.brandSoft, alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', marginTop: spacing.small, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden', textTransform: 'capitalize' },
  profileButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingVertical: 13, borderRadius: radius.control, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.successSoft, marginBottom: spacing.medium },
  profileButtonText: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: spacing.xsmall, padding: spacing.xsmall, borderRadius: radius.control, backgroundColor: colors.surfaceAlt },
  actionButton: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingVertical: 13, borderRadius: radius.small },
  presentButton: { backgroundColor: 'transparent' },
  absentButton: { backgroundColor: 'transparent' },
  selectedButton: { backgroundColor: colors.brand },
  selectedAbsentButton: { backgroundColor: colors.danger },
  actionText: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  absentText: { color: colors.danger },
  selectedActionText: { color: colors.surface },
  buttonDisabled: { opacity: 0.5 },
  retryButton: { marginTop: spacing.large, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  completeButton: { minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15, borderRadius: radius.control, backgroundColor: colors.brand },
  completeButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  rukuButton: { minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15, marginTop: spacing.medium, borderRadius: radius.control, backgroundColor: HERO },
  rukuButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  rukuFeedback: { color: HERO, fontSize: 14.5, lineHeight: 21, fontWeight: '700', marginTop: spacing.small, backgroundColor: colors.brandSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden', alignSelf: 'flex-start' },
  rukuHint: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, fontWeight: '600', marginTop: spacing.small },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xlarge, margin: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', marginTop: spacing.small, lineHeight: 20 },
});

