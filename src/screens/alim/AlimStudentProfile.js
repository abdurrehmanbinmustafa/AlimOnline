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
  const [markingRuku, setMarkingRuku] = useState(false);
  const [lastMarkedLabel, setLastMarkedLabel] = useState('');
  const markingRef = useRef(false);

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
      const nextProfile = result && typeof result === 'object' ? result : {};
      // Student profile carries rukuSummary; fall back to the summary
      // endpoint if an older backend response does not include it.
      if (!nextProfile.rukuSummary) {
        try {
          nextProfile.rukuSummary = await teachingApi.getRukuSummary(customerId);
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
      const updated = await teachingApi.markRukuComplete(customerId, rukuNumber);
      setProfile((current) => ({
        ...(current || {}),
        rukuSummary: normalizeRukuSummary(updated) || current?.rukuSummary,
      }));
      if (!normalizeRukuSummary(updated)) {
        loadProfile();
      }
      setLastMarkedLabel(`✓ Ruku ${rukuNumber} complete · ${lessonLabel(rukuNumber)}`);
    } catch (requestError) {
      Alert.alert(
        'Could not mark ruku complete',
        requestError.status === 409
          ? 'This ruku is out of sequence. The profile has been refreshed — please mark the current ruku.'
          : requestError.message || 'Please try again.',
      );
      if (requestError.status === 409) {
        loadProfile();
      }
    } finally {
      markingRef.current = false;
      setMarkingRuku(false);
    }
  };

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
            <Text style={styles.sectionTitle}>Ruku-wise Quran progress</Text>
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
                    Kitna parhna hai: {rukuRangeLabel(rukuSummary.currentRukuOverall)}
                    {rukuSummary.repeatCounts?.[rukuSummary.currentRukuOverall]
                      ? ` · Repeat kiya: ${rukuSummary.repeatCounts[rukuSummary.currentRukuOverall]} dafa`
                      : ''}
                  </Text>
                ) : null}
                <Text style={styles.rukuOverallText}>
                  Total repeats (revision): {rukuSummary.totalRepeats || 0} dafa
                </Text>
                <View style={styles.rateLabelRow}>
                  <Text style={styles.detailCaption}>Quran progress</Text>
                  <Text style={styles.rateValue}>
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
                    <Text style={styles.statLabel}>Days studied (din padha)</Text>
                  </View>
                  <View style={[styles.statTile, styles.absentTile]}>
                    <Text style={[styles.statValue, styles.absentStat]}>{rukuSummary.absentDays}</Text>
                    <Text style={[styles.statLabel, styles.absentStat]}>Holidays / absent days (chhuttiyan)</Text>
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
                <Text style={styles.detailCaption}>
                  Start {formatRukuDate(rukuSummary.startDate)} · Last lesson {formatRukuDate(rukuSummary.lastLessonDate)}
                </Text>
                <Text style={styles.detailCaption}>
                  Estimated completion: {rukuSummary.isComplete ? 'Completed' : formatRukuDate(rukuSummary.expectedCompletionDate)}
                </Text>
                {estimateLabel(rukuSummary) ? (
                  <Text style={styles.estimateText}>{estimateLabel(rukuSummary)}</Text>
                ) : null}
                {lastMarkedLabel ? (
                  <Text style={styles.markedFeedback}>{lastMarkedLabel}</Text>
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
                      <Text style={styles.markRukuText}>
                        Mark ruku complete · Ruku {rukuSummary.currentRukuOverall}
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <Text style={styles.emptyText}>No ruku progress has been recorded yet.</Text>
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
  currentLessonTitle: { color: HERO, fontSize: 21, lineHeight: 29, fontWeight: '800' },
  rukuOverallText: { color: colors.textSecondary, fontSize: 15.5, lineHeight: 22, fontWeight: '700', marginTop: 6 },
  rateLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.medium },
  rateValue: { color: HERO, fontSize: 15, fontWeight: '800' },
  rateTrack: { height: 6, overflow: 'hidden', marginTop: 7, borderRadius: radius.pill, backgroundColor: colors.brandSoft },
  rateFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.medium, marginBottom: spacing.small },
  statTile: { width: '48.5%', minHeight: 72, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.canvas, borderWidth: 1, borderColor: BORDER_SOFT, paddingHorizontal: 8, paddingVertical: 10 },
  absentTile: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2, fontWeight: '600', textAlign: 'center' },
  absentStat: { color: colors.danger },
  estimateText: { color: HERO, fontSize: 14, fontWeight: '700', marginTop: spacing.small, lineHeight: 18 },
  markedFeedback: { color: HERO, fontSize: 14.5, lineHeight: 21, fontWeight: '700', marginTop: spacing.medium, backgroundColor: colors.brandSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden', alignSelf: 'flex-start' },
  markRukuButton: { minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15, marginTop: spacing.medium, borderRadius: radius.control, backgroundColor: colors.brand },
  markRukuText: { color: colors.surface, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  buttonDisabled: { opacity: 0.45 },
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

