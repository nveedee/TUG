import { useEffect, useRef } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { createFrameBuffer } from '../game/render/FrameLayout';
import type { GameController } from '../game/state/GameController';

/**
 * Drives a GameController with requestAnimationFrame while `running`.
 *
 * Physics runs on the JS thread in fixed steps; the resulting frame is sent
 * to the UI thread through ONE shared value – no React re-render per frame.
 * The loop is fully stopped (no RAF) while not running.
 */
export function useGameLoop(
  controller: GameController | null,
  frame: SharedValue<number[]>,
  running: boolean,
): void {
  const bufferRef = useRef<number[]>(createFrameBuffer());

  useEffect(() => {
    if (!controller || !running) return;
    let raf = 0;
    let last = -1;
    const buffer = bufferRef.current;

    const tick = (t: number) => {
      if (last < 0) last = t;
      const dt = (t - last) / 1000;
      last = t;
      controller.update(dt);
      if (controller.writeFrame(buffer)) {
        frame.value = buffer.slice();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [controller, running, frame]);
}
