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

  const openTransfer = async (appointment) => {
    setTransferFor(appointment);
    setCandidates([]);
    setCandidatesError('');
    setCandidatesLoading(true);
    try {
      const data = await appointmentsApi.getTransferCandidates(appointment.appointmentId);
      setCandidates(sortTransferCandidates(data?.candidates || []));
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
                      key={String(candidate.alimId)}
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
  actionRow: { flexDirection: 'row', gap: spacing.medium, marginTop: spacing.medium },
  actionBtn: { flex: 1 },
  completeBtn: { backgroundColor: colors.brand, padding: 15, borderRadius: radius.control, justifyContent: 'center', alignItems: 'center', minHeight: 52 },
  completeBtnDisabled: { opacity: 0.55 },
  completeText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  transferBtn: { flexDirection: 'row', gap: 6, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: BORDER_SOFT, padding: 15, borderRadius: radius.control, justifyContent: 'center', alignItems: 'center', minHeight: 52 },
  transferText: { color: colors.brand, fontSize: 15, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { maxHeight: '82%', backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.large },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.medium },
  modalHeaderCopy: { flex: 1, minWidth: 0 },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text },
  modalSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  modalHint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  modalClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: BORDER_SOFT },
  modalState: { alignItems: 'center', justifyContent: 'center', padding: spacing.xlarge, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  candidateCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, padding: spacing.large, marginBottom: spacing.medium, minHeight: 72, ...CARD_SHADOW },
  candidateCopy: { flex: 1, minWidth: 0 },
  candidateMeta: { fontSize: 12, lineHeight: 17, color: colors.muted, marginTop: 2 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xlarge, marginBottom: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.brandSoft, marginBottom: spacing.large },
  stateTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: spacing.small, textAlign: 'center' },
  stateText: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: spacing.small },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 18, marginBottom: spacing.medium, padding: spacing.medium, borderRadius: radius.control, backgroundColor: colors.dangerSoft, overflow: 'hidden' },
  retryBtn: { marginTop: spacing.large, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
});

