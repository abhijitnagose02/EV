import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Switch,
  StyleSheet,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile, Paths } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { C } from '../theme';
import { StatusBadge } from '../components';
import {
  buildSampleExcelWorkbookBase64,
  ExcelParseResult,
  parseExcelWorkbookBuffer,
  parseSpreadsheetText,
  SAMPLE_EV_EXCEL_CSV,
  SAMPLE_PARCELS_EXCEL_CSV,
} from '../../utils/excelImport';

interface ExcelImportModalProps {
  visible: boolean;
  initialMode?: 'auto' | 'ev' | 'parcel';
  defaultAutoAllocate?: boolean;
  onClose: () => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  visible,
  initialMode = 'auto',
  defaultAutoAllocate = true,
  onClose,
}) => {
  const { importBulkExcelData, addToast } = useApp();

  const [mode, setMode] = useState<'auto' | 'ev' | 'parcel'>(initialMode);
  const [sheetText, setSheetText] = useState('');
  const [pickedFileName, setPickedFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ExcelParseResult | null>(null);
  const [autoAllocate, setAutoAllocate] = useState(defaultAutoAllocate);
  const [importResult, setImportResult] = useState<{
    addedEvs: number;
    addedParcels: number;
    assignedParcels: number;
    busyParcels: number;
    summaryLines: string[];
  } | null>(null);

  const handlePickExcelFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          'text/comma-separated-values',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setPickedFileName(asset.name);

      let buf: ArrayBuffer;
      if (Platform.OS === 'web') {
        if (asset.file) {
          buf = await asset.file.arrayBuffer();
        } else {
          const resp = await fetch(asset.uri);
          buf = await resp.arrayBuffer();
        }
      } else {
        const nativeFile = new ExpoFile(asset.uri);
        buf = await nativeFile.arrayBuffer();
      }

      const result = parseExcelWorkbookBuffer(buf, mode);
      setParsed(result);
      setImportResult(null);
      addToast(
        'Spreadsheet Parsed',
        `Found ${result.evCount} EVs & ${result.parcelCount} Parcels across ${result.detectedSheets.length} sheet(s).`,
        result.evCount + result.parcelCount > 0 ? 'success' : 'warning'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read selected file';
      addToast('Excel Read Error', msg, 'error');
    }
  };

  const handleLoadSample = (kind: 'ev' | 'parcel') => {
    const csv = kind === 'ev' ? SAMPLE_EV_EXCEL_CSV : SAMPLE_PARCELS_EXCEL_CSV;
    setMode(kind);
    setPickedFileName(kind === 'ev' ? 'nagpur_fleet_10_evs.csv' : 'nagpur_10_parcels.csv');
    setSheetText(csv);
    setParsed(parseSpreadsheetText(csv, kind));
    setImportResult(null);
  };

  const handleParseText = (txt: string) => {
    setSheetText(txt);
    setImportResult(null);
    if (!txt.trim()) {
      setParsed(null);
      return;
    }
    setParsed(parseSpreadsheetText(txt, mode));
  };

  const handleDownloadSampleXlsx = async () => {
    try {
      const b64 = buildSampleExcelWorkbookBase64();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const link = document.createElement('a');
        link.href = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${b64}`;
        link.download = 'VoltFleet_EVs_Parcels_Template.xlsx';
        link.click();
        addToast('Template Downloaded', 'Saved VoltFleet_EVs_Parcels_Template.xlsx', 'success');
        return;
      }
      const outFile = new ExpoFile(Paths.document, 'VoltFleet_EVs_Parcels_Template.xlsx');
      outFile.create({ overwrite: true });
      const bin = globalThis.atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      outFile.write(bytes);
      addToast('Excel Template Saved', `Saved to app docs: ${outFile.name}`, 'success');
    } catch {
      addToast('Template Ready', 'Loaded sample Excel sheets into preview instead.', 'info');
      handleLoadSample(mode === 'parcel' ? 'parcel' : 'ev');
    }
  };

  const handleConfirmImport = () => {
    if (!parsed || (parsed.evs.length === 0 && parsed.parcels.length === 0)) {
      addToast('Nothing to Import', 'Upload an Excel/CSV file or load a sample sheet first.', 'warning');
      return;
    }
    const out = importBulkExcelData({
      evs: parsed.evs,
      parcels: parsed.parcels,
      autoAllocateParcels: autoAllocate,
    });
    setImportResult(out);
  };

  const handleClose = () => {
    setImportResult(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Bulk Excel Import (EVs &amp; Parcels)</Text>
              <Text style={s.sub}>Upload .xlsx / .xls / .csv sheets for large fleets or parcel batches</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={s.closeBtn}>
              <Ionicons name="close" size={20} color={C.textSec} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 18 }}>
            {/* Mode Selector */}
            <View style={s.rowGap}>
              {([
                { id: 'auto', label: 'Auto (EVs + Parcels)' },
                { id: 'ev', label: 'EVs Sheet' },
                { id: 'parcel', label: 'Parcels Sheet' },
              ] as const).map((m) => (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => {
                    setMode(m.id);
                    if (sheetText.trim()) setParsed(parseSpreadsheetText(sheetText, m.id));
                  }}
                  style={[s.modeChip, mode === m.id && s.modeChipActive]}
                >
                  <Text style={[s.modeTxt, mode === m.id && { color: '#FFFFFF' }]}>{m.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Upload Excel / Download Template */}
            <View style={[s.rowGap, { marginTop: 10 }]}>
              <TouchableOpacity style={[s.primaryBtn, { flex: 1.3 }]} onPress={handlePickExcelFile}>
                <Ionicons name="document-attach-outline" size={16} color="#FFFFFF" />
                <Text style={s.primaryTxt}>Upload .xlsx / .csv</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.ghostBtn, { flex: 1 }]} onPress={handleDownloadSampleXlsx}>
                <Ionicons name="download-outline" size={15} color={C.primary} />
                <Text style={s.ghostTxt}>Sample .xlsx</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Sample Loaders */}
            <View style={[s.rowGap, { marginTop: 8 }]}>
              <TouchableOpacity style={[s.sampleChip, { flex: 1 }]} onPress={() => handleLoadSample('ev')}>
                <Text style={s.sampleTxt}>+ Sample 10 EVs</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.sampleChip, { flex: 1 }]} onPress={() => handleLoadSample('parcel')}>
                <Text style={s.sampleTxt}>+ Sample 10 Parcels</Text>
              </TouchableOpacity>
            </View>

            {pickedFileName && (
              <Text style={s.fileTag}>Selected Sheet: {pickedFileName}</Text>
            )}

            {/* Paste Excel / CSV Data Box */}
            <Text style={s.label}>Or Paste Spreadsheet Rows (Comma or Tab Separated)</Text>
            <TextInput
              style={s.textArea}
              multiline
              value={sheetText}
              onChangeText={handleParseText}
              placeholder="Paste EV or Parcel columns from Excel / Google Sheets..."
              placeholderTextColor={C.textMuted}
              autoCapitalize="none"
            />

            {/* Auto-Allocate Toggle */}
            <View style={s.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.boldTxt}>Auto-Assign Parcels to Available EVs</Text>
                <Text style={s.sub}>Matches nearest EVs, predicts battery drop, marks Busy if full</Text>
              </View>
              <Switch
                value={autoAllocate}
                onValueChange={setAutoAllocate}
                trackColor={{ false: '#CBD5E1', true: C.primaryBorder }}
                thumbColor={autoAllocate ? C.primary : '#64748B'}
              />
            </View>

            {/* Live Parsed Preview */}
            {parsed && (
              <View style={s.previewCard}>
                <View style={s.rowBetween}>
                  <Text style={s.boldTxt}>
                    Ready to Import: {parsed.evCount} EVs • {parsed.parcelCount} Parcels
                  </Text>
                  <StatusBadge status={parsed.evCount + parsed.parcelCount > 0 ? 'Active' : 'Pending'} />
                </View>

                {parsed.evs.slice(0, 3).map((ev, i) => (
                  <Text key={`pev-${i}`} style={s.previewLine} numberOfLines={1}>
                    • EV: {ev.id || 'Auto ID'} ({ev.model}) • {ev.currentBatteryPct}% • {ev.location}
                  </Text>
                ))}
                {parsed.evCount > 3 && (
                  <Text style={[s.sub, { marginTop: 2 }]}>+ {parsed.evCount - 3} more EVs...</Text>
                )}

                {parsed.parcels.slice(0, 3).map((p, i) => (
                  <Text key={`pprc-${i}`} style={s.previewLine} numberOfLines={1}>
                    • Parcel: {p.customerName} ({p.weightKg}kg) • {p.pickupLocation.split(' ')[0]} → {p.dropLocation}
                  </Text>
                ))}
                {parsed.parcelCount > 3 && (
                  <Text style={[s.sub, { marginTop: 2 }]}>+ {parsed.parcelCount - 3} more Parcels...</Text>
                )}

                {parsed.warnings.length > 0 && (
                  <Text style={[s.sub, { color: C.amber, marginTop: 6 }]}>
                    {parsed.warnings.length} warning(s): {parsed.warnings[0]}
                  </Text>
                )}
              </View>
            )}

            {/* Import Action Button */}
            <TouchableOpacity
              style={[
                s.primaryBtn,
                { marginTop: 12 },
                (!parsed || parsed.evCount + parsed.parcelCount === 0) && { backgroundColor: C.textMuted },
              ]}
              onPress={handleConfirmImport}
            >
              <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
              <Text style={s.primaryTxt}>Import Sheet &amp; Update Fleet</Text>
            </TouchableOpacity>

            {/* Allocation Result Report */}
            {importResult && (
              <View style={s.resultBox}>
                <Text style={[s.boldTxt, { color: C.primaryDark }]}>
                  Imported +{importResult.addedEvs} EVs &amp; +{importResult.addedParcels} Parcels
                </Text>
                {importResult.addedParcels > 0 && (
                  <Text style={[s.sub, { color: C.text, marginTop: 3 }]}>
                    {importResult.assignedParcels} assigned to available EVs • {importResult.busyParcels} waiting (Busy)
                  </Text>
                )}
                {importResult.summaryLines.slice(0, 6).map((line, idx) => (
                  <Text key={`res-${idx}`} style={[s.sub, { marginTop: 3, color: C.textSec }]}>
                    {line}
                  </Text>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '90%' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 10 },
  title: { fontSize: 17, fontWeight: '800', color: C.text },
  sub: { fontSize: 11, color: C.textSec, marginTop: 2 },
  closeBtn: { padding: 6, borderRadius: 10, backgroundColor: '#F1F5F9' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  modeChip: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center' },
  modeChipActive: { backgroundColor: C.primary },
  modeTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  primaryTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  ghostBtn: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  ghostTxt: { color: C.primaryDark, fontSize: 12, fontWeight: '800' },
  sampleChip: { backgroundColor: '#EEF2FF', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  sampleTxt: { color: C.indigo, fontSize: 11, fontWeight: '800' },
  fileTag: { fontSize: 11, fontWeight: '700', color: C.primaryDark, marginTop: 8 },
  label: { fontSize: 11, fontWeight: '700', color: C.textSec, marginTop: 10, marginBottom: 5 },
  textArea: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 10, fontSize: 11, color: C.text, minHeight: 82, textAlignVertical: 'top' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.border },
  boldTxt: { fontSize: 12, fontWeight: '700', color: C.text },
  previewCard: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 11, marginTop: 10 },
  previewLine: { fontSize: 11, color: C.textSec, marginTop: 4 },
  resultBox: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 12, padding: 11, marginTop: 10 },
});
