import React, {useContext} from 'react';
import {View, TouchableOpacity, Text, StyleSheet} from 'react-native';
import {useRoute} from '@react-navigation/native';
import {AuthContext} from '../context/AuthContext';
import {colors} from '../theme';

const BottomNavigation = ({navigation}) => {
  const route = useRoute();
  const {user} = useContext(AuthContext);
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
    ...(isAlim
      ? [
          {
            key: 'requests',
            label: 'Requests',
            icon: '📋',
            routeName: 'NewRequests',
            activeRoutes: ['NewRequests'],
          },
        ]
      : []),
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
      {tabs.map(tab => {
        const active = tab.activeRoutes.includes(currentRouteName);
        return (
          <TouchableOpacity
            key={tab.key}
            style={[styles.navItem, active && styles.navItemActive]}
            activeOpacity={0.85}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{selected: active}}
            onPress={() => {
              if (currentRouteName !== tab.routeName) {
                navigation.navigate(tab.routeName);
              }
            }}>
            <Text style={styles.navIcon}>{tab.icon}</Text>
            <Text style={[styles.navText, active && styles.navTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 10,
    paddingHorizontal: 4,
    paddingBottom: 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  navItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navItemActive: {},
  navIcon: {
    fontSize: 20,
    lineHeight: 24,
    marginBottom: 2,
  },
  navText: {
    fontSize: 11,
    lineHeight: 15,
    color: '#778899',
  },
  navTextActive: {
    color: colors.brand,
    fontWeight: '800',
  },
});

export default BottomNavigation;
