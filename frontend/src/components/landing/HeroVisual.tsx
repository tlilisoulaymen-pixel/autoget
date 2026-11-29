import React from 'react';
import { SplineScene } from '@/components/ui/splite';
import { ParticleField } from '@/components/ui/particle-field';

// Spline robot when it can load, a built-in particle field while it loads and whenever it can't
// (offline demo, blocked CDN, WebGL hiccup). AUTOGET is offline-first, so the landing page never
// depends on the network to look finished.
//
// Offline Spline: download the scene once and serve it from /public:
//   curl -L -o frontend/public/scenes/robot.splinecode https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode
// then set VITE_SPLINE_SCENE=/scenes/robot.splinecode in frontend/.env.local
export const SPLINE_SCENE: string =
  (import.meta as any).env?.VITE_SPLINE_SCENE || '/scenes/robot.splinecode';

const TIMEOUT_MS = 10000;

class Boundary extends React.Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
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

export const HeroVisual: React.FC<{ hovering: boolean }> = ({ hovering }) => {
  const [state, setState] = React.useState<'loading' | 'spline' | 'particles'>('loading');

  React.useEffect(() => {
    const remote = /^https?:/.test(SPLINE_SCENE);
    if (remote && typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState('particles');
      return;
    }
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'particles' : s)), TIMEOUT_MS);
    const off = () => setState((s) => (s === 'loading' ? 'particles' : s));
    window.addEventListener('offline', off);
    return () => {
      clearTimeout(t);
      window.removeEventListener('offline', off);
    };
  }, []);

  return (
    <div className="absolute inset-0">
      <div className={'absolute inset-0 transition-opacity duration-1000 ' + (state === 'spline' ? 'opacity-0' : 'opacity-100')}>
        <ParticleField intensity={hovering ? 1 : 0} />
      </div>
      {state !== 'particles' && (
        <div className={'absolute inset-0 transition-opacity duration-1000 ' + (state === 'spline' ? 'opacity-100' : 'opacity-0')}>
          <Boundary onError={() => setState('particles')}>
            <SplineScene scene={SPLINE_SCENE} className="h-full w-full" onLoad={() => setState('spline')} />
          </Boundary>
        </div>
      )}
    </div>
  );
};
