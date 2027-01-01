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
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      
      // For customers, fetch customer history
      // For alims, fetch alim history
      let data;
      if (user.role && user.role.toLowerCase() === 'alim' && user.alimId) {
        data = await appointmentsApi.getAlimHistory(user.alimId);
      } else {
        const customerId = user.customerId || user.userId;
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

  const getStatusBadgeStyle = (status) => {
    switch (status?.toLowerCase()) {
      case 'scheduled':
      case 'accepted':
        return { backgroundColor: colors.brandSoft, color: HERO };
      case 'completed':
        return { backgroundColor: colors.successSoft, color: colors.success };
      case 'pending':
        return { backgroundColor: colors.warningSoft, color: colors.warning };
      case 'cancelled':
      case 'rejected':
        return { backgroundColor: colors.dangerSoft, color: colors.danger };
      default:
        return { backgroundColor: colors.canvas, color: colors.muted };
    }
  };

  const handleComplete = async (appointmentId) => {
    try {
      await appointmentsApi.markComplete(appointmentId, user?.userId);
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
      <StatusBar backgroundColor={HERO} barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          onPress={() => navigation.navigate('Home', { screen: 'Home' })}
        >
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerCopy}>
          <Text style={styles.title}>My Appointments</Text>
          <Text style={styles.subtitle}>
            Track and manage your bookings
          </Text>
        </View>
      </View>

      <View style={styles.body}>
      {/* TABS */}
      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <TouchableOpacity
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[styles.tab, active && styles.activeTab]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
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
              <View key={String(appointment.appointmentId ?? appointment.id ?? `appointment-${index}`)} style={styles.appointmentCard}>
                <View style={styles.appointmentHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(user?.role?.toLowerCase() === 'alim'
                        ? appointment.customerName || 'Customer'
                        : appointment.alimName || 'Alim')
                        .split(' ')
                        .filter(part => part)
                        .map(part => part[0])
                        .join('')
                        .toUpperCase()
                        .slice(0, 2)}
                    </Text>
                  </View>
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
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: getStatusBadgeStyle(appointment.status).backgroundColor },
                    ]}>
                    <Text
                      style={[
                        styles.statusText,
                        { color: getStatusBadgeStyle(appointment.status).color },
                      ]}>
                      {appointment.status || 'pending'}
                    </Text>
                  </View>
                </View>

                <View style={styles.appointmentDetails}>
                  <View style={styles.serviceBadge}>
                    <Text style={styles.serviceType}>🎯 {appointment.service || 'Service'}</Text>
                  </View>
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
                            <Text style={styles.savedRating}>You rated {'★'.repeat(Math.max(0, Math.min(5, appointment.alimRating || 0)))}</Text>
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
      </View>
      <BottomNavigation navigation={navigation} />
      <Modal
        visible={Boolean(ratingAppointment)}
        transparent
        animationType="fade"
        onRequestClose={() => setRatingAppointment(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.ratingModal}>
            <View style={styles.sheetHandle} />
            <Text style={styles.ratingTitle}>Rate {ratingAppointment?.alimName || 'your Alim'}</Text>
            <Text style={styles.ratingSubtitle}>How was your completed service?</Text>
            <View style={styles.ratingStars}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <TouchableOpacity
                  key={rating}
                  style={styles.starButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Rate ${rating} stars`}
                  accessibilityState={{ selected: rating === selectedRating }}
                  onPress={() => setSelectedRating(rating)}>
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
              <TouchableOpacity
                style={styles.cancelRatingButton}
                onPress={() => setRatingAppointment(null)}
                disabled={savingRating}>
                <Text style={styles.cancelRating}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitRatingButton}
                onPress={submitRating}
                disabled={savingRating}>
                <Text style={styles.submitRatingText}>{savingRating ? 'Saving...' : 'Submit rating'}</Text>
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
            <View style={styles.sheetHandle} />
            <Text style={styles.ratingTitle}>Appointment feedback</Text>
            <Text style={styles.ratingSubtitle}>
              {feedbackAppointment?.service || 'Completed service'} · {feedbackAppointment?.alimName || 'Alim'}
            </Text>
            <ScrollView style={styles.feedbackReadContent}>
              <Text style={styles.feedbackSectionTitle}>Your feedback for the Alim</Text>
              <Text style={styles.feedbackReadStars}>
                {feedbackAppointment?.alimRating
                  ? `${'★'.repeat(Math.max(0, Math.min(5, feedbackAppointment.alimRating || 0)))}${'☆'.repeat(Math.max(0, 5 - Math.min(5, feedbackAppointment.alimRating || 0)))}`
                  : 'Not submitted'}
              </Text>
              <Text style={styles.feedbackReadText}>
                {feedbackAppointment?.feedback?.trim() || 'You did not add a written review.'}
              </Text>

              <View style={styles.feedbackDivider} />

              <Text style={styles.feedbackSectionTitle}>Feedback from the Alim</Text>
              <Text style={styles.feedbackReadStars}>
                {feedbackAppointment?.alimFeedbackRating
                  ? `${'★'.repeat(Math.max(0, Math.min(5, feedbackAppointment.alimFeedbackRating || 0)))}${'☆'.repeat(Math.max(0, 5 - Math.min(5, feedbackAppointment.alimFeedbackRating || 0)))}`
                  : 'Not submitted yet'}
              </Text>
              <Text style={styles.feedbackReadText}>
                {feedbackAppointment?.alimFeedback?.trim() || 'Your Alim has not left written feedback for this appointment yet.'}
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.closeFeedbackButton} onPress={() => setFeedbackAppointment(null)}>
              <Text style={styles.submitRatingText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default MyAppointments;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: HERO, paddingTop: 40 },
  body: { flex: 1, backgroundColor: colors.canvas },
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
  back: { fontSize: 28, lineHeight: 30, color: colors.surface, fontWeight: '600' },
  headerCopy: { flex: 1 },
  title: { fontSize: 19, fontWeight: '800', color: colors.surface },
  subtitle: { fontSize: 12, color: colors.brandSoft, marginTop: 3 },
  tabs: {
    flexDirection: 'row', gap: 6, marginHorizontal: spacing.large, marginTop: spacing.large,
    padding: 5, backgroundColor: colors.surface, borderRadius: radius.pill,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  tab: {
    flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: 'transparent',
  },
  activeTab: { backgroundColor: colors.brand },
  tabText: { fontSize: 12, color: colors.textSecondary, fontWeight: '700' },
  activeTabText: { color: colors.surface },
  loadingContainer: {
    margin: spacing.large, padding: spacing.xlarge, alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  loadingText: { marginTop: spacing.medium, fontSize: 14, fontWeight: '700', color: colors.muted },
  emptyState: {
    margin: spacing.large, alignItems: 'center', padding: spacing.xlarge,
    backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1,
    borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  emptyIcon: {
    fontSize: 30, marginBottom: spacing.medium, backgroundColor: colors.brandSoft,
    borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 8, textAlign: 'center' },
  emptyText: {
    fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 20,
    marginBottom: spacing.large,
  },
  bookButton: {
    minHeight: 52, justifyContent: 'center', backgroundColor: colors.brand,
    paddingHorizontal: 24, paddingVertical: 15, borderRadius: radius.control, ...CARD_SHADOW,
  },
  bookButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  appointmentsList: { padding: spacing.large },
  appointmentCard: {
    backgroundColor: colors.surface, borderRadius: radius.surface, padding: spacing.large,
    marginBottom: spacing.medium, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW,
  },
  appointmentHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: {
    width: 50, height: 50, borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    borderWidth: 1, borderColor: BORDER_SOFT, alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: HERO, fontSize: 15, fontWeight: '800' },
  appointmentInfo: { flex: 1 },
  customerName: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 3 },
  customerDetail: { fontSize: 12, color: colors.muted },
  statusBadge: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill,
    justifyContent: 'center', alignItems: 'center',
  },
  statusText: { fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  appointmentDetails: { marginBottom: 4 },
  serviceBadge: {
    alignSelf: 'flex-start', backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 6, marginBottom: 9,
  },
  serviceType: { fontSize: 12, fontWeight: '800', color: HERO },
  dateTime: { fontSize: 13, color: colors.textSecondary, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8 },
  actionButton: {
    flex: 1, minHeight: 50, padding: 15, borderRadius: radius.control,
    alignItems: 'center', justifyContent: 'center', marginTop: spacing.medium,
  },
  acceptButton: { backgroundColor: colors.brand },
  rejectButton: { backgroundColor: colors.danger },
  completeButton: { backgroundColor: colors.brand },
  acceptButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  rejectButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  completeButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  customerActions: {
    gap: 9, borderTopWidth: 1, borderTopColor: BORDER_SOFT,
    paddingTop: spacing.medium, marginTop: spacing.medium,
  },
  feedbackActions: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  favoriteAction: {
    minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start',
    paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1,
    borderColor: colors.dangerSoft, backgroundColor: colors.dangerSoft,
  },
  favoriteActionText: { color: colors.danger, fontSize: 13, fontWeight: '800' },
  rateAction: {
    flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.brandSoft,
  },
  rateActionText: { color: HERO, fontSize: 13, fontWeight: '800' },
  viewFeedbackAction: {
    flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 8, borderWidth: 1, borderColor: BORDER_SOFT,
    borderRadius: radius.control, backgroundColor: colors.surface,
  },
  viewFeedbackText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  savedRating: { color: colors.warning, fontSize: 13, fontWeight: '800' },
  savedReview: { flex: 1, alignItems: 'flex-start', gap: 4 },
  savedReviewText: { maxWidth: 220, color: colors.textSecondary, fontSize: 12 },
  modalBackdrop: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,77,51,0.45)',
  },
  ratingModal: {
    backgroundColor: colors.surface, padding: spacing.large, paddingBottom: spacing.xlarge,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  feedbackReadModal: {
    maxHeight: '86%', backgroundColor: colors.surface, padding: spacing.large,
    paddingBottom: spacing.xlarge, borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: radius.pill,
    backgroundColor: colors.outline, marginBottom: spacing.medium,
  },
  feedbackReadContent: { maxHeight: 420, marginTop: 12 },
  feedbackSectionTitle: { color: colors.text, fontSize: 14, fontWeight: '800', marginTop: 12 },
  feedbackReadStars: { color: GOLD, fontSize: 20, marginTop: 7 },
  feedbackReadText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 7 },
  feedbackDivider: { height: 1, backgroundColor: BORDER_SOFT, marginTop: 16 },
  closeFeedbackButton: {
    minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15,
    borderRadius: radius.control, backgroundColor: colors.brand, marginTop: spacing.large,
  },
  ratingTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  ratingSubtitle: { color: colors.muted, fontSize: 13, marginTop: 6 },
  ratingStars: {
    flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: spacing.large,
  },
  starButton: {
    width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.canvas,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  ratingStar: { color: colors.border, fontSize: 30, lineHeight: 34 },
  ratingStarSelected: { color: GOLD },
  reviewInput: {
    minHeight: 88, marginBottom: spacing.large, padding: 14, borderWidth: 1,
    borderColor: BORDER_SOFT, borderRadius: radius.control, color: colors.text,
    textAlignVertical: 'top', fontSize: 14,
  },
  ratingModalActions: { flexDirection: 'row', gap: 10 },
  cancelRatingButton: {
    flex: 1, minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15,
    borderRadius: radius.control, borderWidth: 1, borderColor: BORDER_SOFT,
    backgroundColor: colors.surface,
  },
  submitRatingButton: {
    flex: 1, minHeight: 52, justifyContent: 'center', alignItems: 'center', padding: 15,
    borderRadius: radius.control, backgroundColor: colors.brand,
  },
  cancelRating: { color: colors.textSecondary, fontWeight: '800' },
  submitRating: { color: HERO, fontWeight: '800' },
  submitRatingText: { color: colors.surface, fontWeight: '800', fontSize: 14 },
});
