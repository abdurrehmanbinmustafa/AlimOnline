import { colors } from '../theme';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Dimensions,
} from 'react-native';
import BottomNavigation from '../components/BottomNavigation';
import Logo from '../assets/images/Logo';

const { width } = Dimensions.get('window');
const cardWidth = (width - 60) / 2;

const HomeScreen = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('Home');

  const services = [
    { id: 4, name: 'Nikah', description: 'Marriage ceremony', icon: '💑' },
    { id: 5, name: 'Dua', description: 'Prayer service', icon: '🤲' },
    { id: 6, name: 'Janaza', description: 'Funeral prayer', icon: '🕌' },
    { id: 7, name: 'Quran Khawani', description: 'Quran recitation', icon: '📖' },
    { id: 1001, name: 'Quran Teaching', description: 'Lessons & attendance', icon: '📚' },
  ];

  // Handle Appointments tab press
  const handleAppointmentsPress = () => {
    setActiveTab('Appointments');
    navigation.navigate('MyAppointments');
  };

  // Handle Profile tab press - FIXED
  const handleProfilePress = () => {
    setActiveTab('Profile');
    navigation.navigate('Profile');
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'Home':
        return (
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* HEADER */}
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <Logo size={48} />
                <View style={styles.brandCopy}>
                  <Text style={styles.appTitle}>Alim Online</Text>
                  <Text style={styles.appSubtitle}>Islamic Services</Text>
                </View>
              </View>
            </View>

            {/* SERVICES */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Services</Text>

              <View style={styles.servicesGrid}>
                {services.map((service) => (
                  <TouchableOpacity
                    key={String(service.id)}
                    style={styles.serviceCardGrid}
                    onPress={() => service.name === 'Quran Teaching'
                      ? navigation.navigate('QuranTeaching')
                      : navigation.navigate('Step1_FiqhSelection', { service })
                    }
                  >
                    <View style={styles.serviceIconGrid}>
                      <Text style={styles.serviceIconTextGrid}>
                        {service.icon}
                      </Text>
                    </View>

                    <Text style={styles.serviceNameGrid}>
                      {service.name}
                    </Text>

                    <Text style={styles.serviceDescriptionGrid}>
                      {service.description}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* RECENT ACTIVITY */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recent Activity</Text>

              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  No recent activity
                </Text>
              </View>
            </View>
          </ScrollView>
        );

      case 'Profile':
        // REMOVED - Profile screen is now separate
        return null;

      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* MAIN CONTENT */}
      <View style={styles.content}>
        {renderContent()}
      </View>

      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },

  content: {
    flex: 1,
  },

  header: {
    backgroundColor: colors.surface,
    paddingTop: 20,
    paddingBottom: 12,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  brandCopy: {
    flex: 1,
  },

  appTitle: {
    fontSize: 30,
    fontWeight: 'bold',
    color: colors.brand,
  },

  appSubtitle: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 2,
  },

  section: {
    marginTop: 20,
    paddingHorizontal: 20,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 15,
  },

  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  serviceCardGrid: {
    width: cardWidth,
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  serviceIconGrid: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  serviceIconTextGrid: {
    fontSize: 28,
  },

  serviceNameGrid: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.brand,
    marginBottom: 5,
    textAlign: 'center',
  },

  serviceDescriptionGrid: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
  },

  emptyState: {
    backgroundColor: colors.surface,
    padding: 30,
    borderRadius: 10,
    alignItems: 'center',
  },

  emptyStateText: {
    fontSize: 14,
    color: colors.muted,
  },

  bottomNav: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 8,
  },

  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },

  navItemActive: {
    borderTopWidth: 2,
    borderTopColor: colors.brand,
    marginTop: -2,
  },

  navIcon: {
    fontSize: 22,
    marginBottom: 4,
    color: colors.muted,
  },

  navIconActive: {
    color: colors.brand,
  },

  navText: {
    fontSize: 12,
    color: colors.muted,
  },

  navTextActive: {
    color: colors.brand,
    fontWeight: '600',
  },
});

export default HomeScreen;