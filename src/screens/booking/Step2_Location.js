import { colors } from '../../theme';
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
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
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 10,
  },

  backIcon: {
    fontSize: 26,
    color: colors.text,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },

  step: {
    fontSize: 13,
    color: colors.muted,
  },

  progressWrapper: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    marginTop: 15,
  },

  progressItem: {
    flex: 1,
    height: 5,
    backgroundColor: colors.border,
    borderRadius: 10,
  },

  active: {
    backgroundColor: colors.brand,
  },

  content: {
    padding: 18,
  },

  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    marginTop: 10,
  },

  subHeading: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 18,
  },

  mapLocationButton: {
    position: 'absolute',
    right: 12,
    bottom: 58,
    minWidth: 148,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 3,
  },

  mapLocationIcon: {
    color: colors.brand,
    fontSize: 22,
    lineHeight: 28,
  },

  mapLocationText: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: '600',
  },

  disabledButton: {
    opacity: 0.65,
  },

  addressLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },

  addressLoadingText: {
    color: colors.brand,
    fontSize: 13,
  },

  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    minHeight: 80,
  },

  inputIcon: {
    marginRight: 8,
    marginTop: 4,
  },

  input: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
  },

  mapContainer: {
    height: 280,
    position: 'relative',
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },

  map: {
    flex: 1,
  },

  mapHintBox: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: colors.surface,
  },

  mapHint: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 4,
  },

  radiusInfo: {
    fontSize: 11,
    color: colors.brand,
    fontWeight: '600',
  },

  addressCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginTop: 16,
    marginBottom: 12,
  },

  addressCardTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginBottom: 6,
    textTransform: 'uppercase',
  },

  addressCardText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },

  radiusSliderContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },

  radiusLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 10,
  },

  sliderWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },

  sliderMin: {
    fontSize: 11,
    color: colors.muted,
    minWidth: 35,
  },

  slider: {
    flex: 1,
    height: 6,
    backgroundColor: colors.border,
    borderRadius: 3,
    overflow: 'hidden',
  },

  sliderTrack: {
    height: '100%',
    backgroundColor: colors.brand,
  },

  sliderMax: {
    fontSize: 11,
    color: colors.muted,
    minWidth: 40,
  },

  sliderHint: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 6,
    fontStyle: 'italic',
  },

  activeText: {
    color: colors.brand,
    fontWeight: '600',
  },

  footer: {
    padding: 18,
  },

  button: {
    height: 55,
    backgroundColor: colors.brand,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '700',
  },

  arrow: {
    color: colors.surface,
    fontSize: 20,
    marginLeft: 6,
  },
});
