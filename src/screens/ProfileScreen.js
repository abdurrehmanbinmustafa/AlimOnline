import { colors, radius, spacing } from '../theme';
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
  const [selectedGender, setSelectedGender] = useState('');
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
        setSelectedGender(user.gender || '');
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
        gender: selectedGender || undefined,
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
    setSelectedGender(user?.gender || '');
    setSelectedFiqh(user?.fiqh || 'Hanafi');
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
        <StatusBar backgroundColor={HERO} barStyle="light-content" />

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
                <Text style={styles.avatarText}>
                  {(userData.name || 'User')
                    .split(' ')
                    .filter(part => part)
                    .map(part => part[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2)}
                </Text>
              </View>
              {isEditing && (
                <TouchableOpacity
                  style={styles.camera}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo">
                  <Text style={styles.cameraText}>📷</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.name}>{userData.name}</Text>
            <Text style={styles.email}>{userData.email}</Text>
            <View style={styles.fiqhBadge}>
              <Text style={styles.fiqhBadgeText}>{selectedFiqh} fiqh</Text>
            </View>
            {selectedGender ? (
              <View style={styles.fiqhBadge}>
                <Text style={styles.fiqhBadgeText}>{selectedGender}</Text>
              </View>
            ) : null}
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
                placeholderTextColor={colors.muted}
              />
            ) : (
              <View style={styles.input}>
                <Text style={styles.fieldValue}>{userData.name}</Text>
              </View>
            )}

            <Text style={styles.label}>Email</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.email}
                onChangeText={text => setTempData({ ...tempData, email: text })}
                placeholder="Enter your email"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
              />
            ) : (
              <View style={styles.input}>
                <Text style={styles.fieldValue}>{userData.email}</Text>
              </View>
            )}

            <Text style={styles.label}>Phone</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.phone}
                onChangeText={text => setTempData({ ...tempData, phone: text })}
                placeholder="Enter your phone"
                placeholderTextColor={colors.muted}
                keyboardType="phone-pad"
              />
            ) : (
              <View style={styles.input}>
                <Text style={styles.fieldValue}>{userData.phone}</Text>
              </View>
            )}

            <Text style={styles.label}>City</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={tempData.city}
                onChangeText={text => setTempData({ ...tempData, city: text })}
                placeholder="Enter your city"
                placeholderTextColor={colors.muted}
              />
            ) : (
              <View style={styles.input}>
                <Text style={styles.fieldValue}>{userData.city}</Text>
              </View>
            )}
          </View>

          {/* GENDER */}
          <View style={styles.formCard}>
            <Text style={styles.label}>Gender</Text>
            <View style={styles.fiqhGrid}>
              {['Male', 'Female'].map(item => (
                <TouchableOpacity
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: selectedGender === item }}
                  disabled={!isEditing}
                  onPress={() => setSelectedGender(item)}
                  style={[
                    styles.fiqhBtn,
                    selectedGender === item && styles.activeFiqh,
                  ]}
                >
                  <Text
                    style={[
                      styles.fiqhText,
                      selectedGender === item && styles.activeFiqhText,
                    ]}
                  >
                    {item}
                  </Text>
                  <View
                    style={[
                      styles.checkCircle,
                      selectedGender === item && styles.checkCircleSelected,
                    ]}>
                    {selectedGender === item && <Text style={styles.check}>✓</Text>}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
            {!selectedGender && (
              <Text style={styles.fieldValue}>Edit karke gender select karein</Text>
            )}
          </View>

          {/* FIQH */}
          <View style={styles.formCard}>
            <Text style={styles.label}>Your Fiqh</Text>

            <View style={styles.fiqhGrid}>
              {fiqhOptions.map(item => (
                <TouchableOpacity
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: selectedFiqh === item }}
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
                  <View
                    style={[
                      styles.checkCircle,
                      selectedFiqh === item && styles.checkCircleSelected,
                    ]}>
                    {selectedFiqh === item && <Text style={styles.check}>✓</Text>}
                  </View>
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
  safeArea: { flex: 1, backgroundColor: HERO },
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.large,
    paddingTop: spacing.large, paddingBottom: 34, backgroundColor: HERO,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  headerActionSlot: { width: 70, minHeight: 44, justifyContent: 'center' },
  back: { fontSize: 26, color: colors.surface, fontWeight: '600' },
  headerTitle: {
    flex: 1, textAlign: 'center', fontSize: 19, fontWeight: '800', color: colors.surface,
  },
  editBtn: {
    alignSelf: 'flex-end', minWidth: 64, minHeight: 44, paddingHorizontal: 14,
    borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center',
  },
  editText: { fontSize: 13, color: colors.surface, fontWeight: '800' },
  profileCard: {
    backgroundColor: colors.surface, marginHorizontal: spacing.large, marginTop: -18,
    borderRadius: radius.surface, padding: spacing.xlarge, alignItems: 'center',
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  avatarWrapper: { position: 'relative', marginBottom: spacing.medium },
  avatar: {
    width: 92, height: 92, borderRadius: radius.pill, backgroundColor: HERO,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: GOLD,
  },
  avatarText: { fontSize: 30, fontWeight: '800', color: colors.surface },
  camera: {
    position: 'absolute', bottom: -4, right: -8, width: 44, height: 44,
    backgroundColor: colors.brandSoft, borderRadius: radius.pill, borderWidth: 1,
    borderColor: BORDER_SOFT, alignItems: 'center', justifyContent: 'center',
  },
  cameraText: { fontSize: 17 },
  name: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 4, textAlign: 'center' },
  email: { fontSize: 13, color: colors.muted, marginTop: 4, textAlign: 'center' },
  fiqhBadge: {
    marginTop: 12, backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  fiqhBadgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
  formCard: {
    backgroundColor: colors.surface, marginHorizontal: spacing.large, marginTop: spacing.medium,
    borderRadius: radius.surface, padding: spacing.large, borderWidth: 1,
    borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  label: {
    fontSize: 11, color: colors.brand, marginBottom: 7, marginTop: 12,
    fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6,
  },
  input: {
    minHeight: 52, backgroundColor: colors.surface, paddingHorizontal: 14,
    paddingVertical: 13, borderRadius: radius.control, borderWidth: 1,
    borderColor: BORDER_SOFT, color: colors.text, fontSize: 15, justifyContent: 'center',
  },
  fieldValue: { color: colors.text, fontSize: 15, fontWeight: '600' },
  fiqhGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 5 },
  fiqhBtn: {
    width: '48.5%', minHeight: 56, paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', backgroundColor: colors.surface,
  },
  activeFiqh: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  fiqhText: { fontSize: 14, color: colors.text, fontWeight: '600' },
  activeFiqhText: { color: HERO, fontWeight: '800' },
  checkCircle: {
    width: 24, height: 24, borderRadius: radius.pill, borderWidth: 1.5,
    borderColor: colors.outline, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  checkCircleSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  check: { color: colors.surface, fontWeight: '800', fontSize: 13 },
  saveBtn: {
    marginHorizontal: spacing.large, marginTop: spacing.large, minHeight: 54,
    padding: 15, borderRadius: radius.control, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.brand, ...CARD_SHADOW,
  },
  saveText: { color: colors.surface, fontWeight: '800', fontSize: 16 },
  logoutBtn: {
    marginHorizontal: spacing.large, marginTop: spacing.medium, minHeight: 54,
    padding: 15, borderRadius: radius.control, borderWidth: 1,
    borderColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  logoutText: { color: colors.danger, fontWeight: '800', fontSize: 14 },
  version: {
    textAlign: 'center', color: colors.muted, fontSize: 12,
    marginTop: spacing.large, marginBottom: 30,
  },
});

export default ProfileScreen;
