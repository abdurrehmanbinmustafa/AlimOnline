import { colors } from '../../theme';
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

    navigation.navigate('Step4_Review', {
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View style={{ marginLeft: 10 }}>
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
            <Text style={styles.dateText}>{selectedDate.toDateString()}</Text>
            <Text style={styles.dateIcon}>📅</Text>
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

          <Text style={[styles.heading, { marginTop: 24 }]}>Select Time</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 18,
  },

  back: { fontSize: 28, color: colors.text },

  title: { fontSize: 20, fontWeight: '700', color: colors.text },

  step: { fontSize: 13, color: colors.muted },

  progressWrapper: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    marginTop: 15,
  },

  bar: {
    flex: 1,
    height: 5,
    backgroundColor: colors.border,
    borderRadius: 10,
  },

  spacing: { marginRight: 6 },

  active: { backgroundColor: colors.brand },

  content: { padding: 18 },

  dateCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },

  dateText: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '600',
  },

  dateIcon: {
    fontSize: 18,
  },

  heading: { fontSize: 22, fontWeight: '700', color: colors.text },

  subheading: { fontSize: 14, color: colors.muted, marginBottom: 20 },

  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  timeCard: {
    width: '31%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 10,
  },

  activeCard: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },

  timeText: { fontSize: 13 },

  activeText: { color: colors.brand, fontWeight: '700' },

  footer: { padding: 18 },

  button: {
    height: 55,
    backgroundColor: colors.brand,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },

  disabledButton: { opacity: 0.5 },

  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },

  arrow: { color: colors.surface, fontSize: 20, marginLeft: 6 },
});
