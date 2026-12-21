import { colors } from '../theme';
import React, { useState, useContext, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { appointmentsApi, favoritesApi, ratingsApi, requestsApi } from '../api/api';
import BottomNavigation from '../components/BottomNavigation';

const MyAppointments = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('All');
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ratingAppointment, setRatingAppointment] = useState(null);
  const [feedbackAppointment, setFeedbackAppointment] = useState(null);
  const [selectedRating, setSelectedRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const { user } = useContext(AuthContext);
  const tabs = ['All', 'Scheduled', 'Completed', 'Rejected'];

  const fetchAppointments = useCallback(async () => {
    if (!user?.userId) {
      console.log('No user ID available');
      return;
    }

    try {
      setLoading(true);
      console.log('Fetching appointments for user:', user.userId);
      
      // For customers, fetch customer history
      // For alims, fetch alim history
      let data;
      if (user.role && user.role.toLowerCase() === 'alim' && user.alimId) {
        console.log('Fetching alim history for alimId:', user.alimId);
        data = await appointmentsApi.getAlimHistory(user.alimId);
      } else {
        const customerId = user.customerId || user.userId;
        console.log('Fetching customer history for customerId:', customerId);
        const [historyData, requestData] = await Promise.all([
          appointmentsApi.getCustomerHistory(customerId),
          requestsApi.getRequestsForCustomer(customerId),
        ]);

        const rejectedRequests = (requestData || [])
          .filter((request) => (request.status || '').toLowerCase() === 'rejected')
          .map((request) => ({
            appointmentId: request.requestId || request.id,
            status: 'rejected',
            service: request.service?.serviceName || request.serviceType || 'Service',
            alimName: request.alim?.user?.fullName || request.alimName || 'Alim',
            alimCity: request.alim?.user?.city || request.alimCity || 'Location',
            alimFiqh: request.alim?.selectedFiqh || request.alimFiqh || '',
            appointmentDate: request.requestedDate || request.preferredDateTime || new Date().toISOString(),
            appointmentTime: request.requestedTime || 'N/A',
            isRequest: true,
          }));

        data = [...(historyData || []), ...rejectedRequests];
      }

      console.log('Appointments fetched:', data);
      setAppointments(data || []);
    } catch (error) {
      Alert.alert('Error', 'Failed to load appointment history');
      console.error('Error fetching appointments:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAppointments();
  }, [fetchAppointments]);

  useFocusEffect(
    useCallback(() => {
      setActiveTab('All');
      fetchAppointments();
      return () => {};
    }, [fetchAppointments])
  );

  const filteredAppointments = appointments.filter(appointment => {
    if (activeTab === 'All') return true;
    const status = appointment.status?.toLowerCase();
    if (activeTab === 'Scheduled') return status === 'scheduled' || status === 'accepted';
    if (activeTab === 'Rejected') return status === 'rejected';
    return status === activeTab.toLowerCase();
  });

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'scheduled':
      case 'accepted': return colors.brand;
      case 'completed': return colors.muted;
      case 'pending': return colors.warning;
      case 'cancelled':
      case 'rejected': return colors.danger;
      default: return colors.muted;
    }
  };

  const handleComplete = async (appointmentId) => {
    try {
      await appointmentsApi.markComplete(appointmentId);
      Alert.alert('Success', 'Appointment marked as completed');
      fetchAppointments(); // Refresh the list
    } catch (error) {
      Alert.alert('Error', 'Failed to complete appointment');
    }
  };

  const toggleFavorite = async (appointment) => {
    const customerId = user?.customerId || user?.userId;
    try {
      if (appointment.isFavorite) {
        await favoritesApi.remove(customerId, appointment.alimId);
      } else {
        await favoritesApi.add(customerId, appointment.alimId);
      }
      setAppointments((current) => current.map((item) => (
        item.alimId === appointment.alimId
          ? { ...item, isFavorite: !appointment.isFavorite }
          : item
      )));
    } catch (error) {
      Alert.alert('Favorites unavailable', error.message || 'Could not update favorites.');
    }
  };

  const submitRating = async () => {
    const customerId = user?.customerId || user?.userId;
    if (!ratingAppointment || !customerId) return;

    try {
      setSavingRating(true);
      await ratingsApi.create({
        appointmentId: ratingAppointment.appointmentId,
        customerId,
        rating: selectedRating,
        review: reviewText.trim() || null,
      });
      setRatingAppointment(null);
      setReviewText('');
      await fetchAppointments();
    } catch (error) {
      Alert.alert('Rating unavailable', error.message || 'Could not submit your rating.');
    } finally {
      setSavingRating(false);
    }
  };

  const openFeedback = (appointment) => setFeedbackAppointment(appointment);

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => navigation.navigate('Home', { screen: 'Home' })}
        >
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.title}>My Appointments</Text>
          <Text style={styles.subtitle}>
            Track and manage your bookings
          </Text>
        </View>
      </View>

      {/* TABS */}
      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <TouchableOpacity
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[styles.tab, active && styles.activeTab]}
            >
              <Text style={[styles.tabText, active && styles.activeTabText]}>
                {tab}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Loading appointment history...</Text>
          </View>
        ) : filteredAppointments.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📅</Text>

            <Text style={styles.emptyTitle}>
              {activeTab === 'All' ? 'No Appointments Yet' : `No ${activeTab} Appointments`}
            </Text>

            <Text style={styles.emptyText}>
              {activeTab === 'All' 
                ? "You haven't booked any service yet.\nTap on a service from home screen to get started."
                : `No appointments with ${activeTab.toLowerCase()} status.`
              }
            </Text>

            {activeTab === 'All' && (
              <TouchableOpacity
                style={styles.bookButton}
                onPress={() => navigation.navigate('Home')}
              >
                <Text style={styles.bookButtonText}>
                  Book a Service
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.appointmentsList}>
            {filteredAppointments.map((appointment, index) => (
              <View key={appointment.appointmentId || index} style={styles.appointmentCard}>
                <View style={styles.appointmentHeader}>
                  <View style={styles.appointmentInfo}>
                    {user?.role?.toLowerCase() === 'alim' ? (
                      <>
                        <Text style={styles.customerName}>{appointment.customerName || 'Customer'}</Text>
                        <Text style={styles.customerDetail}>{appointment.customerCity}</Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.customerName}>{appointment.alimName || 'Alim'}</Text>
                        <Text style={styles.customerDetail}>📍 {appointment.alimCity} • {appointment.alimFiqh}</Text>
                      </>
                    )}
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(appointment.status) }]}>
                    <Text style={styles.statusText}>{appointment.status || 'pending'}</Text>
                  </View>
                </View>

                <View style={styles.appointmentDetails}>
                  <Text style={styles.serviceType}>🎯 {appointment.service || 'Service'}</Text>
                  <Text style={styles.dateTime}>
                    📅 {appointment.appointmentDate ? new Date(appointment.appointmentDate).toLocaleDateString() : 'N/A'} at {appointment.appointmentTime || 'N/A'}
                  </Text>
                </View>

                {user?.role?.toLowerCase() !== 'alim' && !appointment.isRequest && appointment.alimId && (
                  <View style={styles.customerActions}>
                    <TouchableOpacity
                      style={styles.favoriteAction}
                      onPress={() => toggleFavorite(appointment)}
                    >
                      <Text style={styles.favoriteActionText}>
                        {appointment.isFavorite ? '♥ Remove favorite' : '♡ Add to favorites'}
                      </Text>
                    </TouchableOpacity>
                    {appointment.status?.toLowerCase() === 'completed' && (
                      <View style={styles.feedbackActions}>
                        {appointment.alimRating ? (
                          <View style={styles.savedReview}>
                            <Text style={styles.savedRating}>You rated {'★'.repeat(appointment.alimRating)}</Text>
                            {appointment.feedback && <Text style={styles.savedReviewText}>{appointment.feedback}</Text>}
                          </View>
                        ) : (
                          <TouchableOpacity
                            style={styles.rateAction}
                            onPress={() => {
                              setSelectedRating(5);
                              setReviewText('');
                              setRatingAppointment(appointment);
                            }}
                          >
                            <Text style={styles.rateActionText}>Rate Alim</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity style={styles.viewFeedbackAction} onPress={() => openFeedback(appointment)}>
                          <Text style={styles.viewFeedbackText}>View feedback</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}

                {(appointment.status?.toLowerCase() === 'scheduled' || appointment.status?.toLowerCase() === 'accepted') && user?.role?.toLowerCase() === 'alim' && (
                  <TouchableOpacity 
                    style={[styles.actionButton, styles.completeButton]}
                    onPress={() => handleComplete(appointment.appointmentId)}
                  >
                    <Text style={styles.completeButtonText}>Mark Complete</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <BottomNavigation navigation={navigation} />
      <Modal
        visible={Boolean(ratingAppointment)}
        transparent
        animationType="fade"
        onRequestClose={() => setRatingAppointment(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.ratingModal}>
            <Text style={styles.ratingTitle}>Rate {ratingAppointment?.alimName || 'your Alim'}</Text>
            <Text style={styles.ratingSubtitle}>How was your completed service?</Text>
            <View style={styles.ratingStars}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <TouchableOpacity key={rating} onPress={() => setSelectedRating(rating)}>
                  <Text style={[styles.ratingStar, rating <= selectedRating && styles.ratingStarSelected]}>★</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.reviewInput}
              placeholder="Write a review (optional)"
              placeholderTextColor={colors.muted}
              value={reviewText}
              onChangeText={setReviewText}
              multiline
              maxLength={500}
            />
            <View style={styles.ratingModalActions}>
              <TouchableOpacity onPress={() => setRatingAppointment(null)} disabled={savingRating}>
                <Text style={styles.cancelRating}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitRating} disabled={savingRating}>
                <Text style={styles.submitRating}>{savingRating ? 'Saving...' : 'Submit rating'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={Boolean(feedbackAppointment)}
        transparent
        animationType="fade"
        onRequestClose={() => setFeedbackAppointment(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.feedbackReadModal}>
            <Text style={styles.ratingTitle}>Appointment feedback</Text>
            <Text style={styles.ratingSubtitle}>
              {feedbackAppointment?.service || 'Completed service'} · {feedbackAppointment?.alimName || 'Alim'}
            </Text>
            <ScrollView style={styles.feedbackReadContent}>
              <Text style={styles.feedbackSectionTitle}>Your feedback for the Alim</Text>
              <Text style={styles.feedbackReadStars}>
                {feedbackAppointment?.alimRating
                  ? `${'★'.repeat(feedbackAppointment.alimRating)}${'☆'.repeat(5 - feedbackAppointment.alimRating)}`
                  : 'Not submitted'}
              </Text>
              <Text style={styles.feedbackReadText}>
                {feedbackAppointment?.feedback?.trim() || 'You did not add a written review.'}
              </Text>

              <View style={styles.feedbackDivider} />

              <Text style={styles.feedbackSectionTitle}>Feedback from the Alim</Text>
              <Text style={styles.feedbackReadStars}>
                {feedbackAppointment?.alimFeedbackRating
                  ? `${'★'.repeat(feedbackAppointment.alimFeedbackRating)}${'☆'.repeat(5 - feedbackAppointment.alimFeedbackRating)}`
                  : 'Not submitted yet'}
              </Text>
              <Text style={styles.feedbackReadText}>
                {feedbackAppointment?.alimFeedback?.trim() || 'Your Alim has not left written feedback for this appointment yet.'}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.closeFeedbackButton} onPress={() => setFeedbackAppointment(null)}>
              <Text style={styles.submitRating}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default MyAppointments;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
    paddingTop: 40, // ✅ important (replacement of SafeArea)
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 10,
    backgroundColor: colors.surface,
    paddingVertical: 10,
  },

  back: {
    fontSize: 28,
    color: colors.text,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },

  subtitle: {
    fontSize: 13,
    color: colors.muted,
  },

  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 15,
    marginTop: 15,
    gap: 8,
  },

  tab: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.border,
  },

  activeTab: {
    backgroundColor: colors.brand,
  },

  tabText: {
    fontSize: 13,
    color: colors.textSecondary,
  },

  activeTabText: {
    color: colors.surface,
    fontWeight: '600',
  },

  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 120,
    paddingHorizontal: 40,
  },

  emptyIcon: {
    fontSize: 70,
    marginBottom: 20,
  },

  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
  },

  emptyText: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 30,
  },

  bookButton: {
    backgroundColor: colors.brand,
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 25,
  },

  bookButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '600',
  },

  appointmentsList: {
    padding: 20,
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

  appointmentCard: {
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

  appointmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },

  appointmentInfo: {
    flex: 1,
  },

  customerName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },

  customerDetail: {
    fontSize: 13,
    color: colors.muted,
  },

  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  statusText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'capitalize',
  },

  appointmentDetails: {
    marginBottom: 12,
  },

  serviceType: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.brand,
    marginBottom: 6,
  },

  dateTime: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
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

  completeButton: {
    backgroundColor: colors.brand,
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

  completeButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
  },

  customerActions: {
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  feedbackActions: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },

  favoriteAction: {
    minHeight: 38,
    justifyContent: 'center',
  },

  favoriteActionText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },

  rateAction: {
    flex: 1,
    minHeight: 38,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: colors.brandSoft,
  },

  rateActionText: {
    color: colors.brand,
    fontSize: 13,
    fontWeight: '600',
  },
  viewFeedbackAction: { flex: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 6, backgroundColor: colors.surface },
  viewFeedbackText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },

  savedRating: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '600',
  },

  savedReview: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 4,
  },

  savedReviewText: {
    maxWidth: 220,
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'right',
  },

  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },

  ratingModal: {
    backgroundColor: colors.surface,
    padding: 22,
    borderRadius: 10,
  },
  feedbackReadModal: { maxHeight: '82%', backgroundColor: colors.surface, padding: 22, borderRadius: 10 },
  feedbackReadContent: { maxHeight: 420, marginTop: 12 },
  feedbackSectionTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 12 },
  feedbackReadStars: { color: colors.warning, fontSize: 20, marginTop: 7 },
  feedbackReadText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 7 },
  feedbackDivider: { height: 1, backgroundColor: colors.border, marginTop: 16 },
  closeFeedbackButton: { alignSelf: 'flex-end', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, marginTop: 8 },

  ratingTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },

  ratingSubtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 6,
  },

  ratingStars: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 24,
  },

  ratingStar: {
    color: colors.border,
    fontSize: 34,
  },

  ratingStarSelected: {
    color: colors.warning,
  },

  reviewInput: {
    minHeight: 82,
    marginBottom: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    color: colors.text,
    textAlignVertical: 'top',
  },

  ratingModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },

  cancelRating: {
    color: colors.muted,
    fontWeight: '600',
  },

  submitRating: {
    color: colors.brand,
    fontWeight: '700',
  },
});