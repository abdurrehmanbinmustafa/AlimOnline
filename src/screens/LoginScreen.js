import React, {useState, useContext} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import {AuthContext} from '../context/AuthContext';
import Logo from '../assets/images/Logo';
import {Card, PrimaryButton, ScreenHeader, TextField} from '../components/ui';
import {colors, radius, shadows, spacing, typography} from '../theme';

const LoginScreen = ({navigation}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const {login} = useContext(AuthContext);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    try {
      setLoading(true);
      const user = await login(email.trim().toLowerCase(), password);
      Alert.alert('Success', 'Login successful!');
      if (user.role?.toLowerCase() === 'alim') {
        navigation.replace('AlimDashboard');
      } else {
        navigation.replace('Home');
      }
    } catch (error) {
      Alert.alert('Login failed', error.message || 'Unable to login');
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

        {/* Logo / Title */}
        <View style={styles.headerContainer}>
          <View style={styles.logoCircle}>
            <Logo size={72} />
          </View>
          <Text style={styles.title}>Alim Online</Text>
          <Text style={styles.welcomeText}>Welcome back</Text>
        </View>

        {/* Login Form */}
        <Card style={styles.formCard}>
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
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoComplete="password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={handleLogin}
            style={styles.passwordField}
            rightAccessory={
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowPassword(!showPassword)}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                accessibilityState={{selected: showPassword}}>
                <Text style={styles.eyeButtonText}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            }
          />

          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={() => Alert.alert('Reset Password', 'Feature coming soon!')}
            accessibilityRole="button"
            accessibilityLabel="Forgot password">
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>

          <PrimaryButton
            title={loading ? 'Logging in...' : 'Login'}
            onPress={handleLogin}
            disabled={loading}
            loading={loading}
          />
        </Card>

        {/* Create New Account */}
        <View style={styles.signupContainer}>
          <Text style={styles.signupText}>Don't have an account? </Text>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => navigation.navigate('Signup')}
            accessibilityRole="button"
            accessibilityLabel="Create new account">
            <Text style={styles.signupLink}>Create New Account</Text>
          </TouchableOpacity>
        </View>

        {/* Back to Home Button */}
        <TouchableOpacity
          style={styles.backToHomeButton}
          onPress={() => navigation.navigate('Splash')}
          accessibilityRole="button"
          accessibilityLabel="Back to home">
          <Text style={styles.backToHomeText}>← Back to Home</Text>
        </TouchableOpacity>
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
    width: 104,
    height: 104,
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
  welcomeText: {
    ...typography.body,
    color: colors.muted,
  },
  formCard: {
    marginHorizontal: 20,
    padding: spacing.xlarge,
  },
  passwordField: {
    marginBottom: 0,
  },
  eyeButton: {
    minWidth: 48,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: spacing.small,
  },
  eyeButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    marginBottom: spacing.small,
  },
  forgotPasswordText: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '600',
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.large,
    paddingHorizontal: 20,
  },
  signupText: {
    color: colors.muted,
    fontSize: 14,
  },
  linkButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  signupLink: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '700',
  },
  backToHomeButton: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.large,
  },
  backToHomeText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default LoginScreen;
