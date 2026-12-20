import React from 'react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

const STATUS_STYLES: Record<string, string> = {
  Available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On Journey': 'bg-sky-50 text-sky-700 border-sky-200',
  Scheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Charging: 'bg-amber-50 text-amber-700 border-amber-200',
  Limited: 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Review': 'bg-amber-50 text-amber-700 border-amber-200',
  Paused: 'bg-slate-100 text-slate-700 border-slate-300',
  'Off Duty': 'bg-slate-100 text-slate-600 border-slate-200',
  Maintenance: 'bg-rose-50 text-rose-700 border-rose-200',
  Full: 'bg-rose-50 text-rose-700 border-rose-200',
  Offline: 'bg-rose-50 text-rose-700 border-rose-200',
  Deactivated: 'bg-rose-50 text-rose-700 border-rose-200',
  Overridden: 'bg-slate-100 text-slate-700 border-slate-300',
};

const DOT_STYLES: Record<string, string> = {
  Available: 'bg-emerald-500',
  Active: 'bg-emerald-500',
  Completed: 'bg-emerald-500',
  Approved: 'bg-emerald-500',
  'On Journey': 'bg-sky-500',
  Scheduled: 'bg-indigo-500',
  Charging: 'bg-amber-500',
  Limited: 'bg-amber-500',
  'Pending Review': 'bg-amber-500',
  Paused: 'bg-slate-500',
  'Off Duty': 'bg-slate-400',
  Maintenance: 'bg-rose-500',
  Full: 'bg-rose-500',
  Offline: 'bg-rose-500',
  Deactivated: 'bg-rose-500',
  Overridden: 'bg-slate-500',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = DOT_STYLES[status] || 'bg-slate-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${style} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
};
