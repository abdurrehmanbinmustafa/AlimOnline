export const colors = Object.freeze({
  canvas: '#E8F4EB',
  surface: '#FFFFFF',
  surfaceAlt: '#E1F1E5',
  brand: '#11734E',
  brandDark: '#14532D',
  brandSoft: '#D7EDDF',
  hero: '#0B4D33',
  gold: '#E8A13A',
  text: '#17251D',
  textSecondary: '#425248',
  muted: '#6D7C72',
  border: '#C9DDCE',
  borderSoft: '#D8E8DD',
  outline: '#A1B8A7',
  shadow: '#143B2A',
  success: '#1E8656',
  successSoft: '#E5F6EC',
  danger: '#B84848',
  dangerSoft: '#FCEBEC',
  warning: '#AC741D',
  warningSoft: '#FFF4D6',
  info: '#35737A',
  infoSoft: '#E8F3F2',
});

export const radius = Object.freeze({
  control: 12,
  surface: 16,
  small: 10,
  pill: 999,
});

export const spacing = Object.freeze({
  xsmall: 4,
  small: 8,
  medium: 12,
  large: 16,
  xlarge: 24,
  xxlarge: 32,
});

export const typography = Object.freeze({
  display: Object.freeze({
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    color: colors.text,
  }),
  h1: Object.freeze({
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    color: colors.text,
  }),
  h2: Object.freeze({
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: colors.text,
  }),
  h3: Object.freeze({
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  }),
  body: Object.freeze({
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '400',
    color: colors.text,
  }),
  bodySmall: Object.freeze({
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    color: colors.textSecondary,
  }),
  caption: Object.freeze({
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors.muted,
  }),
  label: Object.freeze({
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.text,
  }),
});

export const shadows = Object.freeze({
  card: Object.freeze({
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  }),
  raised: Object.freeze({
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  }),
});
