import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import type { HapticKind } from '../game/types/game.types';

/**
 * Optional haptic feedback. Silently does nothing on platforms or devices
 * without support (web, simulators, devices without a taptic engine).
 */
class HapticsServiceImpl {
  private enabled = true;
  private readonly supported = Platform.OS === 'ios' || Platform.OS === 'android';

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  trigger(kind: HapticKind): void {
    if (!this.enabled || !this.supported) return;
    let p: Promise<void>;
    switch (kind) {
      case 'grab':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'match':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'bigCombo':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'tick':
        p = Haptics.selectionAsync();
        break;
      case 'gameOver':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
      default:
        return;
    }
    p.catch(() => {
      // Haptics unavailable on this device: disable silently.
      this.enabled = false;
    });
  }
}

export const HapticsService = new HapticsServiceImpl();
