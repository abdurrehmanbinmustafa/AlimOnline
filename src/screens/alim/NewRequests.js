import { colors, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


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
import CourseTypeBadges from '../../components/CourseTypeBadges';

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : date.toLocaleDateString();
};

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : 'Time to be confirmed';
};

const RequestCard = ({ request, onAccept, onReject, processing, navigation }) => {
  const isQuran = Number(request.serviceId) === 1001 || !!request.childId;
  const customerName = (isQuran && request.studentName)
    || request.customer?.user?.fullName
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

      {isQuran && request.parentName && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="account-group-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>Parent: {request.parentName}</Text>
        </View>
      )}

      {request.studentAge !== null && request.studentAge !== undefined && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="account-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>Age: {request.studentAge} years{request.studentGender ? ` · ${request.studentGender}` : ''}</Text>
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

      {isQuran ? (
        <CourseTypeBadges courseTypes={request.courseTypes} customCourse={request.customCourse} label="Parent wants" />
      ) : null}

      {request.notes && (
        <View style={styles.detailRow}>
          <View style={styles.detailIcon}><MaterialCommunityIcons name="note-text-outline" size={17} color={colors.brand} /></View>
          <Text style={styles.detailText}>{request.notes}</Text>
        </View>
      )}

      {isQuran && (request.parentId || request.customerId) && navigation && (
        <TouchableOpacity
          style={[styles.rejectBtn, { marginTop: 12 }]}
          accessibilityRole="button"
          onPress={() => navigation.navigate('AlimParentProfile', {
            parentId: request.parentId || request.customerId,
            parentName: request.parentName,
          })}>
          <Text style={styles.rejectText}>Open parent profile (all children)</Text>
        </TouchableOpacity>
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
            <Text style={styles.acceptText}>Accept</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.rejectBtn, processing && styles.buttonDisabled]}
          onPress={() => onReject(request.requestId)}
          disabled={processing}
          accessibilityRole="button"
          accessibilityLabel={`Reject request from ${customerName}`}
        >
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
      await requestsApi.updateStatus(requestId, status, requests.find((r) => r.requestId === requestId) || { alimId: user?.alimId || user?.userId });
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
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="chevron-left" size={28} color={preview.text} />
          </TouchableOpacity>
          <Text style={styles.title}>New Requests</Text>
        </View>
        <Text style={styles.subtitle}>
          {loading ? 'Loading...' : `${requests.length} pending requests`}
        </Text>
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
            <Text style={styles.emptyTitle}>No Pending Requests</Text>
            <Text style={styles.emptyText}>
              You don't have any pending requests at the moment.
            </Text>
          </View>
        ) : (
          requests.map((request, index) => (
            <RequestCard
              key={`${request.isQuranEnrollment ? 'quran' : 'service'}-${request.requestId ?? request.id ?? index}`} 
              request={request}
              onAccept={handleAccept}
              onReject={handleReject}
              processing={processingId === request.requestId}
              navigation={navigation}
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
  container: { flex: 1, backgroundColor: preview.canvas, paddingHorizontal: preview.screenPaddingHorizontal },
  headerBlock: {...previewStyles.headerBlock},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  title: {...previewStyles.headerTitle},
  subtitle: {...previewStyles.headerSubtitle},
  card: {...previewStyles.card},
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  customerInfo: { flex: 1, minWidth: 0, marginLeft: spacing.medium },
  avatar: {...previewStyles.avatar},
  avatarText: {...previewStyles.avatarText},
  name: { fontWeight: '800', fontSize: 16, color: colors.text },
  tag: {...previewStyles.tag},
  tagText: {...previewStyles.tagText},
  divider: { height: 1, backgroundColor: preview.divider, marginVertical: spacing.medium },
  detailRow: {...previewStyles.detailRow},
  detailIcon: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  detailText: {...previewStyles.detailText},
  buttonRow: { flexDirection: 'row', marginTop: spacing.medium, gap: 10 },
  acceptBtn: {...previewStyles.primaryButton, flex: 1},
  rejectBtn: {...previewStyles.rejectButton, flex: 1},
  acceptText: {...previewStyles.primaryButtonText},
  rejectText: {...previewStyles.rejectButtonText},
  buttonDisabled: { opacity: 0.55 },
  errorContainer: {...previewStyles.card, alignItems: 'center'},
  errorText: { color: colors.danger, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  retryBtn: {...previewStyles.primaryButton, marginTop: 14, alignSelf: 'stretch'},
  retryText: {...previewStyles.primaryButtonText},
  loadingContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56 },
  loadingText: { marginTop: spacing.medium, color: colors.muted, fontSize: 14 },
  emptyContainer: {...previewStyles.card, alignItems: 'center'},
  emptyTitle: { fontSize: 16, fontWeight: '800', color: preview.text, textAlign: 'center' },
  emptyText: { fontSize: 13, lineHeight: 18, color: preview.muted, textAlign: 'center', marginTop: 2 },
});

export default NewRequestsScreen;
