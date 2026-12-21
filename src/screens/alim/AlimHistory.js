import { colors } from '../../theme';
import React, { useCallback, useContext, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  FlatList,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../../context/AuthContext';
import { appointmentsApi, ratingsApi } from '../../api/api';
import BottomNavigation from '../../components/BottomNavigation';

// Ratings arrive as numbers but clamp/round defensively before repeating.
const clampRating = (value) => {
  const rating = Number(value);
  return Number.isFinite(rating)
    ? Math.max(0, Math.min(5, Math.round(rating)))
    : 0;
};

const starsFor = (value) => {
  const rating = clampRating(value);
  return rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) : '';
};

const formatDate = (value) => {
  const date = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : date.toLocaleDateString();
};

const formatTime = (value) => {
  const time = String(value || '').slice(0, 5);
  return /^\d{2}:\d{2}$/.test(time) ? time : 'Time to be confirmed';
};

const serviceNameOf = (item) =>
  (typeof item?.service === 'string' ? item.service : null)
  || item?.service?.serviceName
  || 'Service';

const AppointmentCard = ({ item, onOpenFeedback, onGiveFeedback }) => (
  <View style={styles.card}>
    <View style={styles.cardHeader}>
      <View style={styles.initialsContainer}>
        <Text style={styles.initialsText}>
          {(item.customerName || 'Customer').trim().split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'C'}
        </Text>
      </View>
      <View style={styles.infoContainer}>
        <Text style={styles.name}>{item.customerName || 'Customer'}</Text>
        <Text style={styles.service}>{serviceNameOf(item)}</Text>
      </View>
      <Text style={styles.rating}>
        {clampRating(item.customerRating) ? starsFor(item.customerRating) : 'Not rated'}
      </Text>
    </View>

    <View style={styles.detailsContainer}>
      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>📅</Text>
        <Text style={styles.detailText}>{formatDate(item.appointmentDate)}</Text>
      </View>
      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>⏰</Text>
        <Text style={styles.detailText}>{formatTime(item.appointmentTime)}</Text>
      </View>
    </View>

    {item.status?.toLowerCase() === 'completed' && (
      <View style={styles.feedbackActions}>
        <TouchableOpacity style={styles.feedbackButton} onPress={() => onOpenFeedback(item)}>
          <Text style={styles.feedbackButtonText}>View feedback</Text>
        </TouchableOpacity>
        {item.alimFeedbackRating ? (
          <Text style={styles.feedbackSaved}>Your feedback saved</Text>
        ) : (
          <TouchableOpacity style={styles.rateCustomerButton} onPress={() => onGiveFeedback(item)}>
            <Text style={styles.rateCustomerText}>Rate student</Text>
          </TouchableOpacity>
        )}
      </View>
    )}
  </View>
);

const CompletedAppointments = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFeedback, setSelectedFeedback] = useState(null);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [ratingAppointment, setRatingAppointment] = useState(null);
  const [selectedRating, setSelectedRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [loadError, setLoadError] = useState('');
  const savingFeedbackRef = useRef(false);

  const fetchHistory = useCallback(async () => {
    const alimId = user?.alimId || user?.userId;
    if (!alimId) {
      setAppointments([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setLoadError('');
      const history = await appointmentsApi.getAlimHistory(alimId);
      setAppointments(Array.isArray(history) ? history : []);
    } catch (error) {
      setLoadError(error.message || 'Could not load completed appointments.');
    } finally {
      setLoading(false);
    }
  }, [user?.alimId, user?.userId]);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
      return () => {};
    }, [fetchHistory])
  );

  const openFeedback = (appointment) => {
    setSelectedFeedback(appointment);
    setFeedbackVisible(true);
  };

  const submitFeedback = async () => {
    const alimId = user?.alimId || user?.userId;
    if (!ratingAppointment || !alimId || savingFeedbackRef.current) return;

    try {
      savingFeedbackRef.current = true;
      setSavingFeedback(true);
      await ratingsApi.createAlimFeedback({
        appointmentId: ratingAppointment.appointmentId,
        alimId,
        rating: Math.max(1, Math.min(5, Math.round(selectedRating) || 5)),
        review: reviewText.trim() || null,
      });
      setRatingAppointment(null);
      setReviewText('');
      await fetchHistory();
    } catch (error) {
      Alert.alert('Feedback unavailable', error.message || 'Could not submit feedback.');
    } finally {
      savingFeedbackRef.current = false;
      setSavingFeedback(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>History</Text>
        <TouchableOpacity
          style={styles.headerFeedbackButton}
          onPress={() => {
            setSelectedFeedback(null);
            setFeedbackVisible(true);
          }}
        >
          <Text style={styles.headerFeedbackText}>View Feedback</Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          {appointments.length} appointments in your history
        </Text>
      </View>

      {/* List */}
      {loading && appointments.length === 0 ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.emptyText}>Loading completed appointments...</Text>
        </View>
      ) : loadError && appointments.length === 0 ? (
        <View style={styles.loadingState}>
          <Text style={styles.emptyTitle}>History unavailable</Text>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchHistory} accessibilityRole="button">
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={appointments}
          renderItem={({ item }) => (
            <AppointmentCard
              item={item}
              onOpenFeedback={openFeedback}
              onGiveFeedback={(appointment) => {
                setSelectedRating(5);
                setReviewText('');
                setRatingAppointment(appointment);
              }}
            />
          )}
          keyExtractor={(item, index) => String(item.appointmentId ?? index)}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          onRefresh={fetchHistory}
          refreshing={loading}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No appointments yet</Text>
              <Text style={styles.emptyText}>Your appointments and customer feedback will appear here.</Text>
            </View>
          )}
        />
      )}

      <Modal
        visible={feedbackVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFeedbackVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.feedbackModal}>
            <Text style={styles.modalTitle}>{selectedFeedback ? 'Appointment feedback' : 'All feedback'}</Text>
            {selectedFeedback ? (
              <>
                <Text style={styles.modalService}>{serviceNameOf(selectedFeedback)}</Text>
                <Text style={styles.modalSectionTitle}>Feedback from customer</Text>
                <Text style={styles.modalRating}>
                  {clampRating(selectedFeedback.customerRating)
                    ? starsFor(selectedFeedback.customerRating)
                    : 'No rating submitted'}
                </Text>
                <Text style={styles.modalFeedback}>
                  {selectedFeedback.feedback?.trim() || 'No written feedback was submitted for this appointment.'}
                </Text>
                <View style={styles.modalDivider} />
                <Text style={styles.modalSectionTitle}>Your feedback for student</Text>
                <Text style={styles.modalRating}>
                  {clampRating(selectedFeedback.alimFeedbackRating)
                    ? starsFor(selectedFeedback.alimFeedbackRating)
                    : 'Not submitted yet'}
                </Text>
                <Text style={styles.modalFeedback}>
                  {selectedFeedback.alimFeedback?.trim() || 'You have not left written feedback for this student.'}
                </Text>
              </>
            ) : (
              <ScrollView style={styles.feedbackList}>
                {appointments.filter((item) => item.customerRating || item.feedback || item.alimFeedbackRating || item.alimFeedback).length ? (
                  appointments
                    .filter((item) => item.customerRating || item.feedback || item.alimFeedbackRating || item.alimFeedback)
                    .map((item) => (
                      <TouchableOpacity
                        key={item.appointmentId}
                        style={styles.feedbackListItem}
                        onPress={() => setSelectedFeedback(item)}
                      >
                        <Text style={styles.feedbackListName}>{item.customerName || 'Customer'}</Text>
                        <Text style={styles.feedbackListService}>{serviceNameOf(item)}</Text>
                        <Text style={styles.feedbackListRating}>
                          {clampRating(item.customerRating) ? `Customer ${starsFor(item.customerRating)}` : 'Customer review'}
                          {clampRating(item.alimFeedbackRating) ? ` · You ${starsFor(item.alimFeedbackRating)}` : ''}
                        </Text>
                      </TouchableOpacity>
                    ))
                ) : (
                  <Text style={styles.modalFeedback}>
                    No feedback yet. Reviews appear here after either person rates a completed appointment.
                  </Text>
                )}
              </ScrollView>
            )}
            <TouchableOpacity style={styles.closeFeedbackButton} onPress={() => setFeedbackVisible(false)}>
              <Text style={styles.closeFeedbackText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(ratingAppointment)}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!savingFeedback) setRatingAppointment(null); }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.feedbackModal}>
            <Text style={styles.modalTitle}>Rate {ratingAppointment?.customerName || 'student'}</Text>
            <Text style={styles.modalService}>Share feedback after your completed session.</Text>
            <View style={styles.ratingStars}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <TouchableOpacity key={rating} onPress={() => setSelectedRating(rating)} accessibilityRole="button" accessibilityLabel={`${rating} stars`}>
                  <Text style={[styles.ratingStar, rating <= selectedRating && styles.ratingStarSelected]}>★</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.reviewInput}
              placeholder="Write feedback for the student (optional)"
              placeholderTextColor={colors.muted}
              value={reviewText}
              onChangeText={setReviewText}
              multiline
              maxLength={500}
            />
            <View style={styles.ratingModalActions}>
              <TouchableOpacity onPress={() => setRatingAppointment(null)} disabled={savingFeedback}>
                <Text style={styles.cancelRating}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitFeedback} disabled={savingFeedback}>
                <Text style={styles.closeFeedbackText}>{savingFeedback ? 'Saving...' : 'Submit feedback'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <BottomNavigation navigation={navigation} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.brand,
  },
  retryButtonText: { color: colors.surface, fontWeight: '700' },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
  header: {
    backgroundColor: colors.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    elevation: 4,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: colors.surface,
    fontSize: 24,
    fontWeight: 'bold',
  },
  headerTitle: {
    color: colors.surface,
    fontSize: 20,
    fontWeight: 'bold',
  },
  placeholder: {
    width: 40,
  },
  headerFeedbackButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  headerFeedbackText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '700',
  },
  statsContainer: {
    backgroundColor: colors.brandSoft,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.brandSoft,
  },
  statsText: {
    fontSize: 14,
    color: colors.brand,
    fontWeight: '600',
  },
  listContainer: {
    padding: 16,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  initialsContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  initialsText: {
    color: colors.surface,
    fontSize: 18,
    fontWeight: 'bold',
  },
  infoContainer: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  service: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 2,
  },
  rating: {
    fontSize: 14,
    color: colors.warning,
  },
  detailsContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailIcon: {
    fontSize: 16,
    marginRight: 8,
    width: 30,
  },
  detailText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  feedbackButton: {
    flex: 1,
    minHeight: 40,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.brand,
  },
  feedbackButtonText: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '600',
  },
  feedbackActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  rateCustomerButton: { flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, borderRadius: 8, backgroundColor: colors.brand },
  rateCustomerText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  feedbackSaved: { flex: 1, color: colors.success, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },
  feedbackModal: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: 10,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  modalService: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 5,
  },
  modalSectionTitle: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 14 },
  modalDivider: { height: 1, backgroundColor: colors.border, marginTop: 16 },
  modalRating: {
    color: colors.warning,
    fontSize: 22,
    marginTop: 16,
  },
  modalFeedback: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
  },
  ratingStars: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 18 },
  ratingStar: { color: colors.border, fontSize: 34 },
  ratingStarSelected: { color: colors.warning },
  reviewInput: { minHeight: 88, padding: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, textAlignVertical: 'top' },
  ratingModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 20, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  cancelRating: { color: colors.muted, fontWeight: '600' },
  feedbackList: {
    maxHeight: 320,
    marginTop: 12,
  },
  feedbackListItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  feedbackListName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  feedbackListService: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 3,
  },
  feedbackListRating: {
    color: colors.warning,
    fontSize: 13,
    marginTop: 4,
  },
  closeFeedbackButton: {
    alignSelf: 'flex-end',
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 10,
    marginTop: 14,
  },
  closeFeedbackText: {
    color: colors.brand,
    fontSize: 14,
    fontWeight: '700',
  },
});

export default CompletedAppointments;