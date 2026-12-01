import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from './src/constants/colors';
import { AppDataProvider, useAppData } from './src/hooks/useAppData';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AudioService } from './src/services/AudioService';

type Screen = 'home' | 'game' | 'settings';

function Root() {
  const { loaded } = useAppData();
  const [screen, setScreen] = useState<Screen>('home');

  useEffect(() => {
    AudioService.init();
  }, []);

  if (!loaded) return <View style={styles.fill} />;

  return (
    <View style={styles.fill}>
      {screen === 'home' ? (
        <Animated.View key="home" style={styles.fill} entering={FadeIn.duration(280)} exiting={FadeOut.duration(180)}>
          <HomeScreen onPlay={() => setScreen('game')} onSettings={() => setScreen('settings')} />
        </Animated.View>
      ) : null}
      {screen === 'game' ? (
        <Animated.View key="game" style={styles.fill} entering={FadeIn.duration(320)} exiting={FadeOut.duration(180)}>
          <GameScreen onExit={() => setScreen('home')} />
        </Animated.View>
      ) : null}
      {screen === 'settings' ? (
        <Animated.View key="settings" style={styles.fill} entering={FadeIn.duration(240)} exiting={FadeOut.duration(160)}>
          <SettingsScreen onBack={() => setScreen('home')} />
        </Animated.View>
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppDataProvider>
          <StatusBar style="light" />
          <Root />
        </AppDataProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.background,
  },
});
