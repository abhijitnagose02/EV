export interface TelemetryCheckInput {
  previousSocPct: number;
  reportedSocPct?: number;
  reportedKwhAdded?: number;
  elapsedMin: number;
  batteryKwh: number;
  maxChargeKw: number;
  activeChargingSession: boolean;
}

export interface TelemetryCheckResult {
  sanityFlagged: boolean;
  reason?: string;
}

export function checkTelemetrySanity(input: TelemetryCheckInput): TelemetryCheckResult {
  const { previousSocPct, reportedSocPct, reportedKwhAdded, elapsedMin, batteryKwh, maxChargeKw, activeChargingSession } = input;

  if (reportedSocPct !== undefined && (reportedSocPct < 0 || reportedSocPct > 100)) {
    return { sanityFlagged: true, reason: 'IMPOSSIBLE_SOC_RANGE' };
  }
  if (reportedKwhAdded !== undefined && (reportedKwhAdded < 0 || reportedKwhAdded > batteryKwh)) {
    return { sanityFlagged: true, reason: 'EXCEEDS_PACK_CAPACITY' };
  }
  if (reportedSocPct !== undefined) {
    const delta = reportedSocPct - previousSocPct;
    if (delta > 8 && !activeChargingSession) {
      return { sanityFlagged: true, reason: 'NO_ACTIVE_CHARGE_SESSION' };
    }
    if (activeChargingSession && delta > 0) {
      const maxKwh = maxChargeKw * Math.max(0.05, elapsedMin / 60) * 1.1;
      const claimedKwh = batteryKwh * (delta / 100);
      if (claimedKwh > maxKwh) {
        return { sanityFlagged: true, reason: 'IMPOSSIBLE_SOC_JUMP' };
      }
    }
  }
  return { sanityFlagged: false };
}
