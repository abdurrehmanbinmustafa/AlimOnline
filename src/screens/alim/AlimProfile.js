import { colors, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


import React, { useState, useContext, useRef } from 'react';
import {
  PermissionsAndroid,
  Platform,
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  Switch,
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
const genderOptions = ['Male', 'Female'];
const normalizeGender = (value) =>
  genderOptions.find(
    (option) => option.toLowerCase() === String(value || '').trim().toLowerCase(),
  ) || '';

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
    gender: '',
    latitude: null,
    longitude: null,
    selectedServices: defaultSelectedServices,
    prayerTimes: emptyPrayerTimes(),
    isAvailable: true,
    weekendOff: false,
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
          gender: normalizeGender(user.gender),
          latitude: hasSavedLocation ? userLatitude : null,
          longitude: hasSavedLocation ? userLongitude : null,
          selectedServices: getSelectedServices(
            serviceOptions,
            user.selectedServiceIds,
            defaultSelectedServices,
          ),
          prayerTimes: normalizePrayerTimes(user.prayerTimes),
          isAvailable: user.isAvailable !== false,
          weekendOff: user.weekendOff === true,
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
          gender: normalizeGender(user.gender),
          latitude: hasSavedLocation ? savedLatitude : null,
          longitude: hasSavedLocation ? savedLongitude : null,
          selectedServices: getSelectedServices(
            serviceOptions,
            user.selectedServiceIds,
            defaultSelectedServices,
          ),
          prayerTimes: normalizePrayerTimes(user.prayerTimes),
          isAvailable: user.isAvailable !== false,
          weekendOff: user.weekendOff === true,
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
    if (!genderOptions.includes(profile.gender)) {
      Alert.alert('Gender required', 'Select Male or Female. A female profile will be shown as Aalima.');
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
        gender: profile.gender,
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
        <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />

        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.headerBlock}>
            <View style={styles.headerTitleRow}>
              <TouchableOpacity
                style={styles.backButton}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => navigation.goBack()}
              >
                <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Profile</Text>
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
          </View>

          {/* Profile Info */}
          <View style={styles.profileCard}>
            <View style={styles.avatarContainer}>
              <Text style={styles.avatarText}>
                {profile.fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'A'}
              </Text>
            </View>
            <Text style={styles.name}>{profile.fullName}</Text>
            <Text style={styles.email}>{profile.email}</Text>
            <View style={styles.alimBadge}>
              <Text style={styles.alimBadgeText}>
                {profile.gender === 'Female' ? 'Aalima' : 'Alim'}
                {profile.gender ? ` · ${profile.gender}` : ''}
              </Text>
            </View>
          </View>

          {/* Availability status */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Availability</Text>
            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.value}>{profile.isAvailable ? 'I am available' : 'I am not available'}</Text>
                <Text style={styles.fieldHint}>
                  {profile.isAvailable
                    ? 'Parents and customers can find and book you.'
                    : 'You will not appear in search and cannot be booked.'}
                </Text>
              </View>
              <Switch
                value={profile.isAvailable}
                accessibilityLabel="I am available"
                onValueChange={async (value) => {
                  const previous = profile.isAvailable;
                  setProfile(current => ({ ...current, isAvailable: value }));
                  try {
                    await availabilityApi.updateAvailabilityStatus(user?.alimId || user?.userId, { isAvailable: value });
                  } catch (error) {
                    setProfile(current => ({ ...current, isAvailable: previous }));
                    Alert.alert('Could not update availability', error.message || 'Please try again.');
                  }
                }}
              />
            </View>
            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.value}>Weekend off</Text>
                <Text style={styles.fieldHint}>No bookings or classes on Saturday and Sunday.</Text>
              </View>
              <Switch
                value={profile.weekendOff}
                accessibilityLabel="Weekend off"
                onValueChange={async (value) => {
                  const previous = profile.weekendOff;
                  setProfile(current => ({ ...current, weekendOff: value }));
                  try {
                    await availabilityApi.updateAvailabilityStatus(user?.alimId || user?.userId, { weekendOff: value });
                  } catch (error) {
                    setProfile(current => ({ ...current, weekendOff: previous }));
                    Alert.alert('Could not update weekend setting', error.message || 'Please try again.');
                  }
                }}
              />
            </View>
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

          {/* Gender: Female = Aalima */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Gender</Text>
            <Text style={styles.sectionNote}>
              If you select Female, your profile will be shown as Aalima, so parents looking for a female teacher for their child can find you.
            </Text>
            <View style={styles.optionsGrid}>
              {genderOptions.map(option => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.optionButton,
                    profile.gender === option && styles.optionSelected,
                  ]}
                  onPress={() =>
                    isEditing && setProfile(current => ({ ...current, gender: option }))
                  }
                  disabled={!isEditing}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: profile.gender === option }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      profile.gender === option && styles.optionTextSelected,
                    ]}
                  >
                    {option} {profile.gender === option && '✓'}
                  </Text>
                </TouchableOpacity>
              ))}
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
                    styles.serviceOption,
                    profile.selectedServices[service] &&
                      styles.serviceOptionSelected,
                  ]}
                  onPress={() => isEditing && updateService(service)}
                  disabled={!isEditing}
                >
                  <Text
                    style={[
                      styles.optionText,
                      profile.selectedServices[service] &&
                        styles.serviceOptionTextSelected,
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
  safeArea: { flex: 1, backgroundColor: preview.canvas },
  container: { flex: 1, backgroundColor: preview.canvas },
  headerBlock: {...previewStyles.headerBlock, paddingHorizontal: preview.screenPaddingHorizontal, marginBottom: 0},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  headerTitle: {...previewStyles.headerTitle},
  headerActionSlot: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' },
  editButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: preview.buttonRadius, backgroundColor: preview.surface, borderWidth: 1.5, borderColor: preview.brand, alignItems: 'center', justifyContent: 'center' },
  editButtonText: { color: preview.brand, fontSize: 14, fontWeight: '700' },
  profileCard: {...previewStyles.card, alignItems: 'center', marginHorizontal: preview.screenPaddingHorizontal, marginTop: 10},
  avatarContainer: {...previewStyles.avatarLarge},
  avatarText: {...previewStyles.avatarLargeText},
  name: { fontSize: 19, fontWeight: '800', color: preview.text, textAlign: 'center', marginTop: 10, marginBottom: 2 },
  email: { fontSize: 13, lineHeight: 18, color: preview.muted, textAlign: 'center' },
  alimBadge: {...previewStyles.badge, marginTop: 8},
  alimBadgeText: {...previewStyles.badgeText},
  section: { marginHorizontal: preview.screenPaddingHorizontal, marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: preview.text, marginTop: 18, marginBottom: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  toggleCopy: { flex: 1 },
  sectionNote: { fontSize: 13, color: preview.muted, lineHeight: 18, marginBottom: spacing.medium },
  infoGrid: { flexDirection: 'column' },
  infoBox: { marginBottom: spacing.medium },
  fieldHint: { fontSize: 13, color: preview.muted, marginTop: 6, marginBottom: spacing.medium },
  label: { fontSize: 13, color: preview.detailText, marginBottom: 6, fontWeight: '600' },
  value: { fontSize: 15, lineHeight: 20, color: preview.text, backgroundColor: preview.surface, borderWidth: 1, borderColor: preview.inputBorder, borderRadius: preview.buttonRadius, padding: 14, overflow: 'hidden' },
  input: { borderWidth: 1, borderColor: preview.inputBorder, borderRadius: preview.buttonRadius, minHeight: 52, padding: 14, fontSize: 15, backgroundColor: preview.surface, color: preview.text },
  textArea: { minHeight: 76, textAlignVertical: 'top' },
  citySelector: { flexDirection: 'row', flexWrap: 'wrap' },
  cityOption: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 20, backgroundColor: preview.surface, borderWidth: 1.5, borderColor: preview.border, marginRight: spacing.small, marginBottom: spacing.small },
  cityOptionSelected: { backgroundColor: preview.brand, borderColor: preview.brand },
  cityText: { fontSize: 15, color: preview.text },
  cityTextSelected: { color: colors.surface },
  optionsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  optionButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 20, backgroundColor: preview.surface, borderWidth: 1.5, borderColor: preview.border, marginRight: spacing.small, marginBottom: spacing.small },
  serviceOption: { width: '100%', minHeight: 52, justifyContent: 'center', padding: 13, borderRadius: preview.buttonRadius, backgroundColor: preview.surface, borderWidth: 1.5, borderColor: preview.border, marginBottom: spacing.small },
  serviceOptionSelected: { backgroundColor: preview.badgeBackground, borderColor: preview.brand },
  serviceOptionTextSelected: { color: preview.brand, fontWeight: '700' },
  optionSelected: { backgroundColor: preview.brand, borderColor: preview.brand },
  optionText: { fontSize: 15, color: preview.text },
  optionTextSelected: { color: colors.surface },
  prayerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginBottom: spacing.small },
  prayerName: { width: 96 },
  prayerLabel: { fontSize: 14, fontWeight: '700', color: preview.text },
  prayerTimeButton: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.small, paddingVertical: 10, borderRadius: preview.buttonRadius, borderWidth: 1, borderColor: preview.inputBorder, backgroundColor: preview.surface },
  prayerTimeButtonDisabled: { borderColor: preview.inputBorder, backgroundColor: preview.surface },
  prayerTimeButtonText: { fontSize: 14, color: preview.text, textAlign: 'center' },
  prayerClearButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  prayerClearText: { fontSize: 14, fontWeight: '700', color: preview.rejectText },
  prayerSaveStatus: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: preview.namazText, marginTop: spacing.small },
  prayerSaveStatusSaved: { color: preview.brand },
  prayerSaveStatusError: { color: colors.danger },
  radiusContainer: {...previewStyles.card, marginBottom: 10},
  radiusLabel: { fontSize: 16, fontWeight: '800', color: preview.text, marginBottom: spacing.small },
  slider: { width: '100%', height: 44 },
  radiusRangeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  radiusRangeText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  radiusHint: { marginTop: spacing.small },
  radiusHintText: { fontSize: 13, lineHeight: 18, color: preview.muted },
  radiusDisplay: { marginTop: spacing.xsmall },
  radiusValue: { fontSize: 13, lineHeight: 18, color: preview.muted },
  mapContainer: { height: 260, marginTop: spacing.small, overflow: 'hidden', borderRadius: preview.cardRadius, borderWidth: 1, borderColor: preview.border, position: 'relative' },
  mapLoadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: spacing.small, backgroundColor: colors.canvas },
  mapLoadingText: { color: colors.brand, fontSize: 14, fontWeight: '700' },
  mapHint: { color: colors.textSecondary, fontSize: 13, marginTop: spacing.small, lineHeight: 19 },
  coordinatesBox: {...previewStyles.card, marginTop: spacing.medium, marginBottom: 0},
  coordinatesText: { color: preview.hero, fontSize: 13, fontWeight: '700' },
  coordinatesSubtext: { color: colors.muted, fontSize: 12, marginTop: spacing.xsmall },
  saveButton: {...previewStyles.primaryButton, marginHorizontal: preview.screenPaddingHorizontal, marginTop: 14, marginBottom: 14, flexDirection: 'row', gap: spacing.small},
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: {...previewStyles.primaryButtonText},
  currentLocationButton: {...previewStyles.primaryButton, marginTop: 14},
  currentLocationButtonText: {...previewStyles.primaryButtonText},
  actionButtons: { paddingHorizontal: preview.screenPaddingHorizontal, gap: 14, marginTop: 14, marginBottom: 20 },
  availabilityButton: {...previewStyles.outlineButton},
  availabilityButtonText: {...previewStyles.outlineButtonText},
  logoutButton: {...previewStyles.outlineButton},
  logoutButtonText: {...previewStyles.outlineButtonText},
});

export default ProfileScreen;
