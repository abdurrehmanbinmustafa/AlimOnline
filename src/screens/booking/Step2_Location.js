import { colors, radius as radiusTokens, spacing } from '../../theme';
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
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TextInput,
  Alert,
  ScrollView,
} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import StreetMap from '../../components/StreetMap';

const Step2_Location = ({ navigation, route }) => {
  const params = route.params || {};
  const { service, fiqh } = params;

  const [address, setAddress] = useState('');
  const radius = 5;
  const [locationSelected, setLocationSelected] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const defaultRegion = {
    latitude: 24.8607,
    longitude: 67.0011,
    latitudeDelta: 0.0922,
    longitudeDelta: 0.0421,
  };

  const [marker, setMarker] = useState(defaultRegion);

  const reverseGeocode = async (latitude, longitude) => {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${latitude}&lon=${longitude}`;
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AlimOnline/1.0',
      },
    });

    if (!response.ok) {
      throw new Error('Could not find a street address for this location.');
    }

    const result = await response.json();
    const parts = [
      [
        result.address?.house_number,
        result.address?.road ||
          result.address?.pedestrian ||
          result.address?.residential,
      ]
        .filter(Boolean)
        .join(' '),
      result.address?.neighbourhood || result.address?.suburb,
      result.address?.city || result.address?.town || result.address?.village,
      result.address?.state,
      result.address?.postcode,
    ].filter(Boolean);

    return parts.length ? parts.join(', ') : result.display_name;
  };

  const selectCoordinate = async coordinate => {
    setMarker(coordinate);
    setLocationSelected(true);

    try {
      setResolvingAddress(true);
      const streetAddress = await reverseGeocode(
        coordinate.latitude,
        coordinate.longitude,
      );
      setAddress(
        streetAddress ||
          `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(
            5,
          )}`,
      );
    } catch (error) {
      Alert.alert(
        'Address unavailable',
        error.message || 'Enter the street address manually.',
      );
    } finally {
      setResolvingAddress(false);
    }
  };

  const handleUseCurrentLocation = async () => {
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Use your location',
            message:
              'AlimOnline needs your location to fill in the street address.',
            buttonPositive: 'Allow',
            buttonNegative: 'Cancel',
          },
        );

        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Location permission needed',
            'Allow location access or enter your address manually.',
          );
          return;
        }
      }

      setLocating(true);
      Geolocation.setRNConfiguration({
        skipPermissionRequests: Platform.OS === 'android',
        authorizationLevel: 'whenInUse',
        locationProvider: Platform.OS === 'android' ? 'playServices' : 'auto',
      });
      Geolocation.getCurrentPosition(
        position => {
          selectCoordinate({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }).finally(() => setLocating(false));
        },
        error => {
          setLocating(false);
          console.warn('Current location failed:', error.code, error.message);
          const message =
            error.code === 3
              ? 'Location timed out. Turn on GPS and try again.'
              : error.code === 5
              ? 'Turn on device location services and try again.'
              : error.message ||
                'Check location permission and GPS, then try again.';
          Alert.alert('Location unavailable', message);
        },
        { enableHighAccuracy: true, timeout: 60000, maximumAge: 0 },
      );
    } catch (error) {
      setLocating(false);
      console.error('Unable to start current location:', error);
      Alert.alert(
        'Location unavailable',
        error.message || 'Check location permission and GPS, then try again.',
      );
    }
  };

  const handleContinue = async () => {
    const trimmedAddress = address.trim();
    if (!trimmedAddress) {
      Alert.alert(
        'Address required',
        'Enter your address or choose your current location.',
      );
      return;
    }

    let selectedCoordinate = marker;
    if (!locationSelected) {
      try {
        setResolvingAddress(true);
        const query = encodeURIComponent(
          trimmedAddress.toLowerCase().includes('pakistan')
            ? trimmedAddress
            : `${trimmedAddress}, Pakistan`,
        );
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${query}`,
          {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'AlimOnline/1.0',
            },
          },
        );
        if (!response.ok) throw new Error('Address search is unavailable.');
        const results = await response.json();
        if (!results.length) {
          throw new Error(
            'Address not found. Add more detail or select the exact place on the map.',
          );
        }
        selectedCoordinate = {
          latitude: Number(results[0].lat),
          longitude: Number(results[0].lon),
        };
      } catch (error) {
        Alert.alert(
          'Address not found',
          error.message || 'Add more detail or select a place on the map.',
        );
        return;
      } finally {
        setResolvingAddress(false);
      }
    }

    navigation.navigate('Step3_DateTime', {
      service,
      fiqh,
      location: trimmedAddress,
      latitude: selectedCoordinate.latitude,
      longitude: selectedCoordinate.longitude,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.title}>Service Request</Text>
          <Text style={styles.step}>Step 2 of 5</Text>
        </View>
      </View>

      {/* Progress */}
      <View style={styles.progressWrapper}>
        <View style={[styles.progressItem, styles.active]} />
        <View style={[styles.progressItem, styles.active]} />
        <View style={styles.progressItem} />
        <View style={styles.progressItem} />
        <View style={styles.progressItem} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.heading}>Select Your Location</Text>
          <Text style={styles.subHeading}>
            Type an address or choose a pickup point on the map
          </Text>

          {/* Address Input */}
          <View style={styles.inputBox}>
            <Text style={styles.inputIcon}>📍</Text>
            <TextInput
              placeholder="Enter your full address"
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={address}
              multiline
              onChangeText={text => {
                setAddress(text);
                setLocationSelected(false);
              }}
            />
          </View>
          {resolvingAddress && (
            <View style={styles.addressLoading}>
              <ActivityIndicator size="small" color={colors.brand} />
              <Text style={styles.addressLoadingText}>
                Finding street address...
              </Text>
            </View>
          )}

          <View style={styles.mapContainer}>
            <StreetMap
              coordinate={marker}
              radiusKm={locationSelected ? radius : 0}
              showMarker={locationSelected}
              onLocationSelect={selectCoordinate}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Use current location"
              accessibilityHint="Centers the map on your current location and fills in its street address"
              style={[
                styles.mapLocationButton,
                locating && styles.disabledButton,
              ]}
              onPress={handleUseCurrentLocation}
              disabled={locating || resolvingAddress}
            >
              {locating ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <>
                  <Text style={styles.mapLocationIcon}>⌖</Text>
                  <Text style={styles.mapLocationText}>Current location</Text>
                </>
              )}
            </TouchableOpacity>
            <View style={styles.mapHintBox} pointerEvents="none">
              <Text style={styles.mapHint}>
                Tap the map to choose your pickup point
              </Text>
              {locationSelected && (
                <Text style={styles.radiusInfo}>
                  📡 Service radius: {radius} km
                </Text>
              )}
            </View>
          </View>

          {/* Address Display Card */}
          {locationSelected && (
            <View style={styles.addressCard}>
              <View style={styles.selectedBadge}>
                <Text style={styles.selectedBadgeText}>✓ Selected location</Text>
              </View>
              <Text style={styles.addressCardTitle}>Selected Location</Text>
              <Text style={styles.addressCardText}>{address}</Text>
              <View style={styles.radiusSliderContainer}>
                <Text style={styles.radiusLabel}>
                  Adjustment Radius: {radius} km
                </Text>
                <View style={styles.sliderWrapper}>
                  <Text style={styles.sliderMin}>1 km</Text>
                  <View style={styles.slider}>
                    <View
                      style={[
                        styles.sliderTrack,
                        {
                          width: `${((radius - 1) / 49) * 100}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.sliderMax}>50 km</Text>
                </View>
                <Text style={styles.sliderHint}>
                  💡 Adjust radius to show your service area (for reference)
                </Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, resolvingAddress && styles.disabledButton]}
          onPress={handleContinue}
          disabled={resolvingAddress || locating}
        >
          <Text style={styles.buttonText}>
            {resolvingAddress ? 'Finding address...' : 'Continue'}
          </Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step2_Location;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.medium,
    backgroundColor: HERO, paddingHorizontal: spacing.large,
    paddingTop: spacing.large, paddingBottom: spacing.xlarge,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  backButton: {
    width: 44, height: 44, borderRadius: radiusTokens.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  backIcon: { fontSize: 28, lineHeight: 30, color: colors.surface, fontWeight: '600' },
  title: { fontSize: 19, fontWeight: '800', color: colors.surface },
  step: { fontSize: 12, fontWeight: '700', color: GOLD, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.6 },
  progressWrapper: {
    flexDirection: 'row', gap: 6, paddingHorizontal: spacing.large, marginTop: spacing.large,
  },
  progressItem: { flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radiusTokens.pill },
  active: { backgroundColor: colors.brand },
  content: { padding: spacing.large },
  heading: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.small },
  subHeading: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.large, lineHeight: 20 },
  inputBox: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.surface,
    borderRadius: radiusTokens.control, borderWidth: 1, borderColor: BORDER_SOFT,
    paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, marginBottom: spacing.medium,
    ...CARD_SHADOW,
  },
  inputIcon: { marginRight: 8, marginTop: 2, fontSize: 16 },
  input: { flex: 1, fontSize: 15, color: colors.text, lineHeight: 21, padding: 0 },
  addressLoading: {
    flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
    backgroundColor: colors.brandSoft, borderRadius: radiusTokens.pill,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: spacing.medium,
  },
  addressLoadingText: { color: HERO, fontSize: 13, fontWeight: '600' },
  mapContainer: {
    height: 300, position: 'relative', borderRadius: radiusTokens.surface, overflow: 'hidden',
    marginBottom: spacing.large, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  map: { flex: 1 },
  mapLocationButton: {
    position: 'absolute', right: 12, bottom: 62, minWidth: 152, minHeight: 44,
    justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6,
    paddingHorizontal: 14, borderRadius: radiusTokens.pill, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  mapLocationIcon: { color: colors.brand, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  mapLocationText: { color: HERO, fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.55 },
  mapHintBox: {
    position: 'absolute', left: 10, right: 10, bottom: 10, paddingHorizontal: 12,
    paddingVertical: 9, backgroundColor: colors.surface, borderRadius: radiusTokens.control,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  mapHint: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  radiusInfo: { fontSize: 11, color: colors.brand, fontWeight: '700', marginTop: 3 },
  addressCard: {
    backgroundColor: colors.surface, borderRadius: radiusTokens.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, padding: spacing.large, marginBottom: spacing.medium, ...CARD_SHADOW,
  },
  selectedBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.brandSoft, borderRadius: radiusTokens.pill,
    paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10,
  },
  selectedBadgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
  addressCardTitle: {
    fontSize: 11, fontWeight: '800', color: colors.muted, marginBottom: 6,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  addressCardText: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 21, marginBottom: 12 },
  radiusSliderContainer: {
    marginTop: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: BORDER_SOFT,
  },
  radiusLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 10 },
  sliderWrapper: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sliderMin: { fontSize: 11, color: colors.muted, minWidth: 35 },
  slider: {
    flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radiusTokens.pill, overflow: 'hidden',
  },
  sliderTrack: { height: '100%', backgroundColor: colors.brand, borderRadius: radiusTokens.pill },
  sliderMax: { fontSize: 11, color: colors.muted, minWidth: 40, textAlign: 'right' },
  sliderHint: { fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 16 },
  activeText: { color: colors.brand, fontWeight: '700' },
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radiusTokens.control,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, ...CARD_SHADOW,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  arrow: { color: colors.surface, fontSize: 20, fontWeight: '700' },
});
