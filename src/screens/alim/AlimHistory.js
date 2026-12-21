import { colors, radius, spacing, shadows } from '../../theme';

// Preview-design tokens; fallbacks keep this screen correct until the
// upgraded theme (hero/gold/borderSoft + shadows) lands.
const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#E8A13A';
const GOLD_TEXT = '#7A5210';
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
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.surface} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>ALIM WORKSPACE</Text>
          <Text style={styles.headerTitle}>History</Text>
        </View>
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
  container: { flex: 1, backgroundColor: colors.canvas },
  header: { backgroundColor: HERO, flexDirection: 'row', alignItems: 'center', gap: spacing.medium, paddingVertical: spacing.large, paddingHorizontal: spacing.large },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerCopy: { flex: 1 },
  eyebrow: { color: HERO_SOFT_TEXT, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  headerTitle: { color: colors.surface, fontSize: 20, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  headerFeedbackButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.medium, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  headerFeedbackText: { color: colors.surface, fontSize: 12, fontWeight: '800' },
  statsContainer: { backgroundColor: colors.surface, marginHorizontal: spacing.large, marginTop: spacing.large, padding: spacing.large, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, ...CARD_SHADOW },
  statsText: { fontSize: 14, color: HERO, fontWeight: '800' },
  listContainer: { padding: spacing.large, flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, padding: spacing.large, marginBottom: spacing.medium, ...CARD_SHADOW },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.medium },
  initialsContainer: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand, justifyContent: 'center', alignItems: 'center', marginRight: spacing.medium },
  initialsText: { color: colors.surface, fontSize: 17, fontWeight: '800' },
  infoContainer: { flex: 1 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  service: { fontSize: 13, fontWeight: '600', color: colors.brand, marginTop: 3, alignSelf: 'flex-start', backgroundColor: colors.brandSoft, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  rating: { fontSize: 14, fontWeight: '700', color: GOLD },
  detailsContainer: { borderTopWidth: 1, borderTopColor: BORDER_SOFT, paddingTop: spacing.medium, marginBottom: spacing.medium },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.small, gap: spacing.medium },
  detailIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, backgroundColor: colors.successSoft },
  detailText: { fontSize: 14, color: colors.textSecondary },
  feedbackActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium, marginTop: spacing.xsmall },
  feedbackButton: { flex: 1, minHeight: 48, backgroundColor: colors.brandSoft, paddingHorizontal: spacing.small, paddingVertical: 13, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  feedbackButtonText: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  rateCustomerButton: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.small, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  rateCustomerText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  feedbackSaved: { flex: 1, color: colors.success, backgroundColor: colors.successSoft, fontSize: 12, fontWeight: '800', textAlign: 'center', paddingVertical: 10, borderRadius: radius.pill, overflow: 'hidden' },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.medium, padding: spacing.xlarge },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xlarge, borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, backgroundColor: colors.surface },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: spacing.small },
  retryButton: { marginTop: spacing.large, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xlarge, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brand },
  retryButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: spacing.xlarge, backgroundColor: 'rgba(11, 77, 51, 0.45)' },
  feedbackModal: { backgroundColor: colors.surface, padding: spacing.xlarge, borderRadius: radius.surface, ...CARD_SHADOW },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  modalService: { color: colors.muted, fontSize: 13, marginTop: 5 },
  modalSectionTitle: { color: colors.brand, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: spacing.large },
  modalDivider: { height: 1, backgroundColor: BORDER_SOFT, marginTop: spacing.large },
  modalRating: { color: GOLD, fontSize: 22, marginTop: spacing.small },
  modalFeedback: { color: colors.textSecondary, fontSize: 14, lineHeight: 21, marginTop: spacing.small },
  ratingStars: { flexDirection: 'row', justifyContent: 'center', gap: spacing.small, paddingVertical: spacing.large },
  ratingStarButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.successSoft },
  ratingStar: { color: BORDER_SOFT, fontSize: 30 },
  ratingStarSelected: { color: GOLD },
  reviewInput: { minHeight: 96, padding: spacing.medium, borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.control, backgroundColor: colors.surface, color: colors.text, fontSize: 14, textAlignVertical: 'top' },
  ratingModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.medium, marginTop: spacing.large, paddingTop: spacing.medium, borderTopWidth: 1, borderTopColor: BORDER_SOFT },
  ratingActionButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.large, paddingVertical: 13, borderRadius: radius.control, backgroundColor: colors.brandSoft },
  ratingSubmitButton: { backgroundColor: colors.brand },
  ratingSubmitText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  cancelRating: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  feedbackList: { maxHeight: 320, marginTop: spacing.medium },
  feedbackListItem: { minHeight: 56, justifyContent: 'center', paddingVertical: spacing.medium, borderBottomWidth: 1, borderBottomColor: BORDER_SOFT },
  feedbackListName: { color: colors.text, fontSize: 15, fontWeight: '800' },
  feedbackListService: { color: colors.muted, fontSize: 12, marginTop: 3 },
  feedbackListRating: { color: GOLD_TEXT, fontSize: 13, fontWeight: '700', marginTop: spacing.xsmall },
  closeFeedbackButton: { alignSelf: 'flex-end', minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.large, paddingVertical: 13, marginTop: spacing.large, borderRadius: radius.control, backgroundColor: colors.brand },
  closeFeedbackText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
});

export default CompletedAppointments;
