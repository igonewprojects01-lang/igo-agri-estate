import { Canvas, useFrame, useThree, type CanvasProps } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Paused, useEstateStore } from '../../store/useEstateStore';
import { setSnapshot } from '../../utils/snapshot';
import { Preparing } from './Preparing';
import type { Quality } from './realism';
import { SHADOWS, ticker } from './three-utils';

/** Loaded only when the high-detail level is on */
const PostFX = lazy(() => import('./PostFX'));

/** Everything in the scene is drawn once, also what is out of view, so nothing has to be sent to the graphics card while the visitor turns the view. */
function drawAll(scene: THREE.Scene, draw: () => void) {
  const undo: (() => void)[] = [];
  scene.traverse((o) => {
    if (o.frustumCulled) {
      o.frustumCulled = false;
      undo.push(() => (o.frustumCulled = true));
    }
    if (o.userData.stock) {
      o.visible = true;
      undo.push(() => (o.visible = false));
    }
  });
  draw();
  undo.forEach((f) => f());
}

/**
 * Compiles every material in the background, draws the first frame, and on "Auto" times a few
 * frames to see whether this computer can afford the high-detail effects and stay smooth.
 */
function Warmup({ onReady, probe }: { onReady: () => void; probe: boolean }) {
  const { gl, scene, camera, advance } = useThree();
  const setTier = useEstateStore((s) => s.setAutoTier);
  useEffect(() => {
    let live = true;
    const go = async () => {
      await gl.compileAsync(scene, camera).catch(() => undefined);
      if (!live) return;
      drawAll(scene, () => advance(performance.now() / 1000, true));
      if (probe) {
        const ctx = gl.getContext();
        const px = new Uint8Array(4);
        const frame = () => {
          const t = performance.now();
          gl.render(scene, camera);
          ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px); // waits for the graphics card
          return performance.now() - t;
        };
        frame();
        const ms = Math.min(frame(), frame(), frame());
        // scaled to a full-HD canvas: the effects cost several times the plain picture
        const full = ms * Math.max(1, (1920 * 1080) / (gl.domElement.width * gl.domElement.height));
        const tier = full < 4 ? 'cinematic' : 'balanced';
        setTier(tier);
        if (tier === 'cinematic') return; // the effects load next, and get ready behind the same cover
      }
      onReady();
    };
    void go();
    return () => {
      live = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Shadows are redrawn four times a second, or 30 while a unit is being placed: the sun stands still and animals walk slowly. */
function ShadowPulse() {
  const { gl } = useThree();
  const [due] = useState(ticker);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl]);
  useFrame(({ clock }) => {
    if (due(clock.elapsedTime, performance.now() < SHADOWS.busyUntil ? 0.03 : 0.25)) gl.shadowMap.needsUpdate = true;
  }, -1);
  return null;
}

/** Watches the real frame times and reports when more than half of them arrive late. */
function FrameWatch({ onSlow }: { onSlow: () => void }) {
  const seen = useRef({ n: -40, late: 0 });
  useFrame((_, dt) => {
    if (dt > 0.25) return; // the page was in the background
    const s = seen.current;
    s.n++;
    if (s.n <= 0) return;
    if (dt > 1 / 45) s.late++;
    if (s.n < 50) return;
    if (s.late > 25) onSlow();
    s.n = s.late = 0;
  });
  return null;
}

/** Lets the PDF take a picture of this view without keeping every frame in memory. */
function Snapshot() {
  const { gl, advance } = useThree();
  const paused = useContext(Paused);
  useEffect(() => {
    if (paused) return;
    setSnapshot(() => {
      advance(performance.now() / 1000, true);
      return gl.domElement.toDataURL('image/jpeg', 0.85);
    });
    return () => setSnapshot(null);
  }, [gl, advance, paused]);
  return null;
}

/** The detail level in use: the visitor's choice, or what this computer can run smoothly. */
export function useQuality(): Quality {
  const wanted = useEstateStore((s) => s.quality);
  const tier = useEstateStore((s) => s.autoTier);
  return wanted === 'auto' ? (tier ?? 'balanced') : wanted;
}

/** Most pixels to draw per frame. Small views stay at full sharpness; a full-screen one is capped, so turning it stays smooth. */
const MAX_PIXELS: Record<Quality, number> = { balanced: 1.25e6, cinematic: 2.4e6 };

/** Reading back shader logs stalls the page for half a second, so it is only done during development. */
function makeRenderer(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.debug.checkShaderErrors = import.meta.env.DEV;
  return gl;
}

interface Props extends Pick<CanvasProps, 'camera' | 'onPointerMissed' | 'onCreated' | 'className'> {
  children: ReactNode;
  testId?: string;
  /** Record this view for the proposal PDF */
  snapshot?: boolean;
  /** Size of the soft contact shadows, and darkness of the picture corners, in high detail */
  aoRadius?: number;
  vignette?: number;
}

/** Shared 3D canvas: warmed up behind a cover, capped resolution, throttled shadows. */
export function Stage3D({ children, camera, testId, snapshot, aoRadius = 0.6, vignette = 0.5, ...rest }: Props) {
  const quality = useQuality();
  const paused = useContext(Paused);
  const auto = useEstateStore((s) => s.quality === 'auto' && s.autoTier === null);
  const [warm, setWarm] = useState<Quality | null>(null);
  const ready = warm === quality;
  const [covered, setCovered] = useState(true);
  useEffect(() => {
    if (!ready) {
      setCovered(true);
      return;
    }
    const t = setTimeout(() => setCovered(false), 550);
    return () => clearTimeout(t);
  }, [ready]);

  const box = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState(1e5);
  const [ease, setEase] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setArea(Math.max(1, el.clientWidth * el.clientHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const slow = useCallback(() => setEase((e) => Math.max(0.4, e * 0.72)), []);
  const sharp = Math.min(window.devicePixelRatio || 1, 1.75);
  const dpr = Math.round(Math.max(0.6, Math.min(sharp, Math.sqrt((MAX_PIXELS[quality] * ease) / area))) * 50) / 50;

  return (
    <div ref={box} className="relative h-full w-full" data-testid={testId}>
      <Canvas {...rest} camera={camera} shadows={{ type: THREE.PCFSoftShadowMap }} frameloop={ready && !paused ? 'always' : 'never'} dpr={dpr} gl={makeRenderer}>
        {children}
        <ShadowPulse />
        <FrameWatch onSlow={slow} />
        {snapshot && <Snapshot />}
        {quality === 'cinematic' ? (
          <Suspense fallback={null}>
            <PostFX aoRadius={aoRadius} vignette={vignette} />
            <Warmup key="high" onReady={() => setWarm('cinematic')} probe={false} />
          </Suspense>
        ) : (
          <Warmup key="plain" onReady={() => setWarm('balanced')} probe={auto} />
        )}
      </Canvas>
      {covered && <Preparing done={ready} />}
    </div>
  );
}
