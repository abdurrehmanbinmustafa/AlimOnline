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

import React, { useContext, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { AuthContext } from '../../context/AuthContext';
import { requestsApi } from '../../api/api';
import { resolveServiceId } from '../../utils/serviceMapping';
import { prayerAtTime, to24HourTime } from '../../utils/prayerTimeRanges';

const Step5_ReviewConfirm = ({ navigation, route }) => {
  const params = route?.params || {};
  const { service, fiqh, location, date, time, latitude, longitude, selectedAlim } =
    params;
  const { user } = useContext(AuthContext);
  const [sending, setSending] = useState(false);

  const formatDate = dateString => {
    if (!dateString) return 'Not selected';
    try {
      return new Date(dateString).toDateString();
    } catch {
      return dateString;
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedAlim) {
      Alert.alert('Error', 'Please go back and select an Alim');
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
    if (sending) {
      return;
    }
    const customerId = user?.customerId || user?.userId;
    if (!customerId) {
      Alert.alert('Sign in required', 'Please sign in to confirm your booking.');
      return;
    }
    setSending(true);
    try {
      const requestData = {
        alimId: Number(selectedAlim.alimId),
        customerId: Number(customerId),
        serviceId: resolveServiceId(service),
        requestedDate: new Date(date).toISOString().split('T')[0],
        requestedTime: to24HourTime(time) || time,
      };
      await requestsApi.createRequest(requestData);
      Alert.alert(
        'Booking Request Sent 📬',
        `Your booking request for ${service?.name} has been sent to ${selectedAlim.name}.\n\nYou will be notified once they accept it.`,
        [{ text: 'OK', onPress: () => navigation.navigate('Home') }],
      );
    } catch (err) {
      console.error('Booking confirmation error:', err);
      Alert.alert('Error', err.message || 'Failed to confirm booking');
    } finally {
      setSending(false);
    }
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
          <Text style={styles.stepText}>Step 5 of 5</Text>
        </View>
      </View>

      {/* PROGRESS */}
      <View style={styles.progressWrapper}>
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.heading}>Review Details</Text>
          <Text style={styles.subheading}>
            Please verify your booking details and selected Alim before confirming
          </Text>

          {/* CARD */}
          <View style={styles.reviewCard}>
            <View style={styles.reviewItem}>
              <Text style={styles.reviewLabel}>Service</Text>
              <Text style={styles.reviewValue}>{service?.name}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reviewItem}>
              <Text style={styles.reviewLabel}>Fiqh</Text>
              <Text style={styles.reviewValue}>{fiqh}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reviewItem}>
              <Text style={styles.reviewLabel}>Location</Text>
              <Text style={styles.reviewValue}>{location}</Text>
              <Text style={styles.subText}>
                {latitude !== null &&
                latitude !== undefined &&
                longitude !== null &&
                longitude !== undefined &&
                Number.isFinite(Number(latitude)) &&
                Number.isFinite(Number(longitude))
                  ? `Pin: ${Number(latitude).toFixed(5)}, ${Number(
                      longitude,
                    ).toFixed(5)}`
                  : 'Pin coordinates not set'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reviewItem}>
              <Text style={styles.reviewLabel}>Date</Text>
              <Text style={styles.reviewValue}>{formatDate(date)}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reviewItem}>
              <Text style={styles.reviewLabel}>Time</Text>
              <Text style={styles.reviewValue}>{time || 'Not selected'}</Text>
            </View>
          </View>

          {/* SELECTED ALIM */}
          <Text style={styles.sectionHeading}>Selected Alim</Text>
          <View style={styles.reviewCard}>
            <View style={styles.alimRow}>
              <View style={styles.alimAvatar}>
                <Text style={styles.alimInitials}>
                  {selectedAlim?.initials || 'A'}
                </Text>
              </View>
              <View style={styles.alimCopy}>
                <Text style={styles.reviewValue}>
                  {selectedAlim?.name || 'Not selected'}
                </Text>
                <Text style={styles.subText}>
                  {[selectedAlim?.fiqh, selectedAlim?.qualification]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text style={styles.subText}>
                  {[
                    selectedAlim?.area,
                    selectedAlim?.distanceText,
                    selectedAlim?.rating
                      ? `★ ${Number(selectedAlim.rating).toFixed(1)}${
                          selectedAlim.ratingCount
                            ? ` (${selectedAlim.ratingCount})`
                            : ''
                        }`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>
          </View>

          {/* INFO BOX */}
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              📍 On confirmation, the request will be sent to this selected Alim.
              Alim accept kare to booking confirm ho jayegi.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* BUTTON */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, sending && styles.disabledBtn]}
          onPress={handleConfirmBooking}
          disabled={sending}>
          {sending ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <>
              <Text style={styles.buttonText}>Confirm Booking</Text>
              <Text style={styles.arrow}>›</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step5_ReviewConfirm;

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
  stepText: {
    fontSize: 12, fontWeight: '700', color: GOLD, marginTop: 2,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  progressWrapper: {
    flexDirection: 'row', gap: 6, paddingHorizontal: spacing.large, marginTop: spacing.large,
  },
  bar: { flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand },
  content: { padding: spacing.large },
  heading: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.small },
  subheading: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.large, lineHeight: 20 },
  reviewCard: {
    backgroundColor: colors.surface, borderRadius: radius.surface,
    paddingHorizontal: spacing.large, paddingVertical: spacing.small,
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  reviewItem: { paddingVertical: 13 },
  reviewLabel: {
    fontSize: 11, fontWeight: '800', color: colors.brand, marginBottom: 5,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  reviewValue: { fontSize: 16, fontWeight: '700', color: colors.text, lineHeight: 22 },
  subText: { fontSize: 12, color: colors.muted, marginTop: 3 },
  divider: { height: 1, backgroundColor: BORDER_SOFT },
  infoBox: {
    marginTop: spacing.large, backgroundColor: colors.brandSoft, borderRadius: radius.surface,
    padding: spacing.large, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  infoText: { fontSize: 13, color: HERO, lineHeight: 19, fontWeight: '600' },
  sectionHeading: {
    fontSize: 17, fontWeight: '800', color: colors.text,
    marginTop: spacing.large, marginBottom: spacing.small,
  },
  alimRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingVertical: 13 },
  alimAvatar: {
    width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  alimInitials: { color: colors.surface, fontSize: 17, fontWeight: '800' },
  alimCopy: { flex: 1 },
  disabledBtn: { opacity: 0.6 },
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radius.control,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, ...CARD_SHADOW,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  arrow: { color: colors.surface, fontSize: 20, fontWeight: '700' },
});
