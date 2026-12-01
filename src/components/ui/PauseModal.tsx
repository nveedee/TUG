import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { COLORS } from '../../constants/colors';
import { PrimaryButton } from './PrimaryButton';

interface PauseModalProps {
  soundEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleSound: () => void;
}

export function PauseModal({ soundEnabled, onResume, onRestart, onMainMenu, onToggleSound }: PauseModalProps) {
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={styles.overlay}>
      <Animated.View entering={FadeInDown.duration(240)} style={styles.panel}>
        <Text style={styles.title}>PAUSED</Text>
        <View style={styles.buttons}>
          <PrimaryButton label="RESUME" onPress={onResume} testID="resume" />
          <PrimaryButton label="RESTART" variant="secondary" onPress={onRestart} />
          <PrimaryButton label="MAIN MENU" variant="secondary" onPress={onMainMenu} />
          <PrimaryButton label={soundEnabled ? 'SOUND ON' : 'SOUND OFF'} variant="ghost" onPress={onToggleSound} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,10,18,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  panel: {
    width: '100%',
    maxWidth: 340,
    gap: 28,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 6,
    textAlign: 'center',
  },
  buttons: {
    gap: 12,
  },
});
