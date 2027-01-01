import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors, radius, spacing } from '../theme';

const HERO = colors.hero || '#0B4D33';
const BORDER_SOFT = colors.borderSoft || '#D8E8DD';

export const childInitials = (name) => (name || 'Child')
  .trim().split(/\s+/).filter(Boolean).slice(0, 2)
  .map((part) => part[0]).join('').toUpperCase() || 'C';

export const validateChildForm = ({ name, age, gender }) => {
  if (!String(name || '').trim()) return 'Child name is required.';
  const years = Number(age);
  if (!years || years < 3 || years > 100) return 'Enter a child age between 3 and 100.';
  if (gender !== 'Boy' && gender !== 'Girl') return 'Select Boy or Girl for the child.';
  return null;
};

// Bacha add/edit form: naam, umar, gender.
export const ChildForm = ({ initial, submitLabel, onSubmit, saving }) => {
  const [name, setName] = useState(initial?.name || '');
  const [age, setAge] = useState(initial?.age ? String(initial.age) : '');
  const [gender, setGender] = useState(initial?.gender || '');

  const submit = () => {
    const error = validateChildForm({ name, age, gender });
    if (error) {
      Alert.alert('Child details', error);
      return;
    }
    onSubmit({ name: name.trim(), age: Number(age), gender });
  };

  return (
    <View>
      <Text style={styles.label}>Child name</Text>
      <TextInput
        accessibilityLabel="Child name"
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Ahmed"
        placeholderTextColor={colors.muted}
        maxLength={200}
      />
      <Text style={[styles.label, styles.spaced]}>Age</Text>
      <TextInput
        accessibilityLabel="Child age"
        style={styles.input}
        value={age}
        onChangeText={(value) => setAge(value.replace(/[^0-9]/g, '').slice(0, 3))}
        keyboardType="number-pad"
        placeholder="Age"
        placeholderTextColor={colors.muted}
        maxLength={3}
      />
      <Text style={[styles.label, styles.spaced]}>Gender</Text>
      <View style={styles.genderRow}>
        {['Boy', 'Girl'].map((option) => {
          const selected = gender === option;
          return (
            <TouchableOpacity
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[styles.genderOption, selected && styles.genderSelected]}
              onPress={() => setGender(option)}>
              <Text style={[styles.genderText, selected && styles.genderTextSelected]}>
                {option === 'Boy' ? '👦 Boy' : '👧 Girl'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        style={[styles.submitButton, saving && styles.disabled]}
        onPress={submit}
        disabled={saving}
        accessibilityRole="button">
        {saving
          ? <ActivityIndicator color={colors.surface} />
          : <Text style={styles.submitText}>{submitLabel}</Text>}
      </TouchableOpacity>
    </View>
  );
};

// Bache ka card: tap karne par us bache ki profile khulti hai.
export const ChildCard = ({ child, subtitle, onPress, children }) => (
  <View style={styles.card}>
    <TouchableOpacity
      style={styles.cardHeader}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `Open ${child.name} profile` : undefined}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{childInitials(child.name)}</Text>
      </View>
      <View style={styles.cardInfo}>
        <Text style={styles.childName}>{child.name}</Text>
        <Text style={styles.childMeta}>
          {child.age ? `${child.age} years` : 'Age —'}
          {child.gender ? ` · ${child.gender}` : ''}
        </Text>
        {subtitle ? <Text style={styles.childSubtitle}>{subtitle}</Text> : null}
      </View>
      {onPress ? <Text style={styles.chevron}>›</Text> : null}
    </TouchableOpacity>
    {children}
  </View>
);

const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  spaced: { marginTop: 14 },
  input: {
    minHeight: 52, borderWidth: 1, borderColor: BORDER_SOFT, borderRadius: radius.control,
    backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontSize: 15,
  },
  genderRow: { flexDirection: 'row', gap: 8 },
  genderOption: {
    flex: 1, minHeight: 50, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.pill, borderWidth: 1, borderColor: BORDER_SOFT,
    backgroundColor: colors.surface,
  },
  genderSelected: { borderColor: colors.brand, backgroundColor: colors.brand },
  genderText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
  genderTextSelected: { color: colors.surface },
  submitButton: {
    minHeight: 54, justifyContent: 'center', alignItems: 'center',
    marginTop: spacing.large, borderRadius: radius.control,
    backgroundColor: colors.brand, padding: 15,
  },
  submitText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  card: {
    padding: spacing.large, marginBottom: spacing.medium, backgroundColor: colors.surface,
    borderRadius: radius.surface, borderWidth: 1, borderColor: BORDER_SOFT,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 8, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 52, height: 52, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: colors.brandSoft,
    borderWidth: 1, borderColor: BORDER_SOFT,
  },
  avatarText: { color: HERO, fontWeight: '800', fontSize: 15 },
  cardInfo: { flex: 1 },
  childName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  childMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  childSubtitle: { color: colors.brand, fontSize: 12, fontWeight: '700', marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 24, fontWeight: '600' },
});
