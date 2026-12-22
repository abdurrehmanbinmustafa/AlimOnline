import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#E8A13A';
const GOLD_SOFT = '#FBF0DC';
const GOLD_BORDER = '#F0D9AE';
const GOLD_TEXT = '#7A5210';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const HERO_SOFT_TEXT = '#BFE3CF';
const CARD_SHADOW = (shadows && shadows.card) || {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};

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
  createEmptyAvailability,
  transformAvailabilityListToGrid,
  transformGridToApiFormat,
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
  const blockedPrayerBySlot = blockedSlotsForPrayerTimes(
    prayerTimes,
    AVAILABILITY_TIME_SLOTS,
  );
  const hasNamazTimes = hasAnyPrayerTime(prayerTimes);
  const todayKey = getTodayKey();
  const selectedDayInfo =
    DAYS.find(day => day.key === selectedDay) || DAYS[0];

  // Toggle time slot for a specific day
  const toggleTimeSlot = (day, timeSlot) => {
    if (blockedPrayerBySlot[timeSlot]) return;

    setAvailability(prev => ({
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
    Boolean(availability[day]?.times?.[timeSlot]);

  const selectedCountForDay = dayKey =>
    AVAILABILITY_TIME_SLOTS.filter(timeSlot =>
      isSelected(dayKey, timeSlot),
    ).length;

  // Save availability
  const saveAvailability = async () => {
    if (savingRef.current) return;
    if (!user?.userId) {
      Alert.alert('Error', 'No user ID found. Please log in again.');
      return;
    }
    const transformedAvailability = transformGridToApiFormat(
      availability,
      new Set(Object.keys(blockedPrayerBySlot)),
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
      <StatusBar backgroundColor={HERO} barStyle="light-content" />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
          </TouchableOpacity>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
            <Text style={styles.headerTitle}>Set Availability</Text>
          </View>
          <View style={styles.headerSpacer} />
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
                <MaterialCommunityIcons name="moon-waning-crescent" size={18} color={GOLD_TEXT} />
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
              Select Your Weekly Availability
            </Text>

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
                  <MaterialCommunityIcons name="moon-waning-crescent" size={13} color={GOLD_TEXT} />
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
                    {isToday ? (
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

            <View style={styles.slotGrid}>
              {AVAILABILITY_TIME_SLOTS.map(timeSlot => {
                const blockedPrayer = blockedPrayerBySlot[timeSlot];
                const selected = isSelected(selectedDay, timeSlot);
                const disabled = saving || Boolean(blockedPrayer);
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
                        <MaterialCommunityIcons name="moon-waning-crescent" size={12} color={GOLD_TEXT} />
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
                <Text style={styles.saveButtonText}>Save Availability</Text>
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
  container: { flex: 1, backgroundColor: colors.canvas },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 100, gap: spacing.medium },
  loadingText: { fontSize: 15, color: colors.muted },
  header: { backgroundColor: HERO, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingHorizontal: spacing.large, paddingVertical: spacing.large },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  headerTitle: { color: colors.surface, fontSize: 20, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  headerSpacer: { width: 44 },
  subtitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginHorizontal: spacing.large, marginTop: spacing.large, marginBottom: spacing.xsmall },
  introText: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginHorizontal: spacing.large, marginBottom: spacing.medium },
  namazCard: { marginHorizontal: spacing.large, marginBottom: spacing.medium, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: GOLD_BORDER, backgroundColor: GOLD_SOFT, ...CARD_SHADOW },
  namazCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginBottom: spacing.small },
  namazCardTitle: { fontSize: 15, fontWeight: '800', color: GOLD_TEXT },
  namazRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: GOLD_BORDER },
  namazRowLabel: { fontSize: 14, fontWeight: '800', color: GOLD_TEXT },
  namazRowRange: { fontSize: 14, fontWeight: '700', color: colors.text },
  namazCardNote: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: spacing.small },
  namazEditLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: spacing.xsmall },
  namazEditLinkText: { fontSize: 14, fontWeight: '800', color: colors.brand },
  loadErrorContainer: { alignItems: 'center', marginBottom: spacing.small },
  profileLinkButton: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, marginTop: spacing.medium, borderRadius: radius.control, backgroundColor: colors.brand },
  profileLinkText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  prayerError: { fontSize: 13, lineHeight: 18, color: colors.danger, textAlign: 'center', marginHorizontal: spacing.large, marginBottom: spacing.medium },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginHorizontal: spacing.large, marginTop: spacing.small, marginBottom: spacing.medium },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.medium, marginHorizontal: spacing.large, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  legendSwatch: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, borderWidth: 1 },
  legendAvailable: { backgroundColor: colors.brand, borderColor: colors.brand },
  legendFree: { backgroundColor: colors.surface, borderColor: BORDER_SOFT },
  legendNamaz: { backgroundColor: GOLD_SOFT, borderColor: GOLD },
  legendCheck: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  legendText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  dayTabs: { flexDirection: 'row', gap: spacing.small, paddingHorizontal: spacing.large, paddingBottom: spacing.xsmall, marginBottom: spacing.medium },
  dayTab: { width: 72, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: spacing.small, paddingHorizontal: spacing.xsmall, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  dayTabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayTabLabel: { fontSize: 15, fontWeight: '800', color: colors.text },
  dayTabLabelActive: { color: colors.surface },
  todayBadge: { fontSize: 9, fontWeight: '800', color: colors.surface, backgroundColor: GOLD, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  todayBadgeActive: { backgroundColor: 'rgba(255,255,255,0.28)' },
  dayTabCount: { fontSize: 10, fontWeight: '700', color: colors.muted },
  dayTabCountActive: { color: HERO_SOFT_TEXT },
  dayHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginHorizontal: spacing.large, marginBottom: spacing.medium },
  dayHeading: { fontSize: 16, fontWeight: '800', color: colors.text },
  dayHeadingToday: { fontSize: 10, fontWeight: '800', color: colors.surface, backgroundColor: GOLD, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  dayHeadingCount: { fontSize: 12, fontWeight: '700', color: colors.muted, marginLeft: 'auto' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small, marginHorizontal: spacing.large, marginBottom: spacing.large },
  slotChip: { width: '31%', minHeight: 66, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: spacing.small, paddingHorizontal: 4, borderRadius: radius.control, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  slotChipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  slotChipNamaz: { backgroundColor: GOLD_SOFT, borderColor: GOLD },
  slotChipTime: { fontSize: 12, fontWeight: '800', color: colors.text, textAlign: 'center' },
  slotChipTimeSelected: { color: colors.surface },
  slotChipTimeNamaz: { color: GOLD_TEXT },
  slotChipStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  slotChipStatus: { fontSize: 10, fontWeight: '600', color: colors.muted },
  slotChipStatusSelected: { fontSize: 10, fontWeight: '800', color: colors.surface },
  slotChipStatusNamaz: { fontSize: 10, fontWeight: '800', color: GOLD_TEXT },
  statsContainer: { backgroundColor: colors.brandSoft, marginHorizontal: spacing.large, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, marginBottom: spacing.large },
  statsText: { fontSize: 14, color: HERO, fontWeight: '800', textAlign: 'center' },
  saveButton: { backgroundColor: colors.brand, marginHorizontal: spacing.large, marginBottom: spacing.large, minHeight: 52, padding: 15, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW },
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
});

export default AlimAvailability;
