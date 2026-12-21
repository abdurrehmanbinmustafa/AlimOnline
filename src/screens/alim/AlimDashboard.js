import React, { useCallback, useContext, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { appointmentsApi, requestsApi } from '../../api/api';
import BottomNavigation from '../../components/BottomNavigation';
import { AuthContext } from '../../context/AuthContext';
import Logo from '../../assets/images/Logo';
import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#E8A13A';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const HERO_SOFT_TEXT = '#BFE3CF';
const CARD_SHADOW = (shadows && shadows.card) || {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};


const Metric = ({ label, value, icon, accent }) => (
  <View style={styles.metric}>
    <View style={styles.metricIcon}>
      <MaterialCommunityIcons name={icon} size={18} color={accent} />
    </View>
    <Text style={styles.metricValue}>{value}</Text>
    <Text style={styles.metricLabel}>{label}</Text>
  </View>
);

const ActionTile = ({ title, description, icon, count, onPress }) => (
  <TouchableOpacity
    accessibilityRole="button"
    activeOpacity={0.82}
    onPress={onPress}
    style={styles.actionTile}
  >
    <View style={styles.actionTopRow}>
      <View style={styles.actionIcon}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.brand} />
      </View>
      {count > 0 && (
        <View style={styles.actionBadge}>
          <Text style={styles.actionBadgeText}>{count}</Text>
        </View>
      )}
    </View>
    <Text style={styles.actionTitle}>{title}</Text>
    <Text style={styles.actionDescription}>{description}</Text>
    <MaterialCommunityIcons name="arrow-top-right" size={17} color={colors.muted} style={styles.actionArrow} />
  </TouchableOpacity>
);

const formatDay = (value) => {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? 'Date to be confirmed'
    : date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
};

const getInitials = (name) => (name || 'Alim')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0])
  .join('')
  .toUpperCase() || 'A';

const AlimDashboardScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [stats, setStats] = useState({ pendingRequests: 0, scheduledAppointments: 0, completedToday: 0 });
  const [upcomingAppointment, setUpcomingAppointment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    if (!user?.userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setLoadError('');
      const targetId = user.alimId || user.userId;
      const [requestsData, appointmentsData] = await Promise.all([
        requestsApi.getRequestsForAlim(targetId),
        appointmentsApi.getAppointmentsForAlim(targetId),
      ]);
      const requests = Array.isArray(requestsData) ? requestsData : [];
      const appointments = Array.isArray(appointmentsData) ? appointmentsData : [];
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const pendingRequests = requests.filter((request) => request.status?.toLowerCase() === 'pending').length;
      const scheduled = appointments.filter((appointment) => (
        ['scheduled', 'accepted'].includes(appointment.status?.toLowerCase())
      ));
      const completedToday = appointments.filter((appointment) => (
        appointment.status?.toLowerCase() === 'completed'
        && String(appointment.appointmentDate).slice(0, 10) === todayKey
      )).length;
      const nowTimeKey = `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;
      const nextAppointment = scheduled
        .filter((appointment) => {
          const dateKey = String(appointment.appointmentDate || '').slice(0, 10);
          // Exclude today's sessions whose start time has already passed.
          return dateKey > todayKey
            || (dateKey === todayKey
              && String(appointment.appointmentTime || '').slice(0, 5) >= nowTimeKey);
        })
        .sort((first, second) => String(first.appointmentDate).localeCompare(String(second.appointmentDate))
          || String(first.appointmentTime).localeCompare(String(second.appointmentTime)))[0] || null;

      setStats({ pendingRequests, scheduledAppointments: scheduled.length, completedToday });
      setHasLoaded(true);
      setUpcomingAppointment(nextAppointment);
    } catch (error) {
      setLoadError(error.message || 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      fetchDashboardData();
      return () => {};
    }, [fetchDashboardData])
  );

  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || 'Teacher';
  const upcomingCustomer = upcomingAppointment?.customerName
    || upcomingAppointment?.customer?.user?.fullName
    || upcomingAppointment?.customer?.fullName
    || 'Student';
  const upcomingService = (typeof upcomingAppointment?.service === 'string'
    ? upcomingAppointment.service
    : upcomingAppointment?.service?.serviceName) || 'Teaching session';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchDashboardData} tintColor={colors.brand} />}
      >
        <View style={styles.header}>
          <View style={styles.brandMark}>
            <Logo size={42} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.brandLabel}>ALIM ONLINE</Text>
            <Text style={styles.title}>{greeting}, {firstName}</Text>
            <Text style={styles.dateLabel}>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open Alim profile"
            onPress={() => navigation.navigate('AlimProfile')}
            style={styles.profileButton}
          >
            <Text style={styles.profileInitials}>{getInitials(user?.fullName)}</Text>
            <MaterialCommunityIcons name="cog-outline" size={15} color={colors.brand} style={styles.profileSettings} />
          </TouchableOpacity>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTopline}>
            <MaterialCommunityIcons name="calendar-check-outline" size={16} color={colors.brandSoft} />
            <Text style={styles.heroEyebrow}>YOUR TEACHING WORKSPACE</Text>
          </View>
          <Text style={styles.heroTitle}>Your work, at a glance.</Text>
          <Text style={styles.heroCopy}>
            {stats.pendingRequests > 0
              ? `${stats.pendingRequests} new ${stats.pendingRequests === 1 ? 'request needs' : 'requests need'} your attention.`
              : 'Your schedule and student requests are all in one place.'}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.82}
            onPress={() => navigation.navigate('NewRequests')}
            style={styles.heroAction}
          >
            <Text style={styles.heroActionText}>{stats.pendingRequests > 0 ? 'Review requests' : 'Open requests'}</Text>
            <MaterialCommunityIcons name="arrow-right" size={18} color={colors.brandDark} />
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionTitle}>Today</Text>
          {loading && <ActivityIndicator size="small" color={colors.brand} />}
        </View>
        <View style={styles.metricsRow}>
          <Metric label="Requests" value={!hasLoaded ? '–' : stats.pendingRequests} icon="inbox-arrow-down-outline" accent={colors.warning} />
          <Metric label="Scheduled" value={!hasLoaded ? '–' : stats.scheduledAppointments} icon="calendar-clock-outline" accent={colors.brand} />
          <Metric label="Completed" value={!hasLoaded ? '–' : stats.completedToday} icon="check-circle-outline" accent={colors.success} />
        </View>

        {loadError ? (
          <View style={styles.errorBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.danger} />
            <Text style={styles.errorText}>{loadError}</Text>
            <TouchableOpacity style={styles.iconButton} onPress={fetchDashboardData} accessibilityRole="button" accessibilityLabel="Retry dashboard loading">
              <MaterialCommunityIcons name="refresh" size={20} color={colors.brand} />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionTitle}>Next session</Text>
          <TouchableOpacity style={styles.sectionLinkButton} accessibilityRole="button" onPress={() => navigation.navigate('AlimAppointments')}>
            <Text style={styles.sectionLink}>All appointments</Text>
          </TouchableOpacity>
        </View>
        {upcomingAppointment ? (
          <TouchableOpacity
            style={styles.sessionPanel}
            accessibilityRole="button"
            accessibilityLabel="Open appointments"
            onPress={() => navigation.navigate('AlimAppointments')}
          >
            <View style={styles.sessionDateBlock}>
              <MaterialCommunityIcons name="calendar-month-outline" size={21} color={colors.brand} />
            </View>
            <View style={styles.sessionInfo}>
              <Text style={styles.sessionService}>{upcomingService}</Text>
              <Text style={styles.sessionStudent}>{upcomingCustomer}</Text>
              <Text style={styles.sessionDate}>{formatDay(upcomingAppointment.appointmentDate)} · {String(upcomingAppointment.appointmentTime || '').slice(0, 5)}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
          </TouchableOpacity>
        ) : (
          <View style={styles.emptySession}>
            <View style={styles.emptySessionIcon}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={21} color={colors.brand} />
            </View>
            <View style={styles.emptySessionCopy}>
              <Text style={styles.emptySessionTitle}>{loading ? 'Checking your schedule' : 'No upcoming sessions'}</Text>
              <Text style={styles.emptySessionText}>{loading ? 'Your next appointment will show here.' : 'Keep your availability current so students can find you.'}</Text>
            </View>
            {!loading && (
              <TouchableOpacity style={styles.iconButton} onPress={() => navigation.navigate('AlimAvailability')} accessibilityRole="button" accessibilityLabel="Manage availability">
                <MaterialCommunityIcons name="arrow-right" size={19} color={colors.brand} />
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionTitle}>Workspace</Text>
        </View>
        <View style={styles.actionGrid}>
          <ActionTile
            title="New requests"
            description="Review student requests"
            icon="inbox-arrow-down-outline"
            count={!hasLoaded ? 0 : stats.pendingRequests}
            onPress={() => navigation.navigate('NewRequests')}
          />
          <ActionTile
            title="Appointments"
            description="View your schedule"
            icon="calendar-month-outline"
            count={!hasLoaded ? 0 : stats.scheduledAppointments}
            onPress={() => navigation.navigate('AlimAppointments')}
          />
          <ActionTile
            title="Availability"
            description="Set your teaching hours"
            icon="clock-time-four-outline"
            onPress={() => navigation.navigate('AlimAvailability')}
          />
          <ActionTile
            title="Quran attendance"
            description="Track completed lessons"
            icon="book-check-outline"
            onPress={() => navigation.navigate('AlimTeachingAttendance')}
          />
        </View>
      </ScrollView>
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

export default AlimDashboardScreen;


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  scrollContent: { paddingHorizontal: spacing.large, paddingTop: spacing.large, paddingBottom: spacing.xlarge },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginBottom: spacing.large },
  brandMark: { width: 44, height: 44 },
  headerCopy: { flex: 1, minWidth: 0 },
  brandLabel: { color: colors.brand, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 20, lineHeight: 25, fontWeight: '800' },
  dateLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 },
  profileButton: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: BORDER_SOFT, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  profileInitials: { color: colors.brand, fontSize: 16, fontWeight: '800' },
  profileSettings: { position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.surface, borderRadius: radius.small, overflow: 'hidden' },
  hero: { padding: spacing.xlarge, marginBottom: spacing.xlarge, borderRadius: radius.surface, backgroundColor: HERO, ...CARD_SHADOW },
  heroTopline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroEyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  heroTitle: { color: colors.surface, fontSize: 24, lineHeight: 29, fontWeight: '800', marginTop: spacing.medium },
  heroCopy: { color: HERO_SOFT_TEXT, fontSize: 14, lineHeight: 20, marginTop: spacing.small },
  heroAction: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.small, paddingHorizontal: spacing.large, paddingVertical: 13, marginTop: spacing.large, borderRadius: radius.control, backgroundColor: colors.surface },
  heroActionText: { color: HERO, fontSize: 14, fontWeight: '800' },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.medium },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  sectionLinkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.small },
  sectionLink: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.brandSoft },
  metricsRow: { flexDirection: 'row', gap: spacing.medium, marginBottom: spacing.xlarge },
  metric: { flex: 1, minHeight: 108, justifyContent: 'center', padding: spacing.medium, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  metricIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, backgroundColor: colors.successSoft },
  metricValue: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: spacing.small },
  metricLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, padding: spacing.medium, marginBottom: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.dangerSoft, backgroundColor: colors.dangerSoft },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 18 },
  sessionPanel: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, padding: spacing.large, marginBottom: spacing.xlarge, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  sessionDateBlock: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control, backgroundColor: colors.brandSoft },
  sessionInfo: { flex: 1 },
  sessionService: { color: colors.text, fontSize: 15, fontWeight: '800' },
  sessionStudent: { color: colors.textSecondary, fontSize: 13, marginTop: 3 },
  sessionDate: { color: colors.muted, fontSize: 12, marginTop: 5 },
  emptySession: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, padding: spacing.large, marginBottom: spacing.xlarge, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  emptySessionIcon: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control, backgroundColor: colors.surfaceAlt },
  emptySessionCopy: { flex: 1 },
  emptySessionTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  emptySessionText: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.medium },
  actionTile: { width: '48.5%', minHeight: 148, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  actionTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  actionIcon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: radius.control, backgroundColor: colors.brandSoft },
  actionBadge: { minWidth: 24, height: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: GOLD },
  actionBadgeText: { color: colors.surface, fontSize: 11, fontWeight: '800' },
  actionTitle: { color: colors.text, fontSize: 14, fontWeight: '800', marginTop: spacing.medium },
  actionDescription: { color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: spacing.xsmall, paddingRight: spacing.medium },
  actionArrow: { position: 'absolute', right: spacing.medium, bottom: spacing.medium },
});

