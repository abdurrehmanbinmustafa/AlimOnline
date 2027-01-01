import React, {useState, useContext} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {AuthContext} from '../context/AuthContext';
import Logo from '../assets/images/Logo';
import {Card, Chip, PrimaryButton, ScreenHeader, TextField} from '../components/ui';
import {colors, radius, shadows, spacing, typography} from '../theme';

const SignupScreen = ({navigation}) => {
  const [selectedRole, setSelectedRole] = useState('Customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [city, setCity] = useState('');
  const [selectedFiqh, setSelectedFiqh] = useState('');
  const [selectedGender, setSelectedGender] = useState('');

  const fiqhOptions = ['Hanafi', 'Shafi', 'Maliki', 'Hanbali'];
  const [loading, setLoading] = useState(false);
  const {register} = useContext(AuthContext);

  const handleSignup = async () => {
    if (!fullName || !email || !password || !phoneNumber || !city || !selectedFiqh || !selectedGender) {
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
        gender: selectedGender,
      });
      Alert.alert('Success', 'Account created successfully!', [
        {text: 'OK', onPress: () => navigation.navigate('Login')},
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
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <ScreenHeader onBack={() => navigation.goBack()} style={styles.topBar} />

        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.logoCircle}>
            <Logo size={60} />
          </View>
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Join Alim Online</Text>
        </View>

        {/* Form */}
        <Card style={styles.formCard}>
          {/* Select Role */}
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>Select Role</Text>
            <View style={styles.roleContainer}>
              <Chip
                label="Customer"
                selected={selectedRole === 'Customer'}
                onPress={() => setSelectedRole('Customer')}
                style={styles.roleChip}
                accessibilityLabel="Register as customer"
              />
              <Chip
                label="Alim"
                selected={selectedRole === 'Alim'}
                onPress={() => setSelectedRole('Alim')}
                style={styles.roleChip}
                accessibilityLabel="Register as Alim"
              />
            </View>
          </View>

          <TextField
            label="Full Name"
            placeholder="Enter your full name"
            value={fullName}
            onChangeText={setFullName}
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
          />

          <TextField
            label="Email"
            placeholder="Enter your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
          />

          <TextField
            label="Password"
            placeholder="Create a password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
          />

          <TextField
            label="Phone Number"
            placeholder="+92 300 1234567"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="next"
          />

          <TextField
            label="City"
            placeholder="Enter your city"
            value={city}
            onChangeText={setCity}
            autoComplete="postal-address-locality"
            returnKeyType="done"
          />

          {/* Select Gender */}
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>Gender</Text>
            <Text style={styles.fiqhSubtitle}>
              {selectedRole === 'Alim'
                ? 'Female Alim profile Aalima ke naam se show hogi'
                : 'Select Male or Female'}
            </Text>
            <View style={styles.roleContainer}>
              {['Male', 'Female'].map(option => (
                <Chip
                  key={option}
                  label={option}
                  selected={selectedGender === option}
                  onPress={() => setSelectedGender(option)}
                  style={styles.roleChip}
                  accessibilityLabel={`Gender ${option}`}
                />
              ))}
            </View>
          </View>

          {/* Select Fiqh */}
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionTitle}>Select Your Fiqh</Text>
            <Text style={styles.fiqhSubtitle}>
              Choose your Islamic school of thought
            </Text>
            <View style={styles.fiqhContainer}>
              {fiqhOptions.map(fiqh => (
                <Chip
                  key={fiqh}
                  label={fiqh}
                  selected={selectedFiqh === fiqh}
                  onPress={() => setSelectedFiqh(fiqh)}
                />
              ))}
            </View>
          </View>

          <PrimaryButton
            title={loading ? 'Creating account...' : 'Create Account'}
            onPress={handleSignup}
            disabled={loading}
            loading={loading}
          />
        </Card>

        {/* Login Link */}
        <View style={styles.loginContainer}>
          <Text style={styles.loginText}>Already have an account? </Text>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => navigation.navigate('Login')}
            accessibilityRole="button"
            accessibilityLabel="Login to existing account">
            <Text style={styles.loginLink}>Login</Text>
          </TouchableOpacity>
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
  scrollContent: {
    paddingBottom: spacing.xxlarge,
  },
  topBar: {
    paddingTop: 50,
    paddingBottom: 0,
  },
  headerContainer: {
    alignItems: 'center',
    marginTop: spacing.large,
    marginBottom: spacing.xlarge,
    paddingHorizontal: spacing.xlarge,
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    marginBottom: spacing.large,
    ...shadows.card,
  },
  title: {
    ...typography.h1,
    color: colors.brand,
    marginBottom: 6,
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
  },
  formCard: {
    marginHorizontal: 20,
    padding: spacing.xlarge,
  },
  sectionContainer: {
    marginBottom: spacing.xlarge,
  },
  sectionTitle: {
    ...typography.label,
    fontSize: 16,
    marginBottom: spacing.medium,
  },
  roleContainer: {
    flexDirection: 'row',
    gap: spacing.medium,
  },
  roleChip: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.control,
  },
  fiqhSubtitle: {
    ...typography.bodySmall,
    color: colors.muted,
    marginTop: -spacing.small,
    marginBottom: spacing.medium,
  },
  fiqhContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.medium,
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.large,
    paddingHorizontal: 20,
  },
  loginText: {
    color: colors.muted,
    fontSize: 14,
  },
  linkButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  loginLink: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '700',
  },
});

export default SignupScreen;
