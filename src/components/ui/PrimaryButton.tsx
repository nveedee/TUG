import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';
import { AudioService } from '../../services/AudioService';

type Variant = 'primary' | 'secondary' | 'ghost';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  style?: StyleProp<ViewStyle>;
  large?: boolean;
  testID?: string;
}

export function PrimaryButton({ label, onPress, variant = 'primary', style, large, testID }: PrimaryButtonProps) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPressIn={() => {
          scale.set(withTiming(0.96, { duration: 80 }));
        }}
        onPressOut={() => {
          scale.set(withTiming(1, { duration: 140 }));
        }}
        onPress={() => {
          AudioService.play('click');
          onPress();
        }}
        style={[styles.base, large && styles.large, styles[variant]]}
      >
        <Text style={[styles.label, large && styles.labelLarge, variant === 'primary' ? styles.labelPrimary : styles.labelOther]}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  large: {
    height: 62,
    borderRadius: 20,
  },
  primary: {
    backgroundColor: COLORS.text,
  },
  secondary: {
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  labelLarge: {
    fontSize: 18,
    letterSpacing: 4,
  },
  labelPrimary: {
    color: COLORS.background,
  },
  labelOther: {
    color: COLORS.text,
  },
});
