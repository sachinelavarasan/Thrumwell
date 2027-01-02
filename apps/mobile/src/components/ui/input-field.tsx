import { forwardRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, FontFamily, Radius, Space, TouchTarget } from '@/theme/tokens';

import { AppText } from './text';

export interface InputFieldProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  /** Unit shown inside the field's trailing edge, e.g. "kg". */
  suffix?: string;
}

export const InputField = forwardRef<TextInput, InputFieldProps>(function InputField(
  { label, error, hint, suffix, style, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const edge = error ? colors.negative : focused ? colors.accent : colors.borderStrong;
  return (
    <View style={styles.wrap}>
      <AppText variant="caption" color="textSecondary">
        {label}
      </AppText>
      <View style={[styles.field, { backgroundColor: colors.surface, borderColor: edge }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          style={[styles.input, { color: colors.text }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {suffix ? <AppText variant="bodySecondary">{suffix}</AppText> : null}
      </View>
      {error ? (
        <AppText variant="caption" color="negative" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption">{hint}</AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: Space.xs },
  field: {
    minHeight: TouchTarget,
    borderWidth: Border.width,
    borderRadius: Radius.md,
    paddingHorizontal: Space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  input: { flex: 1, fontFamily: FontFamily.medium, fontSize: 16, paddingVertical: Space.sm },
});
