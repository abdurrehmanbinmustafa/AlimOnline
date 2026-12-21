import { colors } from '../../theme';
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backButton}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Set Availability</Text>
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
                              {selected ? '✅' : '◻️'}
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
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: colors.muted,
  },
  header: {
    backgroundColor: colors.brand,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  backButton: {
    color: colors.surface,
    fontSize: 24,
    fontWeight: 'bold',
  },
  headerTitle: {
    color: colors.surface,
    fontSize: 18,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  prayerNote: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  headerSpacer: {
    width: 40,
  },
  loadErrorContainer: {
    alignItems: 'center',
    marginBottom: 8,
  },
  profileLinkButton: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  profileLinkText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '700',
  },
  prayerError: {
    fontSize: 13,
    color: colors.danger || '#B42318',
    textAlign: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
  },
  slotPrayerBlocked: {
    backgroundColor: colors.surfaceAlt,
  },
  slotTextPrayerBlocked: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  slotTextPrayerSub: {
    color: colors.muted,
    fontSize: 9,
  },
  dateInfo: {
    backgroundColor: colors.brandSoft,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 10,
    marginBottom: 20,
  },
  todayLabel: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 4,
  },
  currentDay: {
    fontSize: 14,
    color: colors.brand,
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  table: {
    marginLeft: 16,
    marginRight: 16,
    marginBottom: 20,
    backgroundColor: colors.surface,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timeColumn: {
    width: 80,
    backgroundColor: colors.surfaceAlt,
  },
  dayColumn: {
    width: 70,
    alignItems: 'center',
    paddingVertical: 10,
  },
  tableHeader: {
    fontSize: 12,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
    paddingVertical: 10,
  },
  dayFull: {
    fontSize: 10,
    color: colors.muted,
    marginTop: 2,
  },
  todayBadge: {
    fontSize: 9,
    color: colors.brand,
    fontWeight: 'bold',
    marginTop: 2,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  timeCell: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  slotCell: {
    width: 70,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  slotSelected: {
    backgroundColor: colors.brandSoft,
  },
  slotText: {
    fontSize: 16,
  },
  slotTextSelected: {
    fontSize: 16,
  },
  statsContainer: {
    backgroundColor: colors.brandSoft,
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  statsText: {
    fontSize: 13,
    color: colors.brand,
    fontWeight: '500',
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: colors.brand,
    marginHorizontal: 16,
    marginBottom: 20,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    elevation: 2,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: 'bold',
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 10,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
  },
  navItemActive: {
    borderTopWidth: 2,
    borderTopColor: colors.brand,
    paddingTop: 10,
    marginTop: -12,
  },
  navIcon: {
    fontSize: 22,
  },
  navText: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  navTextActive: {
    color: colors.brand,
    fontWeight: 'bold',
  },
});

export default AlimAvailability;
