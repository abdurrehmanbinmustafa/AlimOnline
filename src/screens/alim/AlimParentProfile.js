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
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthContext';
import { childrenApi, teachingApi } from '../../api/api';
import { ChildCard } from '../../components/QuranChildCard';
import CourseTypeBadges from '../../components/CourseTypeBadges';
import LessonNoteInput from '../../components/LessonNoteInput';
import { colors, radius, spacing } from '../../theme';
import { preview } from './alimPreviewStyles';

const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Alim parent ki ID khole to parent ke saare bache nazar aate hain.
// Har bache ki is Alim ke saath enrollment par Present/Absent aur
// Mark ruku yahin se hota hai, per child alag.
const AlimParentProfile = ({ navigation, route }) => {
  const { user } = useContext(AuthContext);
  const alimId = user?.alimId || user?.userId;
  const parentId = route.params?.parentId || route.params?.customerId;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [markingId, setMarkingId] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [lessonNotes, setLessonNotes] = useState({});
  const busyRef = useRef(null);

  const load = useCallback(async () => {
    if (!alimId || !parentId) {
      setError('Parent profile is unavailable.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      setData(await childrenApi.getParentChildren(alimId, parentId));
    } catch (requestError) {
      setError(requestError.message || 'Could not load this parent profile.');
    } finally {
      setLoading(false);
    }
  }, [alimId, parentId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markAttendance = async (enrollment, status) => {
    if (busyRef.current) return;
    try {
      busyRef.current = enrollment.enrollmentId;
      setSavingId(enrollment.enrollmentId);
      await teachingApi.updateAttendance(
        enrollment.enrollmentId, alimId, status, parentId,
      );
      setData((current) => ({
        ...current,
        children: (current?.children || []).map((child) => ({
          ...child,
          enrollments: (child.enrollments || []).map((item) => (
            item.enrollmentId === enrollment.enrollmentId
              ? { ...item, todayAttendance: status }
              : item
          )),
        })),
      }));
    } catch (requestError) {
      Alert.alert('Could not save attendance', requestError.message || 'Try again.');
    } finally {
      busyRef.current = null;
      setSavingId(null);
    }
  };

  const markRuku = async (child, enrollment) => {
    if (busyRef.current) return;
    try {
      busyRef.current = enrollment.enrollmentId;
      setMarkingId(enrollment.enrollmentId);
      const updated = await teachingApi.markRukuComplete(
        parentId, null, alimId, enrollment.enrollmentId,
        lessonNotes[enrollment.enrollmentId] || '',
      );
      setLessonNotes((current) => ({ ...current, [enrollment.enrollmentId]: '' }));
      setFeedback((current) => ({
        ...current,
        [enrollment.enrollmentId]:
          `✓ ${child.name}: ruku complete · ${updated.completedRukus}/${updated.totalRukus} done`,
      }));
    } catch (requestError) {
      Alert.alert('Could not mark ruku complete', requestError.message || 'Try again.');
    } finally {
      busyRef.current = null;
      setMarkingId(null);
    }
  };

  const parent = data?.parent || {};
  const children = data?.children || [];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Parent Profile</Text>
        </View>
        <Text style={styles.subtitle}>Quran children · attendance and ruku per child</Text>
      </View>

      {loading ? (
        <View style={styles.loading}><ActivityIndicator size="large" color={colors.brand} /></View>
      ) : error ? (
        <View style={styles.message}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.parentCard}>
            <Text style={styles.parentName}>{parent.fullName || route.params?.parentName || 'Parent'}</Text>
            {parent.phone ? <Text style={styles.parentMeta}>{parent.phone}</Text> : null}
            {parent.email ? <Text style={styles.parentMeta}>{parent.email}</Text> : null}
            {parent.city ? <Text style={styles.parentMeta}>{parent.city}</Text> : null}
            <Text style={styles.parentMeta}>
              {children.length} {children.length === 1 ? 'child' : 'children'} added
            </Text>
          </View>

          {!children.length ? (
            <Text style={styles.emptyText}>This parent has not added any child yet.</Text>
          ) : children.map((child, index) => (
            <ChildCard key={String(child.id ?? child.childId ?? `child-${child.name || index}-${index}`)} child={child}>
              {(child.enrollments || []).length ? child.enrollments.map((enrollment, enrollmentIndex) => {
                const today = String(enrollment.todayAttendance || '').toLowerCase();
                const saving = savingId === enrollment.enrollmentId;
                const marking = markingId === enrollment.enrollmentId;
                const accepted = String(enrollment.status).toLowerCase() === 'accepted';
                return (
                  <View key={String(enrollment.enrollmentId ?? enrollment.id ?? `enrollment-${enrollment.teacherId ?? enrollmentIndex}-${enrollmentIndex}`)} style={styles.enrollmentBlock}>
                    <Text style={styles.enrollmentMeta}>
                      Quran class · {enrollment.status}
                      {(enrollment.scheduleDays || []).length
                        ? ` · ${enrollment.scheduleDays.map((d) => `${DAYS[d.dayOfWeek] || ''}${d.scheduleTime ? ` ${String(d.scheduleTime).slice(0, 5)}` : ''}`).join(', ')}`
                        : ''}
                    </Text>
                    <CourseTypeBadges courseTypes={enrollment.courseTypes} customCourse={enrollment.customCourse} label="Parent wants" />
                    <Text style={styles.enrollmentMeta}>
                      Present {enrollment.presentCount ?? 0} · Absent {enrollment.absentCount ?? 0}
                      {' '}· Ruku lessons {enrollment.completedRukuSessions ?? 0}
                      {enrollment.todayAttendance ? ` · Today: ${enrollment.todayAttendance}` : ''}
                    </Text>
                    {accepted ? (
                      <>
                        <View style={styles.actions}>
                          <TouchableOpacity
                            style={[styles.actionButton, styles.presentButton, today === 'present' && styles.selectedButton]}
                            onPress={() => markAttendance(enrollment, 'Present')}
                            disabled={saving}
                            accessibilityRole="button">
                            <Text style={[styles.actionText, today === 'present' && styles.selectedActionText]}>
                              {saving ? 'Saving...' : 'Present'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionButton, styles.absentButton, today === 'absent' && styles.selectedAbsentButton]}
                            onPress={() => markAttendance(enrollment, 'Absent')}
                            disabled={saving}
                            accessibilityRole="button">
                            <Text style={[styles.actionText, styles.absentText, today === 'absent' && styles.selectedActionText]}>
                              {saving ? 'Saving...' : 'Absent'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                        <LessonNoteInput
                          value={lessonNotes[enrollment.enrollmentId] || ''}
                          onChangeText={(text) => setLessonNotes((current) => ({
                            ...current, [enrollment.enrollmentId]: text,
                          }))}
                        />
                        <TouchableOpacity
                          style={[styles.rukuButton, marking && styles.disabled]}
                          onPress={() => markRuku(child, enrollment)}
                          disabled={marking}
                          accessibilityRole="button">
                          {marking
                            ? <ActivityIndicator color={colors.surface} />
                            : <Text style={styles.rukuButtonText}>Mark ruku complete · {child.name}</Text>}
                        </TouchableOpacity>
                        {feedback[enrollment.enrollmentId] ? (
                          <Text style={styles.feedback}>{feedback[enrollment.enrollmentId]}</Text>
                        ) : null}
                        {(enrollment.recentSessions || []).filter((s) => s.lessonNote).slice(0, 3).map((session, sessionIndex) => (
                          <Text key={String(session.id ?? `note-${session.date || sessionIndex}-${sessionIndex}`)} style={styles.enrollmentMeta}>
                            {session.date} · Surah {session.surahNumber} · Ayah {session.startAyah}–{session.endAyah}: {session.lessonNote}
                          </Text>
                        ))}
                        <TouchableOpacity
                          style={styles.profileButton}
                          accessibilityRole="button"
                          onPress={() => navigation.navigate('AlimStudentProfile', {
                            customerId: parentId,
                            parentId,
                            enrollmentId: enrollment.enrollmentId,
                            childId: child.id,
                            studentName: child.name,
                          })}>
                          <Text style={styles.profileButtonText}>Open {child.name} progress</Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <Text style={styles.enrollmentMeta}>
                        Attendance and ruku can be marked after the request is accepted.
                      </Text>
                    )}
                  </View>
                );
              }) : (
                <Text style={styles.enrollmentMeta}>
                  This child is not enrolled with you.
                </Text>
              )}
            </ChildCard>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default AlimParentProfile;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: preview.canvas },
  headerBlock: { paddingHorizontal: spacing.large, paddingTop: spacing.large, paddingBottom: spacing.medium },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backButton: {
    width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  title: { color: preview.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 6, marginLeft: 48 },
  content: { padding: spacing.large, paddingBottom: 30 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.large, gap: 12 },
  errorText: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  retryButton: {
    minHeight: 48, justifyContent: 'center', paddingHorizontal: 20,
    borderRadius: radius.control, backgroundColor: colors.brand,
  },
  retryText: { color: colors.surface, fontWeight: '800' },
  parentCard: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  parentName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  parentMeta: { color: colors.muted, fontSize: 13, marginTop: 4 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 24 },
  enrollmentBlock: { marginTop: spacing.medium, borderTopWidth: 1, borderTopColor: BORDER_SOFT, paddingTop: spacing.medium },
  enrollmentMeta: { color: colors.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, marginTop: spacing.medium },
  actionButton: {
    flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.control, borderWidth: 1,
  },
  presentButton: { borderColor: colors.brand, backgroundColor: colors.successSoft },
  absentButton: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  selectedButton: { backgroundColor: colors.brand },
  selectedAbsentButton: { backgroundColor: colors.danger },
  actionText: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  absentText: { color: colors.danger },
  selectedActionText: { color: colors.surface },
  rukuButton: {
    minHeight: 50, justifyContent: 'center', alignItems: 'center',
    marginTop: 8, borderRadius: radius.control, backgroundColor: colors.brand,
  },
  rukuButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  feedback: { color: colors.brand, fontSize: 13, fontWeight: '700', marginTop: 8 },
  profileButton: {
    minHeight: 46, justifyContent: 'center', alignItems: 'center',
    marginTop: 8, borderRadius: radius.control, borderWidth: 1,
    borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  profileButtonText: { color: colors.text, fontSize: 13, fontWeight: '700' },
});
