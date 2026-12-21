import { colors, radius, spacing } from '../theme';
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { teachingApi } from '../api/api';

const QURAN_API = 'https://api.alquran.cloud/v1';
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

const getPakistanDateKey = (date = new Date()) => {
  const pakistanDate = new Date(date.getTime() + PAKISTAN_OFFSET_MS);
  return [
    pakistanDate.getUTCFullYear(),
    String(pakistanDate.getUTCMonth() + 1).padStart(2, '0'),
    String(pakistanDate.getUTCDate()).padStart(2, '0'),
  ].join('-');
};

const QuranTeachingScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [activeSection, setActiveSection] = useState('progress');
  const [surahs, setSurahs] = useState([]);
  const [selectedSurah, setSelectedSurah] = useState(null);
  const [verses, setVerses] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingSurahs, setLoadingSurahs] = useState(true);
  const [loadingVerses, setLoadingVerses] = useState(false);
  const [attendance, setAttendance] = useState([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [readingProgress, setReadingProgress] = useState([]);
  const [loadingReadingProgress, setLoadingReadingProgress] = useState(false);
  const [readingProgressError, setReadingProgressError] = useState(false);
  const [currentVerseIndex, setCurrentVerseIndex] = useState(0);
  const [savingAyah, setSavingAyah] = useState(false);
  const [selectedTutor, setSelectedTutor] = useState('');
  const [showTutorPicker, setShowTutorPicker] = useState(false);
  const [showSurahPicker, setShowSurahPicker] = useState(false);

  const customerId = user?.customerId || user?.userId;
  const tutorNames = useMemo(() => [...new Set(attendance.map((item) => item.alimName).filter(Boolean))], [attendance]);
  const activeTutor = selectedTutor || tutorNames[0] || '';
  const tutorAttendance = useMemo(() => (
    activeTutor ? attendance.filter((item) => item.alimName === activeTutor) : attendance
  ), [activeTutor, attendance]);
  const completedLessons = tutorAttendance.filter((item) => item.status?.toLowerCase() === 'completed');
  const presentCount = completedLessons.filter((item) => item.attendanceStatus?.toLowerCase() === 'present').length;
  const absentCount = completedLessons.filter((item) => item.attendanceStatus?.toLowerCase() === 'absent').length;
  const unmarkedCount = completedLessons.length - presentCount - absentCount;
  const markedCount = presentCount + absentCount;
  const attendanceRate = markedCount ? Math.round((presentCount / markedCount) * 100) : 0;
  const lastReadAyah = useMemo(() => {
    if (!selectedSurah) return 0;
    return readingProgress
      .filter((item) => item.surahNumber === selectedSurah.number)
      .reduce((latest, item) => Math.max(latest, item.lastAyah || 0), 0);
  }, [readingProgress, selectedSurah]);
  const todayReadingProgress = readingProgress.filter(
    (item) => String(item.progressDate).slice(0, 10) === getPakistanDateKey(),
  );
  const currentVerse = verses[currentVerseIndex];
  const isCurrentVerseRead =
    currentVerse && currentVerse.numberInSurah <= lastReadAyah;
  const currentSurahTodayProgress = todayReadingProgress.find(
    (item) => item.surahNumber === selectedSurah?.number,
  );
  const upcomingSession = tutorAttendance
    .filter((item) => {
      const date = new Date(item.appointmentDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return date >= today && item.status?.toLowerCase() === 'scheduled';
    })
    .sort((first, second) => new Date(first.appointmentDate) - new Date(second.appointmentDate)
      || String(first.appointmentTime).localeCompare(String(second.appointmentTime)))[0];

  useEffect(() => {
    const loadSurahs = async () => {
      try {
        setLoadingSurahs(true);
        const surahResponse = await fetch(`${QURAN_API}/surah`);
        if (!surahResponse.ok) throw new Error('Quran lesson list is unavailable.');
        const payload = await surahResponse.json();
        if (payload.code !== 200) throw new Error('Quran lesson list is unavailable.');
        setSurahs(payload.data || []);
      } catch (error) {
        Alert.alert('Lessons unavailable', error.message || 'Check your internet connection and try again.');
      } finally {
        setLoadingSurahs(false);
      }
    };

    loadSurahs();
  }, []);

  const loadAttendance = useCallback(async () => {
    if (!customerId) return;
    try {
      setLoadingAttendance(true);
      const records = await teachingApi.getAttendanceForCustomer(customerId);
      setAttendance(records || []);
    } catch (error) {
      Alert.alert('Attendance unavailable', error.message || 'Could not load your lesson attendance.');
    } finally {
      setLoadingAttendance(false);
    }
  }, [customerId]);

  const loadReadingProgress = useCallback(async () => {
    if (!customerId) {
      setReadingProgress([]);
      return;
    }

    try {
      setLoadingReadingProgress(true);
      const records = await teachingApi.getQuranProgress(customerId);
      setReadingProgress(Array.isArray(records) ? records : []);
      setReadingProgressError(false);
    } catch (error) {
      setReadingProgressError(true);
      Alert.alert(
        'Reading progress unavailable',
        error.message || 'Could not load your Quran reading progress.',
      );
    } finally {
      setLoadingReadingProgress(false);
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadReadingProgress();
      if (activeSection === 'progress') loadAttendance();
      return () => {};
    }, [activeSection, loadAttendance, loadReadingProgress])
  );

  useEffect(() => {
    if (selectedSurah && verses.length > 0) {
      setCurrentVerseIndex(Math.min(lastReadAyah, verses.length - 1));
    }
  }, [lastReadAyah, selectedSurah, verses.length]);

  const openSurah = async (surah) => {
    try {
      setSelectedSurah(surah);
      setVerses([]);
      setCurrentVerseIndex(0);
      setLoadingVerses(true);
      const response = await fetch(`${QURAN_API}/surah/${surah.number}/quran-uthmani`);
      if (!response.ok) throw new Error('Could not open this surah.');
      const payload = await response.json();
      if (payload.code !== 200) throw new Error('Could not open this surah.');
      setVerses(payload.data.ayahs || []);
    } catch (error) {
      setSelectedSurah(null);
      Alert.alert('Lesson unavailable', error.message || 'Check your internet connection and try again.');
    } finally {
      setLoadingVerses(false);
    }
  };

  const markCurrentAyahRead = async () => {
    if (!customerId || !selectedSurah || !currentVerse) {
      Alert.alert('Progress unavailable', 'Please select a Quran lesson first.');
      return;
    }

    if (currentVerse.numberInSurah !== lastReadAyah + 1) return;

    try {
      setSavingAyah(true);
      const progress = await teachingApi.markQuranAyahRead(
        customerId,
        selectedSurah.number,
        {
          surahName: selectedSurah.englishName,
          ayahNumber: currentVerse.numberInSurah,
          totalAyahs: selectedSurah.numberOfAyahs,
        },
      );

      setReadingProgress((previous) => {
        const progressDate = String(progress.progressDate).slice(0, 10);
        const existingIndex = previous.findIndex(
          (item) =>
            item.surahNumber === progress.surahNumber
            && String(item.progressDate).slice(0, 10) === progressDate,
        );
        if (existingIndex < 0) return [progress, ...previous];

        return previous.map((item, index) =>
          index === existingIndex ? progress : item,
        );
      });
    } catch (error) {
      Alert.alert(
        'Could not save ayah',
        error.message || 'Please try marking this ayah again.',
      );
    } finally {
      setSavingAyah(false);
    }
  };

  const startBooking = () => {
    navigation.navigate('QuranTutorSearch');
  };

  const selectSurah = (surah) => {
    setSelectedSurah(surah);
    setShowSurahPicker(false);
    setActiveSection('lessons');
    openSurah(surah);
  };

  const filteredSurahs = surahs.filter((surah) => (
    `${surah.number} ${surah.englishName} ${surah.name}`.toLowerCase().includes(search.toLowerCase())
  ));

  const renderSurah = ({ item }) => (
    <TouchableOpacity style={styles.surahRow} onPress={() => openSurah(item)}>
      <View style={styles.surahNumber}>
        <Text style={styles.surahNumberText}>{item.number}</Text>
      </View>
      <View style={styles.surahInfo}>
        <Text style={styles.surahEnglish}>{item.englishName}</Text>
        <Text style={styles.surahMeta}>{item.englishNameTranslation} · {item.numberOfAyahs} ayahs</Text>
      </View>
      <Text style={styles.surahArabic}>{item.name}</Text>
    </TouchableOpacity>
  );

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
          <Text style={styles.subtitle}>Your tutor, lessons and attendance</Text>
        </View>
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeSection === 'lessons' && styles.activeTab]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeSection === 'lessons' }}
          onPress={() => setActiveSection('lessons')}
        >
          <Text style={[styles.tabText, activeSection === 'lessons' && styles.activeTabText]}>Learn Quran</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeSection === 'progress' && styles.activeTab]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeSection === 'progress' }}
          onPress={() => setActiveSection('progress')}
        >
          <Text style={[styles.tabText, activeSection === 'progress' && styles.activeTabText]}>My Progress</Text>
        </TouchableOpacity>
      </View>

      {activeSection === 'lessons' ? (
        <View style={styles.content}>
          {selectedSurah ? (
            <>
              <View style={styles.readerHeader}>
                <TouchableOpacity style={styles.backToListButton} onPress={() => setSelectedSurah(null)}>
                  <Text style={styles.backToList}>‹ Surahs</Text>
                </TouchableOpacity>
                <Text style={styles.readerTitle}>{selectedSurah.englishName} · {selectedSurah.name}</Text>
                <Text style={styles.readerMeta}>{selectedSurah.numberOfAyahs} ayahs</Text>
              </View>
              {loadingVerses ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="large" color={colors.brand} />
                  <Text style={styles.loadingText}>Loading ayahs...</Text>
                </View>
              ) : currentVerse ? (
                <View style={styles.lessonReader}>
                  <Text style={styles.readerMeta}>
                    Ayah {currentVerse.numberInSurah} of {selectedSurah.numberOfAyahs}
                  </Text>
                  {currentSurahTodayProgress ? (
                    <Text style={styles.todayRange}>
                      Today: ayah {currentSurahTodayProgress.startAyah} to {currentSurahTodayProgress.lastAyah}
                    </Text>
                  ) : (
                    <Text style={styles.todayRange}>No ayat marked for this surah today yet.</Text>
                  )}
                  <View style={styles.currentVerse}>
                    <Text style={styles.verseText}>{currentVerse.text}</Text>
                    <Text style={styles.verseNumber}>
                      Ayah {currentVerse.numberInSurah}
                    </Text>
                  </View>
                  {isCurrentVerseRead ? (
                    <Text style={styles.readStatus}>This ayah is already marked as read.</Text>
                  ) : (
                    <Text style={styles.readHint}>Read the ayah, then mark it to save your progress.</Text>
                  )}
                  <View style={styles.lessonActions}>
                    <TouchableOpacity
                      style={[
                        styles.previousAyahButton,
                        currentVerseIndex === 0 && styles.disabledAction,
                      ]}
                      disabled={currentVerseIndex === 0}
                      onPress={() => setCurrentVerseIndex((index) => Math.max(0, index - 1))}
                    >
                      <Text style={styles.previousAyahText}>Previous</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.markAyahButton,
                        (savingAyah
                          || loadingReadingProgress
                          || lastReadAyah >= selectedSurah.numberOfAyahs)
                          && styles.disabledAction,
                      ]}
                      disabled={
                        savingAyah
                          || loadingReadingProgress
                          || lastReadAyah >= selectedSurah.numberOfAyahs
                      }
                      onPress={
                        readingProgressError
                          ? loadReadingProgress
                          : isCurrentVerseRead
                          ? () => setCurrentVerseIndex(
                              Math.min(lastReadAyah, verses.length - 1),
                            )
                          : markCurrentAyahRead
                      }
                    >
                      {savingAyah || loadingReadingProgress ? (
                        <ActivityIndicator color={colors.surface} />
                      ) : (
                        <Text style={styles.markAyahText}>
                          {readingProgressError
                            ? 'Retry progress'
                            : lastReadAyah >= selectedSurah.numberOfAyahs
                              ? 'Surah completed'
                              : isCurrentVerseRead
                                ? 'Continue to next ayah'
                                : 'Mark read & continue'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <Text style={styles.emptyText}>No ayahs are available for this surah.</Text>
              )}
            </>
          ) : (
            <>
              <TouchableOpacity style={styles.bookButton} onPress={startBooking}>
                <Text style={styles.bookButtonText}>Find a Quran teacher</Text>
                <Text style={styles.bookButtonArrow}>›</Text>
              </TouchableOpacity>
              <TextInput
                style={styles.searchInput}
                placeholder="Search surah"
                placeholderTextColor={colors.muted}
                value={search}
                onChangeText={setSearch}
              />
              {loadingSurahs ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="large" color={colors.brand} />
                  <Text style={styles.loadingText}>Loading surahs...</Text>
                </View>
              ) : (
                <FlatList
                  data={filteredSurahs}
                  keyExtractor={(item) => String(item.number)}
                  renderItem={renderSurah}
                  contentContainerStyle={styles.surahList}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={(
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyTitle}>No surahs found</Text>
                      <Text style={styles.emptyText}>Try a different search.</Text>
                    </View>
                  )}
                />
              )}
            </>
          )}
        </View>
      ) : loadingAttendance && attendance.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading your progress...</Text>
        </View>
      ) : (
        <FlatList
          style={styles.content}
          data={tutorAttendance.slice(0, 4)}
          keyExtractor={(item) => String(item.appointmentId)}
          renderItem={renderAttendance}
          contentContainerStyle={styles.progressList}
          onRefresh={loadAttendance}
          refreshing={loadingAttendance}
          ListHeaderComponent={(
            <>
              <View style={styles.progressIntro}>
                <Text style={styles.progressEyebrow}>AALIM TUTOR</Text>
                <Text style={styles.progressTitle}>Quran Learning Progress</Text>
                <Text style={styles.progressSubtitle}>Your accepted tutor's lessons and attendance history.</Text>
                <TouchableOpacity style={styles.tutorPicker} onPress={() => setShowTutorPicker(true)}>
                  <Text style={styles.tutorPickerText}>{activeTutor || 'Choose a Quran tutor'}</Text>
                  <Text style={styles.tutorPickerArrow}>⌄</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.dashboardCard}>
                <Text style={styles.cardTitle}>Today’s Quran reading</Text>
                {loadingReadingProgress ? (
                  <ActivityIndicator
                    style={styles.progressLoading}
                    color={colors.brand}
                  />
                ) : todayReadingProgress.length > 0 ? (
                  todayReadingProgress.map((item) => (
                    <View
                      key={`${item.surahNumber}-${String(item.progressDate).slice(0, 10)}`}
                      style={styles.dailyProgressRow}
                    >
                      <Text style={styles.dailyProgressSurah}>
                        {item.surahName}
                      </Text>
                      <Text style={styles.dailyProgressRange}>
                        Ayah {item.startAyah} to {item.lastAyah}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.cardDescription}>
                    No ayat marked today yet. Your completed ayahs will appear here.
                  </Text>
                )}
              </View>

              <TouchableOpacity style={styles.bookButton} onPress={startBooking}>
                <Text style={styles.bookButtonText}>Find a Quran teacher</Text>
                <Text style={styles.bookButtonArrow}>›</Text>
              </TouchableOpacity>

              <View style={styles.dashboardCard}>
                <View style={styles.sessionTopline}>
                  <Text style={styles.progressEyebrow}>UPCOMING SESSION</Text>
                  {upcomingSession && <Text style={styles.upcomingBadge}>Upcoming</Text>}
                </View>
                {upcomingSession ? (
                  <>
                    <Text style={styles.sessionTitle}>Physical Teaching Session</Text>
                    <View style={styles.sessionDetails}>
                      <Text style={styles.sessionDetail}>♙  {upcomingSession.alimName}</Text>
                      <Text style={styles.sessionDetail}>▦  {new Date(upcomingSession.appointmentDate).toLocaleDateString()}</Text>
                      <Text style={styles.sessionDetail}>◷  {String(upcomingSession.appointmentTime).slice(0, 5)}</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.noSession}>
                    <Text style={styles.sessionTitle}>No upcoming lesson</Text>
                    <Text style={styles.emptyText}>An accepted Quran class will appear here.</Text>
                  </View>
                )}
              </View>

              <View style={styles.dashboardCard}>
                <Text style={styles.cardTitle}>Quran Lessons</Text>
                <Text style={styles.cardDescription}>Choose a Surah to continue learning.</Text>
                <TouchableOpacity style={styles.surahPicker} onPress={() => setShowSurahPicker(true)}>
                  <Text style={styles.surahPickerText}>{selectedSurah ? `${selectedSurah.englishName} · ${selectedSurah.name}` : 'Select a Surah'}</Text>
                  <Text style={styles.surahPickerArrow}>⌄</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.dashboardCard}>
                <Text style={styles.cardTitle}>Attendance Summary</Text>
                <View style={styles.statsGrid}>
                  <View style={styles.statTile}><Text style={styles.statValue}>{completedLessons.length}</Text><Text style={styles.statLabel}>Total</Text></View>
                  <View style={[styles.statTile, styles.presentTile]}><Text style={[styles.statValue, styles.presentStat]}>{presentCount}</Text><Text style={[styles.statLabel, styles.presentStat]}>Present</Text></View>
                  <View style={[styles.statTile, styles.absentTile]}><Text style={[styles.statValue, styles.absentStat]}>{absentCount}</Text><Text style={[styles.statLabel, styles.absentStat]}>Absent</Text></View>
                  <View style={[styles.statTile, styles.unmarkedTile]}><Text style={[styles.statValue, styles.unmarkedStat]}>{unmarkedCount}</Text><Text style={[styles.statLabel, styles.unmarkedStat]}>Not marked</Text></View>
                </View>
                <View style={styles.rateLabelRow}><Text style={styles.cardDescription}>Attendance rate</Text><Text style={styles.rateValue}>{attendanceRate}%</Text></View>
                <View style={styles.rateTrack}><View style={[styles.rateFill, { width: `${attendanceRate}%` }]} /></View>
              </View>

              <View style={styles.recentHeader}>
                <Text style={styles.cardTitle}>Recent Attendance</Text>
                <TouchableOpacity style={styles.refreshButton} onPress={loadAttendance}>
                  <Text style={styles.refreshText}>Refresh</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No attendance recorded yet</Text>
              <Text style={styles.emptyText}>Tutor attendance will appear here. Your Quran reading progress is shown above.</Text>
            </View>
          )}
        />
      )}

      <Modal visible={showTutorPicker} transparent animationType="fade" onRequestClose={() => setShowTutorPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <View style={styles.sheetHandle} />
            <Text style={styles.cardTitle}>Choose a Quran tutor</Text>
            {tutorNames.length ? tutorNames.map((name) => (
              <TouchableOpacity key={name} style={[styles.pickerOption, name === activeTutor && styles.pickerOptionSelected]} onPress={() => { setSelectedTutor(name); setShowTutorPicker(false); }}>
                <Text style={styles.pickerOptionText}>{name}</Text>
                {name === activeTutor && <Text style={styles.pickerCheck}>✓</Text>}
              </TouchableOpacity>
            )) : <Text style={styles.emptyText}>Your accepted Quran tutors will appear here.</Text>}
            <TouchableOpacity style={styles.modalClose} onPress={() => setShowTutorPicker(false)}><Text style={styles.modalCloseText}>Close</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showSurahPicker} transparent animationType="fade" onRequestClose={() => setShowSurahPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <View style={styles.sheetHandle} />
            <Text style={styles.cardTitle}>Choose a Surah</Text>
            <TextInput style={styles.searchInput} placeholder="Search Surah" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} />
            <FlatList
              data={filteredSurahs.slice(0, 30)}
              keyExtractor={(item) => String(item.number)}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.pickerOption} onPress={() => selectSurah(item)}>
                  <Text style={styles.pickerOptionText}>{item.number}. {item.englishName}</Text>
                  <Text style={styles.surahArabic}>{item.name}</Text>
                </TouchableOpacity>
              )}
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
            />
            <TouchableOpacity style={styles.modalClose} onPress={() => setShowSurahPicker(false)}><Text style={styles.modalCloseText}>Close</Text></TouchableOpacity>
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
    width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  backText: { color: colors.surface, fontSize: 28, lineHeight: 30, fontWeight: '600' },
  headerCopy: { flex: 1 },
  title: { color: colors.surface, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 3 },
  tabs: {
    flexDirection: 'row', gap: 6, marginHorizontal: spacing.large, marginTop: spacing.large,
    padding: 5, backgroundColor: colors.surface, borderRadius: radius.pill,
    borderWidth: 1, borderColor: BORDER_SOFT,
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
  progressTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 5 },
  progressSubtitle: { color: colors.brandSoft, fontSize: 13, marginTop: 5, lineHeight: 19 },
  tutorPicker: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, marginTop: spacing.large, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)', borderRadius: radius.control,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  tutorPickerText: { color: colors.surface, fontSize: 15, fontWeight: '700', flex: 1 },
  tutorPickerArrow: { color: colors.brandSoft, fontSize: 20, fontWeight: '700' },
  dashboardCard: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  sessionTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  upcomingBadge: {
    color: HERO, fontSize: 11, fontWeight: '800', backgroundColor: colors.brandSoft,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden',
  },
  sessionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 7 },
  sessionDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  sessionDetail: {
    color: HERO, fontSize: 12, fontWeight: '700', backgroundColor: colors.brandSoft,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden',
  },
  noSession: { paddingVertical: 5 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  cardDescription: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  surahPicker: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, marginTop: 13, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.control, backgroundColor: colors.surface,
  },
  surahPickerText: { color: colors.text, fontSize: 15, fontWeight: '600', flex: 1 },
  surahPickerArrow: { color: colors.brand, fontSize: 20, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statTile: {
    width: '48.5%', minHeight: 72, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.control, backgroundColor: colors.canvas,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  presentTile: { backgroundColor: colors.brandSoft, borderColor: BORDER_SOFT },
  absentTile: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
  unmarkedTile: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2, fontWeight: '600' },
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
  recentHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 4, paddingBottom: 11,
  },
  refreshButton: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: radius.pill, backgroundColor: colors.brandSoft,
  },
  refreshText: { color: HERO, fontSize: 12, fontWeight: '800' },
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
    minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, paddingHorizontal: spacing.large, paddingVertical: 12,
    marginTop: 10,
  },
  pickerOptionSelected: { backgroundColor: colors.brandSoft, borderColor: colors.brand },
  pickerOptionText: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
  pickerCheck: { color: colors.brand, fontSize: 18, fontWeight: '800' },
  pickerList: { marginTop: 4, maxHeight: 390 },
  modalClose: {
    minHeight: 50, justifyContent: 'center', alignItems: 'center', marginTop: spacing.medium,
    borderRadius: radius.control, padding: 15, backgroundColor: colors.brandSoft,
  },
  modalCloseText: { color: HERO, fontWeight: '800' },
  bookButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: spacing.medium, marginBottom: spacing.medium, padding: 15, minHeight: 54,
    borderRadius: radius.control, backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  bookButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  bookButtonArrow: { color: colors.surface, fontSize: 22, fontWeight: '800' },
  searchInput: {
    minHeight: 52, paddingHorizontal: 14, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.control, backgroundColor: colors.surface, color: colors.text,
    fontSize: 15, marginTop: spacing.medium,
  },
  surahList: { paddingVertical: spacing.medium, gap: 8 },
  surahRow: {
    minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.large,
    paddingVertical: 12, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, backgroundColor: colors.surface, ...CARD_SHADOW,
  },
  surahNumber: {
    width: 38, height: 38, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.pill, backgroundColor: colors.brandSoft,
  },
  surahNumberText: { color: HERO, fontSize: 12, fontWeight: '800' },
  surahInfo: { flex: 1, paddingHorizontal: 12 },
  surahEnglish: { color: colors.text, fontSize: 15, fontWeight: '700' },
  surahMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  surahArabic: { color: HERO, fontSize: 22 },
  readerHeader: { paddingTop: spacing.large, paddingBottom: 10 },
  backToListButton: {
    alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center',
    paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
  },
  backToList: { color: HERO, fontSize: 14, fontWeight: '800' },
  readerTitle: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12 },
  readerMeta: { color: colors.muted, fontSize: 12, marginTop: 3, fontWeight: '600' },
  lessonReader: { flex: 1, paddingBottom: 20 },
  todayRange: {
    alignSelf: 'flex-start', color: HERO, fontSize: 12, fontWeight: '700', marginTop: 8,
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden',
  },
  currentVerse: {
    flex: 1, minHeight: 230, justifyContent: 'center', marginVertical: spacing.large,
    padding: spacing.xlarge, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, backgroundColor: colors.surface, ...CARD_SHADOW,
  },
  verseText: { color: HERO, fontSize: 25, lineHeight: 52, textAlign: 'right' },
  verseNumber: {
    alignSelf: 'flex-start', marginTop: 10, color: HERO, fontSize: 11, fontWeight: '800',
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 5, overflow: 'hidden',
  },
  readStatus: { color: HERO, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  readHint: { color: colors.muted, fontSize: 13, marginBottom: 10 },
  lessonActions: { flexDirection: 'row', gap: 8 },
  previousAyahButton: {
    flex: 1, minHeight: 54, justifyContent: 'center', alignItems: 'center', padding: 15,
    borderWidth: 1, borderColor: colors.brand, borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  previousAyahText: { color: HERO, fontWeight: '800' },
  markAyahButton: {
    flex: 2, minHeight: 54, justifyContent: 'center', alignItems: 'center',
    padding: 15, borderRadius: radius.control, backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  markAyahText: { color: colors.surface, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  disabledAction: { opacity: 0.45 },
  dailyProgressRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: BORDER_SOFT,
  },
  dailyProgressSurah: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
  dailyProgressRange: {
    color: HERO, fontSize: 12, fontWeight: '800', backgroundColor: colors.brandSoft,
    borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5, overflow: 'hidden',
  },
  progressLoading: { marginVertical: 16 },
  attendanceList: { paddingVertical: 12, flexGrow: 1 },
  attendanceRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: spacing.large,
    marginBottom: 8, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, borderRadius: radius.surface, ...CARD_SHADOW,
  },
  attendanceInfo: { flex: 1 },
  attendanceAlim: { color: colors.text, fontSize: 14, fontWeight: '700' },
  attendanceDate: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  appointmentStatus: { color: colors.muted, fontSize: 11, marginTop: 3, textTransform: 'capitalize' },
  attendanceBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  presentBadge: { backgroundColor: colors.brandSoft },
  absentBadge: { backgroundColor: colors.dangerSoft },
  unmarkedBadge: { backgroundColor: colors.warningSoft },
  attendanceBadgeText: { color: colors.textSecondary, fontSize: 11, fontWeight: '800' },
  presentBadgeText: { color: HERO },
  absentBadgeText: { color: colors.danger },
  unmarkedBadgeText: { color: colors.warning },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xlarge },
  loadingText: { marginTop: spacing.medium, fontSize: 14, fontWeight: '700', color: colors.muted },
  emptyState: {
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, justifyContent: 'center', alignItems: 'center',
    padding: spacing.xlarge, marginBottom: spacing.large,
  },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19 },
});
