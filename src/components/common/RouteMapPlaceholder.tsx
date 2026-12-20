import React from 'react';
import { MapPin, Zap, Navigation } from 'lucide-react';

interface RouteMapPlaceholderProps {
  origin: string;
  destination: string;
  stationName?: string;
  distanceKm: number;
  compact?: boolean;
}

export const RouteMapPlaceholder: React.FC<RouteMapPlaceholderProps> = ({
  origin,
  destination,
  stationName,
  distanceKm,
  compact = false,
}) => {
  return (
    <div className={`relative w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 ${compact ? 'h-44' : 'h-60'}`}>
      {/* Grid road pattern */}
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#CBD5E1" strokeWidth="0.6" strokeOpacity="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="#F1F5F9" />
        <rect width="100%" height="100%" fill="url(#grid)" />
        {/* Simulated highway curve */}
        <path
          d="M 48 150 Q 150 40, 260 110 T 460 72"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="6"
          strokeDasharray="6 6"
          strokeOpacity="0.35"
        />
        {/* Optimized EV route line */}
        <path
          d="M 48 150 C 120 120, 180 65, 255 96 C 320 122, 390 88, 460 72"
          fill="none"
          stroke="#059669"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>

      {/* Origin pin */}
      <div className="absolute left-5 bottom-6 flex items-center gap-1.5 bg-white/95 backdrop-blur px-2.5 py-1.5 rounded-lg shadow-sm border border-slate-200">
        <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
        <span className="text-[11px] font-semibold text-slate-800 max-w-[110px] truncate">{origin}</span>
      </div>

      {/* Charging stop pin */}
      {stationName && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 bg-amber-50/95 backdrop-blur px-2.5 py-1 rounded-lg shadow-sm border border-amber-300">
          <Zap className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
          <span className="text-[11px] font-semibold text-amber-800 max-w-[130px] truncate">{stationName}</span>
        </div>
      )}

      {/* Destination pin */}
      <div className="absolute right-5 top-6 flex items-center gap-1.5 bg-emerald-600 text-white px-2.5 py-1.5 rounded-lg shadow-sm">
        <MapPin className="w-3.5 h-3.5 shrink-0" />
        <span className="text-[11px] font-semibold max-w-[115px] truncate">{destination}</span>
      </div>

      {/* Distance & Simulated Badge */}
      <div className="absolute left-3 top-3 flex items-center gap-1.5 bg-white/90 backdrop-blur px-2.5 py-1 rounded-full border border-slate-200 text-[10px] font-medium text-slate-600">
        <Navigation className="w-3 h-3 text-emerald-600" />
        <span>{distanceKm} km</span>
        <span className="text-slate-300">•</span>
        <span>Simulated Route Map</span>
      </div>
    </div>
  );
};
