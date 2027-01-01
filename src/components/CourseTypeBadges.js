import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import { courseTypeLabel, normalizeCourseTypes } from '../utils/courseTypes';

const HERO = colors.hero || '#0B4D33';

// Selected course types ke badges (Qirat / Memorization (Hifz) /
// Recitation). Purani enrollment mein types na hon to kuch nahi dikhta.
const CourseTypeBadges = ({ courseTypes, label }) => {
  const types = normalizeCourseTypes(courseTypes);
  if (!types.length) return null;
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        {types.map((id) => (
          <View key={`course-type-${id}`} style={styles.badge}>
            <Text style={styles.badgeText}>{courseTypeLabel(id)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

export default CourseTypeBadges;

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  label: {
    color: colors.muted, fontSize: 11, fontWeight: '800',
    letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 6,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: {
    backgroundColor: colors.brandSoft, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  badgeText: { color: HERO, fontSize: 11, fontWeight: '800' },
});
