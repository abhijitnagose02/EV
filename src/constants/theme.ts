export const COLORS = {
  primary: '#059669',
  primaryHover: '#047857',
  primaryLight: '#10B981',
  primarySoft: '#ECFDF5',
  energy: '#0D9488',
  energySoft: '#F0FDFA',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  sidebar: '#0F172A',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  border: '#E2E8F0',
  status: {
    available: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
    onJourney: { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200', dot: 'bg-sky-500' },
    charging: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
    maintenance: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-500' },
    scheduled: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-500' },
    completed: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
    paused: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', dot: 'bg-slate-500' },
  },
} as const;

export const BATTERY_COLOR = (pct: number) => {
  if (pct >= 60) return { bar: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50', hex: '#10B981' };
  if (pct >= 30) return { bar: 'bg-amber-500', text: 'text-amber-700', bg: 'bg-amber-50', hex: '#F59E0B' };
  return { bar: 'bg-rose-500', text: 'text-rose-700', bg: 'bg-rose-50', hex: '#F43F5E' };
};
