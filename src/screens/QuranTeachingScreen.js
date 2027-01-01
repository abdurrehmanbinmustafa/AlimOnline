import React, {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { childrenApi, teachingApi } from '../api/api';
import { colors, radius, spacing } from '../theme';
import {
  RUKU_PER_JUZ,
  TOTAL_RUKUS,
  completedInJuz,
  estimateLabel,
  formatRukuDate,
  juzState,
  juzForRuku,
  lessonLabel,
  portionLabel,
  JUZ_AYAH_RANGES,
  rukuRangeLabel,
  rukuState as rukuLessonState,
  nextRukuNumber,
  normalizeRukuSummary,
  rukuRangeForJuz,
} from '../utils/quranRuku';
import RukuArabicText from '../components/RukuArabicText';
import CourseTypeBadges from '../components/CourseTypeBadges';
import LessonNoteInput from '../components/LessonNoteInput';
import LessonHistoryFilter from '../components/LessonHistoryFilter';
import { filterLessonHistory } from '../utils/lessonHistory';

const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#C9A227';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const CARD_SHADOW = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};

const formatNumber = (value, suffix = '') => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  const number = Number(value);
  const text = Number.isInteger(number) ? String(number) : number.toFixed(1);
  return `${text}${suffix}`;
};

const StatTile = ({ value, label, tone }) => (
  <View
    style={[
      styles.statTile,
      tone === 'present' && styles.presentTile,
      tone === 'absent' && styles.absentTile,
      tone === 'unmarked' && styles.unmarkedTile,
    ]}>
    <Text
      style={[
        styles.statValue,
        tone === 'present' && styles.presentStat,
        tone === 'absent' && styles.absentStat,
        tone === 'unmarked' && styles.unmarkedStat,
      ]}>
      {value}
    </Text>
    <Text
      style={[
        styles.statLabel,
        tone === 'present' && styles.presentStat,
        tone === 'absent' && styles.absentStat,
        tone === 'unmarked' && styles.unmarkedStat,
      ]}>
      {label}
    </Text>
  </View>
);

/**
 * Current ruku lesson + progress + study stats.
 * summary is a normalizeRukuSummary() result (or null while loading).
 */
const RukuProgressCard = ({
  summary,
  loading,
  error,
  marking,
  lastMarkedLabel,
  onMarkComplete,
  onRetry,
  onOpenLesson,
}) => {
  if (!summary) {
    return (
      <View style={styles.dashboardCard}>
        <Text style={styles.cardTitle}>Ruku-wise Quran progress</Text>
        {loading ? (
          <ActivityIndicator style={styles.progressLoading} color={colors.brand} />
        ) : (
          <>
            <Text style={styles.cardDescription}>
              {error || 'Your ruku progress will appear here once lessons start.'}
            </Text>
            {onRetry ? (
              <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </View>
    );
  }

  const percent = Math.max(0, Math.min(100, summary.percentComplete || 0));
  const estimate = estimateLabel(summary);

  return (
    <View style={styles.dashboardCard}>
      <View style={styles.sessionTopline}>
        <Text style={styles.rukuEyebrow}>
          {summary.isComplete ? 'QURAN COMPLETED' : 'CURRENT LESSON'}
        </Text>
        <Text style={styles.upcomingBadge}>
          {summary.completedRukus} / {summary.totalRukus || TOTAL_RUKUS} rukus
        </Text>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open current lesson"
        disabled={summary.isComplete || !onOpenLesson}
        onPress={() => onOpenLesson && onOpenLesson(summary.currentRukuOverall)}>
      <Text style={styles.currentLessonTitle}>
        {summary.isComplete
          ? 'All 556 rukus completed'
          : `Juz ${summary.currentJuz} — Ruku ${summary.currentRukuInJuz} of ${
            RUKU_PER_JUZ[summary.currentJuz - 1] || '—'
          } · جز ${summary.currentJuz} · رکوع ${summary.currentRukuInJuz}`}
      </Text>
      {!summary.isComplete ? <Text style={styles.openLessonHint}>Tap to open lesson ›</Text> : null}
      </TouchableOpacity>
      <Text style={styles.rukuOverallText}>
        {summary.isComplete
          ? 'MashaAllah — the full Quran has been completed ruku by ruku.'
          : `Overall Ruku ${summary.currentRukuOverall} of ${TOTAL_RUKUS} — ${summary.remainingRukus} rukus remaining`}
      </Text>

      {!summary.isComplete ? (
        <RukuArabicText overall={summary.currentRukuOverall} title="ARABIC OF THE CURRENT RUKU" />
      ) : null}

      <View style={styles.rateLabelRow}>
        <Text style={styles.cardDescription}>Quran progress</Text>
        <Text style={styles.rateValue}>{formatNumber(percent, '%')}</Text>
      </View>
      <View style={styles.rateTrack}>
        <View style={[styles.rateFill, { width: `${percent}%` }]} />
      </View>

      {lastMarkedLabel ? (
        <Text style={styles.markedFeedback}>{lastMarkedLabel}</Text>
      ) : null}

      {!summary.isComplete ? (
        <TouchableOpacity
          style={[styles.markRukuButton, marking && styles.disabledAction]}
          disabled={marking}
          accessibilityRole="button"
          accessibilityState={{ disabled: marking, busy: marking }}
          onPress={onMarkComplete}>
          {marking ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.markRukuText}>
              Mark ruku complete · Ruku {summary.currentRukuOverall}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}

      <View style={styles.statsGrid}>
        <StatTile value={formatNumber(summary.totalStudyDays)} label="Days studied" tone="present" />
        <StatTile value={formatNumber(summary.absentDays)} label="Holidays / absent days" tone="absent" />
        <StatTile value={formatNumber(summary.presentLessons)} label="Present lessons" />
        <StatTile value={formatNumber(summary.absentLessons)} label="Absent lessons" />
        <StatTile value={formatNumber(summary.remainingRukus)} label="Rukus remaining" />
        <StatTile value={formatNumber(summary.rukusPerStudyDay)} label="Rukus per study day" />
        <StatTile
          value={formatNumber(
            summary.estimatedStudyDaysRemaining === null
              ? null
              : Math.ceil(summary.estimatedStudyDaysRemaining),
          )}
          label="Est. study days to complete"
        />
        <StatTile
          value={formatNumber(
            summary.estimatedCalendarDaysRemaining === null
              ? null
              : Math.ceil(summary.estimatedCalendarDaysRemaining),
          )}
          label="Est. calendar days to complete"
        />
      </View>

      <View style={styles.dateRows}>
        <View style={styles.dateRow}>
          <Text style={styles.dateLabel}>Start date</Text>
          <Text style={styles.dateValue}>{formatRukuDate(summary.startDate)}</Text>
        </View>
        <View style={styles.dateRow}>
          <Text style={styles.dateLabel}>Last lesson</Text>
          <Text style={styles.dateValue}>{formatRukuDate(summary.lastLessonDate)}</Text>
        </View>
        <View style={styles.dateRow}>
          <Text style={styles.dateLabel}>Estimated completion</Text>
          <Text style={styles.dateValue}>
            {summary.isComplete
              ? 'Completed'
              : formatRukuDate(summary.expectedCompletionDate)}
          </Text>
        </View>
      </View>
      {estimate ? <Text style={styles.estimateText}>{estimate}</Text> : null}
    </View>
  );
};

const QuranTeachingScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [activeSection, setActiveSection] = useState('lessons');
  const [attendance, setAttendance] = useState([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [rukuSummary, setRukuSummary] = useState(null);
  const [loadingRuku, setLoadingRuku] = useState(false);
  const [rukuError, setRukuError] = useState('');
  const [markingRuku, setMarkingRuku] = useState(false);
  const [lastMarkedLabel, setLastMarkedLabel] = useState('');
  const [selectedTutor, setSelectedTutor] = useState('');
  const [showTutorPicker, setShowTutorPicker] = useState(false);
  // Parent ke bache + dropdown selection: jo bacha select ho, usi ki
  // profile (attendance/ruku) is screen par khulti hai.
  const [children, setChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState(null);
  const [showChildPicker, setShowChildPicker] = useState(false);
  const [selectedJuz, setSelectedJuz] = useState(null);
  const [selectedRuku, setSelectedRuku] = useState(null);
  const [repeatCounts, setRepeatCounts] = useState({});
  const [repeatingRuku, setRepeatingRuku] = useState(false);
  const [lessonNote, setLessonNote] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all');
  const markingRef = useRef(false);
  const repeatingRef = useRef(false);

  const customerId = user?.customerId || user?.userId;
  const selectedChild = children.find(
    (child) => Number(child.id) === Number(selectedChildId),
  ) || children[0] || null;
  const selectedEnrollment = selectedChild?.enrollments?.find(
    (e) => String(e.status).toLowerCase() === 'accepted',
  ) || selectedChild?.enrollments?.[0] || null;
  const selectedEnrollmentId = selectedEnrollment?.enrollmentId || null;
  const tutorNames = useMemo(
    () => [...new Set(attendance.map((item) => item.alimName).filter(Boolean))],
    [attendance],
  );
  const activeTutor = selectedTutor || tutorNames[0] || '';
  const tutorAttendance = useMemo(
    () => (activeTutor
      ? attendance.filter((item) => item.alimName === activeTutor)
      : attendance),
    [activeTutor, attendance],
  );
  const completedLessons = tutorAttendance.filter(
    (item) => item.status?.toLowerCase() === 'completed',
  );
  const presentCount = completedLessons.filter(
    (item) => item.attendanceStatus?.toLowerCase() === 'present',
  ).length;
  const absentCount = completedLessons.filter(
    (item) => item.attendanceStatus?.toLowerCase() === 'absent',
  ).length;
  const unmarkedCount = completedLessons.length - presentCount - absentCount;
  const markedCount = presentCount + absentCount;
  const attendanceRate = markedCount
    ? Math.round((presentCount / markedCount) * 100)
    : 0;
  const upcomingSession = tutorAttendance
    .filter((item) => {
      const date = new Date(item.appointmentDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return date >= today && item.status?.toLowerCase() === 'scheduled';
    })
    .sort(
      (first, second) => new Date(first.appointmentDate) - new Date(second.appointmentDate)
        || String(first.appointmentTime).localeCompare(String(second.appointmentTime)),
    )[0];

  const loadAttendance = useCallback(async () => {
    if (!customerId) {
      return;
    }
    try {
      setLoadingAttendance(true);
      const records = await teachingApi.getAttendanceForCustomer(
        customerId, selectedEnrollmentId, selectedChild?.id,
      );
      setAttendance(records || []);
    } catch (error) {
      Alert.alert(
        'Attendance unavailable',
        error.message || 'Could not load your lesson attendance.',
      );
    } finally {
      setLoadingAttendance(false);
    }
  }, [customerId, selectedEnrollmentId, selectedChild?.id]);

  const loadRukuSummary = useCallback(async () => {
    if (!customerId) {
      setRukuSummary(null);
      setRukuError('Sign in to see your ruku-wise Quran progress.');
      return;
    }
    try {
      setLoadingRuku(true);
      const summary = await teachingApi.getRukuSummary(
        customerId, null, selectedEnrollmentId, selectedChild?.id,
      );
      const normalized = normalizeRukuSummary(summary);
      setRukuSummary(normalized);
      // Repeat counts are permanent on the backend; hydrate them so
      // they survive app restarts.
      if (normalized) {
        setRepeatCounts(normalized.repeatCounts || {});
      }
      setRukuError('');
    } catch (error) {
      setRukuError(error.message || 'Could not load your ruku progress.');
    } finally {
      setLoadingRuku(false);
    }
  }, [customerId, selectedEnrollmentId, selectedChild?.id]);

  const loadChildren = useCallback(async () => {
    if (!customerId) return;
    try {
      const list = await childrenApi.getChildren(customerId);
      setChildren(Array.isArray(list) ? list : []);
    } catch (error) {
      setChildren([]);
    }
  }, [customerId]);

  const refreshAll = useCallback(async () => {
    await loadChildren();
    await Promise.all([loadRukuSummary(), loadAttendance()]);
  }, [loadChildren, loadAttendance, loadRukuSummary]);

  useFocusEffect(
    useCallback(() => {
      refreshAll();
      return () => {};
    }, [refreshAll]),
  );

  const markRukuComplete = async (specificRuku) => {
    // Double-submit guard: one tap = one ruku, even on a slow network.
    if (markingRef.current) {
      return;
    }
    if (!customerId || !rukuSummary) {
      Alert.alert('Progress unavailable', 'Your ruku progress has not loaded yet.');
      return;
    }
    const rukuNumber = specificRuku || nextRukuNumber(rukuSummary);
    if (rukuNumber === null) {
      Alert.alert('Quran completed', 'All 556 rukus are already completed.');
      return;
    }
    try {
      markingRef.current = true;
      setMarkingRuku(true);
      const updated = await teachingApi.markRukuComplete(
        customerId, rukuNumber, null, selectedEnrollmentId, lessonNote,
      );
      setLessonNote('');
      const normalized = normalizeRukuSummary(updated);
      if (normalized) {
        setRukuSummary(normalized);
        setRepeatCounts(normalized.repeatCounts || {});
      } else {
        await loadRukuSummary();
      }
      setLastMarkedLabel(`✓ Ruku ${rukuNumber} complete · ${lessonLabel(rukuNumber)}`);
      return normalized;
    } catch (error) {
      Alert.alert(
        'Could not mark ruku complete',
        error.message || 'Please try again.',
      );
      loadRukuSummary();
    } finally {
      markingRef.current = false;
      setMarkingRuku(false);
    }
  };

  const repeatRuku = async (overall) => {
    // Double-submit guard: one tap = one recorded repeat.
    if (repeatingRef.current) {
      return;
    }
    if (!customerId) {
      Alert.alert('Progress unavailable', 'Sign in to record a repeat.');
      return;
    }
    try {
      repeatingRef.current = true;
      setRepeatingRuku(true);
      const result = await teachingApi.repeatRuku(
        customerId, overall, null, selectedEnrollmentId, lessonNote,
      );
      setLessonNote('');
      // Trust the backend count (permanent), not a local increment.
      if (result?.repeatCounts) {
        setRepeatCounts(result.repeatCounts);
      } else if (Number.isInteger(result?.repeatCount)) {
        setRepeatCounts((prev) => ({ ...prev, [overall]: result.repeatCount }));
      }
      const normalized = normalizeRukuSummary(result?.summary);
      if (normalized) {
        setRukuSummary(normalized);
      }
    } catch (error) {
      // Count does not increase on error.
      Alert.alert(
        'Could not record repeat',
        error.message || 'Please try again.',
      );
      loadRukuSummary();
    } finally {
      repeatingRef.current = false;
      setRepeatingRuku(false);
    }
  };

  const startBooking = () => {
    navigation.navigate('QuranTutorSearch', { child: selectedChild || undefined });
  };

  // Child dropdown: parent jo bacha select kare, usi ki profile khule.
  const childDropdown = (
    <View style={styles.dashboardCard}>
      <Text style={styles.progressEyebrowDark}>SELECT CHILD</Text>
      <TouchableOpacity
        style={styles.childDropdown}
        accessibilityRole="button"
        accessibilityLabel="Select child"
        onPress={() => setShowChildPicker(true)}>
        <Text style={styles.childDropdownText}>
          {selectedChild
            ? `${selectedChild.name} · ${selectedChild.age} years · ${selectedChild.gender}`
            : 'Add your child first'}
        </Text>
        <Text style={styles.childDropdownArrow}>⌄</Text>
      </TouchableOpacity>
      <CourseTypeBadges courseTypes={selectedEnrollment?.courseTypes} customCourse={selectedEnrollment?.customCourse} label="Course" />
      <View style={styles.childActions}>
        {selectedChild ? (
          <TouchableOpacity
            style={styles.childActionButton}
            accessibilityRole="button"
            onPress={() => navigation.navigate('QuranChildProfile', {
              childId: selectedChild.id, child: selectedChild,
            })}>
            <Text style={styles.childActionText}>Open {selectedChild.name} profile</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={styles.childActionButton}
          accessibilityRole="button"
          onPress={() => navigation.navigate('QuranChildren')}>
          <Text style={styles.childActionText}>
            {children.length ? 'My children / Add child' : '+ Add child'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const rukuCard = (
    <RukuProgressCard
      summary={rukuSummary}
      loading={loadingRuku}
      error={rukuError}
      marking={markingRuku}
      lastMarkedLabel={lastMarkedLabel}
      onMarkComplete={markRukuComplete}
      onRetry={loadRukuSummary}
      onOpenLesson={(overall) => { setSelectedJuz(null); setSelectedRuku(overall); }}
    />
  );

  const renderJuz = ({ item: juz }) => {
    const range = rukuRangeForJuz(juz);
    const completed = rukuSummary?.completedRukus || 0;
    const state = juzState(juz, completed);
    const doneInJuz = completedInJuz(juz, completed);
    const badgeText = state === 'completed'
      ? 'Completed ✓'
      : state === 'current'
        ? `Current — ${doneInJuz}/${range.count} rukus`
        : 'Upcoming';
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Open Juz ${juz} lessons`}
        onPress={() => { setSelectedRuku(null); setSelectedJuz(juz); }}
        style={[
          styles.juzRow,
          state === 'current' && styles.juzRowCurrent,
          state === 'completed' && styles.juzRowCompleted,
        ]}>
        <View style={[styles.juzNumber, state !== 'upcoming' && styles.juzNumberActive]}>
          <Text style={[styles.juzNumberText, state !== 'upcoming' && styles.juzNumberTextActive]}>
            {juz}
          </Text>
        </View>
        <View style={styles.juzInfo}>
          <Text style={styles.juzTitle}>Juz {juz} · جز {juz}</Text>
          <Text style={styles.juzMeta}>
            {range.count} rukus — Ruku {range.startOverall}–{range.endOverall} of {TOTAL_RUKUS}
          </Text>
          <Text style={styles.juzMetaSmall}>
            Hissa: Surah {JUZ_AYAH_RANGES[juz - 1]}
          </Text>
        </View>
        <Text
          style={[
            styles.juzBadge,
            state === 'completed' && styles.juzBadgeCompleted,
            state === 'current' && styles.juzBadgeCurrent,
          ]}>
          {badgeText}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderAttendance = ({ item }) => {
    const attendanceStatus = item.attendanceStatus?.toLowerCase();
    const badgeStyle = attendanceStatus === 'present'
      ? styles.presentBadge
      : attendanceStatus === 'absent'
        ? styles.absentBadge
        : styles.unmarkedBadge;
    const label = attendanceStatus
      ? attendanceStatus.charAt(0).toUpperCase() + attendanceStatus.slice(1)
      : 'Not marked';

    return (
      <View style={styles.attendanceRow}>
        <View style={styles.attendanceInfo}>
          <Text style={styles.attendanceAlim}>{item.alimName}</Text>
          <Text style={styles.attendanceDate}>
            {new Date(item.appointmentDate).toLocaleDateString()} · {String(item.appointmentTime).slice(0, 5)}
          </Text>
          <Text style={styles.appointmentStatus}>Lesson: {item.status}</Text>
        </View>
        <View style={[styles.attendanceBadge, badgeStyle]}>
          <Text
            style={[
              styles.attendanceBadgeText,
              attendanceStatus === 'present' && styles.presentBadgeText,
              attendanceStatus === 'absent' && styles.absentBadgeText,
              !attendanceStatus && styles.unmarkedBadgeText,
            ]}>
            {label}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Quran Learning Progress</Text>
          <Text style={styles.subtitle}>Ruku-wise lessons with your tutor</Text>
        </View>
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeSection === 'lessons' && styles.activeTab]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeSection === 'lessons' }}
          onPress={() => setActiveSection('lessons')}>
          <Text style={[styles.tabText, activeSection === 'lessons' && styles.activeTabText]}>
            Learn Quran
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeSection === 'progress' && styles.activeTab]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeSection === 'progress' }}
          onPress={() => setActiveSection('progress')}>
          <Text style={[styles.tabText, activeSection === 'progress' && styles.activeTabText]}>
            My Progress
          </Text>
        </TouchableOpacity>
      </View>

      {activeSection === 'lessons' ? (
        <FlatList
          style={styles.content}
          data={RUKU_PER_JUZ.map((_, index) => index + 1)}
          keyExtractor={(juz) => String(juz)}
          renderItem={renderJuz}
          contentContainerStyle={styles.progressList}
          onRefresh={refreshAll}
          refreshing={loadingRuku || loadingAttendance}
          ListHeaderComponent={(
            <>
              {childDropdown}
              {rukuCard}
              <TouchableOpacity style={styles.bookButton} onPress={startBooking}>
                <Text style={styles.bookButtonText}>Find a Quran teacher</Text>
                <Text style={styles.bookButtonArrow}>›</Text>
              </TouchableOpacity>
              {(rukuSummary?.recentLessons || []).length ? (
                <View style={styles.dashboardCard}>
                  <Text style={styles.cardTitle}>Recent lessons</Text>
                  <LessonHistoryFilter value={historyFilter} onChange={setHistoryFilter} />
                  {filterLessonHistory(rukuSummary.recentLessons, historyFilter).slice(0, 10).map((lesson, index) => (
                    <View key={String(lesson.id ?? `recent-${lesson.date || index}-${index}`)} style={styles.recentLessonRow}>
                      <Text style={styles.recentLessonMeta}>
                        {lesson.date ? new Date(`${String(lesson.date).slice(0, 10)}T12:00:00`).toLocaleDateString() : ''}
                        {lesson.surahNumber ? ` · Surah ${lesson.surahNumber} · Ayah ${lesson.startAyah}–${lesson.endAyah}` : ''}
                        {lesson.status ? ` · ${lesson.status}` : ''}
                      </Text>
                      {lesson.lessonNote ? (
                        <Text style={styles.recentLessonNote}>{lesson.lessonNote}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={styles.recentHeader}>
                <Text style={styles.cardTitle}>Juz progress</Text>
                <Text style={styles.juzHeaderMeta}>30 juz · {TOTAL_RUKUS} rukus</Text>
              </View>
            </>
          )}
        />
      ) : loadingAttendance && attendance.length === 0 && !rukuSummary ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading your progress...</Text>
        </View>
      ) : (
        <FlatList
          style={styles.content}
          data={tutorAttendance.slice(0, 4)}
          keyExtractor={(item, index) => String(item.appointmentId ?? item.id ?? `attendance-${item.enrollmentId ?? 'x'}-${item.appointmentDate || item.date || index}`)}
          renderItem={renderAttendance}
          contentContainerStyle={styles.progressList}
          onRefresh={refreshAll}
          refreshing={loadingAttendance || loadingRuku}
          ListHeaderComponent={(
            <>
              <View style={styles.progressIntro}>
                <Text style={styles.progressEyebrow}>AALIM TUTOR</Text>
                <Text style={styles.progressTitle}>Quran Learning Progress</Text>
                <Text style={styles.progressSubtitle}>
                  Your accepted tutor's ruku-wise lessons and attendance history.
                </Text>
                <TouchableOpacity
                  style={styles.tutorPicker}
                  onPress={() => setShowTutorPicker(true)}>
                  <Text style={styles.tutorPickerText}>
                    {activeTutor || 'Choose a Quran tutor'}
                  </Text>
                  <Text style={styles.tutorPickerArrow}>⌄</Text>
                </TouchableOpacity>
              </View>

              {childDropdown}
              {rukuCard}

              <View style={styles.dashboardCard}>
                <View style={styles.sessionTopline}>
                  <Text style={styles.progressEyebrowDark}>UPCOMING SESSION</Text>
                  {upcomingSession && <Text style={styles.upcomingBadge}>Upcoming</Text>}
                </View>
                {upcomingSession ? (
                  <>
                    <Text style={styles.sessionTitle}>Physical Teaching Session</Text>
                    <View style={styles.sessionDetails}>
                      <Text style={styles.sessionDetail}>♙  {upcomingSession.alimName}</Text>
                      <Text style={styles.sessionDetail}>
                        ▦  {new Date(upcomingSession.appointmentDate).toLocaleDateString()}
                      </Text>
                      <Text style={styles.sessionDetail}>
                        ◷  {String(upcomingSession.appointmentTime).slice(0, 5)}
                      </Text>
                      {rukuSummary && !rukuSummary.isComplete ? (
                        <Text style={styles.sessionDetail}>
                          {lessonLabel(rukuSummary)}
                        </Text>
                      ) : null}
                    </View>
                  </>
                ) : (
                  <View style={styles.noSession}>
                    <Text style={styles.sessionTitle}>No upcoming lesson</Text>
                    <Text style={styles.emptyText}>
                      An accepted Quran class will appear here.
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.dashboardCard}>
                <Text style={styles.cardTitle}>Attendance Summary</Text>
                <View style={styles.statsGrid}>
                  <StatTile value={completedLessons.length} label="Total" />
                  <StatTile value={presentCount} label="Present" tone="present" />
                  <StatTile value={absentCount} label="Absent" tone="absent" />
                  <StatTile value={unmarkedCount} label="Not marked" tone="unmarked" />
                </View>
                <View style={styles.rateLabelRow}>
                  <Text style={styles.cardDescription}>Attendance rate</Text>
                  <Text style={styles.rateValue}>{attendanceRate}%</Text>
                </View>
                <View style={styles.rateTrack}>
                  <View style={[styles.rateFill, { width: `${attendanceRate}%` }]} />
                </View>
              </View>

              <View style={styles.dashboardCard}>
                <Text style={styles.cardTitle}>Progress report — recent lessons</Text>
                <LessonHistoryFilter value={historyFilter} onChange={setHistoryFilter} />
                {filterLessonHistory(rukuSummary?.recentLessons || [], historyFilter).length ? (
                  filterLessonHistory(rukuSummary.recentLessons, historyFilter).slice(0, 10).map((lesson, index) => (
                    <View key={String(lesson.id ?? `progress-${lesson.date || index}-${index}`)} style={styles.recentLessonRow}>
                      <Text style={styles.recentLessonMeta}>
                        {lesson.date ? new Date(`${String(lesson.date).slice(0, 10)}T12:00:00`).toLocaleDateString() : ''}
                        {lesson.surahNumber ? ` · Surah ${lesson.surahNumber} · Ayah ${lesson.startAyah}–${lesson.endAyah}` : ''}
                        {lesson.status ? ` · ${lesson.status}` : ''}
                      </Text>
                      {lesson.lessonNote ? (
                        <Text style={styles.recentLessonNote}>{lesson.lessonNote}</Text>
                      ) : null}
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyText}>No lessons in this period yet.</Text>
                )}
              </View>

              <View style={styles.recentHeader}>
                <Text style={styles.cardTitle}>Recent Attendance</Text>
                <TouchableOpacity style={styles.refreshButton} onPress={refreshAll}>
                  <Text style={styles.refreshText}>Refresh</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No attendance recorded yet</Text>
              <Text style={styles.emptyText}>
                Tutor attendance will appear here. Your ruku progress is shown above.
              </Text>
            </View>
          )}
        />
      )}

      <Modal
        visible={showChildPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChildPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <View style={styles.sheetHandle} />
            <Text style={styles.cardTitle}>Select child</Text>
            {children.length ? children.map((child, index) => (
              <TouchableOpacity
                key={String(child.id ?? child.childId ?? `child-${child.name || index}-${index}`)}
                style={[
                  styles.pickerOption,
                  Number(child.id) === Number(selectedChild?.id)
                    && styles.pickerOptionSelected,
                ]}
                accessibilityRole="button"
                onPress={() => {
                  setSelectedChildId(child.id);
                  setShowChildPicker(false);
                  // Select karte hi us bache ki profile khul jati hai.
                  navigation.navigate('QuranChildProfile', {
                    childId: child.id, child,
                  });
                }}>
                <Text style={styles.pickerOptionText}>
                  {child.name} · {child.age} years · {child.gender}
                </Text>
                {Number(child.id) === Number(selectedChild?.id)
                  && <Text style={styles.pickerCheck}>✓</Text>}
              </TouchableOpacity>
            )) : (
              <Text style={styles.emptyText}>
                No child added yet. Please add a child first.
              </Text>
            )}
            <TouchableOpacity
              style={styles.pickerOption}
              accessibilityRole="button"
              onPress={() => {
                setShowChildPicker(false);
                navigation.navigate('QuranChildren');
              }}>
              <Text style={styles.pickerOptionText}>+ Add child</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowChildPicker(false)}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showTutorPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTutorPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <View style={styles.sheetHandle} />
            <Text style={styles.cardTitle}>Choose a Quran tutor</Text>
            {tutorNames.length ? tutorNames.map((name) => (
              <TouchableOpacity
                key={name}
                style={[
                  styles.pickerOption,
                  name === activeTutor && styles.pickerOptionSelected,
                ]}
                onPress={() => {
                  setSelectedTutor(name);
                  setShowTutorPicker(false);
                }}>
                <Text style={styles.pickerOptionText}>{name}</Text>
                {name === activeTutor && <Text style={styles.pickerCheck}>✓</Text>}
              </TouchableOpacity>
            )) : (
              <Text style={styles.emptyText}>
                Your accepted Quran tutors will appear here.
              </Text>
            )}
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowTutorPicker(false)}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={selectedJuz !== null || selectedRuku !== null}
        transparent
        animationType="slide"
        onRequestClose={() => { setSelectedJuz(null); setSelectedRuku(null); }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.lessonModal}>
            <View style={styles.sheetHandle} />
            {selectedRuku !== null ? (() => {
              const loc = juzForRuku(selectedRuku);
              const state = rukuLessonState(selectedRuku, rukuSummary);
              const repeats = repeatCounts[selectedRuku] || 0;
              return (
                <>
                  <Text style={styles.lessonEyebrow}>
                    {state === 'completed' ? 'COMPLETED LESSON' : state === 'current' ? 'CURRENT LESSON' : 'UPCOMING LESSON'}
                  </Text>
                  <Text style={styles.lessonTitle}>
                    Juz {loc.juz} — Ruku {loc.rukuInJuz} of {loc.rukusInJuz} · جز {loc.juz} · رکوع {loc.rukuInJuz}
                  </Text>
                  <Text style={styles.lessonPortionTitle}>Lesson portion</Text>
                  <Text style={styles.lessonRange}>{rukuRangeLabel(selectedRuku)}</Text>
                  <Text style={styles.lessonPortion}>{portionLabel(selectedRuku)}</Text>
                  <ScrollView style={styles.arabicScroll} nestedScrollEnabled>
                    <RukuArabicText overall={selectedRuku} title="ARABIC OF THIS RUKU" />
                  </ScrollView>
                  {repeats > 0 ? (
                    <Text style={styles.repeatText}>Repeated {repeats} {repeats === 1 ? 'time' : 'times'}</Text>
                  ) : null}
                  <LessonNoteInput value={lessonNote} onChangeText={setLessonNote} />
                  <View style={styles.lessonButtons}>
                    <TouchableOpacity
                      style={[styles.repeatButton,
                        repeatingRuku && styles.disabledAction]}
                      disabled={repeatingRuku}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: repeatingRuku, busy: repeatingRuku }}
                      onPress={() => repeatRuku(selectedRuku)}>
                      {repeatingRuku ? (
                        <ActivityIndicator color={HERO} />
                      ) : (
                        <Text style={styles.repeatButtonText}>↻ Repeat</Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.completedButton,
                        markingRuku && styles.disabledAction]}
                      disabled={markingRuku}
                      accessibilityRole="button"
                      onPress={async () => {
                        // Complete this ruku, then move to the next
                        // (first not-yet-completed) ruku automatically.
                        const updated = await markRukuComplete(selectedRuku);
                        if (updated?.isComplete) setSelectedRuku(null);
                        else if (updated?.currentRukuOverall) setSelectedRuku(updated.currentRukuOverall);
                        else setSelectedRuku(Math.min(selectedRuku + 1, 556));
                      }}>
                      <Text style={styles.completedButtonText}>
                        {state === 'completed' ? 'Completed ✓' : '✓ Completed'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })() : (
              <>
                <Text style={styles.lessonTitle}>Juz {selectedJuz} · جز {selectedJuz}</Text>
                <Text style={styles.lessonPortion}>
                  Tap a ruku to open the lesson and see the portion to read.
                </Text>
                <FlatList
                  data={Array.from(
                    { length: rukuRangeForJuz(selectedJuz)?.count || 0 },
                    (_, i) => (rukuRangeForJuz(selectedJuz)?.startOverall || 1) + i,
                  )}
                  keyExtractor={(overall) => String(overall)}
                  style={styles.rukuList}
                  renderItem={({ item: overall }) => {
                    const loc = juzForRuku(overall);
                    const state = rukuLessonState(overall, rukuSummary);
                    return (
                      <TouchableOpacity
                        style={styles.rukuRow}
                        accessibilityRole="button"
                        onPress={() => setSelectedRuku(overall)}>
                        <View style={styles.rukuRowInfo}>
                          <Text style={styles.rukuRowText}>
                            Ruku {loc.rukuInJuz} · رکوع {loc.rukuInJuz} (overall {overall})
                          </Text>
                          <Text style={styles.rukuRowRange}>
                            {rukuRangeLabel(overall)}
                            {repeatCounts[overall] ? ` · Repeated ${repeatCounts[overall]} ${repeatCounts[overall] === 1 ? 'time' : 'times'}` : ''}
                          </Text>
                        </View>
                        <Text style={styles.rukuRowState}>
                          {state === 'completed' ? 'Completed ✓' : state === 'current' ? 'Current' : 'Upcoming'}
                        </Text>
                      </TouchableOpacity>
                    );
                  }}
                />
              </>
            )}
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => {
                if (selectedRuku !== null && selectedJuz !== null) setSelectedRuku(null);
                else { setSelectedJuz(null); setSelectedRuku(null); }
              }}>
              <Text style={styles.modalCloseText}>
                {selectedRuku !== null && selectedJuz !== null ? '‹ Back to Juz' : 'Close'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default QuranTeachingScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.medium,
    backgroundColor: HERO, paddingHorizontal: spacing.large,
    paddingTop: spacing.large, paddingBottom: spacing.xlarge,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  backButton: {
    width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center',
    justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  backText: { color: colors.surface, fontSize: 28, lineHeight: 30, fontWeight: '600' },
  headerCopy: { flex: 1 },
  title: { color: colors.surface, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 3 },
  tabs: {
    flexDirection: 'row', gap: 6, marginHorizontal: spacing.large,
    marginTop: spacing.large, padding: 5, backgroundColor: colors.surface,
    borderRadius: radius.pill, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  tab: {
    flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.pill, backgroundColor: 'transparent',
  },
  activeTab: { backgroundColor: colors.brand },
  tabText: { color: colors.textSecondary, fontWeight: '700', fontSize: 13 },
  activeTabText: { color: colors.surface },
  content: { flex: 1, paddingHorizontal: spacing.large },
  progressList: { paddingTop: spacing.large, paddingBottom: spacing.xlarge },
  progressIntro: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: HERO,
    borderRadius: radius.surface, ...CARD_SHADOW,
  },
  progressEyebrow: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  progressEyebrowDark: { color: colors.brand, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  progressTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 5 },
  progressSubtitle: { color: colors.brandSoft, fontSize: 13, marginTop: 5, lineHeight: 19 },
  tutorPicker: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 14,
    marginTop: spacing.large, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)', borderRadius: radius.control,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  tutorPickerText: { color: colors.surface, fontSize: 15, fontWeight: '700', flex: 1 },
  tutorPickerArrow: { color: colors.brandSoft, fontSize: 20, fontWeight: '700' },
  childDropdown: {
    minHeight: 54, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 10, paddingHorizontal: 14,
    marginTop: 10, borderWidth: 1, borderColor: colors.brand,
    borderRadius: radius.control, backgroundColor: colors.brandSoft,
  },
  childDropdownText: { color: colors.text, fontSize: 15, fontWeight: '800', flex: 1 },
  childDropdownArrow: { color: colors.brand, fontSize: 20, fontWeight: '800' },
  childActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  childActionButton: {
    flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 10, borderRadius: radius.control, borderWidth: 1,
    borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  childActionText: { color: HERO, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  dashboardCard: {
    padding: spacing.large, marginBottom: spacing.medium,
    backgroundColor: colors.surface, borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  sessionTopline: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 8,
  },
  upcomingBadge: {
    color: HERO, fontSize: 13.5, fontWeight: '800',
    backgroundColor: colors.brandSoft, paddingHorizontal: 10,
    paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden',
  },
  sessionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 7 },
  sessionDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  sessionDetail: {
    color: HERO, fontSize: 14, fontWeight: '700',
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden',
  },
  noSession: { paddingVertical: 5 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  cardDescription: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  rukuEyebrow: { color: colors.brand, fontSize: 13, fontWeight: '800', letterSpacing: 0.7 },
  currentLessonTitle: { color: HERO, fontSize: 24, lineHeight: 32, fontWeight: '800', marginTop: 8 },
  rukuOverallText: { color: colors.textSecondary, fontSize: 15.5, lineHeight: 22, fontWeight: '700', marginTop: 5 },
  markedFeedback: {
    color: HERO, fontSize: 14.5, lineHeight: 21, fontWeight: '700', marginTop: 10,
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  markRukuButton: {
    minHeight: 54, justifyContent: 'center', alignItems: 'center',
    padding: 15, marginTop: spacing.medium, borderRadius: radius.control,
    backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  markRukuText: { color: colors.surface, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  disabledAction: { opacity: 0.45 },
  retryButton: {
    minHeight: 48, justifyContent: 'center', alignItems: 'center',
    marginTop: spacing.medium, borderRadius: radius.control,
    backgroundColor: colors.brandSoft,
  },
  retryButtonText: { color: HERO, fontSize: 13, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statTile: {
    width: '48.5%', minHeight: 72, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.control, backgroundColor: colors.canvas,
    borderWidth: 1, borderColor: BORDER_SOFT, paddingHorizontal: 8,
    paddingVertical: 10,
  },
  presentTile: { backgroundColor: colors.brandSoft, borderColor: BORDER_SOFT },
  absentTile: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
  unmarkedTile: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: {
    color: colors.muted, fontSize: 11, marginTop: 2, fontWeight: '600',
    textAlign: 'center',
  },
  presentStat: { color: HERO },
  absentStat: { color: colors.danger },
  unmarkedStat: { color: colors.warning },
  rateLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 },
  rateValue: { color: HERO, fontSize: 12, fontWeight: '800' },
  rateTrack: {
    height: 6, overflow: 'hidden', marginTop: 7, borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
  },
  rateFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  dateRows: { marginTop: spacing.medium },
  dateRow: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 10,
    paddingVertical: 9, borderTopWidth: 1, borderTopColor: BORDER_SOFT,
  },
  dateLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  dateValue: { color: colors.text, fontSize: 12, fontWeight: '800', textAlign: 'right', flex: 1 },
  estimateText: { color: HERO, fontSize: 12, fontWeight: '700', marginTop: 10, lineHeight: 18 },
  recentHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 4, paddingBottom: 11,
  },
  juzHeaderMeta: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
  refreshButton: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: radius.pill, backgroundColor: colors.brandSoft,
  },
  refreshText: { color: HERO, fontSize: 12, fontWeight: '800' },
  juzRow: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: spacing.large, paddingVertical: 12, marginBottom: 8,
    borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.surface,
    backgroundColor: colors.surface, ...CARD_SHADOW,
  },
  juzRowCurrent: { borderColor: colors.brand, backgroundColor: colors.successSoft },
  juzRowCompleted: { backgroundColor: colors.brandSoft },
  juzNumber: {
    width: 46, height: 46, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.pill, backgroundColor: colors.canvas,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  juzNumberActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  juzNumberText: { color: HERO, fontSize: 18, fontWeight: '800' },
  juzNumberTextActive: { color: colors.surface },
  juzInfo: { flex: 1 },
  juzTitle: { color: HERO, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  juzMeta: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 20, fontWeight: '600', marginTop: 3 },
  juzMetaSmall: { color: colors.muted, fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 1 },
  juzBadge: {
    color: colors.textSecondary, fontSize: 13.5, fontWeight: '800',
    backgroundColor: colors.canvas, borderRadius: radius.pill,
    paddingHorizontal: 11, paddingVertical: 6, overflow: 'hidden',
  },
  juzBadgeCompleted: { color: colors.surface, backgroundColor: colors.brand },
  juzBadgeCurrent: { color: HERO, backgroundColor: colors.brandSoft },
  modalBackdrop: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,77,51,0.45)',
  },
  pickerModal: {
    maxHeight: '86%', padding: spacing.large, paddingBottom: spacing.xlarge,
    backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: radius.pill,
    backgroundColor: colors.outline, marginBottom: spacing.medium,
  },
  pickerOption: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 10, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.surface,
    paddingHorizontal: spacing.large, paddingVertical: 12, marginTop: 10,
  },
  pickerOptionSelected: { backgroundColor: colors.brandSoft, borderColor: colors.brand },
  pickerOptionText: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
  pickerCheck: { color: colors.brand, fontSize: 18, fontWeight: '800' },
  modalClose: {
    minHeight: 50, justifyContent: 'center', alignItems: 'center',
    marginTop: spacing.medium, borderRadius: radius.control, padding: 15,
    backgroundColor: colors.brandSoft,
  },
  modalCloseText: { color: HERO, fontWeight: '800' },
  bookButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: spacing.medium, padding: 15, minHeight: 54,
    borderRadius: radius.control, backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  bookButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  bookButtonArrow: { color: colors.surface, fontSize: 22, fontWeight: '800' },
  progressLoading: { marginVertical: 16 },
  attendanceRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: spacing.large,
    marginBottom: 8, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, borderRadius: radius.surface, ...CARD_SHADOW,
  },
  attendanceInfo: { flex: 1 },
  attendanceAlim: { color: colors.text, fontSize: 14, fontWeight: '700' },
  attendanceDate: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  appointmentStatus: {
    color: colors.muted, fontSize: 11, marginTop: 3, textTransform: 'capitalize',
  },
  attendanceBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  presentBadge: { backgroundColor: colors.brandSoft },
  absentBadge: { backgroundColor: colors.dangerSoft },
  unmarkedBadge: { backgroundColor: colors.warningSoft },
  attendanceBadgeText: { color: colors.textSecondary, fontSize: 11, fontWeight: '800' },
  presentBadgeText: { color: HERO },
  absentBadgeText: { color: colors.danger },
  unmarkedBadgeText: { color: colors.warning },
  loading: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xlarge,
  },
  loadingText: {
    marginTop: spacing.medium, fontSize: 14, fontWeight: '700', color: colors.muted,
  },
  emptyState: {
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, justifyContent: 'center', alignItems: 'center',
    padding: spacing.xlarge, marginBottom: spacing.large,
  },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: {
    color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19,
  },

  openLessonHint: { color: colors.brand, fontSize: 14, fontWeight: '800', marginTop: 4 },
  lessonModal: {
    backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: spacing.large, maxHeight: '88%',
  },
  lessonEyebrow: { color: GOLD, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  lessonTitle: { color: HERO, fontSize: 24, lineHeight: 32, fontWeight: '800', marginTop: 6 },
  lessonPortionTitle: { color: HERO, fontSize: 17, fontWeight: '800', marginTop: spacing.medium },
  lessonPortion: { color: colors.textSecondary, fontSize: 16, lineHeight: 24, fontWeight: '600', marginTop: 6 },
  lessonRange: { color: HERO, fontSize: 26, lineHeight: 34, fontWeight: '800', marginTop: 4 },
  repeatText: { color: colors.brand, fontSize: 15, fontWeight: '800', marginTop: spacing.medium },
  lockedText: { color: colors.textSecondary, fontSize: 15, fontWeight: '700', marginTop: spacing.medium },
  lessonButtons: { flexDirection: 'row', gap: spacing.medium, marginTop: spacing.large },
  repeatButton: {
    flex: 1, minHeight: 52, borderRadius: radius.control, alignItems: 'center',
    justifyContent: 'center', borderWidth: 2, borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  repeatButtonText: { color: HERO, fontSize: 16, fontWeight: '800' },
  completedButton: {
    flex: 1, minHeight: 52, borderRadius: radius.control, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.brand,
  },
  completedButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
  rukuList: { marginTop: spacing.medium },
  arabicScroll: { maxHeight: 320, marginTop: spacing.small },
  rukuRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    minHeight: 52, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: BORDER_SOFT,
  },
  rukuRowInfo: { flex: 1 },
  rukuRowText: { color: HERO, fontSize: 16, fontWeight: '700' },
  rukuRowRange: { color: colors.textSecondary, fontSize: 13.5, fontWeight: '600', marginTop: 2 },
  rukuRowState: { color: colors.textSecondary, fontSize: 14, fontWeight: '800' },
  recentLessonRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: BORDER_SOFT },
  recentLessonMeta: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  recentLessonNote: { color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 3 },
});
