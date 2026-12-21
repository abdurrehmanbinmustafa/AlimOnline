import { colors } from '../../theme';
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
  const savingRef = useRef(null);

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

  const renderLesson = ({ item }) => {
    const status = String(item.status || '').toLowerCase();
    const completed = status === 'completed';
    const canComplete = ['scheduled', 'accepted'].includes(status);
    const attendance = String(item.attendanceStatus || '').toLowerCase();
    const saving = savingAppointmentId === item.appointmentId;

    return (
      <View style={styles.lessonRow}>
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
              <Text style={[styles.actionText, attendance === 'absent' && styles.selectedActionText]}>{saving ? 'Saving...' : 'Absent'}</Text>
            </TouchableOpacity>
          </View>
        ) : canComplete ? (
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.brand },
  backText: { color: colors.surface, fontSize: 28 },
  title: { color: colors.surface, fontSize: 18, fontWeight: '700' },
  subtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 3 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 14, flexGrow: 1 },
  lessonRow: { padding: 14, marginBottom: 9, backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  lessonInfo: { marginBottom: 12 },
  studentName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  lessonDate: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  lessonStatus: { color: colors.muted, fontSize: 11, marginTop: 3, textTransform: 'capitalize' },
  attendanceStatus: { color: colors.brand, fontSize: 12, fontWeight: '600', marginTop: 5, textTransform: 'capitalize' },
  profileButton: { minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 6, borderWidth: 1, borderColor: colors.brand, marginBottom: 10 },
  profileButtonText: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  actionButton: { flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 6 },
  presentButton: { backgroundColor: colors.brandSoft },
  absentButton: { backgroundColor: colors.dangerSoft },
  selectedButton: { backgroundColor: colors.brand },
  selectedAbsentButton: { backgroundColor: colors.danger },
  actionText: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  selectedActionText: { color: colors.surface },
  buttonDisabled: { opacity: 0.5 },
  retryButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 6, backgroundColor: colors.brand },
  retryButtonText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  completeButton: { minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 6, backgroundColor: colors.brandSoft },
  completeButtonText: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19 },
});
