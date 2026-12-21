import { colors } from '../theme';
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
          <Text style={styles.attendanceBadgeText}>{label}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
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
          onPress={() => setActiveSection('lessons')}
        >
          <Text style={[styles.tabText, activeSection === 'lessons' && styles.activeTabText]}>Learn Quran</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeSection === 'progress' && styles.activeTab]}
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
                <TouchableOpacity onPress={() => setSelectedSurah(null)}>
                  <Text style={styles.backToList}>‹ Surahs</Text>
                </TouchableOpacity>
                <Text style={styles.readerTitle}>{selectedSurah.englishName} · {selectedSurah.name}</Text>
                <Text style={styles.readerMeta}>{selectedSurah.numberOfAyahs} ayahs</Text>
              </View>
              {loadingVerses ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="large" color={colors.brand} />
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
                </View>
              ) : (
                <FlatList
                  data={filteredSurahs}
                  keyExtractor={(item) => String(item.number)}
                  renderItem={renderSurah}
                  contentContainerStyle={styles.surahList}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={<Text style={styles.emptyText}>No surahs found.</Text>}
                />
              )}
            </>
          )}
        </View>
      ) : loadingAttendance && attendance.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.brand} />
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
                  <Text style={styles.tutorPickerArrow}>⌄</Text>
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
                <TouchableOpacity onPress={loadAttendance}>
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
            <Text style={styles.cardTitle}>Choose a Quran tutor</Text>
            {tutorNames.length ? tutorNames.map((name) => (
              <TouchableOpacity key={name} style={styles.pickerOption} onPress={() => { setSelectedTutor(name); setShowTutorPicker(false); }}>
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: colors.brand,
  },
  backButton: { width: 36, height: 40, justifyContent: 'center' },
  backText: { color: colors.surface, fontSize: 30 },
  headerCopy: { marginLeft: 8 },
  title: { color: colors.surface, fontSize: 19, fontWeight: '700' },
  subtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 2 },
  tabs: { flexDirection: 'row', padding: 12, gap: 8, backgroundColor: colors.surface },
  tab: { flex: 1, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.border },
  activeTab: { backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brand },
  tabText: { color: colors.textSecondary, fontWeight: '600' },
  activeTabText: { color: colors.brand },
  content: { flex: 1, paddingHorizontal: 14 },
  progressList: { paddingTop: 12, paddingBottom: 24 },
  progressIntro: { padding: 16, marginBottom: 12, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  progressEyebrow: { color: colors.brand, fontSize: 11, fontWeight: '800' },
  progressTitle: { color: colors.text, fontSize: 21, fontWeight: '700', marginTop: 5 },
  progressSubtitle: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  tutorPicker: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginTop: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  tutorPickerText: { color: colors.text, fontSize: 15, flex: 1 },
  tutorPickerArrow: { color: colors.textSecondary, fontSize: 20 },
  dashboardCard: { padding: 15, marginBottom: 12, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  sessionTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upcomingBadge: { color: colors.brand, fontSize: 11, fontWeight: '700', backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  sessionTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 7 },
  sessionDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 13 },
  sessionDetail: { color: colors.textSecondary, fontSize: 13 },
  noSession: { paddingVertical: 5 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  cardDescription: { color: colors.muted, fontSize: 13, marginTop: 5 },
  surahPicker: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginTop: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  surahPickerText: { color: colors.text, fontSize: 15, flex: 1 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statTile: { width: '48%', minHeight: 69, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: colors.canvas },
  presentTile: { backgroundColor: colors.brandSoft },
  absentTile: { backgroundColor: colors.dangerSoft },
  unmarkedTile: { backgroundColor: colors.warningSoft },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
  presentStat: { color: colors.brand },
  absentStat: { color: colors.danger },
  unmarkedStat: { color: colors.warning },
  rateLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 },
  rateValue: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  rateTrack: { height: 7, overflow: 'hidden', marginTop: 7, borderRadius: 6, backgroundColor: colors.border },
  rateFill: { height: '100%', borderRadius: 6, backgroundColor: colors.brand },
  recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, paddingTop: 4, paddingBottom: 11 },
  refreshText: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  pickerModal: { maxHeight: '82%', padding: 16, backgroundColor: colors.surface, borderRadius: 10 },
  pickerOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border },
  pickerOptionText: { color: colors.text, fontSize: 14, flex: 1 },
  pickerCheck: { color: colors.brand, fontSize: 18, fontWeight: '700' },
  pickerList: { marginTop: 10, maxHeight: 390 },
  modalClose: { minHeight: 42, justifyContent: 'center', alignItems: 'center', marginTop: 10, borderRadius: 7, backgroundColor: colors.brandSoft },
  modalCloseText: { color: colors.brand, fontWeight: '700' },
  bookButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 10,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  bookButtonText: { color: colors.surface, fontSize: 13, fontWeight: '600' },
  bookButtonArrow: { color: colors.surface, fontSize: 22 },
  searchInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  surahList: { paddingVertical: 8 },
  surahRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  surahNumber: { width: 34, height: 34, justifyContent: 'center', alignItems: 'center', borderRadius: 17, backgroundColor: colors.brandSoft },
  surahNumberText: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  surahInfo: { flex: 1, paddingHorizontal: 10 },
  surahEnglish: { color: colors.text, fontSize: 14, fontWeight: '600' },
  surahMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  surahArabic: { color: colors.brand, fontSize: 22 },
  readerHeader: { paddingTop: 14, paddingBottom: 10 },
  backToList: { color: colors.brand, fontSize: 14, fontWeight: '600' },
  readerTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 12 },
  readerMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  lessonReader: { flex: 1, paddingBottom: 20 },
  todayRange: { color: colors.brand, fontSize: 12, marginTop: 6 },
  currentVerse: {
    flex: 1,
    minHeight: 230,
    justifyContent: 'center',
    marginVertical: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  verseText: { color: colors.brand, fontSize: 25, lineHeight: 52, textAlign: 'right' },
  verseNumber: { alignSelf: 'flex-start', marginTop: 8, color: colors.muted, fontSize: 12 },
  readStatus: { color: colors.brand, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  readHint: { color: colors.muted, fontSize: 13, marginBottom: 10 },
  lessonActions: { flexDirection: 'row', gap: 8 },
  previousAyahButton: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.brand,
    borderRadius: 8,
  },
  previousAyahText: { color: colors.brand, fontWeight: '700' },
  markAyahButton: {
    flex: 2,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  markAyahText: { color: colors.surface, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  disabledAction: { opacity: 0.45 },
  dailyProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dailyProgressSurah: { color: colors.text, fontSize: 14, fontWeight: '600' },
  dailyProgressRange: { color: colors.brand, fontSize: 13, fontWeight: '600' },
  progressLoading: { marginVertical: 16 },
  attendanceList: { paddingVertical: 12, flexGrow: 1 },
  attendanceRow: { flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  attendanceInfo: { flex: 1 },
  attendanceAlim: { color: colors.text, fontSize: 14, fontWeight: '600' },
  attendanceDate: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  appointmentStatus: { color: colors.muted, fontSize: 11, marginTop: 3, textTransform: 'capitalize' },
  attendanceBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  presentBadge: { backgroundColor: colors.brandSoft },
  absentBadge: { backgroundColor: colors.dangerSoft },
  unmarkedBadge: { backgroundColor: colors.border },
  attendanceBadgeText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19 },
});
