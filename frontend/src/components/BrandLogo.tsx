import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

/**
 * The AUTOGET mark: the orange agent (dot) proposes, the amber gate (two bars)
 * decides, and the cream ledger lines record it.
 */
export const BrandMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="15" cy="32" r="10" fill="#FF7A45" />
    <rect x="30" y="17" width="3.5" height="30" rx="1.75" fill="#F2C14E" />
    <rect x="37" y="17" width="3.5" height="30" rx="1.75" fill="#F2C14E" />
    <rect x="45" y="21" width="13" height="3.5" rx="1.75" fill="#F3F1EA" />
    <rect x="45" y="30.25" width="13" height="3.5" rx="1.75" fill="#F3F1EA" />
    <rect x="45" y="39.5" width="9" height="3.5" rx="1.75" fill="#F3F1EA" />
  </svg>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', showTagline = false }) => {
  const dims = size === 'lg' ? 40 : size === 'sm' ? 26 : 32;
  const textClass = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-xl';

  return (
    <div className="flex items-center gap-2.5 select-none" aria-label="AUTOGET">
      <BrandMark size={dims} />
      <div className="flex flex-col leading-none">
        <span className={`${textClass} tracking-tight text-white`}>
          <b className="font-display font-bold">AUTO</b>
          <span className="font-mono font-medium text-[#F3F1EA]">GET</span>
        </span>
        {showTagline && (
          <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-slate-500 mt-1.5">
            Autonomous Company OS
          </span>
        )}
      </div>
    </div>
  );
};
