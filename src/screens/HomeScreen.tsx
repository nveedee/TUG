import React, { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NetworkView } from '../components/game/NetworkView';
import { IconButton } from '../components/ui/IconButton';
import { SettingsIcon, SoundIcon } from '../components/ui/Icons';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { COLORS } from '../constants/colors';
import { GameController } from '../game/state/GameController';
import type { Bounds } from '../game/types/game.types';
import { useAppData } from '../hooks/useAppData';

interface HomeScreenProps {
  onPlay: () => void;
  onSettings: () => void;
}

export function HomeScreen({ onPlay, onSettings }: HomeScreenProps) {
  const { data, updateSettings } = useAppData();
  const insets = useSafeAreaInsets();

  const createPreview = useCallback(
    (bounds: Bounds) => new GameController({ bounds, preview: true, nodeCount: 9 }),
    [],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 18 }]}>
      <Animated.View entering={FadeInDown.duration(500)} style={styles.header}>
        <Text style={styles.logo}>TUG</Text>
        <Text style={styles.tagline}>PULL · CONNECT · CLEAR</Text>
      </Animated.View>

      <View style={styles.preview}>
        <NetworkView gameKey="preview" createController={createPreview} running interactive />
      </View>

      <Animated.View entering={FadeInDown.duration(500).delay(120)} style={styles.actions}>
        <PrimaryButton label="PLAY" large onPress={onPlay} style={styles.play} testID="play" />
        <View style={styles.bestRow}>
          <Text style={styles.bestLabel}>BEST</Text>
          <Text style={styles.bestValue}>{data.stats.highScore.toLocaleString('en-US')}</Text>
        </View>
      </Animated.View>

      <View style={styles.footer}>
        <IconButton label="Settings" onPress={onSettings} testID="settings">
          <SettingsIcon size={20} />
        </IconButton>
        <IconButton
          label={data.settings.soundEnabled ? 'Sound on' : 'Sound off'}
          onPress={() => updateSettings({ soundEnabled: !data.settings.soundEnabled })}
        >
          <SoundIcon size={20} on={data.settings.soundEnabled} color={data.settings.soundEnabled ? COLORS.text : COLORS.muted} />
        </IconButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    color: COLORS.text,
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: 18,
    marginRight: -18,
  },
  tagline: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3.5,
  },
  preview: {
    flex: 1,
    marginVertical: 18,
  },
  actions: {
    alignItems: 'center',
    gap: 16,
  },
  play: {
    width: '100%',
    maxWidth: 320,
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  bestLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
  },
  bestValue: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    marginTop: 26,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
