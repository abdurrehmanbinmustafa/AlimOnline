import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LESSON_HISTORY_FILTERS } from '../utils/lessonHistory';
import { colors, radius, spacing } from '../theme';

// All / This week / This month chips for lesson history lists.
const LessonHistoryFilter = ({ value = 'all', onChange }) => (
  <View style={styles.row}>
    {LESSON_HISTORY_FILTERS.map((filter) => {
      const active = value === filter.key;
      return (
        <TouchableOpacity
          key={filter.key}
          style={[styles.chip, active && styles.chipActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          onPress={() => onChange?.(filter.key)}>
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {filter.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

export default LessonHistoryFilter;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.small },
  chip: {
    minHeight: 36, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderSoft || '#D8E8DD',
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  chipTextActive: { color: colors.surface },
});
