import { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import type { AvatarState } from '../../types/app';
import { TokyoStatus } from './TokyoStatus';

type Props = { state: AvatarState; animated?: boolean; compact?: boolean };
export function TokyoAvatar({ state, animated = true, compact = false }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;
  const active = ['thinking', 'speaking', 'listening'].includes(state);
  const accent = ['error', 'warning', 'serious'].includes(state) ? '#ff727c' : state === 'happy' ? '#7ee0ab' : '#69d5de';
  useEffect(() => {
    pulse.setValue(0);
    if (!animated || !active) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 1100, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, animated, pulse]);
  return <View style={[styles.wrap, compact && styles.compact]}>
    <View style={[styles.frame, compact && styles.smallFrame, { borderColor: accent }]}>
      <Image source={require('../../../assets/tokyo-realistic.png')} accessibilityLabel="Tokyo, an original AI assistant character" style={styles.portrait} resizeMode="cover" />
      <Animated.View style={[styles.indicator, { backgroundColor: accent, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }]} />
    </View>
    {!compact && <TokyoStatus state={state} />}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 252, alignSelf: 'center', gap: 10 },
  compact: { width: 56 },
  frame: { width: '100%', aspectRatio: 0.8, borderRadius: 8, overflow: 'hidden', borderWidth: 1, backgroundColor: '#151a1d' },
  smallFrame: { aspectRatio: 1, borderRadius: 8 },
  portrait: { width: '100%', height: '100%' },
  indicator: { position: 'absolute', bottom: 0, height: 3, left: 0, right: 0 },
});
