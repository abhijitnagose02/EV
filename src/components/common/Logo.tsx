import React from 'react';
import { Zap } from 'lucide-react';

interface LogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ variant = 'dark', size = 'md', showSubtitle = false }) => {
  const iconBox = size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  const iconSize = size === 'sm' ? 17 : size === 'lg' ? 23 : 19;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5">
      <div className={`${iconBox} bg-emerald-600 flex items-center justify-center text-white shadow-sm shrink-0`}>
        <Zap size={iconSize} className="fill-white" />
      </div>
      <div className="leading-tight">
        <div className={`${textSize} font-bold tracking-tight ${variant === 'light' ? 'text-white' : 'text-slate-900'}`}>
          Volt<span className={variant === 'light' ? 'text-emerald-400' : 'text-emerald-600'}>Fleet</span>
        </div>
        {showSubtitle && (
          <p className={`text-[11px] font-medium ${variant === 'light' ? 'text-slate-400' : 'text-slate-500'}`}>
            EV Fleet & Energy Platform
          </p>
        )}
      </div>
    </div>
  );
};
