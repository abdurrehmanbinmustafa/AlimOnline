import React, { useContext } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { colors } from '../theme';

const BottomNavigation = ({ navigation }) => {
  const route = useRoute();
  const { user } = useContext(AuthContext);
  const isAlim = String(user?.role || '').trim().toLowerCase() === 'alim';

  const tabs = [
    {
      key: 'home',
      label: 'Home',
      icon: '🏠',
      routeName: isAlim ? 'AlimDashboard' : 'Home',
      activeRoutes: isAlim
        ? ['AlimDashboard', 'AlimAppointments', 'AlimAvailability', 'AlimTeachingAttendance', 'AlimStudentProfile']
        : ['Home'],
    },
    ...(isAlim ? [{
      key: 'requests',
      label: 'Requests',
      icon: '📋',
      routeName: 'NewRequests',
      activeRoutes: ['NewRequests'],
    }] : []),
    {
      key: 'history',
      label: 'History',
      icon: '📅',
      routeName: isAlim ? 'AlimHistory' : 'MyAppointments',
      activeRoutes: isAlim ? ['AlimHistory', 'CompletedAppointments'] : ['MyAppointments'],
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: '👤',
      routeName: isAlim ? 'AlimProfile' : 'Profile',
      activeRoutes: isAlim ? ['AlimProfile'] : ['Profile'],
    },
  ];

  const currentRouteName = route.name;

  return (
    <View style={styles.bottomNav}>
      {tabs.map((tab) => {
        const active = tab.activeRoutes.includes(currentRouteName);
        return (
          <TouchableOpacity
            key={tab.key}
            style={[styles.navItem, active && styles.navItemActive]}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (currentRouteName !== tab.routeName) {
                navigation.navigate(tab.routeName);
              }
            }}
          >
            <Text style={[styles.navEmoji, active && styles.activeEmoji]}>{tab.icon}</Text>
            <Text style={[styles.navText, active && styles.navTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  navItemActive: {
    backgroundColor: colors.brandSoft,
  },
  navEmoji: {
    fontSize: 20,
    marginBottom: 4,
    color: colors.muted,
  },
  activeEmoji: {
    color: colors.brand,
  },
  navText: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: '600',
  },
  navTextActive: {
    color: colors.brand,
  },
});

export default BottomNavigation;
