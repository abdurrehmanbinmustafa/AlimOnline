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

import React, { useCallback, useContext, useMemo, useState } from 'react';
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
  Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AuthContext } from '../context/AuthContext';
import { appointmentsApi, authApi, childrenApi, requestsApi } from '../api/api';
import StreetMap from '../components/StreetMap';
import {
  findBookingSlots,
  normalizeAvailability,
} from '../utils/quranTutorAvailability';
import { alimTitle, matchesGenderFilter } from '../utils/gender';
import {
  COURSE_TYPES, CUSTOM_COURSE_MAX_LENGTH, hasCourseSelection,
  normalizeCustomCourse, toggleCourseType,
} from '../utils/courseTypes';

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

const QuranTutorSearchScreen = ({ navigation, route }) => {
  const { user } = useContext(AuthContext);
  const profileCoordinate = user?.latitude && user?.longitude
    ? { latitude: Number(user.latitude), longitude: Number(user.longitude) }
    : DEFAULT_COORDINATE;
  const [children, setChildren] = useState([]);
  const [selectedChild, setSelectedChild] = useState(route.params?.child || null);
  const [showChildPicker, setShowChildPicker] = useState(false);
  const [studentAge, setStudentAge] = useState(
    route.params?.child?.age ? String(route.params.child.age) : '',
  );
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
  const [teacherGender, setTeacherGender] = useState('All'); // All | Male | Female (Aalima)
  const [courseTypes, setCourseTypes] = useState([]); // Qirat | Memorization | Recitation
  const [customCourse, setCustomCourse] = useState(''); // Custom / Other, maslan Qaida
  const [includeOtherTimes, setIncludeOtherTimes] = useState(true);
  const [notes, setNotes] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [searchingTeachers, setSearchingTeachers] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [requestingAlimId, setRequestingAlimId] = useState(null);

  const parentId = user?.customerId || user?.userId;
  const loadChildren = useCallback(async () => {
    if (!parentId) return;
    try {
      const list = await childrenApi.getChildren(parentId);
      const safe = Array.isArray(list) ? list : [];
      setChildren(safe);
      setSelectedChild((current) => {
        const picked = safe.find((c) => Number(c.id) === Number(current?.id))
          || safe[0] || current || null;
        if (picked?.age) setStudentAge(String(picked.age));
        return picked;
      });
    } catch (error) {
      setChildren([]);
    }
  }, [parentId]);
  useFocusEffect(useCallback(() => { loadChildren(); }, [loadChildren]));

  const pickChild = (child) => {
    setSelectedChild(child);
    setStudentAge(child?.age ? String(child.age) : '');
    setShowChildPicker(false);
    setTeachers([]);
  };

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
    if (!selectedChild) {
      Alert.alert('Add a child first', 'Pehle bacha add karein, phir us ke liye teacher select karein.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add child', onPress: () => navigation.navigate('QuranChildren') },
      ]);
      return;
    }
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
    if (!hasCourseSelection(courseTypes, customCourse)) {
      Alert.alert('Select course type', 'Qirat, Memorization (Hifz) ya Recitation mein se kam az kam ek select karein, ya Custom mein apni cheez likhein (maslan Qaida) — jo bache ko parhana hai.');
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
        searchArea === 'out-of-range',
        { gender: teacherGender === 'All' ? undefined : teacherGender }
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
      }).filter((alim) => alim.bookingSlot && matchesGenderFilter(alim.gender, teacherGender));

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
    if (!hasCourseSelection(courseTypes, customCourse)) {
      Alert.alert('Select course type', 'Qirat, Memorization (Hifz) ya Recitation mein se kam az kam ek select karein, ya Custom mein apni cheez likhein (maslan Qaida) — jo bache ko parhana hai.');
      return;
    }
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
        childId: selectedChild.id,
        studentName: selectedChild.name,
        studentGender: selectedChild.gender,
        studentAge: Number(selectedChild.age || studentAge),
        guardianName: user?.fullName,
        studentPhone: studentPhone.trim(),
        preferredDays: selectedDays,
        courseTypes,
        customCourse: normalizeCustomCourse(customCourse),
        includeOtherTimes,
        searchArea,
        notes: notes.trim(),
      });
      Alert.alert('Request sent', `${selectedChild.name} ki Quran class request ${alim.fullName || 'the teacher'} ko bhej di gayi hai.`, [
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
      <View key={String(alim.alimId ?? alim.id ?? alim.fullName ?? alim.name)} style={styles.teacherCard}>
        <View style={styles.teacherHeader}>
          <View style={styles.teacherAvatar}>
            <Text style={styles.teacherAvatarText}>
              {(alim.fullName || 'Q').split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={styles.teacherIdentity}>
            <Text style={styles.teacherName}>{alim.fullName || 'Quran teacher'}</Text>
            <Text style={styles.teacherMeta}>
              {alim.title || alimTitle(alim.gender)}
              {alim.gender ? ` · ${alim.gender}` : ''}
              {` · ${alim.fiqh || 'Quran tutor'}`}
              {alim.city ? ` · ${alim.city}` : ''}
            </Text>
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
            <View style={styles.distanceBadge}>
              <Text style={styles.distanceBadgeText}>
                📍 {Number(alim.distance).toFixed(1)} km away
              </Text>
            </View>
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
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()}>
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
          <Text style={styles.fieldLabel}>Select child</Text>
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
          <TouchableOpacity
            style={styles.addChildLink}
            accessibilityRole="button"
            onPress={() => navigation.navigate('QuranChildren')}>
            <Text style={styles.addChildLinkText}>+ Add / manage children</Text>
          </TouchableOpacity>
          <Text style={[styles.fieldLabel, styles.spacedLabel]}>What should the child learn? (select one or more)</Text>
          {COURSE_TYPES.map((type) => {
            const selected = courseTypes.includes(type.id);
            return (
              <TouchableOpacity
                key={`course-type-${type.id}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={type.label}
                style={[styles.courseOption, selected && styles.selectedCourseOption]}
                onPress={() => setCourseTypes((current) => toggleCourseType(current, type.id))}
              >
                <View style={[styles.checkbox, selected && styles.checkedBox]}>
                  {selected && <Text style={styles.checkmark}>✓</Text>}
                </View>
                <View style={styles.courseCopy}>
                  <Text style={styles.courseTitle}>{type.label} · {type.urdu}</Text>
                  <Text style={styles.courseHint}>{type.hint}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Custom / Other (apni cheez likhein)</Text>
          <TextInput
            accessibilityLabel="Custom course"
            style={styles.input}
            value={customCourse}
            onChangeText={(value) => setCustomCourse(value.slice(0, CUSTOM_COURSE_MAX_LENGTH))}
            placeholder="Maslan Qaida, Duas, Namaz…" placeholderTextColor={colors.muted}
            maxLength={CUSTOM_COURSE_MAX_LENGTH}
          />
          {!hasCourseSelection(courseTypes, customCourse) ? (
            <Text style={styles.courseRequired}>Kam az kam ek select karein — Qirat, Memorization (Hifz), Recitation, ya Custom mein likhein.</Text>
          ) : null}
          <View style={styles.inputRow}>
            <View style={styles.ageField}>
              <Text style={styles.fieldLabel}>Age</Text>
              <TextInput
                accessibilityLabel="Student age"
                style={styles.input}
                value={studentAge}
                editable={false}
                onChangeText={(value) => setStudentAge(value.replace(/[^0-9]/g, '').slice(0, 3))}
                keyboardType="number-pad"
                placeholder="Age" placeholderTextColor={colors.muted}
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
                placeholder="03xx xxxxxxx" placeholderTextColor={colors.muted}
                maxLength={20}
              />
            </View>
          </View>
          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Area or location name</Text>
          <TextInput
            style={styles.input}
            value={locationName}
            onChangeText={(value) => { setLocationName(value); setLocationSelected(false); }}
            placeholder="Area, neighbourhood, or city" placeholderTextColor={colors.muted}
          />
          <View style={styles.locationSearchRow}>
            <TextInput
              style={[styles.input, styles.locationSearchInput]}
              value={locationSearch}
              onChangeText={setLocationSearch}
              placeholder="Search a place or exact address" placeholderTextColor={colors.muted}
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
            placeholder="Tell the teacher about the student's level or learning goals" placeholderTextColor={colors.muted}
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

          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Teacher gender</Text>
          <View style={styles.rangeOptions}>
            {[
              { id: 'All', label: 'All teachers' },
              { id: 'Male', label: 'Alim (Male)' },
              { id: 'Female', label: 'Aalima (Female)' },
            ].map((option) => {
              const selected = teacherGender === option.id;
              return (
                <TouchableOpacity
                  key={`teacher-gender-${option.id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[styles.rangeOption, selected && styles.selectedRangeOption]}
                  onPress={() => { setTeacherGender(option.id); setTeachers([]); }}
                >
                  <Text style={[styles.rangeOptionText, selected && styles.selectedRangeOptionText]}>{option.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, styles.spacedLabel]}>Search area</Text>
          <View style={styles.rangeOptions}>
            {[
              { id: 'in-range', label: 'In Alim range' },
              { id: 'out-of-range', label: 'Out of range' },
            ].map((option) => {
              const selected = searchArea === option.id;
              return (
                <TouchableOpacity
                  key={String(option.id ?? option.label ?? option.name)}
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
            <View style={styles.resultsHeader}>
              <Text style={styles.sectionTitle}>Available teachers</Text>
              {!searchingTeachers && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{teachers.length} found</Text>
                </View>
              )}
            </View>
            {searchingTeachers ? (
              <View style={styles.loadingState}><ActivityIndicator size="large" color={colors.brand} /><Text style={styles.sectionHint}>Checking teacher schedules…</Text></View>
            ) : teachers.map(renderTeacher)}
          </View>
        )}
      </ScrollView>
      <Modal
        visible={showChildPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChildPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModal}>
            <Text style={styles.sectionTitle}>Select child</Text>
            {children.length ? children.map((child, index) => (
              <TouchableOpacity
                key={String(child.id ?? child.childId ?? `child-${child.name || index}-${index}`)}
                style={[
                  styles.pickerOption,
                  Number(child.id) === Number(selectedChild?.id)
                    && styles.pickerOptionSelected,
                ]}
                accessibilityRole="button"
                onPress={() => pickChild(child)}>
                <Text style={styles.pickerOptionText}>
                  {child.name} · {child.age} years · {child.gender}
                </Text>
                {Number(child.id) === Number(selectedChild?.id)
                  && <Text style={styles.pickerCheck}>✓</Text>}
              </TouchableOpacity>
            )) : (
              <Text style={styles.sectionHint}>Abhi koi bacha add nahi hai.</Text>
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
    </SafeAreaView>
  );
};

export default QuranTutorSearchScreen;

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
  eyebrow: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  headerTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 3 },
  headerSubtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 4, lineHeight: 17 },
  content: { padding: spacing.large, paddingBottom: 30 },
  section: {
    padding: spacing.large, marginBottom: spacing.large, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  sectionHint: { color: colors.muted, fontSize: 13, marginTop: 5, marginBottom: 14, lineHeight: 19 },
  fieldLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  spacedLabel: { marginTop: 16 },
  input: {
    minHeight: 52, borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.control,
    backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontSize: 15,
  },
  readOnlyInput: { backgroundColor: colors.canvas, color: colors.textSecondary },
  childDropdown: {
    minHeight: 54, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 10, paddingHorizontal: 14,
    borderWidth: 1, borderColor: colors.brand, borderRadius: radius.control,
    backgroundColor: colors.brandSoft,
  },
  childDropdownText: { color: colors.text, fontSize: 15, fontWeight: '800', flex: 1 },
  childDropdownArrow: { color: colors.brand, fontSize: 20, fontWeight: '800' },
  addChildLink: { alignSelf: 'flex-start', paddingVertical: 10 },
  addChildLinkText: { color: colors.brand, fontSize: 13, fontWeight: '800' },
  modalBackdrop: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)',
  },
  pickerModal: {
    backgroundColor: colors.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: spacing.large, paddingBottom: 30,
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
  modalClose: { alignItems: 'center', paddingVertical: 14 },
  modalCloseText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  inputRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  ageField: { width: '31%' },
  phoneField: { flex: 1 },
  locationSearchRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  locationSearchInput: { flex: 1, minWidth: 0 },
  locationSearchButton: {
    minWidth: 84, paddingHorizontal: 14, minHeight: 52, justifyContent: 'center',
    alignItems: 'center', borderRadius: radius.control, backgroundColor: colors.brand,
  },
  locationSearchButtonText: { color: colors.surface, fontWeight: '800', fontSize: 13 },
  mapHint: { color: colors.muted, fontSize: 12, marginTop: 10, marginBottom: 8 },
  mapFrame: {
    height: 220, overflow: 'hidden', borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  pinConfirmation: {
    alignSelf: 'flex-start', color: HERO, fontSize: 12, fontWeight: '700', marginTop: 10,
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden',
  },
  notesInput: { minHeight: 92, paddingTop: 13, paddingBottom: 13 },
  courseOption: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60,
    padding: spacing.large, marginTop: 8, borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  selectedCourseOption: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  courseCopy: { flex: 1 },
  courseTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  courseHint: { color: colors.muted, fontSize: 11, marginTop: 3, lineHeight: 16 },
  courseRequired: { color: colors.warning, fontSize: 12, fontWeight: '700', marginTop: 8 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayOption: {
    width: '31.5%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingHorizontal: 10, paddingVertical: 10, borderRadius: radius.pill,
    borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  selectedDayOption: { borderColor: colors.brand, backgroundColor: colors.brand },
  checkbox: {
    width: 20, height: 20, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  checkedBox: { borderColor: colors.surface, backgroundColor: colors.surface },
  checkmark: { color: colors.brand, fontSize: 13, fontWeight: '800', lineHeight: 16 },
  dayLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  selectedDayLabel: { color: colors.surface, fontWeight: '800' },
  timeButton: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1,
    borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  timeButtonText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  timeButtonIcon: { color: colors.brand, fontSize: 22 },
  rangeOptions: { flexDirection: 'row', gap: 8 },
  rangeOption: {
    flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 10, borderRadius: radius.pill,
    borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface,
  },
  selectedRangeOption: { borderColor: colors.brand, backgroundColor: colors.brand },
  rangeOptionText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  selectedRangeOptionText: { color: colors.surface, fontWeight: '800' },
  otherTimeOption: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, padding: spacing.large,
    marginTop: 12, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    backgroundColor: colors.surface,
  },
  selectedOtherTimeOption: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  otherTimeCopy: { flex: 1 },
  otherTimeTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  otherTimeHint: { color: colors.muted, fontSize: 11, marginTop: 4, lineHeight: 16 },
  findButton: {
    minHeight: 54, justifyContent: 'center', alignItems: 'center', marginTop: spacing.large,
    borderRadius: radius.control, padding: 15, backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  findButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  resultsSection: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  resultsHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
  },
  countBadge: {
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  countBadgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
  loadingState: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 10 },
  teacherCard: {
    padding: spacing.large, marginTop: spacing.medium, borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW,
  },
  teacherHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  teacherAvatar: {
    width: 52, height: 52, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  teacherAvatarText: { color: HERO, fontWeight: '800', fontSize: 15 },
  teacherIdentity: { flex: 1 },
  teacherName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  teacherMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  rangeBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill },
  inRangeBadge: { backgroundColor: colors.brandSoft },
  outRangeBadge: { backgroundColor: colors.warningSoft },
  rangeBadgeText: { fontSize: 10, fontWeight: '800' },
  inRangeText: { color: HERO },
  outRangeText: { color: colors.warning },
  teacherSchedule: {
    paddingVertical: 12, marginTop: 12, borderTopWidth: 1, borderTopColor: BORDER_SOFT,
  },
  teacherScheduleLabel: {
    color: colors.brand, fontSize: 11, fontWeight: '800',
    textTransform: 'uppercase', letterSpacing: 0.5,
  },
  teacherScheduleValue: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 5 },
  teacherDistance: { color: colors.muted, fontSize: 12, marginTop: 4 },
  distanceBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 5, marginTop: 8,
  },
  distanceBadgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
  requestButton: {
    minHeight: 52, alignItems: 'center', justifyContent: 'center', padding: 15,
    borderRadius: radius.control, backgroundColor: colors.brand,
  },
  requestButtonText: { color: colors.surface, fontWeight: '800', fontSize: 14 },
  disabledButton: { opacity: 0.6 },
});
