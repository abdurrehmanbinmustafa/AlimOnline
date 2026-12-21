import React from 'react';
import {
  Dimensions,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Logo from '../assets/images/Logo';
import {PrimaryButton} from '../components/ui';
import {colors, radius, shadows, spacing, typography} from '../theme';

const {width} = Dimensions.get('window');
const logoCircleSize = Math.min(width * 0.52, 208);

const SplashScreen = ({navigation}) => {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.hero} barStyle="light-content" />

      {/* Decorative rings */}
      <View style={[styles.ring, styles.ringTop]} />
      <View style={[styles.ring, styles.ringBottom]} />

      <View style={styles.content}>
        {/* Logo in a white circle */}
        <View style={styles.logoCircle}>
          <Logo size={logoCircleSize * 0.78} />
        </View>

        <Text style={styles.title}>Alim Online</Text>
        <View style={styles.goldRule} />
        <Text style={styles.subtitle}>
          Connect with Verified Aalims{'\n'}for Religious Services
        </Text>

        <View style={styles.verifiedPill}>
          <Text style={styles.verifiedPillText}>✓ Verified Aalims</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          title="Get Started"
          onPress={() => navigation.navigate('Login')}
          style={styles.button}
          textStyle={styles.buttonText}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.hero,
  },
  ring: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  ringTop: {
    width: 340,
    height: 340,
    top: -150,
    right: -110,
  },
  ringBottom: {
    width: 280,
    height: 280,
    bottom: -130,
    left: -100,
    borderColor: 'rgba(232, 161, 58, 0.28)',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xlarge,
  },
  logoCircle: {
    width: logoCircleSize,
    height: logoCircleSize,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    marginBottom: spacing.xxlarge,
    ...shadows.raised,
  },
  title: {
    ...typography.display,
    color: colors.surface,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  goldRule: {
    width: 48,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    marginTop: spacing.medium,
    marginBottom: spacing.large,
  },
  subtitle: {
    ...typography.body,
    color: colors.brandSoft,
    textAlign: 'center',
  },
  verifiedPill: {
    marginTop: spacing.xlarge,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.small,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  verifiedPillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.surface,
  },
  footer: {
    paddingHorizontal: spacing.xlarge,
    paddingBottom: spacing.xxlarge,
  },
  button: {
    backgroundColor: colors.surface,
    ...shadows.raised,
  },
  buttonText: {
    color: colors.hero,
    fontSize: 17,
  },
});

export default SplashScreen;
