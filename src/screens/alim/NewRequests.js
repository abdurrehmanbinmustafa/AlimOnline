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

import React, { useState, useContext, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { requestsApi } from '../../api/api';
import { AuthContext } from '../../context/AuthContext';
import BottomNavigation from '../../components/BottomNavigation';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : date.toLocaleDateString();
};

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : 'Time to be confirmed';
};

const RequestCard = ({ request, onAccept, onReject, processing }) => {
  const customerName = request.customer?.user?.fullName
    || request.customer?.fullName
    || request.customerName
    || 'Unknown Customer';
  const serviceName = (typeof request.service === 'string' ? request.service : null)
    || request.service?.serviceName
    || 'General Service';
  const initials = customerName.trim().split(/\s+/).filter(Boolean)
    .slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?';

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <View style={styles.customerInfo}>
          <Text style={styles.name}>{customerName}</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{serviceName}</Text>
          </View>
        </View>
      </View>

      {/* Divider */}
      <View style={styles.divider} />

      {/* Details */}
      <View style={styles.detailRow}>
        <View style={styles.detailIcon}><MaterialCommunityIcons name="calendar-outline" size={17} color={colors.brand} /></View>
        <Text style={styles.detailText}>
          {formatDate(request.requestedDate)}
        </Text>
      </View>

      <View style={styles.detailRow}>
        <View style={styles.detailIcon}><MaterialCommunityIcons name="clock-outline" size={17} color={colors.brand} /></View>
        <Text style={styles.detailText}>
          {formatTime(request.requestedTime)}
        </Text>
      </View>

      {request.studentAge !== null && request.studentAge !== undefined && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="account-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>Age: {request.studentAge} years</Text>
        </View>
      )}

      {request.studentPhone && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="phone-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>{request.studentPhone}</Text>
        </View>
      )}

      {request.preferredDays && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="repeat" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>Preferred days: {request.preferredDays}</Text>
        </View>
      )}

      {request.includeOtherTimes && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="clock-plus-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>Open to other available times</Text>
        </View>
      )}

      {request.notes && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="note-text-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>{request.notes}</Text>
        </View>
      )}

      {/* Buttons */}
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.acceptBtn, processing && styles.buttonDisabled]}
          onPress={() => onAccept(request.requestId)}
          disabled={processing}
          accessibilityRole="button"
          accessibilityLabel={`Accept request from ${customerName}`}
        >
          {processing ? (
            <ActivityIndicator size="small" color={colors.surface} />
          ) : (
            <>
              <Text style={styles.buttonIcon}>✓</Text>
              <Text style={styles.acceptText}>Accept</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.rejectBtn, processing && styles.buttonDisabled]}
          onPress={() => onReject(request.requestId)}
          disabled={processing}
          accessibilityRole="button"
          accessibilityLabel={`Reject request from ${customerName}`}
        >
          <Text style={styles.rejectIcon}>✗</Text>
          <Text style={styles.rejectText}>Reject</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const NewRequestsScreen = ({ navigation }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [processingId, setProcessingId] = useState(null);
  const processingRef = useRef(null);
  const { user } = useContext(AuthContext);

  const fetchRequests = useCallback(async () => {
    if (!user?.userId) {
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      setLoadError('');
      const data = await requestsApi.getRequestsForAlim(user.alimId || user.userId);
      // Filter only pending requests
      const pending = (Array.isArray(data) ? data : [])
        .filter(r => String(r.status || '').trim().toLowerCase() === 'pending');
      setRequests(pending);
    } catch (error) {
      setLoadError(error.message || 'Failed to load requests.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      fetchRequests();
      return () => {};
    }, [fetchRequests])
  );

  const handleDecision = async (requestId, status) => {
    if (!requestId || processingRef.current) return;
    processingRef.current = requestId;
    setProcessingId(requestId);
    try {
      await requestsApi.updateStatus(requestId, status);
      // Remove locally right away; a refetch confirms the server state.
      setRequests((current) => current.filter((r) => r.requestId !== requestId));
      Alert.alert('Success', status === 'Accepted' ? 'Request accepted' : 'Request rejected');
      fetchRequests();
    } catch (error) {
      Alert.alert(
        status === 'Accepted' ? 'Could not accept request' : 'Could not reject request',
        error.message || 'Please try again.',
      );
    } finally {
      processingRef.current = null;
      setProcessingId(null);
    }
  };

  const handleAccept = (requestId) => handleDecision(requestId, 'Accepted');

  const handleReject = (requestId) => {
    if (!requestId || processingRef.current) return;
    Alert.alert('Reject request?', 'The customer will see this request as rejected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: () => handleDecision(requestId, 'Rejected'),
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
        </TouchableOpacity>

        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
          <Text style={styles.title}>New Requests</Text>
          <Text style={styles.subtitle}>
            {loading ? 'Loading...' : `${requests.length} pending requests`}
          </Text>
        </View>
        {!loading && requests.length > 0 ? (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{requests.length}</Text>
          </View>
        ) : null}
      </View>

      {/* List */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl refreshing={loading} onRefresh={fetchRequests} tintColor={colors.brand} />
        )}
      >
        {loadError && !loading ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{loadError}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={fetchRequests} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {loading && requests.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Loading requests...</Text>
          </View>
        ) : requests.length === 0 && !loadError ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}><MaterialCommunityIcons name="inbox-outline" size={30} color={colors.brand} /></View>
            <Text style={styles.emptyTitle}>No Pending Requests</Text>
            <Text style={styles.emptyText}>
              You don't have any pending requests at the moment.
            </Text>
          </View>
        ) : (
          requests.map((request) => (
            <RequestCard
              key={request.requestId}
              request={request}
              onAccept={handleAccept}
              onReject={handleReject}
              processing={processingId === request.requestId}
            />
          ))
        )}
      </ScrollView>

      {/* Bottom Navigation */}
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: spacing.large },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginTop: spacing.medium, marginBottom: spacing.large, padding: spacing.large, borderRadius: radius.surface, backgroundColor: HERO, ...CARD_SHADOW },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '800', color: colors.surface, marginTop: 2 },
  subtitle: { fontSize: 12, color: HERO_SOFT_TEXT, marginTop: 2 },
  countBadge: { minWidth: 28, height: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: GOLD },
  countBadgeText: { color: colors.surface, fontSize: 13, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, padding: spacing.large, marginBottom: spacing.medium, ...CARD_SHADOW },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  customerInfo: { flex: 1, marginLeft: spacing.medium },
  avatar: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: colors.surface, fontWeight: '800', fontSize: 16 },
  name: { fontWeight: '800', fontSize: 16, color: colors.text },
  tag: { backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, marginTop: 5, alignSelf: 'flex-start' },
  tagText: { fontSize: 11, fontWeight: '700', color: colors.brand },
  divider: { height: 1, backgroundColor: BORDER_SOFT, marginVertical: spacing.medium },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.small, gap: spacing.medium },
  detailIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, backgroundColor: colors.successSoft },
  detailText: { fontSize: 14, lineHeight: 19, color: colors.textSecondary, flex: 1 },
  buttonRow: { flexDirection: 'row', marginTop: spacing.medium, gap: spacing.medium },
  acceptBtn: { flexDirection: 'row', backgroundColor: colors.brand, minHeight: 52, padding: 15, borderRadius: radius.control, flex: 1, justifyContent: 'center', alignItems: 'center' },
  buttonIcon: { fontSize: 16, color: colors.surface, marginRight: 5, fontWeight: '800' },
  rejectBtn: { flexDirection: 'row', borderWidth: 1, borderColor: colors.dangerSoft, backgroundColor: colors.dangerSoft, minHeight: 52, padding: 15, borderRadius: radius.control, flex: 1, justifyContent: 'center', alignItems: 'center' },
  rejectIcon: { fontSize: 16, color: colors.danger, marginRight: 5, fontWeight: '800' },
  acceptText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  rejectText: { color: colors.danger, fontSize: 15, fontWeight: '800' },
  buttonDisabled: { opacity: 0.55 },
  errorContainer: { alignItems: 'center', padding: spacing.xlarge, marginBottom: spacing.medium, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.dangerSoft, backgroundColor: colors.surface },
  errorText: { color: colors.danger, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  retryBtn: { marginTop: spacing.medium, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  loadingContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56 },
  loadingText: { marginTop: spacing.medium, color: colors.muted, fontSize: 14 },
  emptyContainer: { alignItems: 'center', padding: spacing.xlarge, marginBottom: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface, ...CARD_SHADOW },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.brandSoft, marginBottom: spacing.large },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: spacing.small, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
});

export default NewRequestsScreen;
