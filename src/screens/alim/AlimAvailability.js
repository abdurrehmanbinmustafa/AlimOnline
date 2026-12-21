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
  hasAnyPrayerTime,
  normalizePrayerTimes,
  slotOverlapsPrayer,
} from '../../utils/prayerTimeRanges';

const AlimAvailability = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [availability, setAvailability] = useState(createEmptyAvailability);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Namaz times the Alim selected in their profile. Seeded from the
  // signed-in profile so blocks show immediately, then refreshed from
  // the API on focus (e.g. after editing them in AlimProfile).
  const [prayerTimes, setPrayerTimes] = useState(() =>
    normalizePrayerTimes(user?.prayerTimes),
  );
  const [prayerTimeError, setPrayerTimeError] = useState('');
  const [loadError, setLoadError] = useState('');
  const savingRef = useRef(false);

  // Days of the week
  const days = [
    { key: 'mon', label: 'Mon', full: 'Monday' },
    { key: 'tue', label: 'Tue', full: 'Tuesday' },
    { key: 'wed', label: 'Wed', full: 'Wednesday' },
    { key: 'thu', label: 'Thu', full: 'Thursday' },
    { key: 'fri', label: 'Fri', full: 'Friday' },
    { key: 'sat', label: 'Sat', full: 'Saturday' },
    { key: 'sun', label: 'Sun', full: 'Sunday' },
  ];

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
  const blockedPrayerBySlot = {};
  AVAILABILITY_TIME_SLOTS.forEach(timeSlot => {
    const prayer = slotOverlapsPrayer(prayerTimes, timeSlot);
    if (prayer) blockedPrayerBySlot[timeSlot] = prayer;
  });
  const hasNamazTimes = hasAnyPrayerTime(prayerTimes);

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

  // Check if a time slot is selected for a day
  const isSelected = (day, timeSlot) => {
    return (
      !blockedPrayerBySlot[timeSlot] &&
      (availability[day]?.times?.[timeSlot] || false)
    );
  };

  // Get today's day key
  const getTodayKey = () => {
    const today = new Date().getDay();
    const dayMap = {
      0: 'sun',
      1: 'mon',
      2: 'tue',
      3: 'wed',
      4: 'thu',
      5: 'fri',
      6: 'sat',
    };
    return dayMap[today];
  };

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

  // Calculate total selected slots count
  const getTotalSelectedSlots = () => {
    let total = 0;
    Object.keys(availability).forEach(day => {
      if (availability[day]?.times) {
        total += AVAILABILITY_TIME_SLOTS.filter(
          timeSlot =>
            isSelected(day, timeSlot) && availability[day].times[timeSlot],
        ).length;
      }
    });
    return total;
  };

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
            {/* Subtitle */}
            <Text style={styles.subtitle}>
              Select available 1-hour blocks
            </Text>
            <Text style={styles.prayerNote}>
              Namaz times set in your Alim profile are auto-marked as
              "Namaz time — not available" and cannot be selected.
            </Text>
            {!hasNamazTimes && !prayerTimeError ? (
              <>
                <Text style={styles.prayerNote}>
                  No namaz times are set yet. Add them in your Alim profile
                  so those times are auto-marked unavailable.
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
            ) : null}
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

            {/* Weekly Schedule View */}
            <View style={styles.dateInfo}>
              <Text style={styles.todayLabel}>Today</Text>
              <Text style={styles.currentDay}>
                Current: {days.find(d => d.key === getTodayKey())?.full}
              </Text>
            </View>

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
                <Text style={styles.legendText}>Namaz time — not available</Text>
              </View>
            </View>

            {/* Availability Table */}
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View style={styles.table}>
                {/* Table Header */}
                <View style={styles.tableRow}>
                  <Text style={[styles.tableHeader, styles.timeColumn]}>
                    Time Slot
                  </Text>
                  {days.map(day => (
                    <View key={day.key} style={styles.dayColumn}>
                      <Text style={styles.tableHeader}>{day.label}</Text>
                      <Text style={styles.dayFull}>{day.full}</Text>
                      {day.key === getTodayKey() && (
                        <Text style={styles.todayBadge}>Today</Text>
                      )}
                    </View>
                  ))}
                </View>

                {/* Time Slots */}
                {AVAILABILITY_TIME_SLOTS.map(timeSlot => (
                  <View key={timeSlot} style={styles.tableRow}>
                    <Text style={[styles.timeCell, styles.timeColumn]}>
                      {timeSlot}
                    </Text>
                    {days.map(day => {
                      const blockedPrayer = blockedPrayerBySlot[timeSlot];
                      const selected = isSelected(day.key, timeSlot);
                      const disabled = saving || Boolean(blockedPrayer);

                      return (
                        <TouchableOpacity
                          key={day.key}
                          style={[
                            styles.slotCell,
                            selected && styles.slotSelected,
                            blockedPrayer && styles.slotPrayerBlocked,
                          ]}
                          onPress={() => toggleTimeSlot(day.key, timeSlot)}
                          disabled={disabled}
                          accessibilityRole="button"
                          accessibilityLabel={
                            blockedPrayer
                              ? `${day.full} ${timeSlot}, Namaz time — not available (${blockedPrayer.label})`
                              : `${day.full} ${timeSlot}, ${selected ? 'available' : 'not available'}`
                          }
                          accessibilityState={{
                            checked: selected,
                            disabled,
                          }}
                        >
                          {blockedPrayer ? (
                            <>
                              <MaterialCommunityIcons name="moon-waning-crescent" size={14} color={GOLD_TEXT} />
                              <Text style={styles.slotTextPrayerBlocked}>
                                {blockedPrayer.label}
                              </Text>
                              <Text style={styles.slotTextPrayerSub}>
                                Namaz
                              </Text>
                            </>
                          ) : (
                            <Text
                              style={[
                                styles.slotText,
                                selected && styles.slotTextSelected,
                              ]}
                            >
                              {selected ? '✓' : ''}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>

            {/* Stats Summary */}
            <View style={styles.statsContainer}>
              <Text style={styles.statsText}>
                Available 1-hour blocks: {getTotalSelectedSlots()}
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
  subtitle: { fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'center', marginTop: spacing.large, marginBottom: spacing.small },
  prayerNote: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: 'center', marginHorizontal: spacing.large, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.control, borderWidth: 1, borderColor: GOLD_BORDER, backgroundColor: GOLD_SOFT, overflow: 'hidden' },
  loadErrorContainer: { alignItems: 'center', marginBottom: spacing.small },
  profileLinkButton: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, marginBottom: spacing.medium, borderRadius: radius.control, backgroundColor: colors.brand },
  profileLinkText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  prayerError: { fontSize: 13, lineHeight: 18, color: colors.danger, textAlign: 'center', marginHorizontal: spacing.large, marginBottom: spacing.medium },
  dateInfo: { backgroundColor: colors.surface, marginHorizontal: spacing.large, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, marginBottom: spacing.large, ...CARD_SHADOW },
  todayLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: colors.brand, marginBottom: spacing.xsmall },
  currentDay: { fontSize: 16, color: colors.text, fontWeight: '800' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginHorizontal: spacing.large, marginBottom: spacing.medium },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.medium, marginHorizontal: spacing.large, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  legendSwatch: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, borderWidth: 1 },
  legendAvailable: { backgroundColor: colors.brand, borderColor: colors.brand },
  legendFree: { backgroundColor: colors.surface, borderColor: BORDER_SOFT },
  legendNamaz: { backgroundColor: GOLD_SOFT, borderColor: GOLD },
  legendCheck: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  legendText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  table: { marginHorizontal: spacing.large, marginBottom: spacing.large, backgroundColor: colors.surface, borderRadius: radius.surface, overflow: 'hidden', borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: BORDER_SOFT },
  timeColumn: { width: 84, backgroundColor: colors.surfaceAlt },
  dayColumn: { width: 72, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.medium, backgroundColor: colors.successSoft },
  tableHeader: { fontSize: 13, fontWeight: '800', color: colors.text, textAlign: 'center', paddingVertical: spacing.small },
  dayFull: { fontSize: 10, color: colors.muted, marginTop: 2 },
  todayBadge: { fontSize: 9, fontWeight: '800', color: colors.surface, marginTop: spacing.xsmall, backgroundColor: GOLD, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  timeCell: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, textAlign: 'center', textAlignVertical: 'center', paddingVertical: spacing.large },
  slotCell: { width: 72, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.small, borderLeftWidth: 1, borderLeftColor: BORDER_SOFT, backgroundColor: colors.surface },
  slotSelected: { backgroundColor: colors.brand },
  slotPrayerBlocked: { backgroundColor: GOLD_SOFT, borderLeftColor: GOLD_BORDER, opacity: 1 },
  slotText: { fontSize: 18, fontWeight: '800', color: colors.brand },
  slotTextSelected: { color: colors.surface },
  slotTextPrayerBlocked: { color: GOLD_TEXT, fontSize: 11, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  slotTextPrayerSub: { color: GOLD_TEXT, fontSize: 9, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  statsContainer: { backgroundColor: colors.brandSoft, marginHorizontal: spacing.large, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, marginBottom: spacing.large },
  statsText: { fontSize: 14, color: HERO, fontWeight: '800', textAlign: 'center' },
  saveButton: { backgroundColor: colors.brand, marginHorizontal: spacing.large, marginBottom: spacing.large, minHeight: 52, padding: 15, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW },
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
});

export default AlimAvailability;
