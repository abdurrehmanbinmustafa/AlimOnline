import { colors } from '../theme';
import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { AuthContext } from '../context/AuthContext';
import Logo from '../assets/images/Logo';

const SignupScreen = ({ navigation }) => {
  const [selectedRole, setSelectedRole] = useState('Customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [city, setCity] = useState('');
  const [selectedFiqh, setSelectedFiqh] = useState('');

  const fiqhOptions = ['Hanafi', 'Shafi', 'Maliki', 'Hanbali'];
  const [loading, setLoading] = useState(false);
  const { register } = useContext(AuthContext);

  const handleSignup = async () => {
    if (!fullName || !email || !password || !phoneNumber || !city || !selectedFiqh) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }
    if (!/^[+\d][\d\s-]{6,19}$/.test(phoneNumber.trim())) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }

    try {
      setLoading(true);
      await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phoneNumber: phoneNumber.trim(),
        city: city.trim(),
        role: selectedRole,
        fiqh: selectedFiqh,
      });
      Alert.alert('Success', 'Account created successfully!', [
        { text: 'OK', onPress: () => navigation.navigate('Login') }
      ]);
    } catch (error) {
      Alert.alert('Registration failed', error.message || 'Unable to create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Back Button */}
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>

        {/* Header */}
        <View style={styles.headerContainer}>
          <Logo size={72} style={styles.headerLogo} />
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Join Alim Online</Text>
        </View>

        {/* Form Container */}
        <View style={styles.formContainer}>
          {/* Select Role Section */}
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>Select Role</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[
                  styles.roleButton,
                  selectedRole === 'Customer' && styles.roleButtonActive
                ]}
                onPress={() => setSelectedRole('Customer')}
              >
                <Text style={[
                  styles.roleText,
                  selectedRole === 'Customer' && styles.roleTextActive
                ]}>Customer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.roleButton,
                  selectedRole === 'Alim' && styles.roleButtonActive
                ]}
                onPress={() => setSelectedRole('Alim')}
              >
                <Text style={[
                  styles.roleText,
                  selectedRole === 'Alim' && styles.roleTextActive
                ]}>Alim</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Full Name */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your full name"
              placeholderTextColor={colors.muted}
              value={fullName}
              onChangeText={setFullName}
            />
          </View>

          {/* Email */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          {/* Password */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Create a password"
              placeholderTextColor={colors.muted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          {/* Phone Number */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              placeholder="+92 300 1234567"
              placeholderTextColor={colors.muted}
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              keyboardType="phone-pad"
            />
          </View>

          {/* City */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>City</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your city"
              placeholderTextColor={colors.muted}
              value={city}
              onChangeText={setCity}
            />
          </View>

          {/* Select Fiqh */}
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>Select Your Fiqh</Text>
            <Text style={styles.fiqhSubtitle}>
              Choose your Islamic school of thought
            </Text>
            <View style={styles.fiqhContainer}>
              {fiqhOptions.map((fiqh) => (
                <TouchableOpacity
                  key={fiqh}
                  style={[
                    styles.fiqhButton,
                    selectedFiqh === fiqh && styles.fiqhButtonActive
                  ]}
                  onPress={() => setSelectedFiqh(fiqh)}
                >
                  <Text style={[
                    styles.fiqhText,
                    selectedFiqh === fiqh && styles.fiqhTextActive
                  ]}>{fiqh}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Create Account Button */}
          <TouchableOpacity
            style={[styles.createButton, loading && styles.disabledButton]}
            onPress={handleSignup}
            disabled={loading}
          >
            <Text style={styles.createButtonText}>{loading ? 'Creating account...' : 'Create Account'}</Text>
          </TouchableOpacity>

          {/* Login Link */}
          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.loginLink}>Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  backButton: {
    marginTop: 50,
    marginLeft: 20,
    padding: 10,
  },
  backButtonText: {
    fontSize: 16,
    color: colors.brand,
    fontWeight: '600',
  },
  headerContainer: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 30,
  },
  headerLogo: {
    marginBottom: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.brand,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.muted,
  },
  formContainer: {
    paddingHorizontal: 25,
  },
  sectionContainer: {
    marginBottom: 25,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  roleContainer: {
    flexDirection: 'row',
    gap: 15,
  },
  roleButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  roleButtonActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  roleText: {
    fontSize: 16,
    color: colors.muted,
    fontWeight: '500',
  },
  roleTextActive: {
    color: colors.surface,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  fiqhSubtitle: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 12,
  },
  fiqhContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fiqhButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginRight: 10,
    marginBottom: 10,
  },
  fiqhButtonActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  fiqhText: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: '500',
  },
  fiqhTextActive: {
    color: colors.surface,
  },
  createButton: {
    backgroundColor: colors.brand,
    paddingVertical: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  createButtonText: {
    color: colors.surface,
    fontSize: 18,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  loginText: {
    color: colors.muted,
    fontSize: 14,
  },
  loginLink: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default SignupScreen;