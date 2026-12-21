import { colors } from '../../theme';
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
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.title}>Service Request</Text>
        <Text style={styles.step}>Step 1 of 5</Text>

        <View style={styles.progressContainer}>
          <View style={styles.progressFill} />
        </View>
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
              onPress={() => setSelected(item)}
            >
              <Text
                style={[styles.optionText, isSelected && styles.selectedText]}
              >
                {item}
              </Text>

              {isSelected && (
                <View style={styles.checkCircle}>
                  <Text style={styles.checkIcon}>✓</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* BUTTON */}
      <TouchableOpacity style={styles.button} onPress={handleContinue}>
        <Text style={styles.buttonText}>Continue →</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },

  header: {
    paddingHorizontal: 20,
    paddingTop: 15,
  },

  title: {
    fontSize: 18,
    fontWeight: '600',
  },

  step: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },

  progressContainer: {
    height: 6,
    backgroundColor: colors.border,
    borderRadius: 10,
    marginTop: 10,
    overflow: 'hidden',
  },

  progressFill: {
    width: '20%',
    height: '100%',
    backgroundColor: colors.brand,
  },

  content: {
    padding: 20,
  },

  heading: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 6,
  },

  subHeading: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 20,
  },

  optionCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 18,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  selectedCard: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },

  optionText: {
    fontSize: 16,
    color: colors.text,
  },

  selectedText: {
    color: colors.brand,
    fontWeight: '600',
  },

  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 10,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkIcon: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: 'bold',
  },

  button: {
    backgroundColor: colors.brand,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    margin: 20,
  },

  buttonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default Step1_FiqhSelection;
