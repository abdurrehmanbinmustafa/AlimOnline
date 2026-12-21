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
import { colors } from '../../theme';

const Metric = ({ label, value, icon, accent }) => (
  <View style={styles.metric}>
    <MaterialCommunityIcons name={icon} size={17} color={accent} />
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
            <TouchableOpacity onPress={fetchDashboardData} accessibilityRole="button" accessibilityLabel="Retry dashboard loading">
              <MaterialCommunityIcons name="refresh" size={20} color={colors.brand} />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionTitle}>Next session</Text>
          <TouchableOpacity onPress={() => navigation.navigate('AlimAppointments')}>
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
              <TouchableOpacity onPress={() => navigation.navigate('AlimAvailability')} accessibilityRole="button" accessibilityLabel="Manage availability">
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
  scrollContent: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  brandMark: { width: 42, height: 42 },
  headerCopy: { flex: 1, minWidth: 0 },
  brandLabel: { color: colors.brand, fontSize: 10, fontWeight: '800' },
  title: { color: colors.text, fontSize: 19, lineHeight: 24, fontWeight: '800' },
  dateLabel: { color: colors.muted, fontSize: 11, fontWeight: '600', marginTop: 2 },
  profileButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  profileInitials: { color: colors.brand, fontSize: 16, fontWeight: '800' },
  profileSettings: { position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.surface, borderRadius: 10, overflow: 'hidden' },
  hero: { padding: 18, marginBottom: 20, borderRadius: 12, backgroundColor: colors.brandDark },
  heroTopline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroEyebrow: { color: colors.brandSoft, fontSize: 10, fontWeight: '800' },
  heroTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 12 },
  heroCopy: { color: colors.brandSoft, fontSize: 13, lineHeight: 19, marginTop: 5 },
  heroAction: { minHeight: 42, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, marginTop: 15, borderRadius: 8, backgroundColor: colors.brandSoft },
  heroActionText: { color: colors.brandDark, fontSize: 13, fontWeight: '700' },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  sectionLink: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  metricsRow: { flexDirection: 'row', gap: 9, marginBottom: 21 },
  metric: { flex: 1, minHeight: 92, justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 12, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  metricValue: { color: colors.text, fontSize: 23, fontWeight: '800', marginTop: 5 },
  metricLabel: { color: colors.muted, fontSize: 11, fontWeight: '600', marginTop: 2 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 16, borderRadius: 8, backgroundColor: colors.dangerSoft },
  errorText: { flex: 1, color: colors.danger, fontSize: 12, lineHeight: 17 },
  sessionPanel: { minHeight: 90, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 21, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sessionDateBlock: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.brandSoft },
  sessionInfo: { flex: 1 },
  sessionService: { color: colors.text, fontSize: 14, fontWeight: '700' },
  sessionStudent: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  sessionDate: { color: colors.muted, fontSize: 11, marginTop: 5 },
  emptySession: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, marginBottom: 21, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  emptySessionIcon: { width: 39, height: 39, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.surfaceAlt },
  emptySessionCopy: { flex: 1 },
  emptySessionTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  emptySessionText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  actionTile: { width: '48.5%', minHeight: 136, padding: 13, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  actionTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  actionIcon: { width: 37, height: 37, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.brandSoft },
  actionBadge: { position: 'absolute', top: -2, right: -1, minWidth: 21, height: 21, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 11, backgroundColor: colors.warning },
  actionBadgeText: { color: colors.surface, fontSize: 10, fontWeight: '800' },
  actionTitle: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 11 },
  actionDescription: { color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 4, paddingRight: 10 },
  actionArrow: { position: 'absolute', right: 12, bottom: 12 },
});