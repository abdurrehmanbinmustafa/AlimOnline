import { colors } from '../../theme';
import React, { useState, useEffect, useContext, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  FlatList,
  Alert,
  Modal,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { AuthContext } from '../../context/AuthContext';
import {
  appointmentsApi,
  authApi,
  favoritesApi,
  requestsApi,
} from '../../api/api';
import { resolveServiceId } from '../../utils/serviceMapping';
import { prayerAtTime, to24HourTime } from '../../utils/prayerTimeRanges';

const calculateDistanceKm = (
  firstLatitude,
  firstLongitude,
  secondLatitude,
  secondLongitude,
) => {
  const toRadians = degrees => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(secondLatitude - firstLatitude);
  const longitudeDelta = toRadians(secondLongitude - firstLongitude);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(firstLatitude)) *
      Math.cos(toRadians(secondLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const transformAlim = (
  alim,
  customerLatitude,
  customerLongitude,
  isFavorite,
) => {
  const name = alim.fullName || 'Alim';
  const hasCoordinates =
    alim.latitude !== null &&
    alim.latitude !== undefined &&
    alim.longitude !== null &&
    alim.longitude !== undefined &&
    Number.isFinite(Number(alim.latitude)) &&
    Number.isFinite(Number(alim.longitude));
  const distance = Number.isFinite(Number(alim.distance))
    ? Number(alim.distance)
    : hasCoordinates
    ? calculateDistanceKm(
        customerLatitude,
        customerLongitude,
        Number(alim.latitude),
        Number(alim.longitude),
      )
    : null;
  const ratingCount = Number(alim.ratingCount) || 0;

  return {
    alimId: alim.alimId,
    userId: alim.userId,
    id: String(alim.alimId),
    name,
    distance,
    distanceText:
      distance === null
        ? 'Location unavailable'
        : `${distance.toFixed(1)} km away`,
    rating: Number(alim.averageRating) || 0,
    ratingCount,
    timeSlot: Array.isArray(alim.availability) && alim.availability.length
      ? alim.availability
          .map(slot => `${slot.day}: ${slot.startTime} - ${slot.endTime}`)
          .join(', ')
      : 'Availability not set',
    area: alim.city || 'Unknown',
    initials: name
      .split(' ')
      .filter(part => part)
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2),
    bio: `Qualified ${alim.fiqh || 'Islamic'} scholar`,
    specialization: alim.fiqh || 'Islamic Studies',
    fiqh: alim.fiqh || null,
    isAvailable: alim.isAvailable,
    serviceRadius: alim.serviceRadius || 5,
    qualification: alim.qualification || 'Scholar',
    prayerTimes: alim.prayerTimes || null,
    isFavorite,
  };
};

// Radius filter options (km); null means "All" distances.
const RADIUS_OPTIONS = [1, 2, 5, 10, 15, 20, 50, null];

const Step5_NearbyAalims = ({ navigation, route }) => {
  const params = route?.params || {};
  const { service, fiqh, date, time, latitude, longitude } = params;
  const { user } = useContext(AuthContext);

  const [nearbyAlims, setNearbyAlims] = useState([]);
  const [favoriteAlims, setFavoriteAlims] = useState([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [searchRadius, setSearchRadius] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAlim, setSelectedAlim] = useState(null);
  const [sortBy, setSortBy] = useState('distance');
  const [radiusFilter, setRadiusFilter] = useState(50); // km, null = All
  const [showRadiusPicker, setShowRadiusPicker] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [sending, setSending] = useState(false);
  const [profileAlim, setProfileAlim] = useState(null);

  const fetchNearbyAlims = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setSearchRadius(50);

      const customerLat = Number(latitude) || 0;
      const customerLon = Number(longitude) || 0;
      const customerId = user?.customerId || user?.userId;


      // Save user location first
      if (user?.userId && customerLat !== 0) {
        try {
          await authApi.updateLocation(user.userId, customerLat, customerLon);
        } catch (e) {
          console.warn('⚠️ Failed to update user location:', e);
        }
      }

      // Fetch nearby alims
      let radiusKm = 50;
      let response = await appointmentsApi.getNearbyAlims(
        customerLat,
        customerLon,
        radiusKm,
        customerId,
        false,
        {
          fiqh,
          serviceId: resolveServiceId(service),
          time: to24HourTime(time) || undefined,
        },
      );
      if (response?.alims?.length === 0) {
        radiusKm = 2500;
        response = await appointmentsApi.getNearbyAlims(
          customerLat,
          customerLon,
          radiusKm,
          customerId,
          false,
          {
          fiqh,
          serviceId: resolveServiceId(service),
          time: to24HourTime(time) || undefined,
        },
        );
      }
      setSearchRadius(radiusKm);


      if (!response || !response.alims) {
        throw new Error('No data received from server');
      }

      // Transform backend data to match UI expectations
      const savedFavorites = customerId
        ? await favoritesApi.getForCustomer(customerId).catch(favoriteError => {
            console.warn('Unable to load favorite Alims:', favoriteError);
            return [];
          })
        : [];
      const favoriteIds = new Set(
        savedFavorites.map(alim => Number(alim.alimId)),
      );
      const transformedAlims = response.alims.map(alim =>
        transformAlim(
          alim,
          customerLat,
          customerLon,
          favoriteIds.has(Number(alim.alimId)),
        ),
      );

      setNearbyAlims(transformedAlims);
      setFavoriteAlims(
        savedFavorites.map(alim =>
          transformAlim(alim, customerLat, customerLon, true),
        ),
      );

      if (transformedAlims.length === 0) {
        setError(
          `No Alim service areas cover this pin within ${radiusKm.toLocaleString()} km. Alims must save their service pin and coverage radius.`,
        );
      }
    } catch (err) {
      console.error('Error fetching nearby alims:', err);
      setError(err.message || 'Failed to fetch nearby alims');
    } finally {
      setLoading(false);
    }
  }, [latitude, longitude, fiqh, service, time, user?.customerId, user?.userId]);

  useEffect(() => {
    fetchNearbyAlims();
  }, [fetchNearbyAlims]);

  const toggleFavorite = async alim => {
    const customerId = user?.customerId || user?.userId;
    if (!customerId) {
      Alert.alert('Sign in required', 'Sign in to save favorite Alims.');
      return;
    }

    try {
      if (alim.isFavorite) {
        await favoritesApi.remove(customerId, alim.alimId);
        setFavoriteAlims(current =>
          current.filter(favorite => favorite.alimId !== alim.alimId),
        );
      } else {
        await favoritesApi.add(customerId, alim.alimId);
        setFavoriteAlims(current => [
          alim,
          ...current.filter(favorite => favorite.alimId !== alim.alimId),
        ]);
      }
      setNearbyAlims(current =>
        current.map(item =>
          item.alimId === alim.alimId
            ? { ...item, isFavorite: !alim.isFavorite }
            : item,
        ),
      );
    } catch (favoriteError) {
      Alert.alert(
        'Favorites unavailable',
        favoriteError.message || 'Could not update favorites.',
      );
    }
  };

  const getSortedAlims = () => {
    const source = showFavorites ? favoriteAlims : nearbyAlims;
    // Radius filter: only Aalims within the selected km range.
    // Fiqh filter: only Aalims of the fiqh selected in Step 1
    // (Aalims without a recorded fiqh are kept so data gaps don't hide them).
    const fiqhFiltered = fiqh
      ? source.filter(
          alim =>
            !alim.fiqh ||
            alim.fiqh.toLowerCase() === String(fiqh).toLowerCase(),
        )
      : source;
    let sorted =
      radiusFilter === null
        ? [...fiqhFiltered]
        : fiqhFiltered.filter(
            alim =>
              alim.distance !== null &&
              alim.distance !== undefined &&
              alim.distance <= radiusFilter,
          );

    if (sortBy === 'distance') {
      sorted.sort(
        (a, b) =>
          (a.distance ?? Number.POSITIVE_INFINITY) -
          (b.distance ?? Number.POSITIVE_INFINITY),
      );
    } else if (sortBy === 'rating') {
      sorted.sort(
        (a, b) =>
          b.rating - a.rating ||
          (a.distance ?? Number.POSITIVE_INFINITY) -
            (b.distance ?? Number.POSITIVE_INFINITY),
      );
    }

    return sorted;
  };

  const sortedAlims = getSortedAlims();

  const showAlimProfile = alim => {
    setProfileAlim(alim);
    setShowProfile(true);
  };

  const handleSendRequest = async () => {
    if (!selectedAlim) {
      Alert.alert('Error', 'Please select an Alim');
      return;
    }
    const selectedNamaz = prayerAtTime(selectedAlim.prayerTimes, time);
    if (selectedNamaz) {
      Alert.alert(
        'Namaz time — not available',
        `${selectedAlim.name} is not available at the selected time (${selectedNamaz.label} namaz time). Please choose another Alim or time.`,
      );
      return;
    }
    if (sending) {
      return;
    }
    const customerId = user?.customerId || user?.userId;
    if (!customerId) {
      Alert.alert('Sign in required', 'Please sign in to send a request.');
      return;
    }
    setSending(true);

    try {
      // Requested time as HH:mm (24-hour), e.g. "01:00 PM" -> "13:00".
      const formattedTime = to24HourTime(time) || time;

      // Create service request instead of direct appointment
      const requestData = {
        alimId: Number(selectedAlim.alimId),
        customerId: Number(customerId),
        serviceId: resolveServiceId(service),
        requestedDate: new Date(date).toISOString().split('T')[0],
        requestedTime: formattedTime,
      };

      await requestsApi.createRequest(requestData);

      Alert.alert(
        'Request Sent 📬',
        `Your request for ${service?.name} has been sent to ${selectedAlim.name}.\n\nYou will be notified once they accept it.`,
        [{ text: 'OK', onPress: () => navigation.navigate('Home') }],
      );
    } catch (err) {
      console.error('Request creation error:', err);
      Alert.alert('Error', err.message || 'Failed to send request');
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item, index }) => {
    const isSelected = selectedAlim?.id === item.id;
    // Favorites are not filtered by the nearby search, so an Alim whose
    // namaz time covers the selected time is marked and unselectable.
    const namaz = prayerAtTime(item.prayerTimes, time);

    return (
      <TouchableOpacity
        style={[
          styles.card,
          isSelected && !namaz && styles.activeCard,
          namaz && styles.namazCard,
        ]}
        accessibilityState={{ disabled: Boolean(namaz), selected: isSelected && !namaz }}
        onPress={() => {
          if (namaz) {
            Alert.alert(
              'Namaz time — not available',
              `${item.name} is not available at the selected time (${namaz.label} namaz time). Please choose another Alim or time.`,
            );
            return;
          }
          setSelectedAlim(item);
        }}
      >
        <View style={styles.number}>
          <Text>{index + 1}</Text>
        </View>

        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{item.initials}</Text>
        </View>

        <View style={styles.cardDetails}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>
            📍 {item.distanceText}{' '}
            {item.ratingCount
              ? `⭐ ${item.rating.toFixed(1)} (${item.ratingCount})`
              : 'New · no ratings'}
          </Text>
          <Text style={styles.meta}>⏰ {item.timeSlot}</Text>
          {namaz ? (
            <Text style={styles.namazText}>
              🕌 Namaz time — not available at selected time ({namaz.label})
            </Text>
          ) : null}
          <Text style={styles.location}>{item.area}</Text>
        </View>

        <TouchableOpacity
          style={styles.eyeIcon}
          onPress={() => showAlimProfile(item)}
        >
          <Text style={styles.eyeText}>👁️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={
            item.isFavorite
              ? `Remove ${item.name} from favorites`
              : `Add ${item.name} to favorites`
          }
          style={styles.favoriteIcon}
          onPress={() => toggleFavorite(item)}
        >
          <Text
            style={[
              styles.favoriteText,
              item.isFavorite && styles.favoriteTextActive,
            ]}
          >
            {item.isFavorite ? '♥' : '♡'}
          </Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Finding nearby Alims...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.title}>Nearby Alims</Text>
          <Text style={styles.subtitle}>
            Alims serving this pin · nearest first
          </Text>
        </View>
      </View>

      {/* ERROR MESSAGE */}
      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity onPress={fetchNearbyAlims}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.listModeRow}>
        <TouchableOpacity
          style={[
            styles.listModeButton,
            !showFavorites && styles.listModeButtonActive,
          ]}
          onPress={() => setShowFavorites(false)}
        >
          <Text
            style={[
              styles.listModeText,
              !showFavorites && styles.listModeTextActive,
            ]}
          >
            Nearby
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.listModeButton,
            showFavorites && styles.listModeButtonActive,
          ]}
          onPress={() => setShowFavorites(true)}
        >
          <Text
            style={[
              styles.listModeText,
              showFavorites && styles.listModeTextActive,
            ]}
          >
            Favorites ({favoriteAlims.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* SORT BAR */}
      {(nearbyAlims.length > 0 || favoriteAlims.length > 0) && (
        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Sort By:</Text>

          <View style={styles.sortBtns}>
            <TouchableOpacity
              style={[styles.btn, sortBy === 'distance' && styles.activeBtn]}
              onPress={() => setSortBy('distance')}
            >
              <Text style={[sortBy === 'distance' && styles.activeText]}>
                📍 Distance
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, sortBy === 'rating' && styles.activeBtn]}
              onPress={() => setSortBy('rating')}
            >
              <Text style={[sortBy === 'rating' && styles.activeText]}>
                ⭐ Rating
              </Text>
            </TouchableOpacity>

            {/* Radius dropdown */}
            <TouchableOpacity
              style={[styles.btn, styles.radiusBtn]}
              onPress={() => setShowRadiusPicker(true)}
              accessibilityRole="button"
              accessibilityLabel="Select search radius"
            >
              <Text style={styles.radiusBtnText}>
                🎯 {radiusFilter === null ? 'All' : `${radiusFilter} km`} ▾
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.count}>{sortedAlims.length} Found</Text>
        </View>
      )}

      {/* LIST */}
      <FlatList
        data={sortedAlims}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          !loading && !error ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                {showFavorites
                  ? radiusFilter === null
                    ? 'No favorite Alims yet. Tap the heart on an Alim to save them.'
                    : `No favorite Alims within ${radiusFilter} km. Increase the radius to see more.`
                  : radiusFilter === null
                  ? `No service areas cover this pin within ${searchRadius.toLocaleString()} km.`
                  : `No Alims found within ${radiusFilter} km of this pin. Increase the radius to see more.`}
              </Text>
            </View>
          ) : null
        }
      />

      {/* RADIUS PICKER MODAL */}
      <Modal
        visible={showRadiusPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowRadiusPicker(false)}
      >
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowRadiusPicker(false)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Search Radius</Text>
              <View style={styles.modalHeaderSpacer} />
            </View>
            {RADIUS_OPTIONS.map(option => {
              const isSelected = radiusFilter === option;
              return (
                <TouchableOpacity
                  key={option === null ? 'all' : option}
                  style={[
                    styles.pickerOption,
                    isSelected && styles.pickerOptionActive,
                  ]}
                  onPress={() => {
                    setRadiusFilter(option);
                    setShowRadiusPicker(false);
                    // Clear selection if it falls outside the new radius.
                    if (
                      option !== null &&
                      selectedAlim &&
                      (selectedAlim.distance === null ||
                        selectedAlim.distance === undefined ||
                        selectedAlim.distance > option)
                    ) {
                      setSelectedAlim(null);
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.pickerOptionText,
                      isSelected && styles.pickerOptionTextActive,
                    ]}
                  >
                    {option === null ? 'All distances' : `Within ${option} km`}
                  </Text>
                  {isSelected && <Text style={styles.pickerCheck}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* ALIM PROFILE MODAL */}
      <Modal visible={showProfile} animationType="slide">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowProfile(false)}>
              <Text style={styles.closeBtn}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Alim Profile</Text>
            <View style={styles.modalHeaderSpacer} />
          </View>

          <ScrollView style={styles.modalContent}>
            {profileAlim && (
              <>
                <View style={styles.profileCard}>
                  <View style={styles.largeAvatar}>
                    <Text style={styles.largeAvatarText}>
                      {profileAlim.initials}
                    </Text>
                  </View>

                  <Text style={styles.profileName}>{profileAlim.name}</Text>
                  <Text style={styles.profileArea}>{profileAlim.area}</Text>

                  <View style={styles.statsRow}>
                    <View style={styles.stat}>
                      <Text style={styles.statValue}>
                        {profileAlim.distanceText}
                      </Text>
                      <Text style={styles.statLabel}>Distance</Text>
                    </View>
                    <View style={styles.dividerV} />
                    <View style={styles.stat}>
                      <Text style={styles.statValue}>
                        {profileAlim.ratingCount
                          ? `⭐ ${profileAlim.rating.toFixed(1)}`
                          : 'New'}
                      </Text>
                      <Text style={styles.statLabel}>
                        {profileAlim.ratingCount}{' '}
                        {profileAlim.ratingCount === 1 ? 'rating' : 'ratings'}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>About</Text>
                  <Text style={styles.sectionText}>{profileAlim.bio}</Text>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Fiqh School</Text>
                  <Text style={styles.sectionText}>
                    {profileAlim.specialization}
                  </Text>
                </View>

                {profileAlim.qualification && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Qualification</Text>
                    <Text style={styles.sectionText}>
                      {profileAlim.qualification}
                    </Text>
                  </View>
                )}

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Service Radius</Text>
                  <Text style={styles.sectionText}>
                    {profileAlim.serviceRadius} KM
                  </Text>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Available Time</Text>
                  <Text style={styles.sectionText}>{profileAlim.timeSlot}</Text>
                </View>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* BUTTON */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, !selectedAlim && styles.disabledBtn]}
          onPress={handleSendRequest}
          disabled={!selectedAlim}
        >
          <Text style={styles.buttonText}>Send Request</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step5_NearbyAalims;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },

  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 16,
    fontSize: 14,
    color: colors.muted,
  },

  errorBox: {
    margin: 16,
    padding: 12,
    backgroundColor: colors.dangerSoft,
    borderRadius: 8,
    borderColor: colors.dangerSoft,
    borderWidth: 1,
  },

  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },

  retryText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },

  emptyBox: {
    padding: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },

  emptyText: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },

  back: { fontSize: 28, marginRight: 10 },

  title: { fontSize: 18, fontWeight: '700' },

  subtitle: { fontSize: 12, color: colors.muted },

  listModeRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 12,
  },

  listModeButton: {
    flex: 1,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: colors.border,
  },

  listModeButtonActive: {
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brand,
  },

  listModeText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },

  listModeTextActive: {
    color: colors.brand,
  },

  listContent: {
    padding: 16,
  },

  sortRow: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },

  sortLabel: {
    color: colors.muted,
    marginBottom: 8,
    fontSize: 12,
  },

  sortBtns: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },

  btn: {
    backgroundColor: colors.border,
    padding: 10,
    borderRadius: 10,
  },

  activeBtn: {
    backgroundColor: colors.brand,
  },

  activeText: { color: colors.surface },

  radiusBtn: {
    borderWidth: 1,
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },

  radiusBtnText: { color: colors.brand, fontWeight: '600' },

  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },

  pickerSheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
  },

  pickerOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 10,
  },

  pickerOptionActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },

  pickerOptionText: { fontSize: 16, color: colors.text },

  pickerOptionTextActive: { color: colors.brand, fontWeight: '700' },

  pickerCheck: { color: colors.brand, fontSize: 16, fontWeight: '700' },

  count: {
    position: 'absolute',
    right: 16,
    top: 0,
    fontSize: 12,
    color: colors.muted,
  },

  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 10,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },

  activeCard: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  namazCard: {
    opacity: 0.65,
  },
  namazText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
    marginTop: 2,
  },

  number: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },

  avatarText: { fontWeight: '700' },

  name: { fontWeight: '700' },

  meta: { fontSize: 12, color: colors.muted },

  location: { fontSize: 12 },

  cardDetails: {
    flex: 1,
  },

  eyeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },

  eyeText: {
    fontSize: 18,
  },

  favoriteIcon: {
    width: 38,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },

  favoriteText: {
    color: colors.muted,
    fontSize: 25,
  },

  favoriteTextActive: {
    color: colors.danger,
  },

  modalContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  modalHeaderSpacer: {
    width: 30,
  },

  closeBtn: {
    fontSize: 24,
    color: colors.muted,
    fontWeight: '600',
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },

  modalContent: {
    flex: 1,
    padding: 16,
  },

  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },

  largeAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },

  largeAvatarText: {
    fontWeight: '700',
    fontSize: 32,
    color: colors.surface,
  },

  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },

  profileArea: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 16,
  },

  statsRow: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 12,
  },

  stat: {
    flex: 1,
    alignItems: 'center',
  },

  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },

  statLabel: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 4,
  },

  dividerV: {
    width: 1,
    backgroundColor: colors.border,
  },

  section: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },

  sectionText: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },

  footer: {
    padding: 16,
  },

  button: {
    backgroundColor: colors.brand,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },

  disabledBtn: {
    backgroundColor: colors.border,
  },

  buttonText: {
    color: colors.surface,
    fontWeight: '700',
    fontSize: 16,
  },
});
