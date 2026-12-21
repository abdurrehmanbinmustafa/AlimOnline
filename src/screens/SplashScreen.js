import { colors } from '../theme';
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from 'react-native';
import Logo from '../assets/images/Logo';

const { width } = Dimensions.get('window');

const SplashScreen = ({ navigation }) => {
  return (
    <View style={styles.container}>
      {/* Holy Quran Logo */}
      <Logo size={Math.min(width * 0.66, 270)} style={styles.quranImage} />

      {/* Title Text */}
      <Text style={styles.title}>Alim Online</Text>
      
      {/* Subtitle Text */}
      <Text style={styles.subtitle}>
        Connect with Verified Aalims{'\n'}for Religious Services
      </Text>

      {/* Get Started Button */}
      <TouchableOpacity 
        style={styles.button}
        onPress={() => navigation.navigate('Login')}
      >
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  quranImage: {
    marginBottom: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.brand,
    textAlign: 'center',
    marginBottom: 15,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 16,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: 60,
    lineHeight: 24,
  },
  button: {
    backgroundColor: colors.brand,
    paddingHorizontal: 45,
    paddingVertical: 14,
    borderRadius: 30,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  buttonText: {
    color: colors.surface,
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

export default SplashScreen;