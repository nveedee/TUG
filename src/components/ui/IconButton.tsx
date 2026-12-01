import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { COLORS } from '../../constants/colors';
import { AudioService } from '../../services/AudioService';

interface IconButtonProps {
  onPress: () => void;
  label: string;
  children: React.ReactNode;
  testID?: string;
}

export function IconButton({ onPress, label, children, testID }: IconButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={() => {
        AudioService.play('click');
        onPress();
      }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pressed: {
    opacity: 0.6,
  },
});
