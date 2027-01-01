import { colors, radius, spacing } from '../../theme';
import {preview, previewStyles} from './alimPreviewStyles';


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
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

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
        <View style={styles.detailIcon}><MaterialCommunityIcons name="calendar-outline" size={17} color={colors.brand} /></View>
        <Text style={styles.detailText}>{formatDate(item.appointmentDate)}</Text>
      </View>
      <View style={styles.detailRow}>
        <View style={styles.detailIcon}><MaterialCommunityIcons name="clock-outline" size={17} color={colors.brand} /></View>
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
      <StatusBar backgroundColor={preview.canvas} barStyle="dark-content" />
      
      {/* Header */}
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
        <Text style={styles.headerSubtitle}>
          Completed appointments & customer feedback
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
          keyExtractor={(item, index) => String(item.appointmentId ?? item.id ?? item.enrollmentId ?? `item-${index}`)}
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
                    .map((item, index) => (
                      <TouchableOpacity
                        key={String(item.appointmentId ?? item.id ?? `history-${item.appointmentDate || index}-${index}`)}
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
                <TouchableOpacity key={rating} style={styles.ratingStarButton} onPress={() => setSelectedRating(rating)} accessibilityRole="button" accessibilityLabel={`${rating} stars`}>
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
              <TouchableOpacity style={styles.ratingActionButton} onPress={() => setRatingAppointment(null)} disabled={savingFeedback} accessibilityRole="button">
                <Text style={styles.cancelRating}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.ratingActionButton, styles.ratingSubmitButton]} onPress={submitFeedback} disabled={savingFeedback} accessibilityRole="button">
                <Text style={styles.ratingSubmitText}>{savingFeedback ? 'Saving...' : 'Submit feedback'}</Text>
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
  container: { flex: 1, backgroundColor: preview.canvas },
  headerBlock: {...previewStyles.headerBlock, paddingHorizontal: preview.screenPaddingHorizontal},
  headerTitleRow: {...previewStyles.headerTitleRow},
  backButton: {...previewStyles.backButton},
  headerTitle: {...previewStyles.headerTitle},
  headerSubtitle: {...previewStyles.headerSubtitle},
  headerFeedbackButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.small },
  headerFeedbackText: { color: preview.brand, fontSize: 12, fontWeight: '700' },
  listContainer: { paddingHorizontal: preview.screenPaddingHorizontal, paddingBottom: spacing.large, flexGrow: 1 },
  card: {...previewStyles.card},
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginBottom: spacing.medium },
  initialsContainer: {...previewStyles.avatar},
  initialsText: {...previewStyles.avatarText},
  infoContainer: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  service: { fontSize: 13, lineHeight: 18, color: preview.muted, marginTop: 2 },
  rating: { fontSize: 14, letterSpacing: 1, color: preview.gold },
  detailsContainer: { marginBottom: spacing.xsmall },
  detailRow: {...previewStyles.detailRow},
  detailIcon: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  detailText: {...previewStyles.detailText},
  feedbackActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.medium },
  feedbackButton: {...previewStyles.outlineButton, flex: 1},
  feedbackButtonText: {...previewStyles.outlineButtonText},
  rateCustomerButton: {...previewStyles.primaryButton, flex: 1},
  rateCustomerText: {...previewStyles.primaryButtonText},
  feedbackSaved: { flex: 1, color: preview.brand, backgroundColor: preview.badgeBackground, fontSize: 12, fontWeight: '700', textAlign: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, overflow: 'hidden' },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.medium, padding: spacing.xlarge },
  emptyState: {...previewStyles.card, alignItems: 'center', justifyContent: 'center'},
  emptyTitle: { color: preview.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: preview.muted, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 2 },
  retryButton: {...previewStyles.primaryButton, marginTop: 14, alignSelf: 'stretch'},
  retryButtonText: {...previewStyles.primaryButtonText},
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: spacing.xlarge, backgroundColor: 'rgba(11, 77, 51, 0.45)' },
  feedbackModal: { backgroundColor: preview.surface, padding: 24, borderRadius: 22 },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  modalService: { color: colors.muted, fontSize: 13, marginTop: 5 },
  modalSectionTitle: { color: colors.brand, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: spacing.large },
  modalDivider: { height: 1, backgroundColor: preview.border, marginTop: spacing.large },
  modalRating: { color: preview.gold, fontSize: 22, marginTop: spacing.small },
  modalFeedback: { color: colors.textSecondary, fontSize: 14, lineHeight: 21, marginTop: spacing.small },
  ratingStars: { flexDirection: 'row', justifyContent: 'center', gap: spacing.small, paddingVertical: spacing.large },
  ratingStarButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: preview.canvas },
  ratingStar: { color: preview.border, fontSize: 30 },
  ratingStarSelected: { color: preview.gold },
  reviewInput: { minHeight: 96, padding: 14, borderWidth: 1, borderColor: preview.inputBorder, borderRadius: preview.buttonRadius, backgroundColor: preview.surface, color: preview.text, fontSize: 15, textAlignVertical: 'top' },
  ratingModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.medium, marginTop: spacing.large, paddingTop: spacing.medium, borderTopWidth: 1, borderTopColor: preview.border },
  ratingActionButton: {...previewStyles.outlineButton, paddingHorizontal: spacing.large},
  ratingSubmitButton: { backgroundColor: preview.brand, borderColor: preview.brand },
  ratingSubmitText: {...previewStyles.primaryButtonText},
  cancelRating: {...previewStyles.outlineButtonText},
  feedbackList: { maxHeight: 320, marginTop: spacing.medium },
  feedbackListItem: { minHeight: 56, justifyContent: 'center', paddingVertical: spacing.medium, borderBottomWidth: 1, borderBottomColor: preview.border },
  feedbackListName: { color: colors.text, fontSize: 15, fontWeight: '800' },
  feedbackListService: { color: colors.muted, fontSize: 12, marginTop: 3 },
  feedbackListRating: { color: preview.namazText, fontSize: 13, fontWeight: '700', marginTop: spacing.xsmall },
  closeFeedbackButton: {...previewStyles.primaryButton, alignSelf: 'stretch', marginTop: 14},
  closeFeedbackText: {...previewStyles.primaryButtonText},
});

export default CompletedAppointments;
