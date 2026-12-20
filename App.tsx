import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  useSkiaFrameProcessor,
} from 'react-native-vision-camera';
import { makeDehazePaint, Preset } from './src/shader';

const clamp = (v: number, lo: number, hi: number) =>
  Math.round(Math.min(hi, Math.max(lo, v)) * 10) / 10;

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: String(e) };
  }
  render() {
    if (this.state.error) {
      return (
        <View style={styles.center}>
          <Text style={styles.title}>Error</Text>
          <Text style={styles.body} selectable>
            {this.state.error}
          </Text>
          <Text style={styles.body}>Is screen ka screenshot bhej dein.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <Main />
    </ErrorBoundary>
  );
}

function Main() {
  useKeepAwake();
  const [accepted, setAccepted] = useState(false);
  const { hasPermission, requestPermission } = useCameraPermission();

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  }, []);

  if (!accepted) {
    return (
      <View style={styles.center}>
        <StatusBar hidden />
        <Text style={styles.title}>⚠️ Fog Vision</Text>
        <Text style={styles.body}>
          • Phone ko dashboard mount pe lagayen, haath mein na pakden.{'\n'}
          • Yeh sirf madad hai, sadak pe nazar rakhna zaroori hai.{'\n'}
          • Gehri dhund mein camera bhi nahi dekh sakta. Speed kam rakhen, fog lights on rakhen.
        </Text>
        <Pressable
          style={styles.bigBtn}
          onPress={async () => {
            if (!hasPermission) await requestPermission();
            setAccepted(true);
          }}>
          <Text style={styles.bigBtnText}>Samajh gaya, shuru karen</Text>
        </Pressable>
      </View>
    );
  }

  if (!hasPermission) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Camera permission chahiye.</Text>
        <Pressable style={styles.bigBtn} onPress={requestPermission}>
          <Text style={styles.bigBtnText}>Permission den</Text>
        </Pressable>
      </View>
    );
  }

  return <FogCamera />;
}

function FogCamera() {
  const device = useCameraDevice('back');
  const format = useCameraFormat(device, [
    { videoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);

  const [enabled, setEnabled] = useState(false);
  const [strength, setStrength] = useState(0.8);
  const [detail, setDetail] = useState(0.5);
  const [preset, setPreset] = useState<Preset>('day');
  const [dim, setDim] = useState(false);

  const [camError, setCamError] = useState<string | null>(null);
  const { paint, shaderError } = useMemo(() => {
    try {
      const p = makeDehazePaint({ strength, detail, preset });
      return { paint: p, shaderError: p ? null : 'Shader compile nahi hua' };
    } catch (e) {
      return { paint: null, shaderError: String(e) };
    }
  }, [strength, detail, preset]);
  const paintError = camError ?? shaderError;

  const frameProcessor = useSkiaFrameProcessor(
    (frame) => {
      'worklet';
      if (paint != null) {
        frame.render(paint);
      } else {
        frame.render();
      }
    },
    [paint],
  );
  const useFilter = enabled && paint != null;

  if (device == null) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Back camera nahi mila.</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        format={format}
        fps={30}
        isActive
        pixelFormat="rgb"
        frameProcessor={useFilter ? frameProcessor : undefined}
        onError={(e) => setCamError(e.message)}
      />
      {paintError && (
        <Text style={styles.err} numberOfLines={3}>
          {paintError}
        </Text>
      )}
      {dim && <View pointerEvents="none" style={styles.dim} />}

      <View style={styles.panel}>
        <Btn label={enabled ? 'FILTER ON' : 'FILTER OFF'} active={enabled} onPress={() => setEnabled(!enabled)} />
        <Stepper
          label="Dhund"
          value={strength}
          onMinus={() => setStrength(clamp(strength - 0.1, 0.2, 1))}
          onPlus={() => setStrength(clamp(strength + 0.1, 0.2, 1))}
        />
        <Stepper
          label="Edges"
          value={detail}
          onMinus={() => setDetail(clamp(detail - 0.1, 0, 1))}
          onPlus={() => setDetail(clamp(detail + 0.1, 0, 1))}
        />
        <Btn
          label={preset === 'day' ? '☀️ DAY' : '🌙 NIGHT'}
          active
          onPress={() => setPreset(preset === 'day' ? 'night' : 'day')}
        />
        <Btn label={dim ? 'DIM ON' : 'DIM OFF'} active={dim} onPress={() => setDim(!dim)} />
      </View>
    </View>
  );
}

function Btn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.btn, active && styles.btnActive]}>
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

function Stepper(props: { label: string; value: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={props.onMinus} style={styles.stepBtn}>
        <Text style={styles.btnText}>−</Text>
      </Pressable>
      <Text style={styles.stepLabel}>
        {props.label}
        {'\n'}
        {Math.round(props.value * 100)}%
      </Text>
      <Pressable onPress={props.onPlus} style={styles.stepBtn}>
        <Text style={styles.btnText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: '#ffd54a', fontSize: 28, fontWeight: '800', marginBottom: 12 },
  body: { color: '#eee', fontSize: 16, lineHeight: 26, maxWidth: 560 },
  bigBtn: { marginTop: 20, backgroundColor: '#ffd54a', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  bigBtnText: { color: '#000', fontSize: 18, fontWeight: '800' },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: {
    position: 'absolute',
    right: 12,
    top: 12,
    bottom: 12,
    width: 130,
    justifyContent: 'space-between',
  },
  btn: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderColor: '#555',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnActive: { borderColor: '#ffd54a' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  stepBtn: { padding: 12 },
  err: { position: 'absolute', left: 12, bottom: 12, right: 160, color: '#ff6b6b', backgroundColor: 'rgba(0,0,0,0.7)', padding: 8, fontSize: 12 },
  stepLabel: { color: '#fff', fontSize: 12, textAlign: 'center' },
});
