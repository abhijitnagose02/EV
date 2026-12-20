// VoltFleet Fresh Light EV Design System (White + Crisp Emerald + Slate)
export const C = {
  // Brand Emerald / Mint Green
  primary: '#059669',       // rich emerald primary
  primaryDark: '#047857',   // deeper emerald for active/text
  primaryLight: '#10B981',  // bright emerald accent
  primarySoft: '#ECFDF5',   // soft mint tint
  primaryBorder: '#A7F3D0', // crisp mint border

  // Bright, Airy Surfaces
  bg: '#F4F7F6',            // soft clean mint-tinted background
  surface: '#FFFFFF',       // pure white cards
  surfaceEl: '#F1F5F9',     // subtle elevated input/chip surface
  sidebar: '#FFFFFF',       // crisp white header/nav bars
  border: '#E2E8F0',        // clean light border

  // Typography
  text: '#0F172A',          // crisp dark slate
  textSec: '#475569',       // readable slate secondary
  textMuted: '#94A3B8',     // soft muted slate
  textOnPrimary: '#FFFFFF', // clean white text on emerald buttons

  // Semantic Accents (light-mode tuned)
  energy: '#0D9488',
  amber: '#D97706',
  amberSoft: '#FFFBEB',
  sky: '#0284C7',
  skySoft: '#F0F9FF',
  rose: '#E11D48',
  roseSoft: '#FFF1F2',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
};

export const statusColors = (status: string): { bg: string; text: string; dot: string } => {
  switch (status) {
    case 'Available':
    case 'Active':
    case 'Completed':
    case 'Approved':
    case 'Delivered':
    case 'Resolved':
      return { bg: '#ECFDF5', text: '#047857', dot: '#10B981' };
    case 'On Journey':
    case 'In Transit':
    case 'Picked Up':
      return { bg: '#F0F9FF', text: '#0369A1', dot: '#0284C7' };
    case 'Charging':
    case 'Limited':
    case 'Pending Review':
    case 'Pending':
    case 'In Progress':
    case 'Medium':
      return { bg: '#FFFBEB', text: '#B45309', dot: '#F59E0B' };
    case 'Scheduled':
    case 'Assigned':
      return { bg: '#EEF2FF', text: '#4338CA', dot: '#6366F1' };
    case 'Maintenance':
    case 'Full':
    case 'Offline':
    case 'Busy':
    case 'Deactivated':
    case 'Cancelled':
    case 'High':
    case 'Critical':
    case 'Overdue':
      return { bg: '#FFF1F2', text: '#BE123C', dot: '#F43F5E' };
    default:
      return { bg: '#F1F5F9', text: '#475569', dot: '#94A3B8' };
  }
};

export const batteryColor = (pct: number) => {
  if (pct >= 60) return '#059669';
  if (pct >= 30) return '#D97706';
  return '#E11D48';
};
