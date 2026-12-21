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

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
} from 'react-native';

const Step4_Review = ({ navigation, route }) => {
  const params = route?.params || {};
  const { service, fiqh, location, date, time, latitude, longitude } = params;

  const formatDate = dateString => {
    if (!dateString) return 'Not selected';
    try {
      return new Date(dateString).toDateString();
    } catch {
      return dateString;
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
          <Text style={styles.stepText}>Step 4 of 5</Text>
        </View>
      </View>

      {/* PROGRESS */}
      <View style={styles.progressWrapper}>
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={[styles.bar, styles.active]} />
        <View style={styles.bar} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.heading}>Review Details</Text>
          <Text style={styles.subheading}>
            Please verify your request details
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

          {/* INFO BOX */}
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              📍 We’ll show Alims whose saved service area covers your selected
              location
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* BUTTON */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.button}
          onPress={() =>
            navigation.navigate('Step5_NearbyAalims', {
              service,
              fiqh,
              location,
              date,
              time,
              latitude,
              longitude,
            })
          }
        >
          <Text style={styles.buttonText}>Find Nearby Alims</Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Step4_Review;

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
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radius.control,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, ...CARD_SHADOW,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  arrow: { color: colors.surface, fontSize: 20, fontWeight: '700' },
});
