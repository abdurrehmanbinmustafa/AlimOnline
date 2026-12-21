import { colors } from '../theme';
import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import BottomNavigation from '../components/BottomNavigation';

const ProfileScreen = ({ navigation }) => {
  const { user, updateProfile, logout } = useContext(AuthContext);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedFiqh, setSelectedFiqh] = useState('Hanafi');
  const [userData, setUserData] = useState({
    name: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phoneNumber || '',
    city: user?.city || '',
  });

  const [tempData, setTempData] = useState(userData);
  const fiqhOptions = ['Hanafi', 'Shafi', 'Maliki', 'Hanbali'];

  useFocusEffect(
    React.useCallback(() => {
      setIsEditing(false);
      if (user) {
        const nextData = {
          name: user.fullName,
          email: user.email,
          phone: user.phoneNumber,
          city: user.city,
        };
        setUserData(nextData);
        setTempData(nextData);
        setSelectedFiqh(user.fiqh || 'Hanafi');
      }
      return () => {};
    }, [user]),
  );

  const handleSave = async () => {
    try {
      const updatedUser = await updateProfile({
        fullName: tempData.name,
        phoneNumber: tempData.phone,
        city: tempData.city,
        fiqh: selectedFiqh,
        profileImageUrl: user?.profileImageUrl || '',
      });
      setUserData({
        name: updatedUser.fullName,
        email: updatedUser.email,
        phone: updatedUser.phoneNumber,
        city: updatedUser.city,
      });
      setIsEditing(false);
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Unable to update profile');
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setTempData(userData);
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          logout();
          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        },
      },
    ]);
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={Platform.OS === 'ios' ? ['top'] : []}
    >
      <View style={styles.container}>
        <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.headerActionSlot}
              accessibilityRole="button"
              accessibilityLabel="Back to home"
              onPress={() => navigation.navigate('Home', { screen: 'Home' })}
            >
              <Text style={styles.back}>←</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Profile</Text>
            <View style={styles.headerActionSlot}>
              <TouchableOpacity
                style={styles.editBtn}
                accessibilityRole="button"
                onPress={() => {
                  if (isEditing) {
                    handleCancel();
                  } else {
                    setIsEditing(true);
                  }
                }}
              >
                <Text style={styles.editText}>
                  {isEditing ? 'Cancel' : 'Edit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* PROFILE CARD */}
          <View style={styles.profileCard}>
            <View style={styles.avatarWrapper}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>👤</Text>
              </View>
              {isEditing && (
                <TouchableOpacity style={styles.camera}>
                  <Text>📷</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.name}>{userData.name}</Text>
            <Text style={styles.email}>{userData.email}</Text>
          </View>

          {/* FORM */}
          <View style={styles.formCard}>
            <Text style={styles.label}>Full Name</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.name}
                onChangeText={text => setTempData({ ...tempData, name: text })}
                placeholder="Enter your name"
              />
            ) : (
              <View style={styles.input}>
                <Text>{userData.name}</Text>
              </View>
            )}

            <Text style={styles.label}>Email</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.email}
                onChangeText={text => setTempData({ ...tempData, email: text })}
                placeholder="Enter your email"
                keyboardType="email-address"
              />
            ) : (
              <View style={styles.input}>
                <Text>{userData.email}</Text>
              </View>
            )}

            <Text style={styles.label}>Phone</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.phone}
                onChangeText={text => setTempData({ ...tempData, phone: text })}
                placeholder="Enter your phone"
                keyboardType="phone-pad"
              />
            ) : (
              <View style={styles.input}>
                <Text>{userData.phone}</Text>
              </View>
            )}

            <Text style={styles.label}>City</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.city}
                onChangeText={text => setTempData({ ...tempData, city: text })}
                placeholder="Enter your city"
              />
            ) : (
              <View style={styles.input}>
                <Text>{userData.city}</Text>
              </View>
            )}
          </View>

          {/* FIQH */}
          <View style={styles.formCard}>
            <Text style={styles.label}>Your Fiqh</Text>

            <View style={styles.fiqhGrid}>
              {fiqhOptions.map(item => (
                <TouchableOpacity
                  key={item}
                  onPress={() => setSelectedFiqh(item)}
                  style={[
                    styles.fiqhBtn,
                    selectedFiqh === item && styles.activeFiqh,
                  ]}
                >
                  <Text
                    style={[
                      styles.fiqhText,
                      selectedFiqh === item && styles.activeFiqhText,
                    ]}
                  >
                    {item}
                  </Text>
                  {selectedFiqh === item && <Text style={styles.check}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* SAVE BUTTON - Only show when editing */}
          {isEditing && (
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveText}>Save Changes</Text>
            </TouchableOpacity>
          )}

          {/* LOGOUT */}
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutText}>🚪 Logout</Text>
          </TouchableOpacity>

          {/* VERSION */}
          <Text style={styles.version}>Alim Online v1.0.0</Text>
        </ScrollView>

        <BottomNavigation navigation={navigation} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.brand,
  },

  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 58,
    backgroundColor: colors.brand,
    borderBottomWidth: 1,
    borderBottomColor: colors.brandDark,
  },

  headerActionSlot: {
    width: 64,
    minHeight: 44,
    justifyContent: 'center',
  },

  back: {
    fontSize: 26,
    color: colors.surface,
    fontWeight: '500',
  },

  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: colors.surface,
  },

  editBtn: {
    minWidth: 58,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  editText: {
    fontSize: 14,
    color: colors.surface,
    fontWeight: '600',
  },

  profileCard: {
    backgroundColor: colors.surface,
    margin: 15,
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  avatarWrapper: {
    position: 'relative',
    marginBottom: 10,
  },

  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    fontSize: 40,
    color: colors.surface,
  },

  camera: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: colors.brandSoft,
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.brand,
  },

  name: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.brand,
    marginTop: 10,
  },

  email: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 4,
  },

  formCard: {
    backgroundColor: colors.surface,
    marginHorizontal: 15,
    marginTop: 10,
    borderRadius: 10,
    padding: 16,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },

  label: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 5,
    marginTop: 10,
    fontWeight: '500',
  },

  input: {
    backgroundColor: colors.canvas,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },

  fiqhGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 5,
  },

  fiqhBtn: {
    width: '48%',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },

  activeFiqh: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },

  fiqhText: {
    fontSize: 14,
    color: colors.text,
  },

  activeFiqhText: {
    color: colors.brand,
    fontWeight: '600',
  },

  check: {
    color: colors.brand,
    fontWeight: 'bold',
    fontSize: 14,
  },

  saveBtn: {
    marginHorizontal: 15,
    marginTop: 15,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.brand,
  },
  saveText: { color: colors.surface, fontWeight: '700', fontSize: 16 },
  logoutBtn: {
    marginHorizontal: 15,
    marginTop: 15,
    padding: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.dangerSoft,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },

  logoutText: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 14,
  },

  version: {
    textAlign: 'center',
    color: colors.muted,
    fontSize: 12,
    marginTop: 20,
    marginBottom: 30,
  },
});

export default ProfileScreen;
