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
} from '../../api/api';
import { resolveServiceId } from '../../utils/serviceMapping';
import { prayerAtTime, to24HourTime } from '../../utils/prayerTimeRanges';
import { alimTitle, matchesGenderFilter, normalizeGender } from '../../utils/gender';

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
    gender: normalizeGender(alim.gender) || null,
    title: alim.title || alimTitle(alim.gender),
    isAvailable: alim.isAvailable,
    serviceRadius: alim.serviceRadius || 5,
    qualification: alim.qualification || 'Scholar',
    prayerTimes: alim.prayerTimes || null,
    isFavorite,
  };
};

// Radius filter options (km); null means "All" distances.
const RADIUS_OPTIONS = [1, 2, 5, 10, 15, 20, 50, null];

const Step4_NearbyAalims = ({ navigation, route }) => {
  const params = route?.params || {};
  const { service, fiqh, location, date, time, latitude, longitude } = params;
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
  const [genderFilter, setGenderFilter] = useState('All'); // All | Male | Female (Aalima)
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
    const genderFiltered = fiqhFiltered.filter(alim =>
      matchesGenderFilter(alim.gender, genderFilter),
    );
    let sorted =
      radiusFilter === null
        ? [...genderFiltered]
        : genderFiltered.filter(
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

  // Booking flow: after the user selects an Alim here, the final
  // Step 5 review screen shows every detail again (including this Alim)
  // and the booking is only confirmed/sent from there.
  const handleContinueToReview = () => {
    if (!selectedAlim) {
      Alert.alert('Error', 'Please select an Alim');
      return;
    }
    const selectedNamaz = prayerAtTime(selectedAlim.prayerTimes, time, date);
    if (selectedNamaz) {
      Alert.alert(
        'Namaz time — not available',
        `${selectedAlim.name} is not available at the selected time (${selectedNamaz.label} namaz time). Please choose another Alim or time.`,
      );
      return;
    }
    navigation.navigate('Step5_ReviewConfirm', {
      service,
      fiqh,
      location,
      date,
      time,
      latitude,
      longitude,
      selectedAlim,
    });
  };

  const renderItem = ({ item, index }) => {
    const isSelected = selectedAlim?.id === item.id;
    // Favorites are not filtered by the nearby search, so an Alim whose
    // namaz time covers the selected time is marked and unselectable.
    const namaz = prayerAtTime(item.prayerTimes, time, date);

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
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{item.initials}</Text>
          <View style={styles.number}>
            <Text style={styles.numberText}>{index + 1}</Text>
          </View>
        </View>

        <View style={styles.cardDetails}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>
            {item.title || alimTitle(item.gender)}
            {item.gender ? ` · ${item.gender}` : ''}
          </Text>
          <View style={styles.badgeRow}>
            <View style={styles.distanceBadge}>
              <Text style={styles.distanceBadgeText}>📍 {item.distanceText}</Text>
            </View>
            <View style={styles.ratingBadge}>
              <Text style={styles.ratingBadgeText}>
                {item.ratingCount
                  ? `⭐ ${item.rating.toFixed(1)} (${item.ratingCount})`
                  : 'New · no ratings'}
              </Text>
            </View>
          </View>
          <Text style={styles.meta}>⏰ {item.timeSlot}</Text>
          {namaz ? (
            <View style={styles.namazBadge}>
              <Text style={styles.namazText}>
                🕌 Namaz time — not available at selected time ({namaz.label})
              </Text>
            </View>
          ) : null}
          <Text style={styles.location}>{item.area}</Text>
        </View>

        {isSelected && !namaz ? (
          <View style={styles.selectedCheck}>
            <Text style={styles.selectedCheckText}>✓</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.eyeIcon}
          accessibilityRole="button"
          accessibilityLabel={`View profile of ${item.name}`}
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
        <StatusBar backgroundColor={HERO} barStyle="light-content" />
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => navigation.goBack()}>
            <Text style={styles.back}>‹</Text>
          </TouchableOpacity>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Nearby Alims</Text>
            <Text style={styles.step}>Step 4 of 5</Text>
          </View>
        </View>
        <View style={styles.progressWrapper}>
          {[1, 2, 3, 4, 5].map((_, i) => (
            <View key={i} style={[styles.bar, i < 4 && styles.active]} />
          ))}
        </View>
        <View style={styles.centerContent}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Finding nearby Alims...</Text>
            <Text style={styles.loadingHint}>
              Checking Alims whose service area covers your pin.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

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
          <Text style={styles.title}>Nearby Alims</Text>
          <Text style={styles.step}>Step 4 of 5</Text>
          <Text style={styles.subtitle}>
            Alims serving this pin · nearest first
          </Text>
        </View>
      </View>
      <View style={styles.progressWrapper}>
        {[1, 2, 3, 4, 5].map((_, i) => (
          <View key={i} style={[styles.bar, i < 4 && styles.active]} />
        ))}
      </View>

      {/* ERROR MESSAGE */}
      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchNearbyAlims}>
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
              <Text
                style={[
                  styles.chipText,
                  sortBy === 'distance' && styles.activeText,
                ]}>
                📍 Distance
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, sortBy === 'rating' && styles.activeBtn]}
              onPress={() => setSortBy('rating')}
            >
              <Text
                style={[
                  styles.chipText,
                  sortBy === 'rating' && styles.activeText,
                ]}>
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

      {/* GENDER FILTER: bachche ke liye Aalima dhoondna */}
      <View style={styles.sortRow}>
        <Text style={styles.sortLabel}>Teacher:</Text>
        <View style={styles.sortBtns}>
          {[
            { value: 'All', label: 'All' },
            { value: 'Male', label: 'Alim (Male)' },
            { value: 'Female', label: 'Aalima (Female)' },
          ].map(option => (
            <TouchableOpacity
              key={option.value}
              style={[styles.btn, genderFilter === option.value && styles.activeBtn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: genderFilter === option.value }}
              onPress={() => {
                setGenderFilter(option.value);
                setSelectedAlim(current =>
                  current && matchesGenderFilter(current.gender, option.value)
                    ? current
                    : null,
                );
              }}
            >
              <Text
                style={[
                  styles.chipText,
                  genderFilter === option.value && styles.activeText,
                ]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* LIST */}
      <FlatList
        data={sortedAlims}
        keyExtractor={(item, index) => String(item.id ?? item.alimId ?? `alim-${item.name || index}-${index}`)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          !loading && !error ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconCircle}>
                <Text style={styles.emptyIcon}>📍</Text>
              </View>
              <Text style={styles.emptyTitle}>No Alims to show</Text>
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
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <TouchableOpacity
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel="Close radius picker"
                onPress={() => setShowRadiusPicker(false)}>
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
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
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
                  <View
                    style={[
                      styles.pickerCheckCircle,
                      isSelected && styles.pickerCheckCircleSelected,
                    ]}>
                    {isSelected && <Text style={styles.pickerCheck}>✓</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* ALIM PROFILE MODAL */}
      <Modal visible={showProfile} animationType="slide">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.profileModalHeader}>
            <TouchableOpacity
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="Close Alim profile"
              onPress={() => setShowProfile(false)}>
              <Text style={styles.closeBtnLight}>✕</Text>
            </TouchableOpacity>
            <View style={styles.headerCopy}>
              <Text style={styles.modalTitleLight}>Alim Profile</Text>
              <Text style={styles.step}>Scholar details</Text>
            </View>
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
                  <Text style={styles.profileArea}>
                    {profileAlim.title || alimTitle(profileAlim.gender)}
                    {profileAlim.gender ? ` · ${profileAlim.gender}` : ''}
                  </Text>
                  <Text style={styles.profileArea}>{profileAlim.area}</Text>
                  <View style={styles.badgeRowCenter}>
                    <View style={styles.ratingBadge}>
                      <Text style={styles.ratingBadgeText}>
                        {profileAlim.ratingCount
                          ? `⭐ ${profileAlim.rating.toFixed(1)} (${profileAlim.ratingCount})`
                          : 'New · no ratings'}
                      </Text>
                    </View>
                    <View style={styles.distanceBadge}>
                      <Text style={styles.distanceBadgeText}>
                        📍 {profileAlim.distanceText}
                      </Text>
                    </View>
                  </View>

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
          onPress={handleContinueToReview}
          disabled={!selectedAlim}
        >
          <Text style={styles.buttonText}>
            Review & Confirm
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step4_NearbyAalims;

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
  subtitle: { fontSize: 12, color: colors.brandSoft, marginTop: 3 },
  progressWrapper: {
    flexDirection: 'row', gap: 6, paddingHorizontal: spacing.large, marginTop: spacing.large,
  },
  bar: { flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand },
  centerContent: { flex: 1, justifyContent: 'center', padding: spacing.large },
  loadingCard: {
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, padding: spacing.xlarge, alignItems: 'center', ...CARD_SHADOW,
  },
  loadingText: { marginTop: spacing.large, fontSize: 16, fontWeight: '700', color: colors.text },
  loadingHint: { marginTop: 6, fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 },
  errorBox: {
    marginHorizontal: spacing.large, marginTop: spacing.large, padding: spacing.large,
    backgroundColor: colors.dangerSoft, borderRadius: radius.surface,
    borderColor: BORDER_SOFT, borderWidth: 1,
  },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  retryButton: {
    alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 6,
    paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.dangerSoft,
  },
  retryText: { color: colors.danger, fontSize: 13, fontWeight: '800' },
  emptyBox: {
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, padding: spacing.xlarge, alignItems: 'center', ...CARD_SHADOW,
  },
  emptyIconCircle: {
    width: 56, height: 56, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.medium,
  },
  emptyIcon: { fontSize: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 },
  listModeRow: {
    flexDirection: 'row', gap: 6, marginHorizontal: spacing.large, marginTop: spacing.large,
    marginBottom: spacing.medium, padding: 5, backgroundColor: colors.surface,
    borderRadius: radius.pill, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  listModeButton: {
    flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.pill, backgroundColor: 'transparent',
  },
  listModeButtonActive: { backgroundColor: colors.brand },
  listModeText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  listModeTextActive: { color: colors.surface },
  sortRow: { paddingHorizontal: spacing.large, marginBottom: spacing.small },
  sortLabel: {
    color: colors.muted, marginBottom: 8, fontSize: 11, fontWeight: '800',
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  sortBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  btn: {
    minHeight: 44, justifyContent: 'center', backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  activeBtn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  activeText: { color: colors.surface },
  radiusBtn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  radiusBtnText: { color: HERO, fontWeight: '800', fontSize: 13 },
  count: { fontSize: 12, color: colors.muted, fontWeight: '600', marginBottom: 4 },
  listContent: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  card: {
    flexDirection: 'row', backgroundColor: colors.surface, padding: spacing.large,
    borderRadius: radius.surface, marginBottom: spacing.medium, alignItems: 'flex-start',
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  activeCard: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  namazCard: { opacity: 0.72, backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  avatar: {
    width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    justifyContent: 'center', alignItems: 'center', marginRight: spacing.medium,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  avatarText: { fontWeight: '800', color: HERO, fontSize: 16 },
  number: {
    position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, paddingHorizontal: 5,
    borderRadius: radius.pill, backgroundColor: GOLD, justifyContent: 'center', alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.surface,
  },
  numberText: { fontSize: 10, fontWeight: '800', color: HERO },
  cardDetails: { flex: 1, paddingTop: 2 },
  name: { fontWeight: '800', fontSize: 16, color: colors.text, marginBottom: 7 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 7 },
  badgeRowCenter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginBottom: spacing.medium },
  distanceBadge: {
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 5,
  },
  distanceBadgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
  ratingBadge: {
    backgroundColor: colors.warningSoft, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 5,
  },
  ratingBadgeText: { color: colors.warning, fontSize: 11, fontWeight: '800' },
  meta: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  location: { fontSize: 12, color: colors.textSecondary, fontWeight: '600', marginTop: 3 },
  namazBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.small || 10,
    borderWidth: 1, borderColor: colors.warningSoft, paddingHorizontal: 9, paddingVertical: 6,
    marginTop: 7,
  },
  namazText: { fontSize: 11, fontWeight: '800', color: colors.warning, lineHeight: 15 },
  selectedCheck: {
    width: 26, height: 26, borderRadius: radius.pill, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center', marginLeft: 6, marginTop: 2,
  },
  selectedCheckText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  eyeIcon: {
    width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, justifyContent: 'center', alignItems: 'center',
    marginLeft: 6,
  },
  eyeText: { fontSize: 17 },
  favoriteIcon: {
    width: 44, height: 44, borderRadius: radius.pill, justifyContent: 'center',
    alignItems: 'center', marginLeft: 2,
  },
  favoriteText: { color: colors.muted, fontSize: 26, lineHeight: 30 },
  favoriteTextActive: { color: colors.danger },
  pickerOverlay: { flex: 1, backgroundColor: 'rgba(11,77,51,0.45)', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingBottom: spacing.xlarge, paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: radius.pill,
    backgroundColor: colors.outline, marginBottom: 6,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.large, paddingVertical: spacing.small,
  },
  closeButton: {
    width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, alignItems: 'center', justifyContent: 'center',
  },
  modalHeaderSpacer: { width: 44 },
  closeBtn: { fontSize: 18, color: colors.textSecondary, fontWeight: '700' },
  closeBtnLight: { fontSize: 17, color: colors.surface, fontWeight: '700' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  modalTitleLight: { fontSize: 19, fontWeight: '800', color: colors.surface },
  pickerOption: {
    minHeight: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, paddingHorizontal: spacing.large, paddingVertical: 13,
    marginHorizontal: spacing.large, marginTop: 10,
  },
  pickerOptionActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  pickerOptionText: { fontSize: 15, color: colors.text, fontWeight: '600' },
  pickerOptionTextActive: { color: HERO, fontWeight: '800' },
  pickerCheckCircle: {
    width: 26, height: 26, borderRadius: radius.pill, borderWidth: 1.5,
    borderColor: colors.outline, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  pickerCheckCircleSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  pickerCheck: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  modalContainer: { flex: 1, backgroundColor: colors.canvas },
  profileModalHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.medium, backgroundColor: HERO,
    paddingHorizontal: spacing.large, paddingTop: spacing.large, paddingBottom: spacing.xlarge,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  modalContent: { flex: 1, padding: spacing.large },
  profileCard: {
    backgroundColor: colors.surface, borderRadius: radius.surface, padding: spacing.xlarge,
    alignItems: 'center', marginBottom: spacing.large, borderWidth: 1,
    borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  largeAvatar: {
    width: 84, height: 84, borderRadius: radius.pill, backgroundColor: HERO,
    justifyContent: 'center', alignItems: 'center', marginBottom: spacing.medium,
    borderWidth: 3, borderColor: colors.brandSoft,
  },
  largeAvatarText: { fontWeight: '800', fontSize: 30, color: colors.surface },
  profileName: { fontSize: 21, fontWeight: '800', color: colors.text, marginBottom: 4, textAlign: 'center' },
  profileArea: { fontSize: 14, color: colors.muted, marginBottom: spacing.medium },
  statsRow: {
    flexDirection: 'row', width: '100%', marginTop: spacing.small,
    backgroundColor: colors.canvas, borderRadius: radius.surface, paddingVertical: spacing.medium,
  },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  statValue: { fontSize: 15, fontWeight: '800', color: HERO, textAlign: 'center' },
  statLabel: { fontSize: 11, color: colors.muted, marginTop: 4, fontWeight: '600' },
  dividerV: { width: 1, backgroundColor: BORDER_SOFT },
  section: {
    backgroundColor: colors.surface, borderRadius: radius.surface, padding: spacing.large,
    marginBottom: spacing.medium, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  sectionTitle: {
    fontSize: 11, fontWeight: '800', color: colors.brand, marginBottom: 7,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  sectionText: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radius.control,
    alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW,
  },
  disabledBtn: { backgroundColor: colors.outline, opacity: 0.65 },
  buttonText: { color: colors.surface, fontWeight: '800', fontSize: 16 },
});
