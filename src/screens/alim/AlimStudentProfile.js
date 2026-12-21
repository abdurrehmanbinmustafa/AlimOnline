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
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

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
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>QURAN TEACHING</Text>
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
                <View style={styles.lessonStatusBadge}><Text style={styles.lessonStatus}>{lesson.status || 'Scheduled'}</Text></View>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingHorizontal: spacing.large, paddingVertical: spacing.large, backgroundColor: HERO },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: colors.surface, fontSize: 20, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  subtitle: { color: HERO_SOFT_TEXT, fontSize: 12, marginTop: 2 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: spacing.large, paddingBottom: spacing.xlarge },
  profileCard: { alignItems: 'center', padding: spacing.xlarge, marginBottom: spacing.medium, backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  avatar: { width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand, marginBottom: spacing.medium },
  avatarText: { color: colors.surface, fontSize: 24, fontWeight: '800' },
  name: { color: colors.text, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  contact: { color: colors.brand, backgroundColor: colors.brandSoft, fontSize: 13, fontWeight: '700', marginTop: spacing.small, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden' },
  section: { padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  sectionTitle: { color: colors.brand, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.medium },
  detailValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  ayahValue: { color: HERO, fontSize: 17, fontWeight: '800', marginTop: spacing.small },
  detailCaption: { color: colors.muted, fontSize: 13, marginTop: 5 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  lessonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.medium, paddingVertical: spacing.medium, borderTopWidth: 1, borderTopColor: BORDER_SOFT },
  lessonCopy: { flex: 1 },
  lessonStatusBadge: { backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  lessonStatus: { color: colors.brand, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  messageContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xlarge, margin: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  errorText: { color: colors.danger, textAlign: 'center', fontSize: 15, lineHeight: 21 },
  retryButton: { marginTop: spacing.large, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
});

