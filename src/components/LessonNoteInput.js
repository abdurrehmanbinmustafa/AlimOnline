import React from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
import {colors, radius, spacing} from '../theme';
import {
  LESSON_NOTE_LABEL,
  LESSON_NOTE_MAX_LENGTH,
  LESSON_NOTE_PLACEHOLDER,
} from '../utils/lessonNote';

const BORDER_SOFT = colors.borderSoft || '#D8E8DD';

/**
 * Optional per-lesson description box (professional English UI).
 * The note is saved with the lesson when it is marked Complete or
 * Repeat, and can also be used to add/edit a note afterwards.
 */
const LessonNoteInput = ({value, onChangeText, editable = true}) => (
  <View style={styles.container}>
    <Text style={styles.label}>{LESSON_NOTE_LABEL} (optional)</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={(text) =>
        onChangeText(String(text || '').slice(0, LESSON_NOTE_MAX_LENGTH))
      }
      placeholder={LESSON_NOTE_PLACEHOLDER}
      placeholderTextColor={colors.muted}
      multiline
      maxLength={LESSON_NOTE_MAX_LENGTH}
      editable={editable}
      accessibilityLabel={LESSON_NOTE_LABEL}
    />
  </View>
);

export default LessonNoteInput;

const styles = StyleSheet.create({
  container: {marginTop: spacing.medium},
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 6,
  },
  input: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: radius.control,
    backgroundColor: colors.canvas,
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: spacing.medium,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
});
