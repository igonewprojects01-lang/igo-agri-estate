import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

/** High detail only: ambient occlusion, bloom, filmic tone mapping, vignette and edge smoothing. */
export default function PostFX({ aoRadius, vignette }: { aoRadius: number; vignette: number }) {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO halfRes aoRadius={aoRadius} intensity={2.2} distanceFalloff={0.8} quality="medium" />
      <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={0.35} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={vignette} />
      <SMAA />
    </EffectComposer>
  );
}
