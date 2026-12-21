import { colors } from '../theme';
import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  ScrollView,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AuthContext } from '../context/AuthContext';
import { appointmentsApi, authApi, requestsApi } from '../api/api';
import StreetMap from '../components/StreetMap';
import {
  findBookingSlots,
  normalizeAvailability,
} from '../utils/quranTutorAvailability';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_COORDINATE = { latitude: 24.8607, longitude: 67.0011 };

const formatTime = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const formatDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const nextDateForDay = (day) => {
  const date = new Date();
  const difference = (DAYS.indexOf(day) - date.getDay() + 7) % 7 || 7;
  date.setDate(date.getDate() + difference);
  return formatDate(date);
};

const QuranTutorSearchScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const profileCoordinate = user?.latitude && user?.longitude
    ? { latitude: Number(user.latitude), longitude: Number(user.longitude) }
    : DEFAULT_COORDINATE;
  const [studentAge, setStudentAge] = useState('');
  const [studentPhone, setStudentPhone] = useState(user?.phoneNumber || '');
  const [locationName, setLocationName] = useState(user?.city || '');
  const [coordinate, setCoordinate] = useState(profileCoordinate);
  const [locationSelected, setLocationSelected] = useState(Boolean(user?.latitude && user?.longitude));
  const [locationSearch, setLocationSearch] = useState('');
  const [selectedDays, setSelectedDays] = useState([]);
  const [selectedTime, setSelectedTime] = useState(() => {
    const initialTime = new Date();
    initialTime.setHours(18, 0, 0, 0);
    return initialTime;
  });
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [searchArea, setSearchArea] = useState('in-range');
  const [includeOtherTimes, setIncludeOtherTimes] = useState(true);
  const [notes, setNotes] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [searchingTeachers, setSearchingTeachers] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [requestingAlimId, setRequestingAlimId] = useState(null);

  const displayTime = useMemo(() => {
    const hours = selectedTime.getHours();
    const suffix = hours >= 12 ? 'PM' : 'AM';
    const displayHour = hours % 12 || 12;
    return `${String(displayHour).padStart(2, '0')}:${String(selectedTime.getMinutes()).padStart(2, '0')} ${suffix}`;
  }, [selectedTime]);

  const toggleDay = (day) => {
    setSelectedDays((current) => current.includes(day)
      ? current.filter((item) => item !== day)
      : [...current, day]);
  };

  const searchAddress = async () => {
    const query = locationSearch.trim() || locationName.trim();
    if (!query) {
      Alert.alert('Enter a location', 'Search for an area or address, or pin your location on the map.');
      return;
    }

    Keyboard.dismiss();
    try {
      setSearchingLocation(true);
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(`${query}, Pakistan`)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'AlimOnline/1.0' } }
      );
      if (!response.ok) throw new Error('Location search is unavailable. Try pinning the map.');
      const results = await response.json();
      if (!results.length) throw new Error('No matching place found. Try a nearby city or area name.');

      setCoordinate({ latitude: Number(results[0].lat), longitude: Number(results[0].lon) });
      setLocationName(results[0].display_name.split(',').slice(0, 3).join(',').trim());
      setLocationSelected(true);
    } catch (error) {
      Alert.alert('Location not found', error.message || 'Try another place name.');
    } finally {
      setSearchingLocation(false);
    }
  };

  const selectMapLocation = async (nextCoordinate) => {
    setCoordinate(nextCoordinate);
    setLocationSelected(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${nextCoordinate.latitude}&lon=${nextCoordinate.longitude}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'AlimOnline/1.0' } }
      );
      if (response.ok) {
        const result = await response.json();
        const area = result.address?.suburb || result.address?.neighbourhood || result.address?.city || result.address?.town;
        if (area) setLocationName(area);
      }
    } catch (error) {
      console.warn('Could not resolve the selected map area:', error);
    }
  };

  const findTeachers = async () => {
    if (!studentAge || Number(studentAge) < 3 || Number(studentAge) > 100) {
      Alert.alert('Age required', 'Enter a student age between 3 and 100.');
      return;
    }
    if (!studentPhone.trim()) {
      Alert.alert('Phone required', 'Enter a phone number the Quran teacher can use to contact you.');
      return;
    }
    if (!locationSelected || !locationName.trim()) {
      Alert.alert('Location required', 'Search for your area or select a location on the map.');
      return;
    }
    if (!selectedDays.length) {
      Alert.alert('Choose a class day', 'Select at least one preferred day.');
      return;
    }
    if (!user?.customerId && !user?.userId) {
      Alert.alert('Sign in required', 'Sign in to request Quran classes.');
      return;
    }

    try {
      setSearchingTeachers(true);
      setTeachers([]);
      if (user?.userId) {
        await authApi.updateLocation(user.userId, coordinate.latitude, coordinate.longitude).catch(() => {});
      }

      const customerId = user.customerId || user.userId;
      const response = await appointmentsApi.getNearbyAlims(
        coordinate.latitude,
        coordinate.longitude,
        2500,
        customerId,
        searchArea === 'out-of-range'
      );
      const [preferredHours, preferredMinutePart] = formatTime(selectedTime)
        .split(':')
        .map(Number);
      const preferredMinutes = preferredHours * 60 + preferredMinutePart;
      const requestedDays = new Set(selectedDays.map((day) => day.toLowerCase()));
      const candidates = (response?.alims || []).map((alim) => {
        const availability = normalizeAvailability(alim.availability);
        const { matchingSlot, bookingSlot } = findBookingSlots(
          availability,
          [...requestedDays],
          preferredMinutes,
          includeOtherTimes,
        );

        return {
          ...alim,
          availability,
          matchingSlot,
          bookingSlot,
        };
      }).filter((alim) => alim.bookingSlot);

      if (!candidates.length) {
        setTeachers([]);
        Alert.alert(
          'No teachers found',
          includeOtherTimes
            ? 'No Quran teachers with saved availability were found in this search area. Try another location or class time.'
            : 'No Quran teachers match those days and times. Turn on “Other time” to see more available teachers.'
        );
      } else {
        setTeachers(candidates);
      }
    } catch (error) {
      Alert.alert('Teacher search unavailable', error.message || 'Check your connection and try again.');
    } finally {
      setSearchingTeachers(false);
    }
  };

  const sendRequest = async (alim) => {
    const customerId = Number(user?.customerId || user?.userId);
    const alimId = Number(alim.alimId);
    const slot = alim.bookingSlot;
    const bookingDay = alim.matchingSlot?.day || slot?.day;
    if (!customerId || !alimId || !bookingDay || !slot) {
      Alert.alert('Request unavailable', 'This teacher does not have a bookable class time. Refresh the search and try again.');
      return;
    }

    try {
      setRequestingAlimId(alimId);
      await requestsApi.createRequest({
        alimId,
        customerId,
        serviceId: 1001,
        requestedDate: nextDateForDay(bookingDay),
        requestedTime: alim.matchingSlot ? formatTime(selectedTime) : slot.startTime,
        studentAge: Number(studentAge),
        studentPhone: studentPhone.trim(),
        preferredDays: selectedDays,
        includeOtherTimes,
        searchArea,
        notes: notes.trim(),
      });
      Alert.alert('Request sent', `Your Quran class request was sent to ${alim.fullName || 'the teacher'}.`, [
        { text: 'View history', onPress: () => navigation.navigate('MyAppointments') },
      ]);
    } catch (error) {
      Alert.alert('Could not send request', error.message || 'Please try again.');
    } finally {
      setRequestingAlimId(null);
    }
  };

  const renderTeacher = (alim) => {
    const slot = alim.matchingSlot || alim.bookingSlot;
    const inRange = alim.isInServiceRange !== false;
    const saving = requestingAlimId === alim.alimId;
    return (
      <View key={alim.alimId} style={styles.teacherCard}>
        <View style={styles.teacherHeader}>
          <View style={styles.teacherAvatar}>
            <Text style={styles.teacherAvatarText}>
              {(alim.fullName || 'Q').split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={styles.teacherIdentity}>
            <Text style={styles.teacherName}>{alim.fullName || 'Quran teacher'}</Text>
            <Text style={styles.teacherMeta}>{alim.fiqh || 'Quran tutor'}{alim.city ? ` · ${alim.city}` : ''}</Text>
          </View>
          <View style={[styles.rangeBadge, inRange ? styles.inRangeBadge : styles.outRangeBadge]}>
            <Text style={[styles.rangeBadgeText, inRange ? styles.inRangeText : styles.outRangeText]}>
              {inRange ? 'In range' : 'Out of range'}
            </Text>
          </View>
        </View>
        <View style={styles.teacherSchedule}>
          <Text style={styles.teacherScheduleLabel}>
            {alim.matchingSlot ? 'Matches your schedule' : 'Other available time'}
          </Text>
          <Text style={styles.teacherScheduleValue}>{slot.day} · {slot.startTime}–{slot.endTime}</Text>
          {Number.isFinite(Number(alim.distance)) && (
            <Text style={styles.teacherDistance}>{Number(alim.distance).toFixed(1)} km away</Text>
          )}
        </View>
        <TouchableOpacity
          style={[styles.requestButton, saving && styles.disabledButton]}
          onPress={() => sendRequest(alim)}
          disabled={Boolean(requestingAlimId)}
        >
          {saving ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.requestButtonText}>Request this teacher</Text>}
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>QURAN CLASSES</Text>
          <Text style={styles.headerTitle}>Find a Quran Teacher</Text>
          <Text style={styles.headerSubtitle}>Choose a schedule and meet a teacher who fits.</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Student details</Text>
          <Text style={styles.fieldLabel}>Student name</Text>
          <TextInput style={[styles.input, styles.readOnlyInput]} value={user?.fullName || ''} editable={false} placeholder="Name on your account" />
          <View style={styles.inputRow}>
            <View style={styles.ageField}>
              <Text style={styles.fieldLabel}>Age</Text>
              <TextInput
                accessibilityLabel="Student age"
                style={styles.input}
                value={studentAge}
                onChangeText={(value) => setStudentAge(value.replace(/[^0-9]/g, '').slice(0, 3))}
                keyboardType="number-pad"
                placeholder="Age"
                maxLength={3}
              />
            </View>
            <View style={styles.phoneField}>
              <Text style={styles.fieldLabel}>Contact number</Text>
              <TextInput
                accessibilityLabel="Contact number"
                style={styles.input}
                value={studentPhone}
                onChangeText={setStudentPhone}
                keyboardType="phone-pad"
                placeholder="03xx xxxxxxx"
                maxLength={20}
              />
            </View>
          </View>
          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Area or location name</Text>
          <TextInput
            style={styles.input}
            value={locationName}
            onChangeText={(value) => { setLocationName(value); setLocationSelected(false); }}
            placeholder="Area, neighbourhood, or city"
          />
          <View style={styles.locationSearchRow}>
            <TextInput
              style={[styles.input, styles.locationSearchInput]}
              value={locationSearch}
              onChangeText={setLocationSearch}
              placeholder="Search a place or exact address"
              returnKeyType="search"
              onSubmitEditing={searchAddress}
            />
            <TouchableOpacity style={styles.locationSearchButton} onPress={searchAddress} disabled={searchingLocation}>
              {searchingLocation ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.locationSearchButtonText}>Search</Text>}
            </TouchableOpacity>
          </View>
          <Text style={styles.mapHint}>Search an address, or tap the map to place a pin.</Text>
          <View style={styles.mapFrame}>
            <StreetMap coordinate={coordinate} showMarker={locationSelected} onLocationSelect={selectMapLocation} />
          </View>
          {locationSelected && <Text style={styles.pinConfirmation}>Location pinned: {coordinate.latitude.toFixed(4)}, {coordinate.longitude.toFixed(4)}</Text>}
          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Class requirements or notes</Text>
          <TextInput
            style={[styles.input, styles.notesInput]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Tell the teacher about the student's level or learning goals"
            multiline
            textAlignVertical="top"
            maxLength={1000}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferred class schedule</Text>
          <Text style={styles.sectionHint}>Select every day that works for you.</Text>
          <View style={styles.daysGrid}>
            {DAYS.map((day) => {
              const selected = selectedDays.includes(day);
              return (
                <TouchableOpacity
                  key={day}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  style={[styles.dayOption, selected && styles.selectedDayOption]}
                  onPress={() => toggleDay(day)}
                >
                  <View style={[styles.checkbox, selected && styles.checkedBox]}>
                    {selected && <Text style={styles.checkmark}>✓</Text>}
                  </View>
                  <Text style={[styles.dayLabel, selected && styles.selectedDayLabel]}>{day}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Preferred time</Text>
          <TouchableOpacity style={styles.timeButton} onPress={() => setShowTimePicker(true)}>
            <Text style={styles.timeButtonText}>{displayTime}</Text>
            <Text style={styles.timeButtonIcon}>◷</Text>
          </TouchableOpacity>
          {showTimePicker && (
            <DateTimePicker
              value={selectedTime}
              mode="time"
              display="default"
              onChange={(event, value) => {
                setShowTimePicker(false);
                if (value) setSelectedTime(value);
              }}
            />
          )}

          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Search area</Text>
          <View style={styles.rangeOptions}>
            {[
              { id: 'in-range', label: 'In Alim range' },
              { id: 'out-of-range', label: 'Out of range' },
            ].map((option) => {
              const selected = searchArea === option.id;
              return (
                <TouchableOpacity
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[styles.rangeOption, selected && styles.selectedRangeOption]}
                  onPress={() => setSearchArea(option.id)}
                >
                  <Text style={[styles.rangeOptionText, selected && styles.selectedRangeOptionText]}>{option.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityState={{ checked: includeOtherTimes }}
            style={[styles.otherTimeOption, includeOtherTimes && styles.selectedOtherTimeOption]}
            onPress={() => setIncludeOtherTimes((value) => !value)}
          >
            <View style={[styles.checkbox, includeOtherTimes && styles.checkedBox]}>
              {includeOtherTimes && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <View style={styles.otherTimeCopy}>
              <Text style={styles.otherTimeTitle}>Also show other available times</Text>
              <Text style={styles.otherTimeHint}>Include teachers with a different saved day or time.</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.findButton} onPress={findTeachers} disabled={searchingTeachers}>
            {searchingTeachers ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.findButtonText}>Find Quran teachers</Text>}
          </TouchableOpacity>
        </View>

        {(searchingTeachers || teachers.length > 0) && (
          <View style={styles.resultsSection}>
            <Text style={styles.sectionTitle}>Available teachers</Text>
            {searchingTeachers ? (
              <View style={styles.loadingState}><ActivityIndicator size="large" color={colors.brand} /><Text style={styles.sectionHint}>Checking teacher schedules…</Text></View>
            ) : teachers.map(renderTeacher)}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default QuranTutorSearchScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 16, backgroundColor: colors.brand },
  backText: { color: colors.surface, fontSize: 32, lineHeight: 36 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.brandSoft, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  headerTitle: { color: colors.surface, fontSize: 21, fontWeight: '700', marginTop: 3 },
  headerSubtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 4 },
  content: { padding: 14, paddingBottom: 30 },
  section: { padding: 16, marginBottom: 14, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  sectionHint: { color: colors.muted, fontSize: 13, marginTop: 5, marginBottom: 14 },
  fieldLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  spacedLabel: { marginTop: 15 },
  input: { minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface, paddingHorizontal: 12, color: colors.text, fontSize: 15 },
  readOnlyInput: { backgroundColor: colors.canvas, color: colors.textSecondary },
  inputRow: { flexDirection: 'row', gap: 10, marginTop: 13 },
  ageField: { width: '31%' },
  phoneField: { flex: 1 },
  locationSearchRow: { flexDirection: 'row', gap: 8, marginTop: 9 },
  locationSearchInput: { flex: 1, minWidth: 0 },
  locationSearchButton: { minWidth: 78, paddingHorizontal: 12, minHeight: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.brand },
  locationSearchButtonText: { color: colors.surface, fontWeight: '700', fontSize: 13 },
  mapHint: { color: colors.muted, fontSize: 12, marginTop: 8, marginBottom: 8 },
  mapFrame: { height: 210, overflow: 'hidden', borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  pinConfirmation: { color: colors.brand, fontSize: 12, marginTop: 7 },
  notesInput: { minHeight: 88, paddingTop: 11 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayOption: { width: '31.5%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  selectedDayOption: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  checkbox: { width: 19, height: 19, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: colors.muted, backgroundColor: colors.surface },
  checkedBox: { borderColor: colors.brand, backgroundColor: colors.brand },
  checkmark: { color: colors.surface, fontSize: 13, fontWeight: '800', lineHeight: 17 },
  dayLabel: { color: colors.textSecondary, fontSize: 12, flexShrink: 1 },
  selectedDayLabel: { color: colors.brand, fontWeight: '700' },
  timeButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  timeButtonText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  timeButtonIcon: { color: colors.brand, fontSize: 22 },
  rangeOptions: { flexDirection: 'row', gap: 8 },
  rangeOption: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  selectedRangeOption: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  rangeOptionText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  selectedRangeOptionText: { color: colors.brand, fontWeight: '700' },
  otherTimeOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 66, padding: 12, marginTop: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  selectedOtherTimeOption: { borderColor: colors.brandSoft, backgroundColor: colors.brandSoft },
  otherTimeCopy: { flex: 1 },
  otherTimeTitle: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  otherTimeHint: { color: colors.muted, fontSize: 11, marginTop: 4, lineHeight: 16 },
  findButton: { minHeight: 50, justifyContent: 'center', alignItems: 'center', marginTop: 14, borderRadius: 8, backgroundColor: colors.brand },
  findButtonText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  resultsSection: { padding: 16, marginBottom: 12, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  loadingState: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 10 },
  teacherCard: { padding: 13, marginTop: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  teacherHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  teacherAvatar: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.brandSoft },
  teacherAvatarText: { color: colors.brand, fontWeight: '800', fontSize: 13 },
  teacherIdentity: { flex: 1 },
  teacherName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  teacherMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  rangeBadge: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  inRangeBadge: { backgroundColor: colors.brandSoft },
  outRangeBadge: { backgroundColor: colors.warningSoft },
  rangeBadgeText: { fontSize: 10, fontWeight: '700' },
  inRangeText: { color: colors.brand },
  outRangeText: { color: colors.warning },
  teacherSchedule: { paddingVertical: 11, marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  teacherScheduleLabel: { color: colors.muted, fontSize: 11 },
  teacherScheduleValue: { color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 4 },
  teacherDistance: { color: colors.muted, fontSize: 12, marginTop: 4 },
  requestButton: { minHeight: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: colors.brand },
  requestButtonText: { color: colors.surface, fontWeight: '700', fontSize: 13 },
  disabledButton: { opacity: 0.65 },
});