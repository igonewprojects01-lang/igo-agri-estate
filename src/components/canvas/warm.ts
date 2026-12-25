import { cloudCover, crownGeo, farmPatchwork, leaves, palmCrownGeo } from './realism';
import { concreteTex, grassTex, gravelTex, noiseNormal, soilTex } from './three-utils';

/** Pictures and shapes both 3D views need. Made ahead of time, one per idle moment, so a view opens sooner. */
export const WARM: (() => unknown)[] = [
  farmPatchwork,
  () => noiseNormal('terrain', 3),
  () => noiseNormal('grass', 2),
  () => noiseNormal('gravel', 3.2),
  () => noiseNormal('road', 2),
  () => noiseNormal('soil', 2.6),
  () => noiseNormal('concrete', 2.6),
  grassTex,
  gravelTex,
  soilTex,
  concreteTex,
  cloudCover,
  leaves,
  () => crownGeo(0, 'near'),
  () => crownGeo(0, 'far'),
  () => palmCrownGeo('near'),
  () => palmCrownGeo('far'),
];
