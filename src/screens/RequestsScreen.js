import { colors, radius, spacing } from '../theme';
const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#C9A227';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';
const CARD_SHADOW = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
};

import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { requestsApi } from '../api/api';
import BottomNavigation from '../components/BottomNavigation';

const RequestsScreen = ({ navigation }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useContext(AuthContext);

  const fetchRequests = React.useCallback(async () => {
    if (!user?.userId) { setLoading(false); return; }

    try {
      setLoading(true);
      let data = [];

      if (user.role?.toLowerCase() === 'alim') {
        data = await requestsApi.getRequestsForAlim(user.alimId || user.userId);
      } else {
        const customerId = user.customerId || user.userId;
        data = await requestsApi.getRequestsForCustomer(customerId);
      }

      setRequests(data || []);
    } catch (error) {
      Alert.alert('Error', 'Failed to load requests');
      console.error('Error fetching requests:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const getStatusLabel = (status) => {
    const value = (status || 'pending').toString();
    return value.charAt(0).toUpperCase() + value.slice(1);
  };

  const getStatusBadgeStyle = (status) => {
    const value = (status || 'pending').toString().toLowerCase();
    if (value === 'rejected') {
      return { backgroundColor: colors.dangerSoft, color: colors.danger };
    }
    if (value === 'accepted') {
      return { backgroundColor: colors.brandSoft, color: HERO };
    }
    if (value === 'completed') {
      return { backgroundColor: colors.successSoft, color: colors.success };
    }
    return { backgroundColor: colors.warningSoft, color: colors.warning };
  };

  useFocusEffect(
    React.useCallback(() => {
      fetchRequests();
      return () => {};
    }, [fetchRequests])
  );

  const handleStatusUpdate = async (requestId, status) => {
    try {
      await requestsApi.updateStatus(requestId, status, { alimId: user?.alimId || user?.userId });
      Alert.alert('Success', `Request ${status.toLowerCase()}`);
      fetchRequests(); // Refresh the list
    } catch (error) {
      Alert.alert('Error', 'Failed to update request status');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>New Requests</Text>
          <Text style={styles.subtitle}>Track your service requests</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Loading requests...</Text>
          </View>
        ) : requests.length === 0 ? (
          <View style={styles.content}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>📬</Text>
            </View>
            <Text style={styles.emptyTitle}>No requests yet</Text>
            <Text style={styles.message}>No pending requests at this time.</Text>
          </View>
        ) : (
          <View style={styles.requestsList}>
            {requests.map((request, index) => {
              const requestId = request.requestId ?? request.id;
              const statusValue = (request.status || 'pending').toString().toLowerCase();
              const customerName = request.customer?.user?.fullName || request.customerName || 'Customer';
              const serviceType = request.service?.serviceName || request.serviceType || 'Service';
              const requestedDate = request.requestedDate || request.preferredDateTime;
              const requestedTime = request.requestedTime || '00:00';

              return (
                <View key={String(requestId ?? `request-${request.customerId ?? index}-${index}`)} style={styles.requestCard}>
                  <View style={styles.requestHeader}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {customerName
                          .split(' ')
                          .filter(part => part)
                          .map(part => part[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)}
                      </Text>
                    </View>
                    <Text style={styles.customerName}>{customerName}</Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: getStatusBadgeStyle(request.status).backgroundColor },
                      ]}>
                      <Text
                        style={[
                          styles.statusText,
                          { color: getStatusBadgeStyle(request.status).color },
                        ]}>
                        {getStatusLabel(request.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.serviceBadge}>
                    <Text style={styles.serviceType}>{serviceType}</Text>
                  </View>
                  <Text style={styles.dateTime}>
                    {requestedDate ? new Date(requestedDate).toLocaleDateString() : 'Date not set'}
                    {requestedTime ? ` at ${requestedTime}` : ''}
                  </Text>

                  <Text style={styles.description}>
                    {request.description || 'No extra details provided.'}
                  </Text>

                  {user?.role?.toLowerCase() === 'alim' && statusValue === 'pending' && (
                    <View style={styles.actions}>
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.acceptButton]}
                        onPress={() => handleStatusUpdate(requestId, 'Accepted')}
                      >
                        <Text style={styles.acceptButtonText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.rejectButton]}
                        onPress={() => handleStatusUpdate(requestId, 'Rejected')}
                      >
                        <Text style={styles.rejectButtonText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.medium,
    backgroundColor: HERO, paddingHorizontal: spacing.large,
    paddingTop: spacing.large, paddingBottom: spacing.xlarge,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  backButton: {
    width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  backText: { fontSize: 28, lineHeight: 30, color: colors.surface, fontWeight: '600' },
  headerCopy: { flex: 1 },
  title: { fontSize: 19, fontWeight: '800', color: colors.surface },
  subtitle: { fontSize: 12, color: GOLD, fontWeight: '700', marginTop: 3 },
  content: {
    margin: spacing.large, padding: spacing.xlarge, justifyContent: 'center',
    alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  emptyIconCircle: {
    width: 58, height: 58, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.medium,
  },
  emptyIcon: { fontSize: 25 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 6 },
  message: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 },
  loadingContainer: {
    margin: spacing.large, padding: spacing.xlarge, justifyContent: 'center',
    alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.surface,
    borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  loadingText: { marginTop: spacing.medium, fontSize: 14, fontWeight: '700', color: colors.muted },
  requestsList: { padding: spacing.large },
  requestCard: {
    backgroundColor: colors.surface, borderRadius: radius.surface, padding: spacing.large,
    marginBottom: spacing.medium, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  requestHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: {
    width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    borderWidth: 1, borderColor: BORDER_SOFT, alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: HERO, fontSize: 14, fontWeight: '800' },
  customerName: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.text },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  statusText: { fontSize: 11, fontWeight: '800' },
  serviceBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, marginBottom: 9,
  },
  serviceType: { fontSize: 12, color: HERO, fontWeight: '800' },
  dateTime: { fontSize: 13, color: colors.textSecondary, fontWeight: '600', marginBottom: 6 },
  location: { fontSize: 13, color: colors.muted, marginBottom: 8 },
  description: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: spacing.medium },
  actions: { flexDirection: 'row', gap: 10 },
  actionButton: {
    flex: 1, minHeight: 52, padding: 15, borderRadius: radius.control,
    alignItems: 'center', justifyContent: 'center',
  },
  acceptButton: { backgroundColor: colors.brand },
  rejectButton: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.dangerSoft,
  },
  acceptButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  rejectButtonText: { color: colors.danger, fontSize: 14, fontWeight: '800' },
});

export default RequestsScreen;