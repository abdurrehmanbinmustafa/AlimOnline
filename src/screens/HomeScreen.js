import React, {useContext} from 'react';
import {
  Dimensions,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import BottomNavigation from '../components/BottomNavigation';
import {Badge, Card, EmptyState, SectionTitle} from '../components/ui';
import {AuthContext} from '../context/AuthContext';
import Logo from '../assets/images/Logo';
import {colors, radius, shadows, spacing, typography} from '../theme';

const {width} = Dimensions.get('window');
const cardWidth = (width - 40 - spacing.medium) / 2;

const getInitials = fullName =>
  String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');

const HomeScreen = ({navigation}) => {
  const {user} = useContext(AuthContext);
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || '';
  const initials = getInitials(user?.fullName);

  const services = [
    {id: 4, name: 'Nikah', description: 'Marriage ceremony', icon: '💑'},
    {id: 5, name: 'Dua', description: 'Prayer service', icon: '🤲'},
    {id: 6, name: 'Janaza', description: 'Funeral prayer', icon: '🕌'},
    {id: 7, name: 'Quran Khawani', description: 'Quran recitation', icon: '📖'},
    {id: 1001, name: 'Quran Teaching', description: 'Lessons & attendance', icon: '📚'},
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.hero} barStyle="light-content" />

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        {/* Greeting hero header */}
        <View style={styles.header}>
          <View style={[styles.ring, styles.ringTop]} />
          <View style={styles.brandRow}>
            <View style={styles.logoCircle}>
              <Logo size={34} />
            </View>
            <View style={styles.brandCopy}>
              <Text style={styles.appTitle}>Alim Online</Text>
              <Text style={styles.appSubtitle}>Islamic Services</Text>
            </View>
            <View
              style={styles.avatar}
              accessibilityLabel={
                user?.fullName ? `Signed in as ${user.fullName}` : 'Your profile'
              }>
              <Text style={styles.avatarText}>{initials || '👤'}</Text>
            </View>
          </View>

          <Text style={styles.greeting}>Assalamu alaikum,</Text>
          <Text style={styles.greetingName} numberOfLines={1}>
            {firstName || 'Welcome'}
          </Text>
          <Text style={styles.greetingSubtitle}>
            Connect with a verified Alim for the service you need.
          </Text>
          <Badge
            label="✓ Verified Aalims"
            style={styles.headerBadge}
            textStyle={styles.headerBadgeText}
          />
        </View>

        {/* Services */}
        <View style={styles.section}>
          <SectionTitle
            title="Services"
            subtitle="Choose a service to get started"
          />
          <View style={styles.servicesGrid}>
            {services.map((service, index) => (
              <TouchableOpacity
                key={String(service.id ?? service.name ?? index)}
                style={styles.serviceCard}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`${service.name}, ${service.description}`}
                onPress={() =>
                  service.name === 'Quran Teaching'
                    ? navigation.navigate('QuranTeaching')
                    : navigation.navigate('Step1_FiqhSelection', {service})
                }>
                <View style={styles.serviceIconCircle}>
                  <Text style={styles.serviceIcon}>{service.icon}</Text>
                </View>
                <Text style={styles.serviceName}>{service.name}</Text>
                <Text style={styles.serviceDescription}>
                  {service.description}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Recent activity */}
        <View style={styles.section}>
          <SectionTitle title="Recent Activity" />
          <Card style={styles.activityCard}>
            <EmptyState
              icon="📅"
              title="No recent activity"
              message="Your bookings and updates will appear here."
            />
          </Card>
        </View>
      </ScrollView>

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
  scrollContent: {
    paddingBottom: spacing.xxlarge,
  },
  header: {
    backgroundColor: colors.hero,
    paddingTop: spacing.large,
    paddingBottom: spacing.xlarge,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    ...shadows.raised,
  },
  ring: {
    position: 'absolute',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  ringTop: {
    width: 260,
    height: 260,
    top: -140,
    right: -80,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    marginBottom: spacing.xlarge,
  },
  logoCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  brandCopy: {
    flex: 1,
  },
  appTitle: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: colors.surface,
  },
  appSubtitle: {
    ...typography.caption,
    color: colors.brandSoft,
    marginTop: 2,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.hero,
  },
  greeting: {
    ...typography.bodySmall,
    color: colors.brandSoft,
  },
  greetingName: {
    ...typography.h1,
    color: colors.surface,
    marginTop: 2,
  },
  greetingSubtitle: {
    ...typography.bodySmall,
    color: colors.brandSoft,
    marginTop: spacing.small,
  },
  headerBadge: {
    marginTop: spacing.large,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  headerBadgeText: {
    color: colors.surface,
  },
  section: {
    marginTop: spacing.xlarge,
    paddingHorizontal: 20,
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  serviceCard: {
    width: cardWidth,
    minHeight: 148,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.surface,
    padding: spacing.large,
    marginBottom: spacing.medium,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  serviceIconCircle: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.medium,
  },
  serviceIcon: {
    fontSize: 28,
  },
  serviceName: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.xsmall,
  },
  serviceDescription: {
    ...typography.caption,
    textAlign: 'center',
  },
  activityCard: {
    padding: 0,
  },
});

export default HomeScreen;
