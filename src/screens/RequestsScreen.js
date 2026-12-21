import { colors } from '../theme';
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

  const getStatusColor = (status) => {
    const value = (status || 'pending').toString().toLowerCase();
    if (value === 'rejected') return colors.danger;
    if (value === 'accepted') return colors.brand;
    return colors.warning;
  };

  useFocusEffect(
    React.useCallback(() => {
      fetchRequests();
      return () => {};
    }, [fetchRequests])
  );

  const handleStatusUpdate = async (requestId, status) => {
    try {
      await requestsApi.updateStatus(requestId, status);
      Alert.alert('Success', `Request ${status.toLowerCase()}`);
      fetchRequests(); // Refresh the list
    } catch (error) {
      Alert.alert('Error', 'Failed to update request status');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      
      <View style={styles.header}>
        <Text style={styles.title}>New Requests</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Loading requests...</Text>
          </View>
        ) : requests.length === 0 ? (
          <View style={styles.content}>
            <Text style={styles.message}>No pending requests at this time.</Text>
          </View>
        ) : (
          <View style={styles.requestsList}>
            {requests.map((request) => {
              const requestId = request.requestId ?? request.id;
              const statusValue = (request.status || 'pending').toString().toLowerCase();
              const customerName = request.customer?.user?.fullName || request.customerName || 'Customer';
              const serviceType = request.service?.serviceName || request.serviceType || 'Service';
              const requestedDate = request.requestedDate || request.preferredDateTime;
              const requestedTime = request.requestedTime || '00:00';

              return (
                <View key={requestId} style={styles.requestCard}>
                  <View style={styles.requestHeader}>
                    <Text style={styles.customerName}>{customerName}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(request.status) }]}>
                      <Text style={styles.statusText}>{getStatusLabel(request.status)}</Text>
                    </View>
                  </View>

                  <Text style={styles.serviceType}>{serviceType}</Text>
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
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    backgroundColor: colors.surface,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.brand,
  },
  backText: {
    fontSize: 16,
    color: colors.brand,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  message: {
    fontSize: 16,
    color: colors.muted,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: colors.muted,
  },
  requestsList: {
    padding: 20,
  },
  requestCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 16,
    marginBottom: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  statusBadge: {
    backgroundColor: colors.warning,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '600',
  },
  serviceType: {
    fontSize: 14,
    color: colors.brand,
    fontWeight: '500',
    marginBottom: 4,
  },
  dateTime: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 2,
  },
  location: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  acceptButton: {
    backgroundColor: colors.brand,
  },
  rejectButton: {
    backgroundColor: colors.danger,
  },
  acceptButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
  },
  rejectButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default RequestsScreen;