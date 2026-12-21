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

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';

const Step1_FiqhSelection = ({ navigation, route }) => {
  const { service } = route.params || {};
  const [selected, setSelected] = useState('Hanafi');

  const handleContinue = () => {
    if (!service) {
      Alert.alert('Error', 'Service not found');
      return;
    }

    navigation.navigate('Step2_Location', {
      service: service,
      fiqh: selected,
    });
  };

  const options = ['Hanafi', 'Shafi', 'Maliki', 'Hanbali'];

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
          <Text style={styles.step}>Step 1 of 5</Text>
        </View>
        {service?.name ? (
          <View style={styles.serviceBadge}>
            <Text style={styles.serviceBadgeText}>{service.name}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.progressWrapper}>
        {[1, 2, 3, 4, 5].map((_, i) => (
          <View key={i} style={[styles.bar, i < 1 && styles.active]} />
        ))}
      </View>

      {/* CONTENT */}
      <View style={styles.content}>
        <Text style={styles.heading}>Select Fiqh</Text>
        <Text style={styles.subHeading}>
          Choose your preferred Islamic school of thought
        </Text>

        {options.map(item => {
          const isSelected = selected === item;

          return (
            <TouchableOpacity
              key={item}
              style={[styles.optionCard, isSelected && styles.selectedCard]}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelected(item)}
            >
              <Text
                style={[styles.optionText, isSelected && styles.selectedText]}
              >
                {item}
              </Text>

              <View
                style={[
                  styles.checkCircle,
                  isSelected && styles.checkCircleSelected,
                ]}>
                {isSelected && <Text style={styles.checkIcon}>✓</Text>}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* BUTTON */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.button} onPress={handleContinue}>
          <Text style={styles.buttonText}>Continue</Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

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
  serviceBadge: {
    maxWidth: '38%', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  serviceBadgeText: { color: colors.surface, fontSize: 11, fontWeight: '700' },
  progressWrapper: {
    flexDirection: 'row', gap: 6, paddingHorizontal: spacing.large, marginTop: spacing.large,
  },
  bar: { flex: 1, height: 6, backgroundColor: colors.brandSoft, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand },
  content: { flex: 1, padding: spacing.large },
  heading: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.small },
  subHeading: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.large, lineHeight: 20 },
  optionCard: {
    minHeight: 64, backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.surface, paddingHorizontal: spacing.large, paddingVertical: 15,
    marginBottom: spacing.medium, flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', ...CARD_SHADOW,
  },
  selectedCard: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  optionText: { fontSize: 16, color: colors.text, fontWeight: '600' },
  selectedText: { color: HERO, fontWeight: '800' },
  checkCircle: {
    width: 26, height: 26, borderRadius: radius.pill, borderWidth: 1.5,
    borderColor: colors.outline, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkCircleSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  checkIcon: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  footer: { paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large },
  button: {
    minHeight: 54, padding: 15, backgroundColor: colors.brand, borderRadius: radius.control,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, ...CARD_SHADOW,
  },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  arrow: { color: colors.surface, fontSize: 20, fontWeight: '700' },
});

export default Step1_FiqhSelection;
