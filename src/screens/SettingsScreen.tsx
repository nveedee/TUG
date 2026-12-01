import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../components/ui/IconButton';
import { BackIcon } from '../components/ui/Icons';
import { COLORS } from '../constants/colors';
import { useAppData } from '../hooks/useAppData';
import { AudioService } from '../services/AudioService';

interface SettingsScreenProps {
  onBack: () => void;
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        AudioService.play('click');
        onChange(!value);
      }}
      style={styles.row}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={[styles.switch, value && styles.switchOn]}>
        <View style={[styles.knob, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{typeof value === 'number' ? value.toLocaleString('en-US') : value}</Text>
    </View>
  );
}

export function SettingsScreen({ onBack }: SettingsScreenProps) {
  const { data, updateSettings, setTutorialDone, resetStats } = useAppData();
  const insets = useSafeAreaInsets();
  const [confirmReset, setConfirmReset] = useState(false);
  const s = data.stats;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <IconButton label="Back" onPress={onBack} testID="back">
          <BackIcon size={20} />
        </IconButton>
        <Text style={styles.title}>SETTINGS</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.card}>
          <Toggle label="Sound" value={data.settings.soundEnabled} onChange={(v) => updateSettings({ soundEnabled: v })} />
          <View style={styles.divider} />
          <Toggle label="Haptics" value={data.settings.hapticsEnabled} onChange={(v) => updateSettings({ hapticsEnabled: v })} />
          <View style={styles.divider} />
          <Pressable
            accessibilityRole="button"
            style={styles.row}
            onPress={() => {
              AudioService.play('click');
              setTutorialDone(false);
            }}
          >
            <Text style={styles.rowLabel}>Replay tutorial</Text>
            <Text style={styles.rowHint}>{data.tutorialDone ? 'Start' : 'Next game'}</Text>
          </Pressable>
        </View>

        <Text style={styles.section}>STATISTICS</Text>
        <View style={styles.card}>
          <StatRow label="Best score" value={s.highScore} />
          <StatRow label="Games played" value={s.gamesPlayed} />
          <StatRow label="Combinations" value={s.totalCombinations} />
          <StatRow label="Best combo" value={s.bestCombo ? `×${s.bestCombo}` : '–'} />
          <StatRow label="Largest group" value={s.largestGroup || '–'} />
          <StatRow label="Nodes cleared" value={s.totalNodesCleared} />
          <StatRow label="Moves" value={s.totalMoves} />
          <StatRow label="Average score" value={s.gamesPlayed ? Math.round(s.totalScore / s.gamesPlayed) : '–'} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            AudioService.play('click');
            if (confirmReset) {
              resetStats();
              setConfirmReset(false);
            } else setConfirmReset(true);
          }}
          style={styles.reset}
        >
          <Text style={[styles.resetText, confirmReset && { color: COLORS.pink }]}>
            {confirmReset ? 'TAP AGAIN TO RESET' : 'RESET STATISTICS'}
          </Text>
        </Pressable>

        <Text style={styles.footer}>TUG · v1.1.0</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 16,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 5,
  },
  content: {
    paddingTop: 16,
    gap: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  row: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLabel: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '500',
  },
  rowHint: {
    color: COLORS.aqua,
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  switch: {
    width: 46,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
  },
  switchOn: {
    backgroundColor: 'rgba(85,230,208,0.22)',
    borderColor: COLORS.aqua,
  },
  knob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.muted,
  },
  knobOn: {
    backgroundColor: COLORS.aqua,
    transform: [{ translateX: 18 }],
  },
  section: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
    marginTop: 12,
    marginLeft: 4,
  },
  statRow: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 15,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  reset: {
    alignSelf: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  resetText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2.5,
  },
  footer: {
    color: COLORS.faint,
    fontSize: 11,
    textAlign: 'center',
    letterSpacing: 2,
  },
});
