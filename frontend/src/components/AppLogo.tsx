// Logos of the apps behind each system (brand marks from Simple Icons via react-icons, CC0).
// Trademarks belong to their owners; in AUTOGET every system is simulated offline.
import React from 'react';
import { SiErpnext, SiGmail, SiGoogledrive, SiHubspot, SiStripe } from 'react-icons/si';
import { BookLock, Cpu, Factory, Landmark, Mail, Package, Receipt, Users } from 'lucide-react';

const APPS: Record<string, { Logo: React.ComponentType<{ size?: number; color?: string }>; color: string }> = {
  gmail: { Logo: SiGmail, color: '#EA4335' },
  hubspot: { Logo: SiHubspot, color: '#FF7A59' },
  erpnext: { Logo: SiErpnext, color: '#0089FF' },
  stripe: { Logo: SiStripe, color: '#635BFF' },
  googledrive: { Logo: SiGoogledrive, color: '#4285F4' },
};

const FALLBACK: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  inbox: Mail, crm: Users, projects: Factory, inventory: Package, iot: Cpu, bank: Landmark, ledger: BookLock, tax: Receipt,
};

/** Brand logo for a connected app, or the system's line icon when there is no app. */
export const AppLogo: React.FC<{ app?: string; system: string; size?: number }> = ({ app, system, size = 16 }) => {
  const a = app ? APPS[app] : undefined;
  if (a) return <a.Logo size={size} color={a.color} />;
  const Icon = FALLBACK[system] || Package;
  return <Icon className="text-slate-300" style={{ width: size, height: size }} />;
};
