import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const HERO_SOFT_TEXT = '#BFE3CF';
const CARD_SHADOW = (shadows && shadows.card) || {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};

import React, { useCallback, useContext, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { appointmentsApi } from '../../api/api';
import { AuthContext } from '../../context/AuthContext';
import BottomNavigation from '../../components/BottomNavigation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const ACTIVE_STATUSES = ['scheduled', 'accepted'];

const statusOf = (appointment) =>
  String(appointment?.status || '').trim().toLowerCase();

const customerNameOf = (appointment) =>
  appointment?.customerName
  || appointment?.customer?.user?.fullName
  || appointment?.customer?.fullName
  || 'Customer';

const serviceNameOf = (appointment) =>
  (typeof appointment?.service === 'string' ? appointment.service : null)
  || appointment?.service?.serviceName
  || 'Service';

const initialsOf = (name) =>
  (name || 'Customer')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'C';

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? 'Date to be confirmed'
    : date.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
};

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : 'Time to be confirmed';
};

// Upcoming first (soonest first), then the rest most-recent first.
const sortAppointments = (list) =>
  [...list].sort((a, b) => {
    const aActive = ACTIVE_STATUSES.includes(statusOf(a));
    const bActive = ACTIVE_STATUSES.includes(statusOf(b));
    if (aActive !== bActive) return aActive ? -1 : 1;
    const aKey = `${String(a.appointmentDate || '')} ${String(a.appointmentTime || '')}`;
    const bKey = `${String(b.appointmentDate || '')} ${String(b.appointmentTime || '')}`;
    return aActive ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
  });

const AlimAppointmentsScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [completingId, setCompletingId] = useState(null);
  const completingRef = useRef(null);

  const fetchAppointments = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId) {
      setAppointments([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setLoadError('');
      // History endpoint returns every appointment for the Alim (any status)
      // with the customer name and service name flattened.
      const data = await appointmentsApi.getAlimHistory(alimId);
      setAppointments(sortAppointments(Array.isArray(data) ? data : []));
    } catch (error) {
      setLoadError(error.message || 'Could not load your appointments.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      fetchAppointments();
      return () => {};
    }, [fetchAppointments]),
  );

  const completeAppointment = (appointment) => {
    const appointmentId = appointment.appointmentId;
    if (!appointmentId || completingRef.current) return;
    Alert.alert(
      'Mark as completed?',
      `Mark the ${serviceNameOf(appointment)} appointment with ${customerNameOf(appointment)} as completed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark completed',
          onPress: async () => {
            if (completingRef.current) return;
            completingRef.current = appointmentId;
            setCompletingId(appointmentId);
            try {
              await appointmentsApi.markComplete(appointmentId);
              setAppointments((current) =>
                sortAppointments(
                  current.map((item) =>
                    item.appointmentId === appointmentId
                      ? { ...item, status: 'completed' }
                      : item,
                  ),
                ),
              );
            } catch (error) {
              Alert.alert(
                'Could not complete appointment',
                error.message || 'Please try again.',
              );
            } finally {
              completingRef.current = null;
              setCompletingId(null);
            }
          },
        },
      ],
    );
  };

  const activeCount = appointments.filter((item) =>
    ACTIVE_STATUSES.includes(statusOf(item)),
  ).length;
  const completedCount = appointments.filter(
    (item) => statusOf(item) === 'completed',
  ).length;

  const renderAppointment = ({ item }) => {
    const status = statusOf(item) || 'scheduled';
    const isActive = ACTIVE_STATUSES.includes(status);
    const completing = completingId === item.appointmentId;
    const name = customerNameOf(item);
    return (
      <View style={[styles.card, status === 'completed' && styles.completedCard]}>
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initialsOf(name)}</Text>
          </View>
          <View style={styles.cardHeaderCopy}>
            <Text style={styles.name}>{name}</Text>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{serviceNameOf(item)}</Text>
            </View>
          </View>
          <View
            style={[
              styles.statusBadge,
              status === 'completed' && styles.statusCompleted,
              (status === 'cancelled' || status === 'rejected') && styles.statusCancelled,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                status === 'completed' && styles.statusTextCompleted,
                (status === 'cancelled' || status === 'rejected') && styles.statusTextCancelled,
              ]}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="calendar-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>{formatDate(item.appointmentDate)}</Text>
        </View>
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="clock-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>{formatTime(item.appointmentTime)}</Text>
        </View>
        {isActive && (
          <TouchableOpacity
            style={[styles.completeBtn, completing && styles.completeBtnDisabled]}
            onPress={() => completeAppointment(item)}
            disabled={completing}
            accessibilityRole="button"
            accessibilityLabel={`Mark appointment with ${name} as completed`}
          >
            {completing ? (
              <ActivityIndicator size="small" color={colors.surface} />
            ) : (
              <Text style={styles.completeText}>✓ Mark completed</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
          <Text style={styles.title}>My Appointments</Text>
          <Text style={styles.subtitle}>
            {loading && appointments.length === 0
              ? 'Loading...'
              : `${activeCount} upcoming · ${completedCount} completed`}
          </Text>
        </View>
      </View>

      {loading && appointments.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.stateText}>Loading appointments...</Text>
        </View>
      ) : loadError && appointments.length === 0 ? (
        <View style={styles.centerState}>
          <Text style={styles.stateTitle}>Appointments unavailable</Text>
          <Text style={styles.stateText}>{loadError}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={fetchAppointments}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={appointments}
          renderItem={renderAppointment}
          keyExtractor={(item, index) => String(item.appointmentId ?? index)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onRefresh={fetchAppointments}
          refreshing={loading}
          ListHeaderComponent={
            loadError ? <Text style={styles.errorText}>{loadError}</Text> : null
          }
          ListEmptyComponent={
            <View style={styles.centerState}>
              <View style={styles.emptyIcon}><MaterialCommunityIcons name="calendar-blank-outline" size={30} color={colors.brand} /></View>
              <Text style={styles.stateTitle}>No appointments yet</Text>
              <Text style={styles.stateText}>
                Accepted requests will appear here as appointments.
              </Text>
            </View>
          }
        />
      )}
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

export default AlimAppointmentsScreen;


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: spacing.large },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginTop: spacing.medium, marginBottom: spacing.large, padding: spacing.large, borderRadius: radius.surface, backgroundColor: HERO, ...CARD_SHADOW },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '800', color: colors.surface, marginTop: 2 },
  subtitle: { fontSize: 12, color: HERO_SOFT_TEXT, marginTop: 2 },
  listContent: { paddingBottom: spacing.large, flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, padding: spacing.large, marginBottom: spacing.medium, ...CARD_SHADOW },
  completedCard: { backgroundColor: colors.successSoft, borderColor: BORDER_SOFT },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  cardHeaderCopy: { flex: 1, marginLeft: spacing.medium },
  avatar: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: colors.surface, fontWeight: '800', fontSize: 16 },
  name: { fontWeight: '800', fontSize: 16, color: colors.text },
  tag: { backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, marginTop: 5, alignSelf: 'flex-start' },
  tagText: { fontSize: 11, fontWeight: '700', color: colors.brand },
  statusBadge: { backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  statusCompleted: { backgroundColor: colors.successSoft, borderWidth: 1, borderColor: BORDER_SOFT },
  statusCancelled: { backgroundColor: colors.dangerSoft },
  statusText: { fontSize: 11, color: colors.brand, fontWeight: '800' },
  statusTextCompleted: { color: colors.success },
  statusTextCancelled: { color: colors.danger },
  divider: { height: 1, backgroundColor: BORDER_SOFT, marginVertical: spacing.medium },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.small, gap: spacing.medium },
  detailIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, backgroundColor: colors.successSoft },
  detailText: { fontSize: 14, color: colors.textSecondary },
  completeBtn: { backgroundColor: colors.brand, padding: 15, borderRadius: radius.control, justifyContent: 'center', alignItems: 'center', marginTop: spacing.medium, minHeight: 52 },
  completeBtnDisabled: { opacity: 0.55 },
  completeText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xlarge, marginBottom: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.brandSoft, marginBottom: spacing.large },
  stateTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: spacing.small, textAlign: 'center' },
  stateText: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: spacing.small },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 18, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.control, backgroundColor: colors.dangerSoft, overflow: 'hidden' },
  retryBtn: { marginTop: spacing.large, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
});

