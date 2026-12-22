import { colors, radius, spacing } from '../../theme';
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

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

const Step3_Time = ({ navigation, route }) => {
  // ✅ SAFE PARAMS (no crash if undefined)
  const service = route?.params?.service || null;
  const fiqh = route?.params?.fiqh || '';
  const location = route?.params?.location || '';
  const latitude = route?.params?.latitude || null;
  const longitude = route?.params?.longitude || null;

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedTime, setSelectedTime] = useState('');

  const timeSlots = [
    '09:00 AM',
    '10:00 AM',
    '11:00 AM',
    '12:00 PM',
    '01:00 PM',
    '02:00 PM',
    '03:00 PM',
    '04:00 PM',
    '05:00 PM',
    '06:00 PM',
    '07:00 PM',
    '08:00 PM',
  ];

  const onChangeDate = (event, date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (date) {
      setSelectedDate(date);
    }
  };

  const handleContinue = () => {
    if (!selectedTime) {
      Alert.alert('Error', 'Please select a time');
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const chosen = new Date(selectedDate);
    chosen.setHours(0, 0, 0, 0);
    if (chosen < today) {
      Alert.alert('Error', 'Please select today or a future date');
      return;
    }

    navigation.navigate('Step4_NearbyAalims', {
      service,
      fiqh,
      location,
      latitude,
      longitude,
      date: selectedDate.toISOString(),
      time: selectedTime,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerCopy}>
          <Text style={styles.title}>Service Request</Text>
          <Text style={styles.step}>Step 3 of 5</Text>
        </View>
      </View>

      {/* PROGRESS */}
      <View style={styles.progressWrapper}>
        {[1, 2, 3, 4, 5].map((_, i) => (
          <View
            key={i}
            style={[
              styles.bar,
              i < 3 && styles.active,
              i !== 4 && styles.spacing,
            ]}
          />
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.heading}>Select Date</Text>
          <Text style={styles.subheading}>Choose your preferred day</Text>

          <TouchableOpacity
            style={styles.dateCard}
            onPress={() => setShowDatePicker(true)}
          >
            <View>
              <Text style={styles.dateLabel}>Selected date</Text>
              <Text style={styles.dateText}>{selectedDate.toDateString()}</Text>
            </View>
            <View style={styles.dateIconCircle}>
              <Text style={styles.dateIcon}>📅</Text>
            </View>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'calendar'}
              minimumDate={new Date()}
              onChange={onChangeDate}
            />
          )}

          <Text style={[styles.heading, styles.headingSpaced]}>Select Time</Text>
          <Text style={styles.subheading}>
            Choose your preferred hourly slot
          </Text>

          <View style={styles.timeGrid}>
            {timeSlots.map(time => {
              const isActive = selectedTime === time;

              return (
                <TouchableOpacity
                  key={time}
                  style={[styles.timeCard, isActive && styles.activeCard]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setSelectedTime(time)}
                >
                  <Text
                    style={[styles.timeText, isActive && styles.activeText]}
                  >
                    {time}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* BUTTON */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, !selectedTime && styles.disabledButton]}
          disabled={!selectedTime}
          onPress={handleContinue}
        >
          <Text style={styles.buttonText}>Continue</Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step3_Time;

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
  back: { fontSize: 28, lineHeight: 30, color: colors.surface, fontWeight: '600' },
  headerCopy: { flex: 1 },
  title: { fontSize: 19, fontWeight: '800', color: colors.surface },
  step: { fontSize: 12, fontWeight: '700', color: GOLD, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.6 },
  progressWrapper: {
    flexDirection: 'row', gap: 6, paddingHorizontal: spacing.large, marginTop: spacing.large,
  },
  bar: { flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand },
  spacing: { marginRight: 0 },
  headingSpaced: { marginTop: spacing.xlarge },
  content: { padding: spacing.large },
  heading: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.small },
  subheading: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.large, lineHeight: 20 },
  dateCard: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, paddingVertical: 15, paddingHorizontal: spacing.large,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: spacing.large, minHeight: 72, ...CARD_SHADOW,
  },
  dateLabel: {
    fontSize: 11, fontWeight: '800', color: colors.brand, textTransform: 'uppercase',
    letterSpacing: 0.6, marginBottom: 4,
  },
  dateText: { fontSize: 16, color: colors.text, fontWeight: '800' },
  dateIconCircle: {
    width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  dateIcon: { fontSize: 19 },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeCard: {
    width: '31.5%', minHeight: 44, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, borderRadius: radius.pill, paddingVertical: 12,
    paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center',
  },
  activeCard: { backgroundColor: colors.brand, borderColor: colors.brand },
  timeText: { fontSize: 13, color: colors.textSecondary, fontWeight: '600' },
  activeText: { color: colors.surface, fontWeight: '800' },
  disabledButton: { opacity: 0.45 },
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radius.control,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, ...CARD_SHADOW,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  arrow: { color: colors.surface, fontSize: 20, fontWeight: '700' },
});
