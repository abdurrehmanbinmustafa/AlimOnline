import { colors, radius, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


import React, { useCallback, useContext, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { appointmentsApi } from '../../api/api';
import { AuthContext } from '../../context/AuthContext';
import BottomNavigation from '../../components/BottomNavigation';
import {
  formatCandidateMeta,
  sortTransferCandidates,
} from '../../utils/transferEligibility';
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
  // Transfer ("shuffle") sheet state.
  const [transferFor, setTransferFor] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState('');
  const [transferringToId, setTransferringToId] = useState(null);
  const transferringRef = useRef(null);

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
              await appointmentsApi.markComplete(appointmentId, user?.alimId || user?.userId);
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

  const openTransfer = async (appointment) => {
    setTransferFor(appointment);
    setCandidates([]);
    setCandidatesError('');
    setCandidatesLoading(true);
    try {
      const data = await appointmentsApi.getTransferCandidates(appointment.appointmentId, user?.alimId || user?.userId);
      setCandidates(sortTransferCandidates(data?.candidates || data || []));
    } catch (error) {
      setCandidatesError(error.message || 'Could not load Aalims for transfer.');
    } finally {
      setCandidatesLoading(false);
    }
  };

  const closeTransfer = () => {
    if (transferringRef.current) return;
    setTransferFor(null);
    setCandidates([]);
    setCandidatesError('');
  };

  const confirmTransfer = (candidate) => {
    const appointment = transferFor;
    if (!appointment || transferringRef.current) return;
    Alert.alert(
      'Transfer appointment?',
      `Transfer the ${serviceNameOf(appointment)} appointment with ${customerNameOf(appointment)} `
        + `(${formatDate(appointment.appointmentDate)}, ${formatTime(appointment.appointmentTime)}) `
        + `to ${candidate.fullName}? The customer will see ${candidate.fullName} as their Alim.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Transfer',
          onPress: async () => {
            if (transferringRef.current) return;
            transferringRef.current = candidate.alimId;
            setTransferringToId(candidate.alimId);
            try {
              await appointmentsApi.transferAppointment(
                appointment.appointmentId,
                candidate.alimId,
                undefined,
                user?.alimId || user?.userId,
              );
              // It is the other Alim's appointment now: drop it here.
              setAppointments((current) =>
                current.filter((item) => item.appointmentId !== appointment.appointmentId));
              transferringRef.current = null;
              setTransferringToId(null);
              setTransferFor(null);
              setCandidates([]);
              Alert.alert(
                'Transferred',
                `Appointment transferred to ${candidate.fullName}.`,
              );
            } catch (error) {
              Alert.alert(
                'Could not transfer',
                error.message || 'Please try again.',
              );
            } finally {
              transferringRef.current = null;
              setTransferringToId(null);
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
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.completeBtn, styles.actionBtn, completing && styles.completeBtnDisabled]}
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
            <TouchableOpacity
              style={[styles.transferBtn, styles.actionBtn]}
              onPress={() => openTransfer(item)}
              accessibilityRole="button"
              accessibilityLabel={`Transfer appointment with ${name} to another Alim`}
            >
              <MaterialCommunityIcons name="swap-horizontal" size={18} color={colors.brand} />
              <Text style={styles.transferText}>Transfer to</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
          </TouchableOpacity>
          <Text style={styles.title}>My Appointments</Text>
        </View>
        <Text style={styles.subtitle}>
          {loading && appointments.length === 0
            ? 'Loading...'
            : `${activeCount} upcoming · ${completedCount} completed`}
        </Text>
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
          keyExtractor={(item, index) => String(item.appointmentId ?? item.id ?? item.enrollmentId ?? `item-${index}`)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onRefresh={fetchAppointments}
          refreshing={loading}
          ListHeaderComponent={
            loadError ? <Text style={styles.errorText}>{loadError}</Text> : null
          }
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Text style={styles.stateTitle}>No appointments yet</Text>
              <Text style={styles.stateText}>
                Accepted requests will appear here as appointments.
              </Text>
            </View>
          }
        />
      )}
      <Modal
        visible={Boolean(transferFor)}
        animationType="slide"
        transparent
        onRequestClose={closeTransfer}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderCopy}>
                <Text style={styles.modalTitle}>Transfer to</Text>
                <Text style={styles.modalSubtitle}>
                  {transferFor
                    ? `${serviceNameOf(transferFor)} · ${customerNameOf(transferFor)} · `
                      + `${formatDate(transferFor.appointmentDate)} · ${formatTime(transferFor.appointmentTime)}`
                    : ''}
                </Text>
                <Text style={styles.modalHint}>
                  Same-fiqh Aalims available at this time
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalClose}
                onPress={closeTransfer}
                accessibilityRole="button"
                accessibilityLabel="Close transfer list"
              >
                <MaterialCommunityIcons name="close" size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>
            {candidatesLoading ? (
              <View style={styles.modalState}>
                <ActivityIndicator size="large" color={colors.brand} />
                <Text style={styles.stateText}>Finding available Aalims...</Text>
              </View>
            ) : candidatesError ? (
              <View style={styles.modalState}>
                <Text style={styles.stateTitle}>Aalims unavailable</Text>
                <Text style={styles.stateText}>{candidatesError}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => transferFor && openTransfer(transferFor)}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : candidates.length === 0 ? (
              <View style={styles.modalState}>
                <View style={styles.emptyIcon}>
                  <MaterialCommunityIcons name="account-search-outline" size={30} color={colors.brand} />
                </View>
                <Text style={styles.stateTitle}>No Alim available to transfer</Text>
                <Text style={styles.stateText}>
                  No same-fiqh Alim is free for this service at that date and time.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {candidates.map((candidate) => {
                  const transferring = transferringToId === candidate.alimId;
                  return (
                    <TouchableOpacity
                      key={String(candidate.alimId ?? candidate.id ?? candidate.fullName ?? candidate.name)}
                      style={styles.candidateCard}
                      onPress={() => confirmTransfer(candidate)}
                      disabled={Boolean(transferringToId)}
                      accessibilityRole="button"
                      accessibilityLabel={`Transfer to ${candidate.fullName}`}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initialsOf(candidate.fullName)}</Text>
                      </View>
                      <View style={styles.candidateCopy}>
                        <Text style={styles.name}>{candidate.fullName}</Text>
                        <Text style={styles.candidateMeta}>
                          {formatCandidateMeta(candidate) || 'Available at this time'}
                        </Text>
                        {candidate.qualification ? (
                          <Text style={styles.candidateMeta}>{candidate.qualification}</Text>
                        ) : null}
                      </View>
                      {transferring ? (
                        <ActivityIndicator size="small" color={colors.brand} />
                      ) : (
                        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

export default AlimAppointmentsScreen;


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: preview.canvas, paddingHorizontal: preview.screenPaddingHorizontal },
  headerBlock: {...previewStyles.headerBlock},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  title: {...previewStyles.headerTitle},
  subtitle: {...previewStyles.headerSubtitle},
  listContent: { paddingBottom: spacing.large, flexGrow: 1 },
  card: {...previewStyles.card},
  completedCard: { backgroundColor: preview.surface },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  cardHeaderCopy: { flex: 1, minWidth: 0, marginLeft: spacing.medium },
  avatar: {...previewStyles.avatar},
  avatarText: {...previewStyles.avatarText},
  name: { fontWeight: '800', fontSize: 16, color: colors.text },
  tag: {...previewStyles.tag},
  tagText: {...previewStyles.tagText},
  statusBadge: {...previewStyles.badge},
  statusCompleted: { backgroundColor: preview.badgeBackground },
  statusCancelled: { backgroundColor: colors.dangerSoft },
  statusText: {...previewStyles.badgeText},
  statusTextCompleted: { color: colors.success },
  statusTextCancelled: { color: colors.danger },
  divider: { height: 1, backgroundColor: preview.divider, marginVertical: spacing.medium },
  detailRow: {...previewStyles.detailRow},
  detailIcon: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  detailText: {...previewStyles.detailText},
  actionRow: { flexDirection: 'row', gap: 10, marginTop: spacing.medium },
  actionBtn: { flex: 1 },
  completeBtn: {...previewStyles.primaryButton},
  completeBtnDisabled: { opacity: 0.55 },
  completeText: {...previewStyles.primaryButtonText},
  transferBtn: {...previewStyles.outlineButton, flexDirection: 'row', gap: 6},
  transferText: {...previewStyles.outlineButtonText},
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { maxHeight: '86%', backgroundColor: preview.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 24 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.medium },
  modalHeaderCopy: { flex: 1, minWidth: 0 },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text },
  modalSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  modalHint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  modalClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: preview.border },
  modalState: {...previewStyles.card, alignItems: 'center', justifyContent: 'center'},
  candidateCard: {...previewStyles.card, flexDirection: 'row', alignItems: 'center', gap: spacing.medium},
  candidateCopy: { flex: 1, minWidth: 0 },
  candidateMeta: { fontSize: 13, lineHeight: 18, color: preview.muted, marginTop: 2 },
  centerState: {...previewStyles.card, alignItems: 'center', justifyContent: 'center'},
  emptyIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: preview.canvas, marginBottom: spacing.medium },
  stateTitle: { fontSize: 16, fontWeight: '800', color: preview.text, textAlign: 'center' },
  stateText: { fontSize: 13, lineHeight: 18, color: preview.muted, textAlign: 'center', marginTop: 2 },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 18, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.control, backgroundColor: colors.dangerSoft, overflow: 'hidden' },
  retryBtn: {...previewStyles.primaryButton, marginTop: 14, alignSelf: 'stretch'},
  retryText: {...previewStyles.primaryButtonText},
});

