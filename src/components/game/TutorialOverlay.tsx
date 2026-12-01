import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';

export const TUTORIAL_STEPS = [
  'Grab a node.',
  'Drag it to move the network.',
  'Bring 3 nodes of the same colour together – then let go.',
  'Clear nodes, earn points and survive as long as possible.',
] as const;

interface TutorialOverlayProps {
  step: number;
  onDone: () => void;
}

/** Short interactive tutorial card, shown in place of the score so it never covers the board. */
export function TutorialOverlay({ step, onDone }: TutorialOverlayProps) {
  if (step < 0 || step >= TUTORIAL_STEPS.length) return null;
  const last = step === TUTORIAL_STEPS.length - 1;
  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View key={step} entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} style={styles.card}>
        <View style={styles.dots}>
          {TUTORIAL_STEPS.map((_, i) => (
            <View key={i} style={[styles.dot, i <= step && styles.dotActive]} />
          ))}
        </View>
        <Text style={styles.text}>{TUTORIAL_STEPS[step]}</Text>
        {last ? (
          <Pressable accessibilityRole="button" onPress={onDone} style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}>
            <Text style={styles.buttonText}>{"LET'S GO"}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  card: {
    maxWidth: 300,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(17,21,34,0.94)',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 7,
  },
  dots: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.faint,
  },
  dotActive: {
    backgroundColor: COLORS.aqua,
  },
  text: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  button: {
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: COLORS.text,
  },
  buttonText: {
    color: COLORS.background,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
