import React, { useEffect, useRef, useState } from 'react';
import type { Application, SPEObject } from '@splinetool/runtime';
import { SplineScene } from '@/components/ui/splite';
import { Spotlight } from '@/components/ui/spotlight';
import { cn } from '@/lib/utils';

export type GuidePersonaState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'navigating';

// Locally cached copy of https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode
// with automatic fallback to the Spline CDN URL if needed.
export const LOCAL_SPLINE_SCENE = '/scenes/robot.splinecode';
export const REMOTE_SPLINE_SCENE = 'https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode';

interface RigHandle {
  obj: SPEObject;
  baseRot: { x: number; y: number; z: number };
  basePos: { x: number; y: number; z: number };
  baseScale: { x: number; y: number; z: number };
}

interface RigMap {
  heads: RigHandle[];
  necks: RigHandle[];
  leftHands: RigHandle[];
  rightHands: RigHandle[];
  bodies: RigHandle[];
  bots: RigHandle[];
}

class SplineErrorBoundary extends React.Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function toHandle(obj: SPEObject): RigHandle {
  return {
    obj,
    baseRot: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
    basePos: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
    baseScale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
  };
}

function captureRig(app: Application): RigMap {
  const map: RigMap = { heads: [], necks: [], leftHands: [], rightHands: [], bodies: [], bots: [] };
  let all: SPEObject[] = [];
  try {
    all = app.getAllObjects() || [];
  } catch {
    return map;
  }

  for (const obj of all) {
    const rawName = (obj.name || '').trim();
    const n = rawName.toLowerCase();
    if (!n || n.includes('camera') || n.includes('light') || n.includes('floor') || n.includes('ground')) continue;

    // Exact object names inside kZDDjO5HuC9GJUM2/scene.splinecode:
    // Bot, Head, Head 2, Neck, Body, BodyG, Hand LEFT, Hand, Hand Instance
    if (n === 'head' || n === 'head 2' || /\bhead\b/.test(n) || /(face|visor|jaw|mouth|eye)/.test(n)) {
      map.heads.push(toHandle(obj));
    } else if (n === 'neck' || n.includes('neck')) {
      map.necks.push(toHandle(obj));
    } else if (n === 'hand left' || (/hand|arm/.test(n) && /left/.test(n))) {
      map.leftHands.push(toHandle(obj));
    } else if (n === 'hand' || n === 'hand instance' || (/hand|arm/.test(n) && !/left/.test(n))) {
      map.rightHands.push(toHandle(obj));
    } else if (n === 'body' || n === 'bodyg') {
      map.bodies.push(toHandle(obj));
    } else if (n === 'bot' || n === 'robot') {
      map.bots.push(toHandle(obj));
    }
  }
  return map;
}

interface VoiceGuideAvatarProps {
  state: GuidePersonaState;
  /** Live speech emphasis pulse (0..1) triggered on TTS word boundaries. */
  speechPulse: number;
  className?: string;
}

const STATE_BADGE: Record<GuidePersonaState, { label: string; dot: string; text: string }> = {
  idle: { label: '3D Guide Ready', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  listening: { label: 'Listening...', dot: 'bg-rose-400 animate-ping', text: 'text-rose-300' },
  thinking: { label: 'Thinking...', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  speaking: { label: 'Speaking', dot: 'bg-cyan-400 animate-pulse', text: 'text-cyan-300' },
  navigating: { label: 'Navigating UI', dot: 'bg-purple-400 animate-pulse', text: 'text-purple-300' },
};

export const VoiceGuideAvatar: React.FC<VoiceGuideAvatarProps> = ({ state, speechPulse, className }) => {
  const [sceneUrl, setSceneUrl] = useState<string>(
    (import.meta as any).env?.VITE_SPLINE_SCENE || LOCAL_SPLINE_SCENE,
  );
  const [loaded, setLoaded] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const splineRef = useRef<Application | null>(null);
  const rigRef = useRef<RigMap | null>(null);
  const userHoveringRef = useRef(false);
  const lastPointerSentRef = useRef(0);
  const stateRef = useRef<GuidePersonaState>(state);
  const pulseRef = useRef<number>(speechPulse);

  stateRef.current = state;
  pulseRef.current = speechPulse;

  // Procedural 60fps animation — face/head tracking only. Hands are frozen at base pose.
  useEffect(() => {
    if (!loaded) return;
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const app = splineRef.current;
      const rig = rigRef.current;
      const mode = stateRef.current;
      const pulse = pulseRef.current;

      // Drive Spline's built-in LookAt face tracking cleanly when user cursor isn't over canvas
      if (app?.canvas && !userHoveringRef.current && now - lastPointerSentRef.current > 32) {
        lastPointerSentRef.current = now;
        const rect = app.canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          let nx = 0.5 + Math.sin(t * 0.7) * 0.14;
          let ny = 0.44 + Math.cos(t * 0.9) * 0.08;
          if (mode === 'listening') {
            nx = 0.42 + Math.sin(t * 1.4) * 0.08;
            ny = 0.36 + Math.sin(t * 2.2) * 0.06;
          } else if (mode === 'thinking') {
            nx = 0.34 + Math.cos(t * 1.6) * 0.12;
            ny = 0.28 + Math.sin(t * 2.0) * 0.06;
          } else if (mode === 'speaking') {
            nx = 0.5 + Math.sin(t * 2.8) * 0.22;
            ny = 0.42 + Math.sin(t * 6.5) * (0.12 + pulse * 0.08);
          } else if (mode === 'navigating') {
            nx = 0.22 + Math.sin(t * 4.0) * 0.06;
            ny = 0.42;
          }
          try {
            app.canvas.dispatchEvent(
              new PointerEvent('pointermove', {
                bubbles: true,
                clientX: rect.left + rect.width * nx,
                clientY: rect.top + rect.height * ny,
              }),
            );
          } catch {
            /* PointerEvent may be unavailable in test environments */
          }
        }
      }

      if (rig) {
        // ── Head / neck only — hands are frozen ──────────────────────────────
        let headX = Math.sin(t * 1.1) * 0.06;
        let headY = Math.sin(t * 0.7) * 0.12;
        let headZ = Math.cos(t * 0.8) * 0.04;
        let headTalkBobY = 0;
        let botBobY = Math.sin(t * 1.5) * 2.0; // subtle body sway

        if (mode === 'listening') {
          headX = 0.16 + Math.sin(t * 2.2) * 0.05;
          headY = Math.sin(t * 1.5) * 0.16;
          headZ = 0.10;
        } else if (mode === 'thinking') {
          headX = -0.12 + Math.sin(t * 3.0) * 0.06;
          headY = -0.22 + Math.cos(t * 1.8) * 0.12;
        } else if (mode === 'speaking') {
          const cadence = 0.5 + 0.5 * Math.sin(t * 14.5) + pulse * 0.55;
          headX = Math.sin(t * 5.4) * 0.14 + pulse * 0.08;
          headY = Math.sin(t * 2.5) * 0.22;
          headZ = Math.cos(t * 3.2) * 0.08;
          headTalkBobY = cadence * 4.0;
          botBobY = Math.sin(t * 3.8) * 4.0;
        } else if (mode === 'navigating') {
          headY = -0.36 + Math.sin(t * 4.2) * 0.08;
        }

        for (const h of rig.heads) {
          h.obj.rotation.x = h.baseRot.x + headX;
          h.obj.rotation.y = h.baseRot.y + headY;
          h.obj.rotation.z = h.baseRot.z + headZ;
          h.obj.position.y = h.basePos.y + headTalkBobY;
        }
        for (const nk of rig.necks) {
          nk.obj.rotation.x = nk.baseRot.x + headX * 0.5;
          nk.obj.rotation.y = nk.baseRot.y + headY * 0.5;
        }
        // Hands frozen at base pose — no writes to leftHands / rightHands
        for (const b of rig.bodies) {
          b.obj.rotation.y = b.baseRot.y + headY * 0.18;
        }
        for (const bot of rig.bots) {
          bot.obj.position.y = bot.basePos.y + botBobY;
          bot.obj.rotation.y = bot.baseRot.y + headY * 0.15;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [loaded]);

  const badge = STATE_BADGE[state];

  const handleSceneError = () => {
    if (sceneUrl !== REMOTE_SPLINE_SCENE) {
      setSceneUrl(REMOTE_SPLINE_SCENE);
    } else {
      setWebglError(true);
    }
  };

  return (
    <div
      onMouseEnter={() => {
        userHoveringRef.current = true;
      }}
      onMouseLeave={() => {
        userHoveringRef.current = false;
      }}
      className={cn('relative overflow-hidden bg-black/[0.96]', className)}
    >
      <Spotlight className="-top-28 left-0 md:-top-16 md:left-16" fill="white" />

      {/* Live status pill over stage */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 backdrop-blur-xs">
        <span className={cn('size-2 rounded-full', badge.dot)} />
        <span className={cn('font-mono text-[10px] font-semibold', badge.text)}>{badge.label}</span>
      </div>

      {!webglError ? (
        /*
         * Crop to face + upper body:
         * We render the Spline scene at 170% its container height,
         * shifted upward so the face/chest fills the visible area,
         * and clip the overflow (legs hidden below).
         */
        /*
         * Crop to face + upper body only.
         * The outer div clips overflow. The inner div scales the scene up and
         * shifts it upward so the head/chest is centred in the visible area.
         * pointer-events pass through normally — the RAF loop dispatches its
         * synthetic PointerEvents directly onto app.canvas, unaffected by CSS transform.
         */
        <div className="relative z-10 h-full w-full overflow-hidden">
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: 'scale(1.72) translateY(-14%)',
              transformOrigin: 'top center',
            }}
          >
            <SplineErrorBoundary key={sceneUrl} onError={handleSceneError}>
              <SplineScene
                scene={sceneUrl}
                className="h-full w-full"
                renderOnDemand={false}
                onLoad={(app) => {
                  if (app) {
                    splineRef.current = app;
                    rigRef.current = captureRig(app);
                  }
                  setLoaded(true);
                }}
              />
            </SplineErrorBoundary>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-center p-4 text-center">
          <span className="text-xs font-semibold text-slate-300">WebGL 3D context unavailable</span>
          <span className="mt-1 text-[11px] text-slate-500">Voice & navigation remain active on the left.</span>
        </div>
      )}
    </div>
  );
};
