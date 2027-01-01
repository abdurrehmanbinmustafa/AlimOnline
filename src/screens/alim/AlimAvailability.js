import { colors, radius, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


import React, { useState, useContext, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { AuthContext } from '../../context/AuthContext';
import { availabilityApi } from '../../api/api';
import BottomNavigation from '../../components/BottomNavigation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import {
  AVAILABILITY_TIME_SLOTS,
  areAllSelectableSlotsSelected,
  createEmptyAvailability,
  setDayAvailabilitySelection,
  transformAvailabilityListToGrid,
  isWeekendDayKey,
  nextWeekDates,
  transformDateSlotsToGrid,
  transformGridToApiFormat,
  transformGridToDateSlots,
  validateAvailabilityRanges,
} from '../../utils/availabilitySchedule';
import {
  PRAYERS,
  blockedSlotsForPrayerTimes,
  formatPrayerRange,
  hasAnyPrayerTime,
  normalizePrayerTimes,
} from '../../utils/prayerTimeRanges';

const DAYS = [
  { key: 'mon', label: 'Mon', full: 'Monday' },
  { key: 'tue', label: 'Tue', full: 'Tuesday' },
  { key: 'wed', label: 'Wed', full: 'Wednesday' },
  { key: 'thu', label: 'Thu', full: 'Thursday' },
  { key: 'fri', label: 'Fri', full: 'Friday' },
  { key: 'sat', label: 'Sat', full: 'Saturday' },
  { key: 'sun', label: 'Sun', full: 'Sunday' },
];

const getTodayKey = () =>
  ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];

// "09:00" -> "9:00–10:00 AM"; meridiem on both sides when it changes
// ("11:00 AM–12:00 PM", "11:00 PM–12:00 AM").
const slotRangeLabel = slot => {
  const startHour = Number(String(slot).split(':')[0]);
  if (!Number.isInteger(startHour)) return slot;
  const format = hour24 => {
    const meridiem = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return { text: `${hour12}:00`, meridiem };
  };
  const start = format(startHour % 24);
  const end = format((startHour + 1) % 24);
  return start.meridiem === end.meridiem
    ? `${start.text}–${end.text} ${end.meridiem}`
    : `${start.text} ${start.meridiem}–${end.text} ${end.meridiem}`;
};

const AlimAvailability = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [availability, setAvailability] = useState(createEmptyAvailability);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedDay, setSelectedDay] = useState(getTodayKey);
  const [mode, setMode] = useState('weekly');
  const [nextWeekAvailability, setNextWeekAvailability] = useState(createEmptyAvailability);
  const [weekendOff, setWeekendOff] = useState(user?.weekendOff === true);
  const weekDates = nextWeekDates();
  // Namaz times the Alim selected in their profile. Seeded from the
  // signed-in profile so blocks show immediately, then refreshed from
  // the API on focus (e.g. after editing them in AlimProfile, where a
  // complete selection now auto-saves).
  const [prayerTimes, setPrayerTimes] = useState(() =>
    normalizePrayerTimes(user?.prayerTimes),
  );
  const [prayerTimeError, setPrayerTimeError] = useState('');
  const [loadError, setLoadError] = useState('');
  const savingRef = useRef(false);

  // Keep blocks in step if the signed-in profile's namaz times change
  // (profile auto-save updates them in AuthContext).
  useEffect(() => {
    if (user?.prayerTimes) {
      setPrayerTimes(normalizePrayerTimes(user.prayerTimes));
    }
  }, [user?.prayerTimes]);

  const fetchPrayerTimes = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId) return;
    try {
      const data = await availabilityApi.getPrayerTimes(alimId);
      setPrayerTimes(normalizePrayerTimes(data?.prayerTimes));
      setWeekendOff(data?.weekendOff === true);
      setPrayerTimeError('');
    } catch (error) {
      // Keep the profile-seeded times (if any) blocking; availability
      // can still be edited and saved, and the server re-checks namaz
      // overlap on save.
      setPrayerTimeError(
        error.message || 'Could not load your namaz times.',
      );
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      fetchPrayerTimes();
    }, [fetchPrayerTimes]),
  );

  // Fetch existing availability
  const fetchAvailability = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setLoadError('');
      const data = await availabilityApi.getAvailabilityForAlim(alimId);
      setAvailability(transformAvailabilityListToGrid(data));
      setNextWeekAvailability(transformDateSlotsToGrid(data, nextWeekDates()));
    } catch (error) {
      // Keep whatever is already on screen instead of wiping the grid.
      setLoadError(error.message || 'Failed to load availability data.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability]);

  // Hourly slots overlapping a profile namaz range are auto-marked
  // "Namaz time — not available" on every day and cannot be selected.
  // A blocked slot overrides any earlier selection visually, in the
  // counts, and on save.
  const selectedDayOfWeek = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
    .indexOf((DAYS.find(day => day.key === selectedDay) || DAYS[0]).full);
  const blockedPrayerBySlot = blockedSlotsForPrayerTimes(
    prayerTimes,
    AVAILABILITY_TIME_SLOTS,
    selectedDayOfWeek,
  );
  const hasNamazTimes = hasAnyPrayerTime(prayerTimes);
  const todayKey = getTodayKey();
  const selectedDayInfo =
    DAYS.find(day => day.key === selectedDay) || DAYS[0];

  // Toggle time slot for a specific day
  const activeAvailability = mode === 'nextWeek' ? nextWeekAvailability : availability;
  const setActiveAvailability = mode === 'nextWeek' ? setNextWeekAvailability : setAvailability;
  const weekendBlockedDay = weekendOff && isWeekendDayKey(selectedDay);

  const toggleTimeSlot = (day, timeSlot) => {
    if (blockedPrayerBySlot[timeSlot]) return;
    if (weekendOff && isWeekendDayKey(day)) return;

    setActiveAvailability(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        times: {
          ...prev[day].times,
          [timeSlot]: !prev[day].times?.[timeSlot],
        },
      },
    }));
  };

  // Check if a time slot is selected for a day (namaz-blocked never is)
  const isSelected = (day, timeSlot) =>
    !blockedPrayerBySlot[timeSlot] &&
    !(weekendOff && isWeekendDayKey(day)) &&
    Boolean(activeAvailability[day]?.times?.[timeSlot]);

  const selectedCountForDay = dayKey =>
    AVAILABILITY_TIME_SLOTS.filter(timeSlot =>
      isSelected(dayKey, timeSlot),
    ).length;

  const allSelectableSelected = !weekendBlockedDay && areAllSelectableSlotsSelected(
    activeAvailability,
    selectedDay,
    blockedPrayerBySlot,
  );

  // Select All selects every hourly slot of the selected day except
  // namaz-blocked slots (Jummah on Friday included). Tapping again
  // (Clear All) deselects the day.
  const toggleSelectAll = () => {
    if (weekendBlockedDay) return;
    setActiveAvailability(prev =>
      setDayAvailabilitySelection(
        prev,
        selectedDay,
        blockedPrayerBySlot,
        !allSelectableSelected,
      ),
    );
  };

  // Save availability
  const saveAvailability = async () => {
    if (savingRef.current) return;
    if (!user?.userId) {
      Alert.alert('Error', 'No user ID found. Please log in again.');
      return;
    }
    const blockedByDay = Object.fromEntries(
      DAYS.map(day => [
        day.key,
        Object.keys(
          blockedSlotsForPrayerTimes(
            prayerTimes,
            AVAILABILITY_TIME_SLOTS,
            ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(day.full),
          ),
        ),
      ]),
    );
    if (mode === 'nextWeek') {
      const dateSlots = transformGridToDateSlots(
        nextWeekAvailability, weekDates, blockedByDay, weekendOff,
      );
      try {
        savingRef.current = true;
        setSaving(true);
        await availabilityApi.saveDateAvailability(
          user.alimId || user.userId, weekDates, dateSlots,
        );
        Alert.alert('Success', 'Your next week availability has been saved. Booking is open for those slots.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } catch (error) {
        Alert.alert('Error', error.message || 'Failed to save next week availability. Please try again.');
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
      return;
    }
    const transformedAvailability = transformGridToApiFormat(
      availability,
      blockedByDay,
      weekendOff,
    );

    if (transformedAvailability.length === 0) {
      Alert.alert(
        'Info',
        'Please select at least one time slot before saving.',
      );
      return;
    }

    const rangeError = validateAvailabilityRanges(transformedAvailability);
    if (rangeError) {
      Alert.alert('Check your availability', rangeError);
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);

      const availabilityData = {
        alimId: user.alimId || user.userId,
        availability: transformedAvailability,
      };

      await availabilityApi.saveAvailability(availabilityData);
      Alert.alert('Success', 'Your availability has been saved successfully!', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      Alert.alert(
        'Error',
        error.message || 'Failed to save availability. Please try again.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const totalSelectedSlots = DAYS.reduce(
    (total, day) => total + selectedCountForDay(day.key),
    0,
  );
  const setPrayers = PRAYERS.filter(
    ({ key }) => formatPrayerRange(prayerTimes[key]) !== '',
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerBlock}>
          <View style={styles.headerTitleRow}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
              <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Set Availability</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Loading availability...</Text>
          </View>
        ) : (
          <>
            <Text style={styles.subtitle}>
              Select available 1-hour blocks
            </Text>
            <Text style={styles.introText}>
              Pick a day, then tap the hours you are available. Namaz
              times from your profile are marked and cannot be selected.
            </Text>

            {/* Namaz summary */}
            <View style={styles.namazCard}>
              <View style={styles.namazCardHeader}>
                <MaterialCommunityIcons name="moon-waning-crescent" size={18} color={preview.namazText} />
                <Text style={styles.namazCardTitle}>
                  Namaz time — not available
                </Text>
              </View>
              {hasNamazTimes ? (
                <>
                  {setPrayers.map(({ key, label }) => (
                    <View key={key} style={styles.namazRow}>
                      <Text style={styles.namazRowLabel}>{label}</Text>
                      <Text style={styles.namazRowRange}>
                        {formatPrayerRange(prayerTimes[key])}
                      </Text>
                    </View>
                  ))}
                  <Text style={styles.namazCardNote}>
                    These hours are blocked every day in your availability.
                  </Text>
                  <TouchableOpacity
                    style={styles.namazEditLink}
                    onPress={() => navigation.navigate('AlimProfile')}
                    accessibilityRole="button"
                  >
                    <Text style={styles.namazEditLinkText}>
                      Edit namaz times in profile
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.namazCardNote}>
                    No namaz times are set yet. Add them in your Alim
                    profile so those times are auto-marked unavailable.
                  </Text>
                  <TouchableOpacity
                    style={styles.profileLinkButton}
                    onPress={() => navigation.navigate('AlimProfile')}
                    accessibilityRole="button"
                  >
                    <Text style={styles.profileLinkText}>
                      Set namaz times in profile
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            {prayerTimeError ? (
              <View style={styles.loadErrorContainer}>
                <Text style={styles.prayerError}>{prayerTimeError}</Text>
                <TouchableOpacity
                  style={styles.profileLinkButton}
                  onPress={fetchPrayerTimes}
                  accessibilityRole="button"
                >
                  <Text style={styles.profileLinkText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {loadError ? (
              <View style={styles.loadErrorContainer}>
                <Text style={styles.prayerError}>{loadError}</Text>
                <TouchableOpacity
                  style={styles.profileLinkButton}
                  onPress={fetchAvailability}
                  accessibilityRole="button"
                >
                  <Text style={styles.profileLinkText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>
              {mode === 'nextWeek' ? 'Next Week Availability' : 'Select Your Weekly Availability'}
            </Text>
            {mode === 'nextWeek' ? (
              <Text style={styles.introText}>
                Set next week ({weekDates[0].date} to {weekDates[6].date}) today.
                These dates override your weekly template and booking opens for them.
              </Text>
            ) : null}
            {weekendOff ? (
              <Text style={styles.introText}>Weekend off is on: Saturday and Sunday cannot be selected.</Text>
            ) : null}

            {/* Legend */}
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, styles.legendAvailable]}>
                  <Text style={styles.legendCheck}>✓</Text>
                </View>
                <Text style={styles.legendText}>Available</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, styles.legendFree]} />
                <Text style={styles.legendText}>Not selected</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, styles.legendNamaz]}>
                  <MaterialCommunityIcons name="moon-waning-crescent" size={13} color={preview.namazText} />
                </View>
                <Text style={styles.legendText}>Namaz — blocked</Text>
              </View>
            </View>

            {/* Day tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dayTabs}
            >
              {DAYS.map(day => {
                const active = day.key === selectedDay;
                const count = selectedCountForDay(day.key);
                const isToday = day.key === todayKey;
                return (
                  <TouchableOpacity
                    key={day.key}
                    style={[styles.dayTab, active && styles.dayTabActive]}
                    onPress={() => setSelectedDay(day.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`${day.full}${isToday ? ', today' : ''}, ${count} available ${count === 1 ? 'block' : 'blocks'} selected`}
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.dayTabLabel,
                        active && styles.dayTabLabelActive,
                      ]}
                    >
                      {day.label}
                    </Text>
                    {mode === 'nextWeek' ? (
                      <Text style={[styles.dayTabCount, active && styles.dayTabCountActive]}>
                        {weekDates.find(d => d.key === day.key)?.date.slice(5)}
                      </Text>
                    ) : null}
                    {weekendOff && isWeekendDayKey(day.key) ? (
                      <Text style={[styles.dayTabCount, active && styles.dayTabCountActive]}>Off</Text>
                    ) : null}
                    {isToday && mode === 'weekly' ? (
                      <Text
                        style={[
                          styles.todayBadge,
                          active && styles.todayBadgeActive,
                        ]}
                      >
                        Today
                      </Text>
                    ) : null}
                    <Text
                      style={[
                        styles.dayTabCount,
                        active && styles.dayTabCountActive,
                      ]}
                    >
                      {count} selected
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selected day slot chips */}
            <View style={styles.dayHeadingRow}>
              <Text style={styles.dayHeading}>{selectedDayInfo.full}</Text>
              {selectedDay === todayKey ? (
                <Text style={styles.dayHeadingToday}>Today</Text>
              ) : null}
              <Text style={styles.dayHeadingCount}>
                {selectedCountForDay(selectedDay)} available{' '}
                {selectedCountForDay(selectedDay) === 1 ? 'block' : 'blocks'}
              </Text>
            </View>

            <View style={styles.selectAllRow}>
              <TouchableOpacity
                style={styles.selectAllButton}
                onPress={toggleSelectAll}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={
                  allSelectableSelected
                    ? `Clear all ${selectedDayInfo.full} slots`
                    : `Select all ${selectedDayInfo.full} slots except namaz times`
                }
              >
                <MaterialCommunityIcons
                  name={allSelectableSelected ? 'checkbox-multiple-blank-outline' : 'checkbox-multiple-marked-outline'}
                  size={18}
                  color={preview.brand}
                />
                <Text style={styles.selectAllButtonText}>
                  {allSelectableSelected ? 'Clear All' : 'Select All'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.selectAllButton}
                onPress={() => setMode(mode === 'nextWeek' ? 'weekly' : 'nextWeek')}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={mode === 'nextWeek' ? 'Back to weekly availability' : 'Set next week availability'}
              >
                <MaterialCommunityIcons name="calendar-week" size={18} color={preview.brand} />
                <Text style={styles.selectAllButtonText}>
                  {mode === 'nextWeek' ? 'Weekly' : 'Next Week'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.selectAllNote}>
                Namaz times stay blocked
              </Text>
            </View>
            {weekendBlockedDay ? (
              <Text style={styles.introText}>Weekend off — this day is not available.</Text>
            ) : null}

            <View style={styles.slotGrid}>
              {AVAILABILITY_TIME_SLOTS.map(timeSlot => {
                const blockedPrayer = blockedPrayerBySlot[timeSlot];
                const selected = isSelected(selectedDay, timeSlot);
                const disabled = saving || Boolean(blockedPrayer) || weekendBlockedDay;
                const rangeLabel = slotRangeLabel(timeSlot);

                return (
                  <TouchableOpacity
                    key={timeSlot}
                    style={[
                      styles.slotChip,
                      selected && styles.slotChipSelected,
                      blockedPrayer && styles.slotChipNamaz,
                    ]}
                    onPress={() => toggleTimeSlot(selectedDay, timeSlot)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={
                      blockedPrayer
                        ? `${selectedDayInfo.full} ${rangeLabel}, Namaz time — not available (${blockedPrayer.label})`
                        : `${selectedDayInfo.full} ${rangeLabel}, ${selected ? 'available' : 'not available'}`
                    }
                    accessibilityState={{
                      checked: selected,
                      disabled,
                    }}
                  >
                    <Text
                      style={[
                        styles.slotChipTime,
                        selected && styles.slotChipTimeSelected,
                        blockedPrayer && styles.slotChipTimeNamaz,
                      ]}
                    >
                      {rangeLabel}
                    </Text>
                    {blockedPrayer ? (
                      <View style={styles.slotChipStatusRow}>
                        <MaterialCommunityIcons name="moon-waning-crescent" size={12} color={preview.namazText} />
                        <Text style={styles.slotChipStatusNamaz}>
                          {blockedPrayer.label} · Namaz
                        </Text>
                      </View>
                    ) : selected ? (
                      <View style={styles.slotChipStatusRow}>
                        <MaterialCommunityIcons name="check-circle" size={12} color={colors.surface} />
                        <Text style={styles.slotChipStatusSelected}>
                          Available
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.slotChipStatus}>Tap to select</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Stats Summary */}
            <View style={styles.statsContainer}>
              <Text style={styles.statsText}>
                Available 1-hour blocks this week: {totalSelectedSlots}
              </Text>
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={[
                styles.saveButton,
                saving && styles.saveButtonDisabled,
              ]}
              onPress={saveAvailability}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.surface} />
              ) : (
                <Text style={styles.saveButtonText}>{mode === 'nextWeek' ? 'Save Next Week Availability' : 'Save Availability'}</Text>
              )}
            </TouchableOpacity>

            {/* Bottom Navigation */}
            <BottomNavigation navigation={navigation} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: preview.canvas },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 100, gap: spacing.medium },
  loadingText: { fontSize: 15, color: colors.muted },
  headerBlock: {...previewStyles.headerBlock, paddingHorizontal: preview.screenPaddingHorizontal, marginBottom: 0},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  headerTitle: {...previewStyles.headerTitle},
  subtitle: { fontSize: 17, fontWeight: '800', color: preview.text, marginHorizontal: preview.screenPaddingHorizontal, marginTop: 8, marginBottom: 2 },
  introText: { fontSize: 13, lineHeight: 18, color: preview.muted, marginHorizontal: preview.screenPaddingHorizontal, marginBottom: spacing.medium },
  namazCard: { marginHorizontal: preview.screenPaddingHorizontal, marginBottom: 10, padding: 16, borderRadius: preview.cardRadius, borderWidth: 1, borderColor: preview.namazBorder, backgroundColor: preview.namazBackground },
  namazCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginBottom: spacing.small },
  namazCardTitle: { fontSize: 15, fontWeight: '800', color: preview.namazText },
  namazRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: preview.namazBorder },
  namazRowLabel: { fontSize: 14, color: preview.text },
  namazRowRange: { fontSize: 14, fontWeight: '700', color: preview.namazText },
  namazCardNote: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: spacing.small },
  namazEditLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: spacing.xsmall },
  namazEditLinkText: { fontSize: 14, fontWeight: '700', color: preview.brand },
  loadErrorContainer: { alignItems: 'center', marginBottom: spacing.small },
  profileLinkButton: {...previewStyles.primaryButton, alignSelf: 'stretch', marginTop: 14},
  profileLinkText: {...previewStyles.primaryButtonText},
  prayerError: { fontSize: 13, lineHeight: 18, color: colors.danger, textAlign: 'center', marginHorizontal: preview.screenPaddingHorizontal, marginBottom: spacing.medium },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: preview.text, marginHorizontal: preview.screenPaddingHorizontal, marginTop: 18, marginBottom: 10 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginHorizontal: preview.screenPaddingHorizontal, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: preview.cardRadius, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  legendSwatch: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1 },
  legendAvailable: { backgroundColor: colors.brand, borderColor: colors.brand },
  legendFree: { backgroundColor: colors.surface, borderColor: preview.border },
  legendNamaz: { backgroundColor: preview.namazBackground, borderColor: preview.gold },
  legendCheck: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  legendText: { fontSize: 12, fontWeight: '600', color: '#425248' },
  dayTabs: { flexDirection: 'row', gap: spacing.small, paddingHorizontal: preview.screenPaddingHorizontal, paddingTop: 2, paddingBottom: spacing.small, marginBottom: 6 },
  dayTab: { width: 68, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: preview.cardRadius, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface, shadowColor: '#143B2A', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  dayTabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayTabLabel: { fontSize: 15, fontWeight: '800', color: colors.text },
  dayTabLabelActive: { color: colors.surface },
  todayBadge: { fontSize: 9, fontWeight: '800', color: preview.surface, backgroundColor: preview.gold, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden', marginTop: 3 },
  todayBadgeActive: { backgroundColor: 'rgba(255,255,255,0.28)' },
  dayTabCount: { fontSize: 10, fontWeight: '700', color: preview.muted, marginTop: 3 },
  dayTabCountActive: { color: '#BFE3CF' },
  dayHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginHorizontal: preview.screenPaddingHorizontal, marginTop: 8, marginBottom: 10 },
  dayHeading: { fontSize: 16, fontWeight: '800', color: colors.text },
  dayHeadingToday: { fontSize: 10, fontWeight: '800', color: colors.surface, backgroundColor: preview.gold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  dayHeadingCount: { fontSize: 12, fontWeight: '700', color: preview.muted, marginLeft: 'auto' },
  selectAllRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginHorizontal: preview.screenPaddingHorizontal, marginBottom: 10 },
  selectAllButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: preview.buttonRadius, borderWidth: 1, borderColor: preview.brand, backgroundColor: preview.surface },
  selectAllButtonText: { fontSize: 14, fontWeight: '800', color: preview.brand },
  selectAllNote: { fontSize: 12, fontWeight: '600', color: preview.muted },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small, marginHorizontal: preview.screenPaddingHorizontal, marginBottom: spacing.medium },
  slotChip: { width: '31%', minHeight: 66, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 4, borderRadius: preview.buttonRadius, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface, shadowColor: '#143B2A', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  slotChipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  slotChipNamaz: { backgroundColor: preview.namazBackground, borderColor: preview.gold },
  slotChipTime: { fontSize: 12, fontWeight: '800', color: colors.text, textAlign: 'center' },
  slotChipTimeSelected: { color: colors.surface },
  slotChipTimeNamaz: { color: preview.namazText },
  slotChipStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  slotChipStatus: { fontSize: 10, fontWeight: '600', color: preview.muted, marginTop: 4 },
  slotChipStatusSelected: { fontSize: 10, fontWeight: '800', color: preview.surface, marginTop: 4 },
  slotChipStatusNamaz: { fontSize: 10, fontWeight: '800', color: preview.namazText, marginTop: 4 },
  statsContainer: {...previewStyles.card, marginHorizontal: preview.screenPaddingHorizontal, alignItems: 'center'},
  statsText: { fontSize: 16, color: preview.text, fontWeight: '800', textAlign: 'center' },
  saveButton: {...previewStyles.primaryButton, marginHorizontal: preview.screenPaddingHorizontal, marginTop: 4, marginBottom: 20},
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: {...previewStyles.primaryButtonText},
});

export default AlimAvailability;
