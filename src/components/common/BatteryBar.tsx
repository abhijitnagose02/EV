import React from 'react';
import { BATTERY_COLOR } from '../../constants/theme';

interface BatteryBarProps {
  percentage: number;
  showLabel?: boolean;
  height?: 'sm' | 'md' | 'lg';
}

export const BatteryBar: React.FC<BatteryBarProps> = ({ percentage, showLabel = true, height = 'sm' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const color = BATTERY_COLOR(clamped);
  const hClass = height === 'sm' ? 'h-1.5' : height === 'md' ? 'h-2.5' : 'h-3.5';

  return (
    <div className="flex items-center gap-2.5 w-full">
      <div className={`flex-1 bg-slate-100 rounded-full overflow-hidden ${hClass}`}>
        <div
          className={`${color.bar} ${hClass} rounded-full transition-all duration-500`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && (
        <span className={`text-xs font-semibold tabular-nums min-w-[34px] text-right ${color.text}`}>
          {clamped}%
        </span>
      )}
    </div>
  );
};
