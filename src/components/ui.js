import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {colors, radius, shadows, spacing, typography} from '../theme';

/**
 * Shared AlimOnline UI kit.
 *
 * Design language: green #11734E on a soft #E8F4EB canvas, white cards
 * (radius 16, 1px #D8E8DD border), controls at radius 12, pill chips and
 * soft-green badges. Every touch target is at least 44pt tall.
 *
 * Buttons accept `title` (or `label`, or string children), `onPress`,
 * `disabled`, `loading`, `style` and `textStyle`.
 */

const resolveLabel = (title, label, children) => {
  if (title != null) {
    return title;
  }
  if (label != null) {
    return label;
  }
  return typeof children === 'string' ? children : null;
};

export const PrimaryButton = ({
  title,
  label,
  children,
  onPress,
  disabled = false,
  loading = false,
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const text = resolveLabel(title, label, children);
  const isDisabled = disabled || loading;
  return (
    <TouchableOpacity
      style={[styles.button, styles.primaryButton, isDisabled && styles.disabled, style]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || text || undefined}
      accessibilityState={{disabled: isDisabled, busy: loading}}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={colors.surface}
          style={styles.buttonSpinner}
        />
      ) : null}
      {text != null ? (
        <Text style={[styles.buttonText, styles.primaryButtonText, textStyle]}>
          {text}
        </Text>
      ) : (
        children
      )}
    </TouchableOpacity>
  );
};

export const SecondaryButton = ({
  title,
  label,
  children,
  onPress,
  disabled = false,
  loading = false,
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const text = resolveLabel(title, label, children);
  const isDisabled = disabled || loading;
  return (
    <TouchableOpacity
      style={[styles.button, styles.secondaryButton, isDisabled && styles.disabled, style]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || text || undefined}
      accessibilityState={{disabled: isDisabled, busy: loading}}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={colors.brand}
          style={styles.buttonSpinner}
        />
      ) : null}
      {text != null ? (
        <Text style={[styles.buttonText, styles.secondaryButtonText, textStyle]}>
          {text}
        </Text>
      ) : (
        children
      )}
    </TouchableOpacity>
  );
};

/** White surface card. Pass `onPress` to make the whole card tappable. */
export const Card = ({children, style, onPress, accessibilityLabel}) => {
  if (onPress) {
    return (
      <TouchableOpacity
        style={[styles.card, style]}
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}>
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
};

/**
 * Labelled text input. Extra props (keyboardType, autoCapitalize,
 * secureTextEntry, autoComplete, ...) are forwarded to the TextInput.
 * `rightAccessory` renders inside the field (e.g. a show/hide toggle);
 * `error` shows a danger message, `hint`/`helperText` a muted one.
 */
export const TextField = ({
  label,
  error,
  hint,
  helperText,
  rightAccessory,
  style,
  inputStyle,
  accessibilityLabel,
  ...inputProps
}) => {
  const helper = error || hint || helperText;
  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={[styles.inputShell, error ? styles.inputShellError : null]}>
        <TextInput
          style={[styles.input, inputStyle]}
          placeholderTextColor={colors.muted}
          accessibilityLabel={accessibilityLabel || label || undefined}
          {...inputProps}
        />
        {rightAccessory}
      </View>
      {helper ? (
        <Text style={[styles.fieldHelper, error ? styles.fieldError : null]}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
};

/**
 * Screen title row with an optional circular back button and an optional
 * right-hand accessory (`rightAccessory` or `right`).
 */
export const ScreenHeader = ({
  title,
  subtitle,
  onBack,
  rightAccessory,
  right,
  style,
  titleStyle,
}) => (
  <View style={[styles.header, style]}>
    {onBack ? (
      <TouchableOpacity
        style={styles.backButton}
        onPress={onBack}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Go back">
        <Text style={styles.backButtonText}>←</Text>
      </TouchableOpacity>
    ) : null}
    <View style={styles.headerCopy}>
      {title ? (
        <Text style={[styles.headerTitle, titleStyle]} numberOfLines={2}>
          {title}
        </Text>
      ) : null}
      {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
    </View>
    {rightAccessory || right || null}
  </View>
);

/** Centered placeholder for empty lists, with an optional action button. */
export const EmptyState = ({
  icon,
  title,
  message,
  description,
  actionLabel,
  onAction,
  style,
}) => (
  <View style={[styles.emptyState, style]}>
    {icon ? (
      <View style={styles.emptyIconCircle}>
        {typeof icon === 'string' ? (
          <Text style={styles.emptyIcon}>{icon}</Text>
        ) : (
          icon
        )}
      </View>
    ) : null}
    {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
    {message || description ? (
      <Text style={styles.emptyMessage}>{message || description}</Text>
    ) : null}
    {actionLabel && onAction ? (
      <PrimaryButton
        title={actionLabel}
        onPress={onAction}
        style={styles.emptyAction}
      />
    ) : null}
  </View>
);

/** Pill selector; green fill when `selected`. */
export const Chip = ({
  label,
  title,
  children,
  selected = false,
  onPress,
  disabled = false,
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const text = resolveLabel(title, label, children);
  return (
    <TouchableOpacity
      style={[
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || text || undefined}
      accessibilityState={{selected, disabled}}>
      {text != null ? (
        <Text
          style={[
            styles.chipText,
            selected && styles.chipTextSelected,
            textStyle,
          ]}>
          {text}
        </Text>
      ) : (
        children
      )}
    </TouchableOpacity>
  );
};

const badgeTones = {
  success: {backgroundColor: colors.successSoft, color: colors.success},
  warning: {backgroundColor: colors.warningSoft, color: colors.warning},
  danger: {backgroundColor: colors.dangerSoft, color: colors.danger},
  info: {backgroundColor: colors.infoSoft, color: colors.info},
  gold: {backgroundColor: colors.warningSoft, color: colors.warning},
  neutral: {backgroundColor: colors.brandSoft, color: colors.brand},
};

/** Small soft-tinted status label. `tone`: success | warning | danger | info | gold | neutral. */
export const Badge = ({label, title, children, tone = 'neutral', style, textStyle}) => {
  const text = resolveLabel(title, label, children);
  const toneStyle = badgeTones[tone] || badgeTones.neutral;
  return (
    <View style={[styles.badge, {backgroundColor: toneStyle.backgroundColor}, style]}>
      {text != null ? (
        <Text style={[styles.badgeText, {color: toneStyle.color}, textStyle]}>
          {text}
        </Text>
      ) : (
        children
      )}
    </View>
  );
};

/** Section heading with optional subtitle and trailing action link. */
export const SectionTitle = ({
  title,
  children,
  subtitle,
  actionLabel,
  onAction,
  style,
}) => (
  <View style={[styles.sectionTitleRow, style]}>
    <View style={styles.sectionTitleCopy}>
      <Text style={styles.sectionTitle}>{title || children}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
    {actionLabel && onAction ? (
      <TouchableOpacity
        style={styles.sectionAction}
        onPress={onAction}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={actionLabel}>
        <Text style={styles.sectionActionText}>{actionLabel}</Text>
      </TouchableOpacity>
    ) : null}
  </View>
);

/** Centered spinner with an optional message, for full-screen loading. */
export const LoadingState = ({message, label, style}) => (
  <View
    style={[styles.loadingState, style]}
    accessibilityRole="progressbar"
    accessibilityLabel={message || label || 'Loading'}>
    <ActivityIndicator size="large" color={colors.brand} />
    {message || label ? (
      <Text style={styles.loadingText}>{message || label}</Text>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    padding: 15,
    borderRadius: radius.control,
  },
  primaryButton: {
    backgroundColor: colors.brand,
    ...shadows.card,
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  disabled: {
    opacity: 0.55,
  },
  buttonSpinner: {
    marginRight: spacing.small,
  },
  buttonText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  primaryButtonText: {
    color: colors.surface,
  },
  secondaryButtonText: {
    color: colors.brand,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.surface,
    padding: spacing.large,
    ...shadows.card,
  },
  field: {
    marginBottom: spacing.large,
  },
  fieldLabel: {
    ...typography.label,
    marginBottom: spacing.small,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.control,
    paddingHorizontal: 14,
  },
  inputShellError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  fieldHelper: {
    ...typography.caption,
    marginTop: 6,
  },
  fieldError: {
    color: colors.danger,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: 20,
    paddingVertical: spacing.medium,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    ...shadows.card,
  },
  backButtonText: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.brand,
  },
  headerCopy: {
    flex: 1,
  },
  headerTitle: {
    ...typography.h2,
  },
  headerSubtitle: {
    ...typography.bodySmall,
    color: colors.muted,
    marginTop: 2,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xlarge,
    paddingHorizontal: spacing.large,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
    marginBottom: spacing.medium,
  },
  emptyIcon: {
    fontSize: 28,
  },
  emptyTitle: {
    ...typography.h3,
    textAlign: 'center',
  },
  emptyMessage: {
    ...typography.bodySmall,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
  },
  emptyAction: {
    alignSelf: 'stretch',
    marginTop: spacing.large,
  },
  chip: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.large,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  chipText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  chipTextSelected: {
    color: colors.surface,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.medium,
  },
  sectionTitleCopy: {
    flex: 1,
  },
  sectionTitle: {
    ...typography.h3,
  },
  sectionSubtitle: {
    ...typography.bodySmall,
    color: colors.muted,
    marginTop: 2,
  },
  sectionAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: spacing.medium,
  },
  sectionActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xlarge,
  },
  loadingText: {
    ...typography.bodySmall,
    color: colors.muted,
    marginTop: spacing.medium,
    textAlign: 'center',
  },
});
