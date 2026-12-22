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
import { colors, radius, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';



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
        <MaterialCommunityIcons name={icon} size={19} color={colors.brand} />
      </View>
      {count > 0 && (
        <View style={styles.actionBadge}>
          <Text style={styles.actionBadgeText}>{count}</Text>
        </View>
      )}
    </View>
    <Text style={styles.actionTitle}>{title}</Text>
    <Text style={styles.actionDescription}>{description}</Text>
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
            <MaterialCommunityIcons name="arrow-right" size={18} color={preview.hero} />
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
            title="History"
            description="Completed sessions & feedback"
            icon="book-open-outline"
            onPress={() => navigation.navigate('AlimHistory')}
          />
          <ActionTile
            title="Quran attendance"
            description="Attendance & ruku progress"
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
  container: { flex: 1, backgroundColor: preview.canvas },
  scrollContent: { paddingHorizontal: preview.screenPaddingHorizontal, paddingTop: preview.screenPaddingTop, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 46, height: 46, borderRadius: radius.pill, backgroundColor: preview.canvas, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, minWidth: 0 },
  brandLabel: { color: preview.brand, fontSize: 10, fontWeight: '800' },
  title: { color: preview.text, fontSize: 18, lineHeight: 23, fontWeight: '800' },
  dateLabel: { color: preview.muted, fontSize: 11, lineHeight: 15 },
  profileButton: { width: 46, height: 46, borderRadius: radius.pill, backgroundColor: preview.canvas, alignItems: 'center', justifyContent: 'center' },
  profileInitials: { color: preview.brand, fontSize: 16, fontWeight: '800' },
  hero: { padding: 18, marginTop: 14, marginBottom: 20, borderRadius: preview.buttonRadius, backgroundColor: preview.hero },
  heroTopline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroEyebrow: { color: preview.heroSoftText, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  heroTitle: { color: preview.surface, fontSize: 21, lineHeight: 26, fontWeight: '800', marginTop: 10 },
  heroCopy: { color: preview.heroCopyText, fontSize: 13, lineHeight: 19, marginTop: 5 },
  heroAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.small, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14, borderRadius: 8, backgroundColor: preview.canvas },
  heroActionText: { color: preview.hero, fontSize: 14, fontWeight: '700' },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 9 },
  sectionTitle: { color: preview.text, fontSize: 17, fontWeight: '800' },
  sectionLinkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.small },
  sectionLink: { color: preview.brand, fontSize: 12, fontWeight: '700' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: preview.canvas },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 4 },
  metric: { width: '48.5%', minHeight: 86, padding: spacing.medium, borderRadius: preview.metricRadius, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface },
  metricIcon: { width: 20, height: 20, alignItems: 'flex-start', justifyContent: 'center' },
  metricValue: { color: preview.text, fontSize: 23, lineHeight: 28, fontWeight: '800', marginTop: 4 },
  metricLabel: { color: preview.muted, fontSize: 11, fontWeight: '600' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, padding: spacing.medium, marginTop: spacing.medium, borderRadius: preview.cardRadius, borderWidth: 1, borderColor: colors.dangerSoft, backgroundColor: colors.dangerSoft },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 18 },
  sessionPanel: {...previewStyles.card, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginBottom: 0},
  sessionDateBlock: { width: 46, height: 46, justifyContent: 'center', alignItems: 'center', borderRadius: radius.pill, backgroundColor: preview.canvas },
  sessionInfo: { flex: 1 },
  sessionService: { color: preview.text, fontSize: 16, fontWeight: '800' },
  sessionStudent: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  sessionDate: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  emptySession: {...previewStyles.card, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginBottom: 0},
  emptySessionIcon: { width: 46, height: 46, justifyContent: 'center', alignItems: 'center', borderRadius: radius.pill, backgroundColor: preview.canvas },
  emptySessionCopy: { flex: 1 },
  emptySessionTitle: { color: preview.text, fontSize: 16, fontWeight: '800' },
  emptySessionText: { color: preview.muted, fontSize: 13, lineHeight: 18 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  actionTile: { width: '48.5%', minHeight: 118, padding: 13, borderRadius: preview.tileRadius, borderWidth: 1, borderColor: preview.border, backgroundColor: preview.surface, position: 'relative' },
  actionTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  actionIcon: { width: 37, height: 37, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: preview.canvas },
  actionBadge: { position: 'absolute', top: 10, right: 10, minWidth: 21, height: 21, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 11, backgroundColor: preview.gold },
  actionBadgeText: { color: preview.surface, fontSize: 10, fontWeight: '800' },
  actionTitle: { color: preview.text, fontSize: 13, fontWeight: '800', marginTop: 10 },
  actionDescription: { color: preview.muted, fontSize: 11, lineHeight: 15, marginTop: 3 },
});

