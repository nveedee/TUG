import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { createFrameBuffer, type RenderModel } from '../../game/render/FrameLayout';
import type { GameController } from '../../game/state/GameController';
import type { Bounds } from '../../game/types/game.types';
import { useGameLoop } from '../../hooks/useGameLoop';
import { GameBoard } from './GameBoard';

interface NetworkViewProps {
  /** Creates a controller once the board size is known. */
  createController: (bounds: Bounds) => GameController;
  /** Changing the key creates a fresh controller (restart). */
  gameKey: number | string;
  running: boolean;
  interactive?: boolean;
  onReady?: (controller: GameController) => void;
  style?: StyleProp<ViewStyle>;
  /** Overlay content (score popups, tutorial ...), positioned in board space. */
  children?: React.ReactNode;
}

const EMPTY_MODEL: RenderModel = { version: -1, nodes: [], edges: [], particles: [], hints: [], preview: [] };

/**
 * Measures itself, owns a GameController, runs the loop, renders the
 * network and forwards touch input (grab / drag / release) to the controller.
 */
export function NetworkView({
  createController,
  gameKey,
  running,
  interactive = true,
  onReady,
  style,
  children,
}: NetworkViewProps) {
  const [size, setSize] = useState<Bounds | null>(null);
  const [controller, setController] = useState<GameController | null>(null);
  const [model, setModel] = useState<RenderModel>(EMPTY_MODEL);
  const frame = useSharedValue<number[]>(createFrameBuffer());
  const controllerRef = useRef<GameController | null>(null);
  const createRef = useRef(createController);
  const readyRef = useRef(onReady);
  useEffect(() => {
    createRef.current = createController;
    readyRef.current = onReady;
  }, [createController, onReady]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width < 10 || height < 10) return;
    setSize((prev) => (prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1 ? prev : { width, height }));
  }, []);

  // (Re)create the controller for a new round or the first valid size.
  const hasSize = size !== null;
  useEffect(() => {
    if (!hasSize || !size) return;
    const c = createRef.current({ width: size.width, height: size.height });
    c.events.onStructureChange = (m) => setModel(m);
    controllerRef.current = c;
    setModel(c.getRenderModel());
    setController(c);
    readyRef.current?.(c);
    return () => {
      c.events = {};
      if (controllerRef.current === c) controllerRef.current = null;
    };
    // size changes after creation are handled by resize below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameKey, hasSize]);

  useEffect(() => {
    if (size && controller) controller.resize(size);
  }, [size, controller]);

  useGameLoop(controller, frame, running);

  const pan = usePanGesture({
    minDistance: 0,
    disableReanimated: true,
    enabled: interactive,
    onBegin: (e) => {
      controllerRef.current?.grab(e.x, e.y);
    },
    onUpdate: (e) => {
      controllerRef.current?.dragTo(e.x, e.y);
    },
    onFinalize: () => {
      controllerRef.current?.release();
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.container, style]} onLayout={onLayout} collapsable={false}>
        {size && controller ? (
          <GameBoard width={size.width} height={size.height} radius={controller.world.radius} model={model} frame={frame} />
        ) : null}
        {children}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
});
