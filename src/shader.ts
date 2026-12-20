import { Skia } from '@shopify/react-native-skia';

/**
 * Real-time single-pass dehaze (approximate Dark Channel Prior) + local contrast.
 *  - dark channel: min over a sparse 5x5 neighbourhood (step = radius px)
 *  - transmission t = 1 - omega * dark / A
 *  - recovered J = (I - A) / max(t, t0) + A
 *  - detail boost (unsharp mask) to make lane markings & edges pop
 */
export const DEHAZE_SKSL = `
uniform shader image;
uniform float strength;   // 0..1  (omega)
uniform float detail;     // 0..1  edge / local-contrast boost
uniform float radius;     // sampling step in px
uniform float airlight;   // 0..1  estimated fog brightness
uniform float gammaOut;   // output gamma

float minc(float3 c) { return min(c.r, min(c.g, c.b)); }

half4 main(float2 p) {
  float3 src = float3(image.eval(p).rgb);
  float3 A = float3(airlight);

  float dark = 1.0;
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      float3 s = float3(image.eval(p + float2(float(x), float(y)) * radius).rgb);
      dark = min(dark, minc(s / A));
    }
  }

  float t = max(1.0 - strength * 0.95 * dark, 0.15);
  float3 J = (src - A) / t + A;

  float3 blur = (
    float3(image.eval(p + float2(radius, 0.0)).rgb) +
    float3(image.eval(p - float2(radius, 0.0)).rgb) +
    float3(image.eval(p + float2(0.0, radius)).rgb) +
    float3(image.eval(p - float2(0.0, radius)).rgb)) * 0.25;
  J += (src - blur) * detail * 3.0;

  J = pow(clamp(J, 0.0, 1.0), float3(gammaOut));
  return half4(half3(J), 1.0);
}
`;

let effect: ReturnType<typeof Skia.RuntimeEffect.Make> | undefined;
function getEffect() {
  if (effect === undefined) {
    try {
      effect = Skia.RuntimeEffect.Make(DEHAZE_SKSL);
    } catch {
      effect = null;
    }
  }
  return effect;
}

export type Preset = 'day' | 'night';

export const PRESETS: Record<Preset, { airlight: number; gammaOut: number }> = {
  day: { airlight: 0.88, gammaOut: 0.95 },
  night: { airlight: 0.5, gammaOut: 0.8 },
};

export function makeDehazePaint(opts: {
  strength: number;
  detail: number;
  preset: Preset;
}) {
  const eff = getEffect();
  if (!eff) return null;
  const builder = Skia.RuntimeShaderBuilder(eff);
  const p = PRESETS[opts.preset];
  builder.setUniform('strength', [opts.strength]);
  builder.setUniform('detail', [opts.detail]);
  builder.setUniform('radius', [3]);
  builder.setUniform('airlight', [p.airlight]);
  builder.setUniform('gammaOut', [p.gammaOut]);
  const filter = Skia.ImageFilter.MakeRuntimeShader(builder, null, null);
  const paint = Skia.Paint();
  paint.setImageFilter(filter);
  return paint;
}
