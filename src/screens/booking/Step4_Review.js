import { colors } from '../../theme';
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View>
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

  back: {
    fontSize: 28,
    color: colors.text,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },

  stepText: {
    fontSize: 13,
    color: colors.muted,
  },

  progressWrapper: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    marginTop: 15,
  },

  bar: {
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

  subheading: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 20,
  },

  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },

  reviewItem: {
    paddingVertical: 10,
  },

  reviewLabel: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },

  reviewValue: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },

  subText: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 6,
  },

  infoBox: {
    marginTop: 20,
    backgroundColor: colors.warningSoft,
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.warningSoft,
  },

  infoText: {
    fontSize: 13,
    color: colors.warning,
    lineHeight: 18,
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
