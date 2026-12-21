import { colors } from '../../theme';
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
          <View style={styles.headerCopy}>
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
            <Text style={styles.statusText}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>📅</Text>
          <Text style={styles.detailText}>{formatDate(item.appointmentDate)}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>⏰</Text>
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
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <View>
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
              <Text style={styles.emptyEmoji}>📅</Text>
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
  container: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', marginVertical: 10 },
  back: { fontSize: 26, color: colors.text },
  title: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginLeft: 10 },
  subtitle: { fontSize: 12, color: colors.muted, marginLeft: 10 },
  listContent: { paddingBottom: 16, flexGrow: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
  },
  completedCard: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brandSoft,
    borderWidth: 1,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerCopy: { flex: 1, marginLeft: 10 },
  avatar: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: colors.surface, fontWeight: 'bold' },
  name: { fontWeight: '600', fontSize: 14, color: colors.text },
  tag: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 3,
    alignSelf: 'flex-start',
  },
  tagText: { fontSize: 11, color: colors.brand },
  statusBadge: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusCompleted: { backgroundColor: colors.surfaceAlt },
  statusCancelled: { backgroundColor: colors.dangerSoft },
  statusText: { fontSize: 11, color: colors.brand, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  detailIcon: { fontSize: 16, marginRight: 8 },
  detailText: { fontSize: 13, color: colors.textSecondary },
  completeBtn: {
    backgroundColor: colors.brand,
    padding: 12,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    minHeight: 44,
  },
  completeBtnDisabled: { opacity: 0.6 },
  completeText: { color: colors.surface, fontWeight: '600' },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 24,
  },
  emptyEmoji: { fontSize: 50, marginBottom: 16 },
  stateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textSecondary,
    marginBottom: 8,
    textAlign: 'center',
  },
  stateText: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 8 },
  errorText: { color: colors.danger, fontSize: 13, marginBottom: 10 },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  retryText: { color: colors.surface, fontWeight: '700' },
});
