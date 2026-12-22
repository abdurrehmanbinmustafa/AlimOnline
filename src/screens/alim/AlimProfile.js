import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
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

import React, { useState, useContext, useRef } from 'react';
import {
  PermissionsAndroid,
  Platform,
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Geolocation from '@react-native-community/geolocation';
import Slider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AuthContext } from '../../context/AuthContext';
import { availabilityApi } from '../../api/api';
import BottomNavigation from '../../components/BottomNavigation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import StreetMap from '../../components/StreetMap';
import {
  geocodeCityCoordinates,
  normalizeServiceRadius,
  SERVICE_RADIUS_MAX_KM,
  SERVICE_RADIUS_MIN_KM,
} from '../../utils/serviceArea';
import {
  getSelectedServiceIds,
  getSelectedServices,
} from '../../utils/serviceMapping';
import {
  PRAYERS,
  emptyPrayerTimes,
  formatTime12Hour,
  normalizePrayerTimes,
  parseTimeToMinutes,
  validatePrayerTimes,
} from '../../utils/prayerTimeRanges';

const defaultRegion = {
  latitude: 30.3753,
  longitude: 69.3451,
  latitudeDelta: 0.0922,
  longitudeDelta: 0.0421,
};

const defaultSelectedServices = {
  Nikah: true,
  Dua: true,
  Janaza: true,
  'Quran Khawani': true,
  'Quran Teaching': false,
};

const fiqhOptions = ['Hanafi', 'Shafi', 'Maliki', 'Hanbali'];

const normalizeFiqh = (value) =>
  fiqhOptions.find(
    (option) => option.toLowerCase() === String(value || '').trim().toLowerCase(),
  ) || '';

const serviceOptions = [
  'Nikah',
  'Dua',
  'Janaza',
  'Quran Khawani',
  'Quran Teaching',
];

const ProfileScreen = ({ navigation }) => {
  const { user, updateProfile, updateUserPrayerTimes, logout } =
    useContext(AuthContext);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locatingServiceBase, setLocatingServiceBase] = useState(false);
  // Which namaz From/To the time picker is editing: { key, field }.
  const [prayerPicker, setPrayerPicker] = useState(null);
  // Auto-save feedback under the namaz rows:
  // { kind: 'saving' | 'saved' | 'hint' | 'error', text } | null.
  const [prayerSaveStatus, setPrayerSaveStatus] = useState(null);
  const prayerSaveSeqRef = useRef(0);
  const [resolvingCity, setResolvingCity] = useState(false);
  const [cityMapError, setCityMapError] = useState('');
  const cityLookupRequestRef = useRef(0);
  const isEditingRef = useRef(false);
  const savingRef = useRef(false);

  // Map state
  const [mapMarker, setMapMarker] = useState(defaultRegion);

  const [profile, setProfile] = useState({
    fullName: '',
    email: '',
    phone: '',
    city: '',
    qualification: '',
    serviceRadius: 5,
    selectedFiqh: 'Hanafi',
    latitude: null,
    longitude: null,
    selectedServices: defaultSelectedServices,
    prayerTimes: emptyPrayerTimes(),
  });

  const cities = [
    'Karachi',
    'Lahore',
    'Islamabad',
    'Rawalpindi',
    'Multan',
    'Faisalabad',
    'Peshawar',
    'Quetta',
    'Gujranwala',
    'Sialkot',
  ];

  // Keep a saved city selectable even if it is not in the preset list.
  const cityOptions = profile.city && !cities.includes(profile.city)
    ? [profile.city, ...cities]
    : cities;
  // Load user data and center the map on the saved pin or selected city.
  useFocusEffect(
    React.useCallback(() => {
      // Returning to this screen mid-edit must not discard unsaved changes.
      if (user && !isEditingRef.current) {
        const savedLatitude = Number(user.latitude);
        const savedLongitude = Number(user.longitude);
        const hasSavedLocation =
          user.latitude !== null &&
          user.latitude !== undefined &&
          user.longitude !== null &&
          user.longitude !== undefined &&
          Number.isFinite(savedLatitude) &&
          Number.isFinite(savedLongitude);
        const userLatitude = hasSavedLocation
          ? savedLatitude
          : defaultRegion.latitude;
        const userLongitude = hasSavedLocation
          ? savedLongitude
          : defaultRegion.longitude;

        setProfile({
          fullName: user.fullName || '',
          email: user.email || '',
          phone: user.phoneNumber || '',
          city: user.city || '',
          qualification: user.qualification || '',
          serviceRadius: normalizeServiceRadius(user.serviceRadius),
          selectedFiqh: normalizeFiqh(user.fiqh),
          latitude: hasSavedLocation ? userLatitude : null,
          longitude: hasSavedLocation ? userLongitude : null,
          selectedServices: getSelectedServices(
            serviceOptions,
            user.selectedServiceIds,
            defaultSelectedServices,
          ),
          prayerTimes: normalizePrayerTimes(user.prayerTimes),
        });

        setMapMarker({
          latitude: userLatitude,
          longitude: userLongitude,
        });

        if (!hasSavedLocation && user.city) {
          const requestId = ++cityLookupRequestRef.current;
          setCityMapError('');
          setResolvingCity(true);
          geocodeCityCoordinates(user.city)
            .then(coordinate => {
              if (requestId === cityLookupRequestRef.current) {
                setMapMarker(coordinate);
              }
            })
            .catch(error => {
              if (requestId === cityLookupRequestRef.current) {
                setCityMapError(
                  error.message || 'Could not load the selected city.',
                );
                Alert.alert(
                  'City map unavailable',
                  error.message || 'Could not load the selected city.',
                );
              }
            })
            .finally(() => {
              if (requestId === cityLookupRequestRef.current) {
                setResolvingCity(false);
              }
            });
        } else {
          setCityMapError('');
          setResolvingCity(false);
        }
      }
      return () => {
        cityLookupRequestRef.current += 1;
        setResolvingCity(false);
      };
    }, [user]),
  );

  const handleCitySelect = async city => {
    const requestId = ++cityLookupRequestRef.current;
    setProfile(current => ({
      ...current,
      city,
      latitude: null,
      longitude: null,
    }));
    setMapMarker(defaultRegion);
    setCityMapError('');
    setResolvingCity(true);

    try {
      const coordinate = await geocodeCityCoordinates(city);
      if (requestId === cityLookupRequestRef.current) {
        setMapMarker(coordinate);
        setCityMapError('');
      }
    } catch (error) {
      if (requestId === cityLookupRequestRef.current) {
        setCityMapError(error.message || 'Could not load the selected city.');
        Alert.alert(
          'City map unavailable',
          error.message || 'Could not load the selected city.',
        );
      }
    } finally {
      if (requestId === cityLookupRequestRef.current) {
        setResolvingCity(false);
      }
    }
  };

  // Handle map marker placement
  const handleMapPress = coordinate => {
    const latitude = Number(coordinate?.latitude);
    const longitude = Number(coordinate?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < -90 || latitude > 90
      || longitude < -180 || longitude > 180) {
      return;
    }
    coordinate = { latitude, longitude };
    setMapMarker(coordinate);
    setCityMapError('');
    setProfile(current => ({
      ...current,
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
    }));
  };

  const useCurrentLocationForServices = async () => {
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Set your service location',
            message:
              'Use your current location as the center of your service area.',
            buttonPositive: 'Allow',
            buttonNegative: 'Cancel',
          },
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Location permission needed',
            'Allow location access or tap your service location on the map.',
          );
          return;
        }
      }

      setLocatingServiceBase(true);
      Geolocation.setRNConfiguration({
        skipPermissionRequests: Platform.OS === 'android',
        authorizationLevel: 'whenInUse',
        locationProvider: Platform.OS === 'android' ? 'playServices' : 'auto',
      });
      Geolocation.getCurrentPosition(
        position => {
          handleMapPress({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
          setLocatingServiceBase(false);
        },
        error => {
          setLocatingServiceBase(false);
          Alert.alert(
            'Location unavailable',
            error.message || 'Turn on GPS or choose the location on the map.',
          );
        },
        { enableHighAccuracy: true, timeout: 60000, maximumAge: 0 },
      );
    } catch (error) {
      setLocatingServiceBase(false);
      Alert.alert(
        'Location unavailable',
        error.message || 'Turn on GPS or choose the location on the map.',
      );
    }
  };

  const updateService = service => {
    setProfile(currentProfile => ({
      ...currentProfile,
      selectedServices: {
        ...currentProfile.selectedServices,
        [service]: !currentProfile.selectedServices[service],
      },
    }));
  };

  // A complete, valid namaz selection saves immediately (not only on
  // the full profile Save), so going straight to Availability shows
  // those slots already marked "Namaz time — not available" and
  // unselectable. Half-filled or invalid sets are not auto-saved;
  // the hint under the rows says what is missing, and the full
  // profile save still validates everything as before.
  const autoSavePrayerTimes = async (nextPrayerTimes, editedKey) => {
    const seq = ++prayerSaveSeqRef.current;
    const normalized = normalizePrayerTimes(nextPrayerTimes);
    const edited = normalized[editedKey];
    const editedLabel =
      PRAYERS.find(prayer => prayer.key === editedKey)?.label || 'Namaz';
    if (edited && (!edited.start || !edited.end)) {
      setPrayerSaveStatus({
        kind: 'hint',
        text: `Select both From and To for ${editedLabel} — it will save automatically and be marked unavailable in Availability.`,
      });
      return;
    }
    const validationError = validatePrayerTimes(normalized);
    if (validationError) {
      setPrayerSaveStatus({
        kind: 'hint',
        text: `${validationError} Not saved yet.`,
      });
      return;
    }
    const alimId = user?.alimId || user?.userId;
    if (!alimId) {
      setPrayerSaveStatus({
        kind: 'error',
        text: 'Could not save namaz times: please log in again.',
      });
      return;
    }
    setPrayerSaveStatus({ kind: 'saving', text: 'Saving namaz times…' });
    try {
      const response = await availabilityApi.updatePrayerTimes(
        alimId,
        normalized,
      );
      if (seq !== prayerSaveSeqRef.current) return;
      updateUserPrayerTimes(
        normalizePrayerTimes(response?.prayerTimes ?? normalized),
      );
      setPrayerSaveStatus({
        kind: 'saved',
        text: 'Namaz times saved — marked unavailable in Availability',
      });
    } catch (error) {
      if (seq !== prayerSaveSeqRef.current) return;
      setPrayerSaveStatus({
        kind: 'error',
        text: `Could not save namaz times: ${
          error.message || 'please try again.'
        } You can also save them with Save Changes below.`,
      });
    }
  };

  const setPrayerTime = (key, field, date) => {
    const value = `${String(date.getHours()).padStart(2, '0')}:${String(
      date.getMinutes(),
    ).padStart(2, '0')}:00`;
    const nextPrayerTimes = {
      ...profile.prayerTimes,
      [key]: {
        start: null,
        end: null,
        ...profile.prayerTimes?.[key],
        [field]: value,
      },
    };
    setProfile(current => ({ ...current, prayerTimes: nextPrayerTimes }));
    autoSavePrayerTimes(nextPrayerTimes, key);
  };

  const clearPrayerTime = key => {
    const nextPrayerTimes = { ...profile.prayerTimes, [key]: null };
    setProfile(current => ({ ...current, prayerTimes: nextPrayerTimes }));
    autoSavePrayerTimes(nextPrayerTimes, key);
  };

  // Initial picker position only; nothing is saved until the Alim
  // confirms a time in the picker.
  const prayerPickerValue = () => {
    const range = prayerPicker
      ? profile.prayerTimes?.[prayerPicker.key]
      : null;
    const minutes =
      parseTimeToMinutes(range?.[prayerPicker?.field]) ??
      parseTimeToMinutes(range?.start) ??
      12 * 60;
    const date = new Date();
    date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return date;
  };

  const toggleEditing = () => {
    if (savingRef.current) return;
    setPrayerSaveStatus(null);
    if (isEditing) {
      setPrayerPicker(null);
      // Cancel: reload the saved profile so discarded edits are not shown
      // as if they had been saved. (Namaz times auto-saved above are
      // already saved, so they correctly stay.)
      isEditingRef.current = false;
      setIsEditing(false);
      if (user) {
        const savedLatitude = Number(user.latitude);
        const savedLongitude = Number(user.longitude);
        const hasSavedLocation =
          user.latitude !== null && user.latitude !== undefined
          && user.longitude !== null && user.longitude !== undefined
          && Number.isFinite(savedLatitude) && Number.isFinite(savedLongitude);
        setProfile({
          fullName: user.fullName || '',
          email: user.email || '',
          phone: user.phoneNumber || '',
          city: user.city || '',
          qualification: user.qualification || '',
          serviceRadius: normalizeServiceRadius(user.serviceRadius),
          selectedFiqh: normalizeFiqh(user.fiqh),
          latitude: hasSavedLocation ? savedLatitude : null,
          longitude: hasSavedLocation ? savedLongitude : null,
          selectedServices: getSelectedServices(
            serviceOptions,
            user.selectedServiceIds,
            defaultSelectedServices,
          ),
          prayerTimes: normalizePrayerTimes(user.prayerTimes),
        });
        if (hasSavedLocation) {
          setMapMarker({ latitude: savedLatitude, longitude: savedLongitude });
        }
      }
      return;
    }
    isEditingRef.current = true;
    setIsEditing(true);
  };

  const saveChanges = async () => {
    if (savingRef.current) return;
    if (!profile.fullName.trim()) {
      Alert.alert('Error', 'Full name is required');
      return;
    }
    const phoneDigits = profile.phone.replace(/[^\d]/g, '');
    if (!profile.phone.trim() || phoneDigits.length < 7 || phoneDigits.length > 15
      || !/^[+\d][\d\s-]*$/.test(profile.phone.trim())) {
      Alert.alert('Phone required', 'Enter a valid phone number (7 to 15 digits).');
      return;
    }
    if (!profile.qualification.trim()) {
      Alert.alert('Qualification required', 'Add your qualification so students can trust your profile.');
      return;
    }
    if (!fiqhOptions.includes(profile.selectedFiqh)) {
      Alert.alert('Fiqh required', 'Select your fiqh.');
      return;
    }
    if (!profile.city.trim()) {
      Alert.alert(
        'Service city required',
        'Choose the city where you provide services.',
      );
      return;
    }
    if (resolvingCity) {
      Alert.alert(
        'City map loading',
        'Wait for the selected city map to load before saving.',
      );
      return;
    }
    if (
      !Number.isFinite(profile.latitude) ||
      !Number.isFinite(profile.longitude) ||
      profile.latitude < -90 || profile.latitude > 90 ||
      profile.longitude < -180 || profile.longitude > 180
    ) {
      Alert.alert(
        'Service location required',
        'Set your exact service pin on the map or use your current location before saving.',
      );
      return;
    }
    const prayerTimeError = validatePrayerTimes(profile.prayerTimes);
    if (prayerTimeError) {
      Alert.alert('Check namaz times', prayerTimeError);
      return;
    }
    const selectedServiceIds = getSelectedServiceIds(profile.selectedServices);
    if (selectedServiceIds.length === 0) {
      Alert.alert(
        'Service required',
        'Select at least one service you provide.',
      );
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      const serviceRadius = normalizeServiceRadius(profile.serviceRadius);
      const updateData = {
        fullName: profile.fullName.trim(),
        phoneNumber: profile.phone.trim(),
        city: profile.city.trim(),
        profilePicture: user?.profileImageUrl || '',
        qualification: profile.qualification.trim(),
        selectedFiqh: profile.selectedFiqh,
        serviceRadius,
        latitude: profile.latitude,
        longitude: profile.longitude,
        selectedServiceIds,
        // Replaces all five namaz ranges; unset prayers are null.
        prayerTimes: normalizePrayerTimes(profile.prayerTimes),
      };

      await updateProfile(updateData);

      isEditingRef.current = false;
      setIsEditing(false);
      Alert.alert(
        'Success',
        `Profile updated! Service radius set to ${serviceRadius} km.`,
      );
    } catch (error) {
      Alert.alert('Error', error.message || 'Failed to save profile');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={Platform.OS === 'ios' ? ['top'] : []}
    >
      <View style={styles.container}>
        <StatusBar backgroundColor={HERO} barStyle="light-content" />

        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.headerActionSlot}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
            >
              <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
            </TouchableOpacity>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
              <Text style={styles.headerTitle}>Profile</Text>
            </View>
            <View style={styles.headerActionSlot}>
              <TouchableOpacity
                style={styles.editButton}
                accessibilityRole="button"
                disabled={saving}
                onPress={toggleEditing}
              >
                <Text style={styles.editButtonText}>
                  {isEditing ? 'Cancel' : 'Edit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Profile Info */}
          <View style={styles.profileCard}>
            <View style={styles.avatarContainer}>
              <Text style={styles.avatarText}>
                {profile.fullName.trim().charAt(0).toUpperCase() || 'A'}
              </Text>
            </View>
            <Text style={styles.name}>{profile.fullName}</Text>
            <Text style={styles.email}>{profile.email}</Text>
          </View>

          {/* Personal Information */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Personal Information</Text>

            <View style={styles.infoGrid}>
              <View style={styles.infoBox}>
                <Text style={styles.label}>Full Name</Text>
                {isEditing ? (
                  <TextInput
                    style={styles.input}
                    value={profile.fullName}
                    onChangeText={text =>
                      setProfile(current => ({ ...current, fullName: text }))
                    }
                  />
                ) : (
                  <Text style={styles.value}>{profile.fullName}</Text>
                )}
              </View>

              <View style={styles.infoBox}>
                <Text style={styles.label}>Email</Text>
                <Text style={styles.value}>{profile.email}</Text>
                {isEditing ? (
                  <Text style={styles.fieldHint}>Email cannot be changed here.</Text>
                ) : null}
              </View>

              <View style={styles.infoBox}>
                <Text style={styles.label}>Phone</Text>
                {isEditing ? (
                  <TextInput
                    style={styles.input}
                    value={profile.phone}
                    onChangeText={text =>
                      setProfile(current => ({ ...current, phone: text }))
                    }
                    keyboardType="phone-pad"
                    maxLength={20}
                  />
                ) : (
                  <Text style={styles.value}>{profile.phone}</Text>
                )}
              </View>

              {/* City Selection with Dropdown */}
              <View style={styles.infoBox}>
                <Text style={styles.label}>City</Text>
                {isEditing ? (
                  <View style={styles.citySelector}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                    >
                      {cityOptions.map(city => (
                        <TouchableOpacity
                          key={city}
                          style={[
                            styles.cityOption,
                            profile.city === city && styles.cityOptionSelected,
                          ]}
                          onPress={() => handleCitySelect(city)}
                          disabled={resolvingCity || saving}
                        >
                          <Text
                            style={[
                              styles.cityText,
                              profile.city === city && styles.cityTextSelected,
                            ]}
                          >
                            {city}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                ) : (
                  <Text style={styles.value}>{profile.city}</Text>
                )}
              </View>

              <View style={styles.infoBox}>
                <Text style={styles.label}>Qualification</Text>
                {isEditing ? (
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={profile.qualification}
                    onChangeText={text =>
                      setProfile(current => ({ ...current, qualification: text }))
                    }
                    multiline
                    numberOfLines={2}
                    maxLength={500}
                  />
                ) : (
                  <Text style={styles.value}>{profile.qualification}</Text>
                )}
              </View>
            </View>
          </View>

          {/* Your Fiqh */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your Fiqh</Text>
            <View style={styles.optionsGrid}>
              {fiqhOptions.map(fiqh => (
                <TouchableOpacity
                  key={fiqh}
                  style={[
                    styles.optionButton,
                    profile.selectedFiqh === fiqh && styles.optionSelected,
                  ]}
                  onPress={() =>
                    isEditing && setProfile(current => ({ ...current, selectedFiqh: fiqh }))
                  }
                  disabled={!isEditing}
                >
                  <Text
                    style={[
                      styles.optionText,
                      profile.selectedFiqh === fiqh &&
                        styles.optionTextSelected,
                    ]}
                  >
                    {fiqh} {profile.selectedFiqh === fiqh && '✓'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Your Services */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your Services</Text>
            <View style={styles.optionsGrid}>
              {serviceOptions.map(service => (
                <TouchableOpacity
                  key={service}
                  style={[
                    styles.optionButton,
                    profile.selectedServices[service] && styles.optionSelected,
                  ]}
                  onPress={() => isEditing && updateService(service)}
                  disabled={!isEditing}
                >
                  <Text
                    style={[
                      styles.optionText,
                      profile.selectedServices[service] &&
                        styles.optionTextSelected,
                    ]}
                  >
                    {service} {profile.selectedServices[service] && '✓'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Namaz Times */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Namaz Times</Text>
            <Text style={styles.sectionNote}>
              Select your namaz time for each prayer. A complete namaz
              time saves automatically and is auto-marked as "Namaz
              time — not available" in your availability, where it
              cannot be selected; services cannot be booked then.
            </Text>
            {PRAYERS.map(({ key, label }) => {
              const range = profile.prayerTimes?.[key];
              return (
                <View key={key} style={styles.prayerRow}>
                  <View style={styles.prayerName}>
                    <MaterialCommunityIcons name="moon-waning-crescent" size={16} color={GOLD_TEXT} />
                    <Text style={styles.prayerLabel}>{label}</Text>
                  </View>
                  {['start', 'end'].map(field => (
                    <TouchableOpacity
                      key={field}
                      style={[
                        styles.prayerTimeButton,
                        !isEditing && styles.prayerTimeButtonDisabled,
                      ]}
                      disabled={!isEditing || saving}
                      accessibilityRole="button"
                      accessibilityLabel={`${label} namaz ${field === 'start' ? 'from' : 'to'} time`}
                      onPress={() => setPrayerPicker({ key, field })}
                    >
                      <Text style={styles.prayerTimeButtonText}>
                        {field === 'start' ? 'From' : 'To'}:{' '}
                        {formatTime12Hour(range?.[field]) ||
                          (isEditing ? 'Select' : 'Not set')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {isEditing && range ? (
                    <TouchableOpacity
                      style={styles.prayerClearButton}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel={`Clear ${label} namaz time`}
                      onPress={() => clearPrayerTime(key)}
                    >
                      <Text style={styles.prayerClearText}>Clear</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })}
            {prayerSaveStatus ? (
              <Text
                style={[
                  styles.prayerSaveStatus,
                  prayerSaveStatus.kind === 'saved' &&
                    styles.prayerSaveStatusSaved,
                  prayerSaveStatus.kind === 'error' &&
                    styles.prayerSaveStatusError,
                ]}
                accessibilityLiveRegion="polite"
              >
                {prayerSaveStatus.kind === 'saved' ? '✓ ' : ''}
                {prayerSaveStatus.text}
              </Text>
            ) : null}
            {prayerPicker && isEditing ? (
              <DateTimePicker
                value={prayerPickerValue()}
                mode="time"
                display="default"
                onChange={(event, value) => {
                  const picker = prayerPicker;
                  setPrayerPicker(null);
                  if (value && picker) {
                    setPrayerTime(picker.key, picker.field, value);
                  }
                }}
              />
            ) : null}
          </View>

          {/* Service Area with Map */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Service Area</Text>

            <View style={styles.radiusContainer}>
              <Text style={styles.radiusLabel}>
                Service Radius: {profile.serviceRadius} km
              </Text>
              {isEditing ? (
                <>
                  <Slider
                    style={styles.slider}
                    minimumValue={SERVICE_RADIUS_MIN_KM}
                    maximumValue={SERVICE_RADIUS_MAX_KM}
                    step={1}
                    value={normalizeServiceRadius(profile.serviceRadius)}
                    onValueChange={value =>
                      setProfile(current => ({ ...current, serviceRadius: normalizeServiceRadius(value) }))
                    }
                    minimumTrackTintColor={colors.brand}
                    maximumTrackTintColor={colors.brandSoft}
                    thumbTintColor={colors.brand}
                  />
                  <View style={styles.radiusRangeLabels}>
                    <Text style={styles.radiusRangeText}>
                      {SERVICE_RADIUS_MIN_KM} km
                    </Text>
                    <Text style={styles.radiusRangeText}>
                      {SERVICE_RADIUS_MAX_KM} km
                    </Text>
                  </View>
                  <View style={styles.radiusHint}>
                    <Text style={styles.radiusHintText}>
                      📍 You will serve within {profile.serviceRadius} km of{' '}
                      {profile.city}
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.radiusDisplay}>
                  <Text style={styles.radiusValue}>
                    📍 Within {profile.serviceRadius} km of {profile.city}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.mapContainer}>
              <StreetMap
                coordinate={mapMarker}
                radiusKm={
                  Number.isFinite(profile.latitude) &&
                  Number.isFinite(profile.longitude)
                    ? Number(profile.serviceRadius)
                    : 0
                }
                showMarker={
                  Number.isFinite(profile.latitude) &&
                  Number.isFinite(profile.longitude)
                }
                editable={isEditing && !resolvingCity && !cityMapError}
                onLocationSelect={handleMapPress}
              />
              {resolvingCity && (
                <View style={styles.mapLoadingOverlay}>
                  <ActivityIndicator size="small" color={colors.brand} />
                  <Text style={styles.mapLoadingText}>
                    Loading {profile.city} map...
                  </Text>
                </View>
              )}
            </View>
            {isEditing && (
              <TouchableOpacity
                style={[
                  styles.currentLocationButton,
                  locatingServiceBase && styles.saveButtonDisabled,
                ]}
                onPress={useCurrentLocationForServices}
                disabled={locatingServiceBase || saving || resolvingCity}
              >
                {locatingServiceBase ? (
                  <ActivityIndicator size="small" color={colors.surface} />
                ) : (
                  <Text style={styles.currentLocationButtonText}>
                    Use current location
                  </Text>
                )}
              </TouchableOpacity>
            )}
            <Text style={styles.mapHint}>
              {resolvingCity
                ? `Finding ${profile.city} on the map...`
                : cityMapError
                ? `${cityMapError} Tap the city again to retry.`
                : isEditing
                ? `Map is centered on ${profile.city}. Tap the exact service location, set the coverage radius, then save.`
                : `Service coverage near ${profile.city}`}
            </Text>
            {Number.isFinite(profile.latitude) && Number.isFinite(profile.longitude) && (
              <View style={styles.coordinatesBox}>
                <Text style={styles.coordinatesText}>
                  📍 Location: {Number(profile.latitude).toFixed(4)},{' '}
                  {Number(profile.longitude).toFixed(4)}
                </Text>
                <Text style={styles.coordinatesSubtext}>
                  Customers within {profile.serviceRadius} km will find you
                </Text>
              </View>
            )}
          </View>

          {/* Save Button */}
          {isEditing && (
            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={saveChanges}
              disabled={saving || resolvingCity}
            >
              {saving ? (
                <>
                  <ActivityIndicator size="small" color={colors.surface} />
                  <Text style={styles.saveButtonText}>Saving...</Text>
                </>
              ) : (
                <Text style={styles.saveButtonText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          )}

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.availabilityButton}
              disabled={saving}
              onPress={() => navigation.navigate('AlimAvailability')}
            >
              <Text style={styles.availabilityButtonText}>
                Set Availability
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.logoutButton}
              disabled={saving}
              onPress={() => {
                Alert.alert('Logout', 'Are you sure you want to logout?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Logout',
                    onPress: () => { logout(); navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); },
                  },
                ]);
              }}
            >
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>

          {/* Bottom Navigation */}
          <BottomNavigation navigation={navigation} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: HERO },
  container: { flex: 1, backgroundColor: colors.canvas },
  header: { backgroundColor: HERO, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingHorizontal: spacing.large, paddingVertical: spacing.large },
  headerActionSlot: { minWidth: 64, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  backButton: { color: colors.surface, fontSize: 26, fontWeight: '500' },
  headerCopy: { flex: 1, alignItems: 'center' },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  headerTitle: { textAlign: 'center', color: colors.surface, fontSize: 20, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  editButton: { minWidth: 64, minHeight: 44, paddingHorizontal: spacing.medium, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  editButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  profileCard: { backgroundColor: colors.surface, alignItems: 'center', padding: spacing.xlarge, margin: spacing.large, marginBottom: spacing.medium, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  avatarContainer: { width: 84, height: 84, borderRadius: radius.pill, backgroundColor: colors.brand, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.medium },
  avatarText: { color: colors.surface, fontSize: 34, fontWeight: '800' },
  name: { fontSize: 21, fontWeight: '800', color: colors.text, textAlign: 'center' },
  email: { fontSize: 13, fontWeight: '600', color: colors.brand, backgroundColor: colors.brandSoft, marginTop: spacing.small, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden' },
  section: { backgroundColor: colors.surface, marginHorizontal: spacing.large, marginBottom: spacing.medium, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: spacing.large },
  sectionNote: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: -spacing.small, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.control, borderWidth: 1, borderColor: GOLD_BORDER, backgroundColor: GOLD_SOFT, overflow: 'hidden' },
  infoGrid: { flexDirection: 'column' },
  infoBox: { backgroundColor: colors.successSoft, borderRadius: radius.control, padding: spacing.medium, marginBottom: spacing.medium, borderWidth: 1, borderColor: BORDER_SOFT },
  fieldHint: { fontSize: 12, color: colors.muted, marginTop: spacing.small },
  label: { fontSize: 11, color: colors.brand, marginBottom: spacing.small, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  value: { fontSize: 16, lineHeight: 22, color: colors.text, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.control, minHeight: 52, paddingHorizontal: spacing.medium, paddingVertical: 13, fontSize: 16, backgroundColor: colors.surface, color: colors.text },
  textArea: { minHeight: 76, textAlignVertical: 'top' },
  citySelector: { flexDirection: 'row', flexWrap: 'wrap' },
  cityOption: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.large, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.brandSoft, marginRight: spacing.small, marginBottom: spacing.small },
  cityOptionSelected: { backgroundColor: colors.brand },
  cityText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  cityTextSelected: { color: colors.surface },
  optionsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  optionButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.large, paddingVertical: 12, borderRadius: radius.pill, backgroundColor: colors.brandSoft, marginRight: spacing.small, marginBottom: spacing.small },
  optionSelected: { backgroundColor: colors.brand },
  optionText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  optionTextSelected: { color: colors.surface },
  prayerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginBottom: spacing.small, padding: spacing.small, borderRadius: radius.control, borderWidth: 1, borderColor: GOLD_BORDER, backgroundColor: GOLD_SOFT },
  prayerName: { width: 82, flexDirection: 'row', alignItems: 'center', gap: 5 },
  prayerLabel: { fontSize: 14, fontWeight: '800', color: GOLD_TEXT },
  prayerTimeButton: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.small, paddingVertical: 12, borderRadius: radius.control, borderWidth: 1, borderColor: GOLD_BORDER, backgroundColor: colors.surface },
  prayerTimeButtonDisabled: { borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  prayerTimeButtonText: { fontSize: 13, fontWeight: '800', color: HERO, textAlign: 'center' },
  prayerClearButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.small, borderRadius: radius.control, backgroundColor: colors.dangerSoft },
  prayerClearText: { fontSize: 13, fontWeight: '800', color: colors.danger },
  prayerSaveStatus: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: GOLD_TEXT, marginTop: spacing.small },
  prayerSaveStatusSaved: { color: colors.brand },
  prayerSaveStatusError: { color: colors.danger },
  radiusContainer: { marginBottom: spacing.large },
  radiusLabel: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.small },
  slider: { width: '100%', height: 44 },
  radiusRangeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  radiusRangeText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  radiusHint: { backgroundColor: colors.brandSoft, padding: spacing.medium, borderRadius: radius.control, marginTop: spacing.small },
  radiusHintText: { fontSize: 13, lineHeight: 18, color: HERO, fontWeight: '600' },
  radiusDisplay: { backgroundColor: colors.brandSoft, padding: spacing.medium, borderRadius: radius.control },
  radiusValue: { fontSize: 14, color: HERO, fontWeight: '700' },
  mapContainer: { height: 260, marginTop: spacing.small, overflow: 'hidden', borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, position: 'relative' },
  mapLoadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: spacing.small, backgroundColor: colors.canvas },
  mapLoadingText: { color: colors.brand, fontSize: 14, fontWeight: '700' },
  mapHint: { color: colors.textSecondary, fontSize: 13, marginTop: spacing.small, lineHeight: 19 },
  coordinatesBox: { marginTop: spacing.medium, padding: spacing.medium, borderRadius: radius.control, backgroundColor: colors.brandSoft },
  coordinatesText: { color: HERO, fontSize: 13, fontWeight: '700' },
  coordinatesSubtext: { color: colors.muted, fontSize: 12, marginTop: spacing.xsmall },
  saveButton: { backgroundColor: colors.brand, marginHorizontal: spacing.large, marginBottom: spacing.medium, minHeight: 52, padding: 15, borderRadius: radius.control, flexDirection: 'row', gap: spacing.small, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW },
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
  currentLocationButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: spacing.medium, paddingHorizontal: spacing.medium, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  currentLocationButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  actionButtons: { paddingHorizontal: spacing.large, gap: spacing.medium, marginBottom: spacing.large },
  availabilityButton: { backgroundColor: colors.brand, minHeight: 52, padding: 15, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW },
  availabilityButtonText: { color: colors.surface, fontSize: 16, fontWeight: '800' },
  logoutButton: { backgroundColor: colors.dangerSoft, minHeight: 52, padding: 15, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  logoutButtonText: { color: colors.danger, fontSize: 16, fontWeight: '800' },
});

export default ProfileScreen;
