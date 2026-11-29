import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', showTagline = false }) => {
  const dims = size === 'lg' ? 42 : size === 'sm' ? 28 : 34;
  const textClass =
    size === 'lg' ? 'text-2xl tracking-tight' : size === 'sm' ? 'text-base tracking-tight' : 'text-lg tracking-tight';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="relative flex items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 via-blue-600/20 to-purple-600/20 border border-cyan-400/35 shadow-[0_0_20px_rgba(6,182,212,0.22)]"
        style={{ width: dims, height: dims }}
      >
        <svg width={dims * 0.68} height={dims * 0.68} viewBox="0 0 32 32" fill="none">
          <path
            d="M16 3L27.5 9.6V22.4L16 29L4.5 22.4V9.6L16 3Z"
            stroke="url(#autoget_grad)"
            strokeWidth="2.2"
          />
          <path
            d="M16 8.5L22.5 19.8H9.5L16 8.5Z"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="15.8" r="2.3" fill="#A855F7" />
          <circle cx="16" cy="3" r="1.8" fill="#22D3EE" />
          <circle cx="27.5" cy="22.4" r="1.8" fill="#22D3EE" />
          <circle cx="4.5" cy="22.4" r="1.8" fill="#22D3EE" />
          <defs>
            <linearGradient id="autoget_grad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
              <stop stopColor="#22D3EE" />
              <stop offset="0.55" stopColor="#3B82F6" />
              <stop offset="1" stopColor="#A855F7" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`font-extrabold text-white ${textClass}`}>
          AUTOGE<span className="text-cyan-400">t</span>
        </span>
        {showTagline && (
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400 mt-1">
            Autonomous Company OS
          </span>
        )}
      </div>
    </div>
  );
};
