import { colors } from '../../theme';
import React, { useCallback, useContext, useState } from 'react';
import {
  ActivityIndicator,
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
  const { customerId, studentName } = route.params || {};
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
      const result = await teachingApi.getStudentProfile(alimId, customerId);
      setProfile(result && typeof result === 'object' ? result : {});
    } catch (requestError) {
      setError(requestError.message || 'Could not load this student profile.');
    } finally {
      setLoading(false);
    }
  }, [customerId, user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
      return () => {};
    }, [loadProfile])
  );

  const recentLessons = Array.isArray(profile?.recentLessons) ? profile.recentLessons : [];
  const lastCompletedLesson = recentLessons.find(
    (lesson) => lesson.status?.toLowerCase() === 'completed',
  );
  const progress = profile?.latestQuranProgress;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button">
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.title}>Student Profile</Text>
          <Text style={styles.subtitle}>Quran learning details</Text>
        </View>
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
            {profile?.phoneNumber ? <Text style={styles.contact}>{profile.phoneNumber}</Text> : null}
            {profile?.city ? <Text style={styles.contact}>{profile.city}</Text> : null}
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
            <Text style={styles.sectionTitle}>Latest saved Quran progress</Text>
            {progress && progress.surahName ? (
              <>
                <Text style={styles.detailValue}>{progress.surahName}</Text>
                {Number.isFinite(Number(progress.lastAyah)) && progress.lastAyah !== null ? (
                  <Text style={styles.ayahValue}>
                    Ayah {Math.max(1, Number(progress.startAyah) || 1)}–{Math.max(1, Number(progress.lastAyah))}
                    {Number.isFinite(Number(progress.totalAyahs)) && Number(progress.totalAyahs) > 0
                      ? ` of ${Number(progress.totalAyahs)}`
                      : ''}
                  </Text>
                ) : null}
                <Text style={styles.detailCaption}>Updated {formatDate(progress.updatedAt)}</Text>
              </>
            ) : (
              <Text style={styles.emptyText}>No Quran reading progress has been saved yet.</Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent lessons</Text>
            {recentLessons.length > 0 ? recentLessons.map((lesson, index) => (
              <View key={lesson.appointmentId ?? index} style={styles.lessonRow}>
                <View style={styles.lessonCopy}>
                  <Text style={styles.detailValue}>{formatDate(lesson.appointmentDate)}</Text>
                  <Text style={styles.detailCaption}>
                    {formatTime(lesson.appointmentTime)}
                    {lesson.attendanceStatus ? ` · ${lesson.attendanceStatus}` : ''}
                  </Text>
                </View>
                <Text style={styles.lessonStatus}>{lesson.status || 'Scheduled'}</Text>
              </View>
            )) : (
              <Text style={styles.emptyText}>No Quran Teaching sessions found.</Text>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default AlimStudentProfile;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.brand },
  backText: { color: colors.surface, fontSize: 28 },
  title: { color: colors.surface, fontSize: 18, fontWeight: '700' },
  subtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 3 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 28 },
  profileCard: { alignItems: 'center', padding: 22, marginBottom: 14, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft, marginBottom: 10 },
  avatarText: { color: colors.brand, fontSize: 20, fontWeight: '700' },
  name: { color: colors.text, fontSize: 20, fontWeight: '700' },
  contact: { color: colors.textSecondary, fontSize: 13, marginTop: 5 },
  section: { padding: 16, marginBottom: 12, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.brand, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  detailValue: { color: colors.text, fontSize: 15, fontWeight: '600' },
  ayahValue: { color: colors.brandDark, fontSize: 16, fontWeight: '700', marginTop: 5 },
  detailCaption: { color: colors.muted, fontSize: 12, marginTop: 5 },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  lessonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  lessonCopy: { flex: 1 },
  lessonStatus: { color: colors.brand, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  messageContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { color: colors.danger, textAlign: 'center', fontSize: 14 },
  retryButton: { marginTop: 14, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 6, backgroundColor: colors.brand },
  retryText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
});
