import { colors } from '../../theme';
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
        <Text style={styles.detailIcon}>📅</Text>
        <Text style={styles.detailText}>
          {formatDate(request.requestedDate)}
        </Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>⏰</Text>
        <Text style={styles.detailText}>
          {formatTime(request.requestedTime)}
        </Text>
      </View>

      {request.studentAge !== null && request.studentAge !== undefined && (
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>Age</Text>
          <Text style={styles.detailText}>{request.studentAge} years</Text>
        </View>
      )}

      {request.studentPhone && (
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>☎</Text>
          <Text style={styles.detailText}>{request.studentPhone}</Text>
        </View>
      )}

      {request.preferredDays && (
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>↻</Text>
          <Text style={styles.detailText}>Preferred days: {request.preferredDays}</Text>
        </View>
      )}

      {request.includeOtherTimes && (
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>◷</Text>
          <Text style={styles.detailText}>Open to other available times</Text>
        </View>
      )}

      {request.notes && (
        <View style={styles.detailRow}>
          <Text style={styles.detailIcon}>📝</Text>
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
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.title}>New Requests</Text>
          <Text style={styles.subtitle}>
            {loading ? 'Loading...' : `${requests.length} pending requests`}
          </Text>
        </View>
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
            <Text style={styles.emptyEmoji}>📬</Text>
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
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: 16,
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 10,
  },

  back: {
    fontSize: 26,
    color: colors.text,
  },

  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },

  subtitle: {
    fontSize: 12,
    color: colors.muted,
    marginLeft: 10,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  customerInfo: {
    marginLeft: 10,
  },

  avatar: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },

  avatarText: {
    color: colors.surface,
    fontWeight: 'bold',
    fontSize: 16,
  },

  name: {
    fontWeight: '600',
    fontSize: 14,
  },

  tag: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 3,
    alignSelf: 'flex-start',
  },

  tagText: {
    fontSize: 11,
    color: colors.brand,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 10,
  },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },

  detailIcon: {
    fontSize: 16,
    marginRight: 8,
    width: 30,
  },

  detailText: {
    fontSize: 13,
    color: colors.textSecondary,
    flex: 1,
  },

  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 12,
  },

  acceptBtn: {
    flexDirection: 'row',
    backgroundColor: colors.brand,
    padding: 10,
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonIcon: {
    fontSize: 16,
    color: colors.surface,
    marginRight: 5,
  },

  rejectBtn: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.dangerSoft,
    padding: 10,
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  rejectIcon: {
    fontSize: 16,
    color: colors.danger,
    marginRight: 5,
  },

  acceptText: {
    color: colors.surface,
    marginLeft: 5,
    fontWeight: '500',
  },

  rejectText: {
    color: colors.danger,
    marginLeft: 5,
    fontWeight: '500',
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  errorContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },

  errorText: {
    color: colors.danger,
    fontSize: 14,
    textAlign: 'center',
  },

  retryBtn: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },

  retryText: {
    color: colors.surface,
    fontWeight: '700',
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },

  loadingText: {
    marginTop: 10,
    color: colors.muted,
  },

  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 50,
  },

  emptyEmoji: {
    fontSize: 50,
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textSecondary,
    marginBottom: 8,
  },

  emptyText: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },

  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderRadius: 20,
    marginBottom: 10,
    marginTop: 10,
  },

  navItem: {
    alignItems: 'center',
    padding: 8,
  },

  navItemActive: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    padding: 8,
    borderRadius: 10,
  },

  navEmoji: {
    fontSize: 20,
    marginBottom: 4,
    color: colors.muted,
  },

  activeEmoji: {
    fontSize: 20,
    marginBottom: 4,
    color: colors.brand,
  },

  navText: {
    fontSize: 11,
    color: colors.muted,
  },

  activeText: {
    fontSize: 11,
    color: colors.brand,
  },
});

export default NewRequestsScreen;