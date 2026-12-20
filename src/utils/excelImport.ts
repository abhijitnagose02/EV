import * as XLSX from 'xlsx';
import { ConnectorType, Delivery, PDVRPOrder, Priority, Vehicle, VehicleStatus } from '../types';
import { computeNagpurDistanceKm, getLocationCoords } from './fleetRecommendations';

export interface ImportedEvInput extends Omit<Vehicle, 'id'> {
  id?: string;
}

export interface ImportedParcelInput {
  id?: string;
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  dropLocation: string;
  weightKg: number;
  packageDetails: string;
  priority: Priority;
  requiresReefer: boolean;
  windowStart: string;
  windowEnd: string;
  distanceKm: number;
}

export interface ExcelParseResult {
  evCount: number;
  parcelCount: number;
  evs: ImportedEvInput[];
  parcels: ImportedParcelInput[];
  warnings: string[];
  detectedSheets: string[];
}

const VALID_CONNECTORS: ConnectorType[] = [
  'CCS2',
  'Type 2',
  'Bharat DC-001',
  'Proprietary 3W',
  'CHAdeMO',
  'GB/T',
];

const VALID_STATUSES: VehicleStatus[] = ['Available', 'On Journey', 'Charging', 'Maintenance'];
const VALID_PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical'];

function normalizeRowKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(row).forEach(([k, v]) => {
    const norm = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm) out[norm] = v;
  });
  return out;
}

function pickField(norm: Record<string, unknown>, aliases: string[]): string {
  for (const key of aliases) {
    const v = norm[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return '';
}

function pickNumber(norm: Record<string, unknown>, aliases: string[], fallback: number): number {
  const raw = pickField(norm, aliases);
  if (!raw) return fallback;
  const num = Number(raw.replace(/[^\d.-]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function resolveConnector(raw: string): ConnectorType {
  const lower = raw.toLowerCase();
  if (lower.includes('3w') || lower.includes('prop')) return 'Proprietary 3W';
  if (lower.includes('bharat') || lower.includes('bdc')) return 'Bharat DC-001';
  if (lower.includes('type') || lower.includes('ac')) return 'Type 2';
  if (lower.includes('chademo')) return 'CHAdeMO';
  if (lower.includes('gb')) return 'GB/T';
  const exact = VALID_CONNECTORS.find((c) => c.toLowerCase() === lower);
  return exact || 'CCS2';
}

function resolveStatus(raw: string): VehicleStatus {
  const lower = raw.toLowerCase();
  if (lower.includes('journey') || lower.includes('trip') || lower.includes('transit')) return 'On Journey';
  if (lower.includes('charg')) return 'Charging';
  if (lower.includes('maint') || lower.includes('service') || lower.includes('repair')) return 'Maintenance';
  const exact = VALID_STATUSES.find((s) => s.toLowerCase() === lower);
  return exact || 'Available';
}

function resolvePriority(raw: string): Priority {
  const lower = raw.toLowerCase();
  if (lower.includes('crit') || lower.includes('urgent')) return 'Critical';
  if (lower.includes('high')) return 'High';
  if (lower.includes('low')) return 'Low';
  const exact = VALID_PRIORITIES.find((p) => p.toLowerCase() === lower);
  return exact || 'Medium';
}

function isTruthyFlag(raw: string): boolean {
  return /^(true|yes|1|y|reefer|cold)$/i.test(raw.trim());
}

function isEvRow(norm: Record<string, unknown>): boolean {
  return Boolean(
    pickField(norm, [
      'registrationnumber',
      'regno',
      'regnumber',
      'reg',
      'model',
      'vehiclemodel',
      'evmodel',
      'batterycapacitykwh',
      'batterykwh',
      'chargingtype',
      'connector',
    ])
  );
}

function isParcelRow(norm: Record<string, unknown>): boolean {
  return Boolean(
    pickField(norm, [
      'droplocation',
      'dropofflocation',
      'destination',
      'drop',
      'deliverylocation',
      'parcelid',
      'orderid',
      'customername',
      'customer',
      'packagedetails',
      'weightkg',
      'weight',
    ])
  );
}

function rowToEv(rawRow: Record<string, unknown>, idx: number): ImportedEvInput | null {
  const norm = normalizeRowKeys(rawRow);
  const model = pickField(norm, ['model', 'vehiclemodel', 'evmodel', 'vehicletype']) || 'Tata Ace EV 1000';
  const regNo =
    pickField(norm, ['registrationnumber', 'regno', 'regnumber', 'reg', 'plate']) ||
    `MH-31-EV-${6100 + idx}`;
  if (!pickField(norm, ['model', 'vehiclemodel', 'evmodel', 'registrationnumber', 'regno', 'regnumber', 'reg'])) {
    return null;
  }

  const id = pickField(norm, ['vehicleid', 'evid', 'id']) || undefined;
  const batteryCapacityKwh = pickNumber(norm, ['batterycapacitykwh', 'batterykwh', 'capacitykwh', 'capacity'], 21.3);
  const currentBatteryPct = Math.min(100, Math.max(5, Math.round(pickNumber(norm, ['currentbatterypct', 'batterypct', 'battery', 'soc'], 88))));
  const maxRangeKm = pickNumber(norm, ['maxrangekm', 'maxrange', 'rangekm', 'range'], 125);
  const estimatedRangeKm = Math.round((currentBatteryPct / 100) * maxRangeKm);
  const chargingType = resolveConnector(pickField(norm, ['chargingtype', 'connector', 'plug']));
  const maxChargingPowerKw = pickNumber(
    norm,
    ['maxchargingpowerkw', 'chargingpowerkw', 'powerkw', 'kw'],
    chargingType === 'CCS2' ? 30 : chargingType === 'Bharat DC-001' ? 15 : 7.4
  );
  const status = resolveStatus(pickField(norm, ['status', 'vehiclestatus', 'availability']));
  const location = pickField(norm, ['location', 'depot', 'cityarea', 'hub', 'area']) || 'MIHAN Central Depot';
  const maxPayloadKg = pickNumber(norm, ['maxpayloadkg', 'payloadkg', 'payload', 'maxload'], 750);
  const batteryHealthPct = Math.min(100, Math.max(65, Math.round(pickNumber(norm, ['batteryhealthpct', 'soh', 'health'], 96))));
  const reeferRaw = pickField(norm, ['reefercapable', 'reefer', 'coldchain']);
  const reeferCapable = reeferRaw ? isTruthyFlag(reeferRaw) : model.toLowerCase().includes('reefer');

  return {
    id,
    registrationNumber: regNo.toUpperCase(),
    model,
    batteryCapacityKwh,
    currentBatteryPct,
    estimatedRangeKm,
    maxRangeKm,
    chargingType,
    maxChargingPowerKw,
    status,
    location,
    efficiencyKwhPerKm: Number((batteryCapacityKwh / Math.max(40, maxRangeKm)).toFixed(2)),
    odometerKm: Math.round(pickNumber(norm, ['odometerkm', 'odometer', 'km'], 12000 + idx * 950)),
    batteryHealthPct,
    curbWeightKg: batteryCapacityKwh <= 9 ? 410 : batteryCapacityKwh <= 14 ? 570 : 1120,
    maxPayloadKg,
    reeferCapable,
    reeferKw: reeferCapable ? 1.2 : 0,
    socMinPct: 15,
  };
}

function rowToParcel(rawRow: Record<string, unknown>, idx: number): ImportedParcelInput | null {
  const norm = normalizeRowKeys(rawRow);
  const dropLocation = pickField(norm, ['droplocation', 'dropofflocation', 'destination', 'drop', 'deliverylocation', 'area']);
  const customerName = pickField(norm, ['customername', 'customer', 'client', 'recipient']) || `Nagpur Client ${idx + 1}`;
  if (!dropLocation && !pickField(norm, ['customername', 'customer', 'parcelid', 'orderid'])) {
    return null;
  }

  const finalDrop = dropLocation || 'Sitabuldi Zero Mile';
  const pickupLocation = pickField(norm, ['pickuplocation', 'pickup', 'origin', 'source', 'hub']) || 'MIHAN Central Depot';
  const weightKg = pickNumber(norm, ['weightkg', 'weight', 'masskg', 'mass', 'loadkg'], 120);
  const priority = resolvePriority(pickField(norm, ['priority', 'urgency']));
  const requiresReefer = isTruthyFlag(pickField(norm, ['requiresreefer', 'reefer', 'coldchain', 'cold']));
  const packageDetails =
    pickField(norm, ['packagedetails', 'package', 'details', 'item', 'description']) ||
    `Parcel batch • ${weightKg} kg${requiresReefer ? ' (Cold)' : ''}`;
  const customerPhone = pickField(norm, ['customerphone', 'phone', 'mobile']) || `+91 98230 ${String(10100 + idx).slice(-5)}`;
  const windowStart = pickField(norm, ['windowstart', 'starttime', 'start']) || '09:00';
  const windowEnd = pickField(norm, ['windowend', 'endtime', 'deadline', 'end']) || '13:00';
  const id = pickField(norm, ['parcelid', 'orderid', 'id']) || undefined;
  const distanceKm =
    pickNumber(norm, ['distancekm', 'distance', 'km'], 0) ||
    computeNagpurDistanceKm(getLocationCoords(pickupLocation), getLocationCoords(finalDrop));

  return {
    id,
    customerName,
    customerPhone,
    pickupLocation,
    dropLocation: finalDrop,
    weightKg,
    packageDetails,
    priority,
    requiresReefer,
    windowStart,
    windowEnd,
    distanceKm,
  };
}

/**
 * Parses an Excel (.xlsx / .xls) or CSV binary buffer into typed EV fleet & Parcel lists.
 */
export function parseExcelWorkbookBuffer(
  buffer: ArrayBuffer,
  mode: 'auto' | 'ev' | 'parcel' = 'auto'
): ExcelParseResult {
  const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  return extractFromWorkbook(wb, mode);
}

/**
 * Parses pasted CSV, TSV, or spreadsheet table text into EV fleet & Parcel lists.
 */
export function parseSpreadsheetText(
  text: string,
  mode: 'auto' | 'ev' | 'parcel' = 'auto'
): ExcelParseResult {
  const clean = text.trim();
  if (!clean) {
    return { evCount: 0, parcelCount: 0, evs: [], parcels: [], warnings: ['Spreadsheet text is empty.'], detectedSheets: [] };
  }
  const wb = XLSX.read(clean, { type: 'string' });
  return extractFromWorkbook(wb, mode);
}

function extractFromWorkbook(wb: XLSX.WorkBook, mode: 'auto' | 'ev' | 'parcel'): ExcelParseResult {
  const evs: ImportedEvInput[] = [];
  const parcels: ImportedParcelInput[] = [];
  const warnings: string[] = [];

  wb.SheetNames.forEach((sheetName) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (rows.length === 0) return;

    const lowerSheet = sheetName.toLowerCase();
    const sheetHint: 'ev' | 'parcel' | 'auto' =
      mode !== 'auto'
        ? mode
        : /ev|vehicle|fleet/i.test(lowerSheet)
          ? 'ev'
          : /parcel|order|deliver/i.test(lowerSheet)
            ? 'parcel'
            : 'auto';

    rows.forEach((row, idx) => {
      const norm = normalizeRowKeys(row);
      const wantEv = sheetHint === 'ev' || (sheetHint === 'auto' && isEvRow(norm) && !isParcelRow(norm));
      const wantParcel = sheetHint === 'parcel' || (sheetHint === 'auto' && isParcelRow(norm));

      if (wantEv) {
        const parsed = rowToEv(row, idx);
        if (parsed) {
          evs.push(parsed);
        } else {
          warnings.push(`Sheet "${sheetName}" row ${idx + 2}: skipped incomplete EV row.`);
        }
      } else if (wantParcel) {
        const parsed = rowToParcel(row, idx);
        if (parsed) {
          parcels.push(parsed);
        } else {
          warnings.push(`Sheet "${sheetName}" row ${idx + 2}: skipped incomplete Parcel row.`);
        }
      } else {
        warnings.push(`Sheet "${sheetName}" row ${idx + 2}: unrecognized columns.`);
      }
    });
  });

  return {
    evCount: evs.length,
    parcelCount: parcels.length,
    evs,
    parcels,
    warnings,
    detectedSheets: wb.SheetNames,
  };
}

export const SAMPLE_EV_EXCEL_CSV = [
  'Vehicle ID,Registration Number,Model,Battery Capacity (kWh),Current Battery (%),Max Range (km),Connector,Max Payload (kg),Location,Status,Reefer',
  'EV-201,MH-31-EV-9001,Tata Ace EV 1000 (Reefer),21.3,94,130,CCS2,1000,MIHAN Central Depot,Available,true',
  'EV-202,MH-31-EV-9002,Tata Ace EV 1000 (Dry),21.3,88,130,CCS2,1000,Sitabuldi Zero Mile,Available,false',
  'EV-203,MH-31-EV-9003,Euler HiLoad EV DV,13.0,82,120,Bharat DC-001,688,Hingna MIDC Hub,Available,false',
  'EV-204,MH-31-EV-9004,Euler HiLoad EV HD,13.0,91,120,Bharat DC-001,768,Kamptee Road Hub,Available,false',
  'EV-205,MH-31-EV-9005,Mahindra Treo Zor,7.37,86,80,Proprietary 3W,500,Dharampeth Hub,Available,false',
  'EV-206,MH-31-EV-9006,Tata Ace EV Standard,14.9,79,115,Type 2,750,Itwari Market Hub,Available,false',
  'EV-207,MH-31-EV-9007,Tata Ace EV 1000 (Dry),21.3,90,130,CCS2,1000,Butibori MIDC,Available,false',
  'EV-208,MH-31-EV-9008,Euler HiLoad EV DV,13.0,74,120,Bharat DC-001,688,Manish Nagar,Available,false',
  'EV-209,MH-31-EV-9009,Mahindra Treo Zor,7.37,92,80,Proprietary 3W,500,Sadar Bazar,Available,false',
  'EV-210,MH-31-EV-9010,Tata Ace EV 1000 (Reefer),21.3,85,130,CCS2,1000,Pardi Ring Road,Available,true',
].join('\n');

export const SAMPLE_PARCELS_EXCEL_CSV = [
  'Parcel ID,Customer Name,Pickup Location,Drop Location,Weight (kg),Package Details,Priority,Window Start,Window End,Cold Chain',
  'PRC-501,Orange City Pharma,MIHAN Central Depot,Sitabuldi Zero Mile,320,Cold-chain vaccine boxes,High,09:00,11:30,true',
  'PRC-502,Vidarbha Hardware Co.,Hingna MIDC Hub,Dharampeth Hub,240,Industrial motor spares,Medium,09:30,12:00,false',
  'PRC-503,Central Avenue Grocers,Sitabuldi Zero Mile,Itwari Market Hub,180,Fresh produce crates,High,10:00,12:15,false',
  'PRC-504,MIHAN Tech Logistics,MIHAN Central Depot,Butibori MIDC,460,EV charger switchgear,High,09:00,12:30,false',
  'PRC-505,Kamptee Agro Depot,Kamptee Road Hub,Pardi Ring Road,290,Packaged grains & oil,Medium,10:30,13:30,false',
  'PRC-506,Wardha Road Electronics,Manish Nagar,Trimurti Nagar,140,Consumer battery kits,Low,11:00,14:00,false',
  'PRC-507,Nagpur Dairy Hub,MIHAN Central Depot,Dharampeth Hub,380,Chilled milk crates,Critical,08:45,10:45,true',
  'PRC-508,Itwari Wholesale Mart,Itwari Market Hub,Sadar Bazar,210,Textile cartons,Medium,11:15,14:15,false',
  'PRC-509,Butibori Auto Parts,Butibori MIDC,MIHAN Central Depot,520,Brake & axle assemblies,High,10:00,13:00,false',
  'PRC-510,Sadar Medical Supplies,Sadar Bazar,Kamptee Road Hub,160,Clinic consumables,High,12:00,15:00,false',
].join('\n');

/**
 * Generates a downloadable multi-sheet Excel workbook (.xlsx) containing EV and Parcel templates.
 */
export function buildSampleExcelWorkbookBase64(): string {
  const wb = XLSX.utils.book_new();
  const evSheet = XLSX.utils.sheet_to_json(XLSX.read(SAMPLE_EV_EXCEL_CSV, { type: 'string' }).Sheets.Sheet1);
  const parcelSheet = XLSX.utils.sheet_to_json(XLSX.read(SAMPLE_PARCELS_EXCEL_CSV, { type: 'string' }).Sheets.Sheet1);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(evSheet), 'EVs');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(parcelSheet), 'Parcels');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
}

export function buildParcelRecords(
  parsed: ImportedParcelInput[],
  startIndex: number
): Array<{ order: PDVRPOrder; delivery: Delivery }> {
  return parsed.map((p, idx) => {
    const id = p.id || `PRC-${501 + startIndex + idx}`;
    const order: PDVRPOrder = {
      id,
      type: 'DELIVERY',
      pickupLocation: p.pickupLocation,
      dropLocation: p.dropLocation,
      weightKg: p.weightKg,
      requiresReefer: p.requiresReefer,
      windowStart: p.windowStart,
      windowEnd: p.windowEnd,
      distanceKm: p.distanceKm,
      priority: p.priority,
      status: 'Pending',
    };
    const delivery: Delivery = {
      id,
      customerName: p.customerName,
      customerPhone: p.customerPhone,
      pickupLocation: p.pickupLocation,
      dropLocation: p.dropLocation,
      packageDetails: p.packageDetails,
      priority: p.priority,
      driverId: 'Pending',
      vehicleId: 'Pending',
      expectedTime: `2026-12-20 ${p.windowEnd}`,
      status: 'Pending',
    };
    return { order, delivery };
  });
}
