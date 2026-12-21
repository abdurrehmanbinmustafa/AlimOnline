import { colors } from '../../theme';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import BottomNavigation from '../../components/BottomNavigation';

const AppointmentCard = ({
  name,
  service,
  date,
  time,
  initials,
  status,
  timeLeft,
}) => {
  return (
    <View
      style={[
        styles.card,
        status === 'completed' && styles.completedCard,
      ]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.name}>{name}</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{service}</Text>
          </View>
        </View>

        {/* Status / Timer */}
        {status === 'active' ? (
          <View style={styles.timerBox}>
            <Text style={styles.timerEmoji}>⏰</Text>
            <Text style={styles.timerText}>{timeLeft}</Text>
          </View>
        ) : (
          <View style={styles.completedBox}>
            <Text style={styles.completedEmoji}>✓</Text>
            <Text style={styles.completedText}>Completed</Text>
          </View>
        )}
      </View>

      {/* Divider */}
      <View style={styles.divider} />

      {/* Details */}
      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>📅</Text>
        <Text style={styles.detailText}>{date}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailIcon}>⏰</Text>
        <Text style={styles.detailText}>{time}</Text>
      </View>

      {/* Feedback Button */}
      {status === 'completed' && (
        <TouchableOpacity style={styles.feedbackBtn}>
          <Text style={styles.feedbackEmoji}>💬</Text>
          <Text style={styles.feedbackText}>Give Feedback</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const MyAppointmentsScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container}>
      
      {/* Header */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.title}>My Appointments</Text>
          <Text style={styles.subtitle}>2 active · 1 completed</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        
        {/* Active */}
        <Text style={styles.sectionTitle}>Active Appointments</Text>

        <AppointmentCard
          name="Fatima Khan"
          service="Dua"
          date="2024-03-01"
          time="3:00 PM"
          initials="FK"
          status="active"
          timeLeft="02:34:43"
        />

        <AppointmentCard
          name="Ali Raza"
          service="Janaza"
          date="2024-02-27"
          time="11:00 AM"
          initials="AR"
          status="active"
          timeLeft="04:59:43"
        />

        {/* Completed */}
        <Text style={styles.sectionTitle}>Completed Today</Text>

        <AppointmentCard
          name="Ahmed Hassan"
          service="Nikah"
          date="2024-02-28"
          time="10:00 AM"
          initials="AH"
          status="completed"
        />
      </ScrollView>

      {/* Bottom Navigation */}
      <BottomNavigation navigation={navigation} />

    </SafeAreaView>
  );
};

export default MyAppointmentsScreen;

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

  sectionTitle: {
    marginTop: 10,
    marginBottom: 6,
    fontWeight: '600',
    fontSize: 14,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
  },

  completedCard: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brandSoft,
    borderWidth: 1,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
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

  timerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },

  timerEmoji: {
    fontSize: 14,
    marginRight: 4,
  },

  timerText: {
    fontSize: 11,
    marginLeft: 0,
    color: colors.brand,
  },

  completedEmoji: {
    fontSize: 16,
    color: colors.brand,
    marginBottom: 2,
  },

  completedBox: {
    alignItems: 'center',
  },

  completedText: {
    fontSize: 11,
    color: colors.brand,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 10,
  },

  detailIcon: {
    fontSize: 16,
    marginRight: 8,
  },

  detailText: {
    marginLeft: 0,
    fontSize: 13,
  },

  feedbackBtn: {
    flexDirection: 'row',
    backgroundColor: colors.warning,
    padding: 12,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },

  feedbackEmoji: {
    fontSize: 16,
    marginRight: 6,
  },

  feedbackText: {
    color: colors.surface,
    marginLeft: 0,
  },

  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderRadius: 20,
    marginBottom: 10,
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

  navItem: {
    alignItems: 'center',
  },

  navItemActive: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    padding: 8,
    borderRadius: 10,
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