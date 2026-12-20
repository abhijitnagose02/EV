import { NativeModules, Platform } from 'react-native';
import { PDVRPOrder } from '../types';

export interface MlHealthResponse {
  status: string;
  model_loaded: boolean;
  model_path?: string | null;
  geo_mode: string;
  approximate_geography: boolean;
  energy_mode: string;
  traffic_source: string;
  simulated_data: boolean;
}

export interface MlKpis {
  total_energy_kwh: number;
  total_energy_charged_kwh: number;
  total_grid_energy_kwh: number;
  kwh_per_delivery: number;
  energy_cost_inr: number;
  cost_per_delivery_inr: number;
  on_time_rate: number;
  mean_lateness_min: number;
  total_jobs: number;
  done_jobs: number;
  late_done_jobs: number;
  unserved_jobs: number;
  unserviceable_weight_jobs?: number;
  charger_queue_minutes: number;
  plug_utilization: number;
  peak_concurrent_charging_kw: number;
  min_soc_reached: number;
  mean_depth_of_discharge: number;
  battery_stress_score: number;
  forced_charges: number;
  strandings: number;
  fleet_driving_utilization: number;
  mean_end_soc: number;
}

export interface MlPolicyComparisonItem {
  run_id: string;
  inference_ms_mean: number;
  kpis: MlKpis;
}

export interface MlCompareResponse {
  seed: number;
  results: Record<string, MlPolicyComparisonItem>;
}

export interface MlVehicleStep {
  kind: string;
  target_id: string;
  label: string;
  start_min?: number;
  start_clock?: string;
  end_min?: number | null;
  end_clock?: string | null;
  status?: string;
  kwh?: number;
  cost_inr?: number;
  reason?: string;
  step_index?: number;
}

export interface MlVehicleAssignedJob {
  job_id: string;
  pickup: [number, number];
  drop: [number, number];
  weight_kg: number;
  release_clock: string;
  deadline_min: number;
  deadline_clock: string;
  completed_min?: number | null;
  completed_clock?: string | null;
  estimated_energy_kwh: number;
  status: string;
}

export interface MlVehiclePlan {
  van_id: string;
  van_type: string;
  start_location: [number, number];
  start_soc_pct: number;
  end_soc_pct: number;
  min_soc_pct: number;
  total_distance_km: number;
  total_energy_used_kwh: number;
  total_grid_energy_kwh: number;
  total_cost_inr: number;
  sequence_str: string;
  steps: MlVehicleStep[];
  summary_text: string;
  assigned_jobs: MlVehicleAssignedJob[];
  charging_stops: Array<{
    charger_id: string;
    start_min: number;
    start_clock: string;
    kwh_stored: number;
    cost_inr: number;
    reason: string;
  }>;
}

export interface MlPlanResponse {
  plan_id: string;
  version: number;
  status: string;
  dispatch_mode: string;
  state_fingerprint: string;
  end_state_fingerprint?: string;
  seed: number;
  created_at: string;
  updated_at: string;
  plan_summary_text: string;
  provenance?: Record<string, unknown>;
  validation?: { warnings?: string[]; errors?: string[]; valid?: boolean };
  overrides?: Record<string, string>;
  baseline_assignments?: Record<string, string>;
  vehicle_plans: MlVehiclePlan[];
  explanations: string[];
  preview_kpis: MlKpis;
}

export interface MlLiveVehicle {
  id: string;
  van_type: string;
  state: string;
  lat: number;
  lon: number;
  soc_pct: number;
  energy_kwh: number;
  usable_capacity_kwh: number;
  current_payload_kg: number;
  payload_capacity_kg: number;
  current_job_id?: string | null;
  target_charger_id?: string | null;
  distance_km?: number;
  cost_inr?: number;
  heading_deg?: number;
}

export interface MlLiveCharger {
  id: string;
  name: string;
  lat: number;
  lon: number;
  operational: boolean;
  free_plugs: number;
  total_plugs: number;
  queue: string[];
}

export interface MlLiveJob {
  id: string;
  status: string;
  weight_kg: number;
  priority: string;
  assigned_van_id?: string | null;
  pickup_lat?: number;
  pickup_lon?: number;
  drop_lat?: number;
  drop_lon?: number;
}

export interface MlLiveState {
  session_id: string;
  t: number;
  clock_str: string;
  done: boolean;
  active_incidents?: unknown[];
  active_closures?: unknown[];
  future_jobs_remaining?: number;
  vehicles: MlLiveVehicle[];
  chargers: MlLiveCharger[];
  jobs: MlLiveJob[];
  kpis: MlKpis;
}

export interface MlDriverLiveView {
  van_id: string;
  van_type: string;
  state: string;
  lat: number;
  lon: number;
  soc_pct: number;
  energy_kwh: number;
  usable_capacity_kwh: number;
  current_payload_kg: number;
  payload_capacity_kg: number;
  leg_remaining_km?: number;
  predicted_free_clock?: string;
  predicted_end_soc_pct?: number;
  active_job?: {
    job_id: string;
    status: string;
    weight_kg: number;
    picked_up: boolean;
    deadline_clock?: string;
    pickup: [number, number];
    drop: [number, number];
  } | null;
  target_charger_id?: string | null;
  route_polyline: Array<[number, number]>;
  geo_mode?: string;
  approximate_geography?: boolean;
  simulated_data?: boolean;
}

export interface MlOrderPrediction {
  order_id: string;
  assigned_vehicle_id: string;
  queued_after_first_delivery: boolean;
  busy_wait_min: number;
  busy_reason?: string;
  start_soc_pct: number;
  predicted_drop_pct: number;
  expected_arrival_soc_pct: number;
  estimated_energy_kwh: number;
  predicted_duration_min: number;
  total_with_wait_min: number;
  distance_km: number;
  deadhead_km: number;
  completed_clock?: string | null;
  recommended_charger_id?: string | null;
  recommended_charger_name?: string | null;
  charging_kwh?: number;
  charging_cost_inr?: number;
  ml_reason: string;
  reasons_list: string[];
  status: string;
  route_polyline: Array<[number, number]>;
  policy_used: string;
}

export interface MlFleetPredictPayload {
  vehicles: Array<{
    id: string;
    battery_kwh: number;
    battery_health_pct: number;
    current_soc_pct: number;
    efficiency_kwh_per_km: number;
    max_payload_kg: number;
    max_charging_power_kw: number;
    status: string;
    lat: number;
    lon: number;
    is_busy: boolean;
    available_after_min: number;
    next_free_lat?: number;
    next_free_lon?: number;
    busy_reason?: string;
  }>;
  orders: Array<{
    id: string;
    pickup_lat: number;
    pickup_lon: number;
    drop_lat: number;
    drop_lon: number;
    weight_kg: number;
    priority: 'normal' | 'urgent';
    divisible?: boolean;
    window_start_min: number;
    window_end_min: number;
    status: string;
  }>;
  excluded_vehicles_by_order?: Record<string, string[]>;
  traffic_scale?: number;
  seed?: number;
}

export interface MlFleetPredictResponse extends MlPlanResponse {
  scenario_id: string;
  model_loaded: boolean;
  order_predictions: Record<string, MlOrderPrediction>;
}

export interface MlFeedbackSummary {
  num_samples?: number;
  minor_count?: number;
  major_count?: number;
  recent?: unknown[];
  count?: number;
  samples?: number;
  [key: string]: unknown;
}

/**
 * Derive a smart default ML FastAPI server URL for Web, Android Emulator, iOS, or physical Expo Go.
 */
export function getDefaultMlServerUrl(): string {
  const envUrl =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_ML_API_URL?.trim() : undefined;
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web') {
    return 'http://127.0.0.1:8000';
  }
  const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^/:]+)(?::\d+)?/i);
    const host = match?.[1];
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.exp.direct')) {
      return `http://${host}:8000`;
    }
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://127.0.0.1:8000';
}

const HUB_RULES: Array<{ test: RegExp; hubIdx: number }> = [
  { test: /sitabuldi|sadar|ramdaspeth|civil lines|dharampeth/i, hubIdx: 0 },
  { test: /mihan|hingna|butibori|somalwada|besa|trimurti|pratap|manish/i, hubIdx: 1 },
  { test: /kamptee|itwari|kalamna|pardi|jaripatka|nandanvan|koradi|lakadganj|wardhaman/i, hubIdx: 2 },
];

const PLACE_TO_NODE_BASE: Array<{ test: RegExp; nodeIdx: number }> = [
  { test: /dharampeth/i, nodeIdx: 12 },
  { test: /sadar|civil lines/i, nodeIdx: 52 },
  { test: /itwari|lakadganj/i, nodeIdx: 92 },
  { test: /manish nagar/i, nodeIdx: 132 },
  { test: /wardhaman|nandanvan/i, nodeIdx: 172 },
  { test: /hingna/i, nodeIdx: 212 },
  { test: /trimurti/i, nodeIdx: 252 },
  { test: /ramdaspeth/i, nodeIdx: 292 },
  { test: /pratap/i, nodeIdx: 332 },
  { test: /kalamna|pardi|jaripatka|koradi|kalmeshwar/i, nodeIdx: 372 },
  { test: /besa|somalwada/i, nodeIdx: 412 },
  { test: /bajaj/i, nodeIdx: 452 },
  { test: /sitabuldi/i, nodeIdx: 0 },
  { test: /mihan/i, nodeIdx: 1 },
  { test: /kamptee|butibori/i, nodeIdx: 2 },
];

function parseClockToDayMin(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 60;
  const totalMin = Number(m[1]) * 60 + Number(m[2]);
  // Nagpur operating day starts at 06:00 (360 min)
  return Math.max(0, Math.min(900, totalMin - 360));
}

function resolveHubIdx(location: string): number {
  for (const rule of HUB_RULES) {
    if (rule.test.test(location)) return rule.hubIdx;
  }
  return 1;
}

function resolveDropNode(location: string, offset: number): number {
  for (const rule of PLACE_TO_NODE_BASE) {
    if (rule.test.test(location)) {
      if (rule.nodeIdx >= 12) {
        return rule.nodeIdx + (offset % 15);
      }
      return rule.nodeIdx;
    }
  }
  return 12 + (offset % 40);
}

/**
 * Convert VoltFleet synthetic Nagpur PDVRP orders into the CSV schema expected by POST /orders/import-csv.
 */
export function buildOrdersCsvFromSyntheticData(orders: PDVRPOrder[]): string {
  const header = 'job_id,pickup_hub_idx,drop_node,weight_kg,release_time,deadline,priority,divisible';
  const rows = orders.map((o, idx) => {
    const pickupHub = resolveHubIdx(o.pickupLocation);
    const dropNode = resolveDropNode(o.dropLocation, idx);
    const release = parseClockToDayMin(o.windowStart);
    const rawDeadline = parseClockToDayMin(o.windowEnd);
    const deadline = Math.max(release + 45, rawDeadline);
    const priority = o.priority === 'Critical' || o.priority === 'High' ? 'urgent' : 'normal';
    const divisible = o.weightKg > 500 ? 'true' : 'false';
    return `${o.id},${pickupHub},${dropNode},${Math.round(o.weightKg)},${release},${deadline},${priority},${divisible}`;
  });
  return [header, ...rows].join('\n');
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cleanBase}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      let detail = `${res.status} ${res.statusText}`;
      try {
        const body = await res.json();
        if (body?.detail) {
          detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        }
      } catch {
        // Keep HTTP status message when response body is not JSON
      }
      throw new Error(detail);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const mlApi = {
  fetchHealth: (baseUrl: string) =>
    requestJson<MlHealthResponse>(baseUrl, '/health', { method: 'GET' }, 5000),

  importOrdersCsv: (baseUrl: string, orders: PDVRPOrder[], numVans: number, seed = 42) => {
    const csvText = buildOrdersCsvFromSyntheticData(orders);
    return requestJson<{ scenario_id: string; num_jobs: number; num_vans: number; seed: number }>(
      baseUrl,
      '/orders/import-csv',
      {
        method: 'POST',
        headers: { 'X-Role': 'manager' },
        body: JSON.stringify({ csv_text: csvText, seed, num_vans: numVans }),
      },
      12000
    );
  },

  comparePolicies: (baseUrl: string, params: { scenario_id?: string; seed: number; num_vans?: number; num_jobs?: number }) =>
    requestJson<MlCompareResponse>(
      baseUrl,
      '/compare',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      30000
    ),

  proposePlan: (
    baseUrl: string,
    params: { scenario_id?: string; seed: number; num_vans?: number; num_jobs?: number },
    allowFallback = true
  ) =>
    requestJson<MlPlanResponse>(
      baseUrl,
      `/plans/propose?allow_fallback=${allowFallback ? 'true' : 'false'}`,
      {
        method: 'POST',
        headers: { 'X-Role': 'manager' },
        body: JSON.stringify(params),
      },
      25000
    ),

  predictFleetPlan: (
    baseUrl: string,
    payload: MlFleetPredictPayload,
    allowFallback = true
  ) =>
    requestJson<MlFleetPredictResponse>(
      baseUrl,
      `/fleet/predict-plan?allow_fallback=${allowFallback ? 'true' : 'false'}`,
      {
        method: 'POST',
        headers: { 'X-Role': 'manager' },
        body: JSON.stringify(payload),
      },
      30000
    ),

  modifyPlan: (
    baseUrl: string,
    planId: string,
    overrides: Record<string, string>,
    allowFallback = true,
    sequenceOverrides: Record<string, Array<{ kind: string; target_id: string }>> = {}
  ) =>
    requestJson<MlPlanResponse>(
      baseUrl,
      `/plans/${encodeURIComponent(planId)}/modify?allow_fallback=${allowFallback ? 'true' : 'false'}`,
      {
        method: 'POST',
        headers: { 'X-Role': 'manager' },
        body: JSON.stringify({ overrides, sequence_overrides: sequenceOverrides }),
      },
      25000
    ),

  approvePlan: (baseUrl: string, planId: string, expectedFingerprint: string) =>
    requestJson<MlPlanResponse>(
      baseUrl,
      `/plans/${encodeURIComponent(planId)}/approve?expected_fingerprint=${encodeURIComponent(expectedFingerprint)}`,
      {
        method: 'POST',
        headers: { 'X-Role': 'manager' },
      },
      10000
    ),

  dispatchPlan: (baseUrl: string, planId: string) =>
    requestJson<Record<string, unknown>>(
      baseUrl,
      `/plans/${encodeURIComponent(planId)}/dispatch`,
      {
        method: 'POST',
        headers: {
          'X-Role': 'manager',
          'Idempotency-Key': `expo-dispatch-${planId}-${Date.now()}`,
        },
      },
      10000
    ),

  createSession: (
    baseUrl: string,
    params: { scenario_id?: string; seed: number; num_vans: number; num_jobs: number; policy: string; allow_fallback?: boolean }
  ) =>
    requestJson<{ session_id: string; policy: string; seed: number; t: number }>(
      baseUrl,
      '/sessions',
      {
        method: 'POST',
        body: JSON.stringify({ allow_fallback: true, ...params }),
      },
      15000
    ),

  tickSession: (baseUrl: string, sessionId: string, dtMin = 4.0) =>
    requestJson<{ session_id: string; t: number; clock_str: string; done: boolean; new_events: unknown[]; kpis: MlKpis }>(
      baseUrl,
      `/sessions/${encodeURIComponent(sessionId)}/tick?dt_min=${dtMin}`,
      { method: 'POST' },
      12000
    ),

  getSessionState: (baseUrl: string, sessionId: string) =>
    requestJson<MlLiveState>(baseUrl, `/sessions/${encodeURIComponent(sessionId)}/state`, { method: 'GET' }, 10000),

  disruptSession: (
    baseUrl: string,
    sessionId: string,
    payload: { type: 'breakdown' | 'charger_outage' | 'traffic' | 'road_closure' | 'urgent_job'; van_id?: string; charger_id?: string; zone?: number; duration_min?: number }
  ) =>
    requestJson<Record<string, unknown>>(
      baseUrl,
      `/sessions/${encodeURIComponent(sessionId)}/disrupt`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      10000
    ),

  addSessionJob: (
    baseUrl: string,
    sessionId: string,
    payload: { pickup_hub_idx?: number; drop_node?: number; weight_kg: number; deadline_in_min: number; priority?: 'urgent' | 'normal'; divisible?: boolean }
  ) =>
    requestJson<Record<string, unknown>>(
      baseUrl,
      `/sessions/${encodeURIComponent(sessionId)}/add_job`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      10000
    ),

  getDriverLiveView: (baseUrl: string, sessionId: string, vanId: string) =>
    requestJson<MlDriverLiveView>(
      baseUrl,
      `/sessions/${encodeURIComponent(sessionId)}/driver/${encodeURIComponent(vanId)}`,
      { method: 'GET' },
      8000
    ),

  getFeedback: (baseUrl: string) =>
    requestJson<MlFeedbackSummary>(baseUrl, '/ai/feedback', { method: 'GET' }, 8000),

  learnFromFeedback: (baseUrl: string) =>
    requestJson<Record<string, unknown>>(
      baseUrl,
      '/ai/learn-from-feedback',
      { method: 'POST', headers: { 'X-Role': 'manager' } },
      30000
    ),
};
