import React, { useCallback, useContext, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../context/AuthContext';
import { childrenApi } from '../api/api';
import { ChildCard, ChildForm } from '../components/QuranChildCard';
import { colors, radius, spacing } from '../theme';

const HERO = colors.hero || '#0B4D33';
const GOLD = colors.gold || '#C9A227';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';

// Parent apne bache add karta hai (ek se zyada bhi), har bache par
// tap karne se us bache ki profile (attendance/details) khulti hai.
const QuranChildrenScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const parentId = user?.customerId || user?.userId;
  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!parentId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const list = await childrenApi.getChildren(parentId);
      setChildren(Array.isArray(list) ? list : []);
      if (!list?.length) setShowAdd(true);
    } catch (error) {
      Alert.alert('Children unavailable', error.message || 'Could not load your children.');
    } finally {
      setLoading(false);
    }
  }, [parentId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const addChild = async (child) => {
    try {
      setSaving(true);
      const created = await childrenApi.addChild(parentId, child);
      setShowAdd(false);
      await load();
      Alert.alert('Child added', `${created.name} has been added. Now find a Quran teacher for ${created.name}.`, [
        { text: 'Later', style: 'cancel' },
        {
          text: 'Find teacher',
          onPress: () => navigation.navigate('QuranTutorSearch', { child: created }),
        },
      ]);
    } catch (error) {
      Alert.alert('Could not add child', error.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const enrollmentLabel = (child) => {
    const list = child.enrollments || [];
    if (!list.length) return 'No Quran teacher yet';
    return list
      .map((e) => `${e.teacherName || 'Teacher'} · ${e.status}`)
      .join('  |  ');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={HERO} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>QURAN CLASSES</Text>
          <Text style={styles.headerTitle}>My Children</Text>
          <Text style={styles.headerSubtitle}>Add each child, then choose a teacher per child.</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.hint}>Loading your children…</Text>
          </View>
        ) : (
          <>
            {children.map((child, index) => (
              <ChildCard
                key={String(child.id ?? child.childId ?? `child-${child.name || index}-${index}`)}
                child={child}
                subtitle={enrollmentLabel(child)}
                onPress={() => navigation.navigate('QuranChildProfile', { childId: child.id, child })}>
                <TouchableOpacity
                  style={styles.teacherButton}
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('QuranTutorSearch', { child })}>
                  <Text style={styles.teacherButtonText}>Find Quran teacher for {child.name}</Text>
                </TouchableOpacity>
              </ChildCard>
            ))}
            {!children.length && !showAdd ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No child added yet</Text>
                <Text style={styles.hint}>Add your first child to start Quran classes.</Text>
              </View>
            ) : null}
            {showAdd ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Add a child</Text>
                <Text style={styles.hint}>Name, age and gender — bas itna hi chahiye.</Text>
                <ChildForm submitLabel="Add child" onSubmit={addChild} saving={saving} />
                {children.length ? (
                  <TouchableOpacity style={styles.cancelButton} onPress={() => setShowAdd(false)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addButton}
                accessibilityRole="button"
                onPress={() => setShowAdd(true)}>
                <Text style={styles.addButtonText}>+ Add another child</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default QuranChildrenScreen;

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
  backText: { color: colors.surface, fontSize: 28, lineHeight: 30, fontWeight: '600' },
  headerCopy: { flex: 1 },
  eyebrow: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  headerTitle: { color: colors.surface, fontSize: 21, fontWeight: '800', marginTop: 3 },
  headerSubtitle: { color: colors.brandSoft, fontSize: 12, marginTop: 4, lineHeight: 17 },
  content: { padding: spacing.large, paddingBottom: 30 },
  loading: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 5, marginBottom: 14, lineHeight: 19 },
  section: {
    padding: spacing.large, marginBottom: spacing.large, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  empty: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT, alignItems: 'center',
  },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  teacherButton: {
    minHeight: 48, justifyContent: 'center', alignItems: 'center',
    marginTop: spacing.medium, borderRadius: radius.control,
    borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.brandSoft,
  },
  teacherButtonText: { color: HERO, fontWeight: '800', fontSize: 13 },
  addButton: {
    minHeight: 54, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.control, backgroundColor: colors.brand, padding: 15,
  },
  addButtonText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  cancelButton: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
});
