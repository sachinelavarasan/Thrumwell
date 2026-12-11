import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { Button } from './button';
import { AppText } from './text';

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onCancel} accessibilityLabel="Dismiss">
        <Pressable style={[styles.sheet, { backgroundColor: colors.surface }]} accessibilityViewIsModal onPress={() => {}}>
          <AppText variant="h2" accessibilityRole="header">
            {title}
          </AppText>
          {message ? <AppText variant="bodySecondary">{message}</AppText> : null}
          <View style={styles.actions}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} />
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} onPress={onConfirm} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: Space.xxl },
  sheet: { borderRadius: Radius.lg, padding: Space.xxl, gap: Space.md },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Space.sm, marginTop: Space.sm },
});
