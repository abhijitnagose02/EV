import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { C } from '../theme';
import { Vehicle, Driver, Journey } from '../../types';
import { StatusBadge, BatteryBar } from '../components';
import { allocateVehicleByLocation, computeNagpurDistanceKm, getLocationCoords, getVehicleBusyInfo, predictTripBatteryDrop } from '../../utils/fleetRecommendations';
import { estimateDeliveryEtaFromEnergySpeedTraffic } from '../../services/tomtomTraffic';

const ModalShell: React.FC<{ visible: boolean; title: string; onClose: () => void; children: React.ReactNode }> = ({
  visible,
  title,
  onClose,
  children,
}) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={s.backdrop}>
      <View style={s.sheet}>
        <View style={s.sheetHead}>
          <Text style={s.sheetTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={s.closeBtn}>
            <Ionicons name="close" size={20} color={C.textSec} />
          </TouchableOpacity>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
          {children}
        </ScrollView>
      </View>
    </View>
  </Modal>
);

export const AddVehicleModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { addVehicle } = useApp();
  const [model, setModel] = useState('Tata Ace EV Pro');
  const [reg, setReg] = useState('');
  const [cap, setCap] = useState('85');
  const [soc, setSoc] = useState('90');
  const [range, setRange] = useState('312');

  const handleSave = () => {
    if (!model.trim() || !reg.trim()) return;
    const capNum = Number(cap) || 85;
    const socNum = Math.max(0, Math.min(100, Number(soc) || 85));
    const maxR = Number(range) || 300;
    addVehicle({
      registrationNumber: reg.trim().toUpperCase(),
      model: model.trim(),
      batteryCapacityKwh: capNum,
      currentBatteryPct: socNum,
      maxRangeKm: maxR,
      estimatedRangeKm: Math.round((socNum / 100) * maxR),
      chargingType: 'CCS2',
      maxChargingPowerKw: 60,
      status: 'Available',
      location: 'MIHAN Central Depot',
      efficiencyKwhPerKm: Number((capNum / maxR).toFixed(2)),
      odometerKm: 0,
      batteryHealthPct: 100,
    });
    setReg('');
    onClose();
  };

  return (
    <ModalShell visible={visible} title="Add Electric Vehicle" onClose={onClose}>
      <Text style={s.label}>Vehicle Model *</Text>
      <TextInput style={s.input} value={model} onChangeText={setModel} placeholder="e.g. Tata Ace EV Pro" placeholderTextColor={C.textMuted} />
      <Text style={s.label}>Registration Number *</Text>
      <TextInput style={s.input} value={reg} onChangeText={setReg} placeholder="MH-31-EV-9999" autoCapitalize="characters" placeholderTextColor={C.textMuted} />
      <View style={s.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>Capacity (kWh)</Text>
          <TextInput style={s.input} value={cap} onChangeText={setCap} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>Battery (%)</Text>
          <TextInput style={s.input} value={soc} onChangeText={setSoc} keyboardType="numeric" />
        </View>
      </View>
      <Text style={s.label}>Max Range (km)</Text>
      <TextInput style={s.input} value={range} onChangeText={setRange} keyboardType="numeric" />
      <TouchableOpacity style={s.primaryBtn} onPress={handleSave}>
        <Text style={s.primaryBtnTxt}>Add EV to Fleet</Text>
      </TouchableOpacity>
    </ModalShell>
  );
};

export const VehicleDetailModal: React.FC<{ vehicle: Vehicle | null; onClose: () => void }> = ({ vehicle, onClose }) => {
  const { drivers, deleteVehicle } = useApp();
  if (!vehicle) return null;
  const driver = drivers.find((d) => d.id === vehicle.assignedDriverId);
  const degradation = Math.max(0, 100 - vehicle.batteryHealthPct);

  return (
    <ModalShell visible={!!vehicle} title={`${vehicle.id} • ${vehicle.model}`} onClose={onClose}>
      <View style={s.rowBetween}>
        <Text style={s.sub}>{vehicle.registrationNumber}</Text>
        <StatusBadge status={vehicle.status} />
      </View>
      <View style={s.box}>
        <Text style={s.label}>Battery State of Charge</Text>
        <BatteryBar percentage={vehicle.currentBatteryPct} height={10} />
      </View>
      <View style={s.kvRow}><Text style={s.sub}>Capacity</Text><Text style={s.val}>{vehicle.batteryCapacityKwh} kWh</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Estimated Range</Text><Text style={s.val}>{vehicle.estimatedRangeKm} / {vehicle.maxRangeKm} km</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Battery Health</Text><Text style={[s.val, { color: C.primary }]}>{vehicle.batteryHealthPct}% ({degradation}% deg.)</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Efficiency</Text><Text style={s.val}>{vehicle.efficiencyKwhPerKm} kWh/km</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Charging</Text><Text style={s.val}>{vehicle.chargingType} • {vehicle.maxChargingPowerKw} kW</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Assigned Driver</Text><Text style={s.val}>{driver?.name || 'Unassigned'}</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Documents Status</Text><Text style={[s.val, { color: C.primary }]}>Verified (RC & Insurance)</Text></View>

      <TouchableOpacity
        style={s.dangerBtn}
        onPress={() => {
          deleteVehicle(vehicle.id);
          onClose();
        }}
      >
        <Ionicons name="trash-outline" size={16} color={C.rose} />
        <Text style={s.dangerBtnTxt}>Remove Vehicle</Text>
      </TouchableOpacity>
    </ModalShell>
  );
};

export const AddDriverModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { vehicles, addDriver } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [license, setLicense] = useState('');
  const [evId, setEvId] = useState(vehicles[0]?.id || '');

  const handleSave = () => {
    if (!name.trim() || !email.trim()) return;
    addDriver({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || '+91 98450 00000',
      licenseNumber: license.trim() || 'KA01-2025-NEW',
      assignedVehicleId: evId || undefined,
      status: 'Active',
      accountStatus: 'Active',
    });
    setName('');
    setEmail('');
    setPhone('');
    setLicense('');
    onClose();
  };

  return (
    <ModalShell visible={visible} title="Add Company Driver" onClose={onClose}>
      <Text style={s.label}>Full Name *</Text>
      <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Rohan Sharma" placeholderTextColor={C.textMuted} />
      <Text style={s.label}>Email *</Text>
      <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="driver@company.com" placeholderTextColor={C.textMuted} />
      <Text style={s.label}>Phone</Text>
      <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91 98450..." placeholderTextColor={C.textMuted} />
      <Text style={s.label}>License Number</Text>
      <TextInput style={s.input} value={license} onChangeText={setLicense} placeholder="KA01-2020-001234" placeholderTextColor={C.textMuted} />
      <Text style={s.label}>Assign EV</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {vehicles.slice(0, 5).map((v) => (
          <TouchableOpacity
            key={v.id}
            onPress={() => setEvId(v.id)}
            style={[s.chip, evId === v.id && s.chipActive]}
          >
            <Text style={[s.chipTxt, evId === v.id && { color: '#FFFFFF' }]}>{v.id}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <TouchableOpacity style={s.primaryBtn} onPress={handleSave}>
        <Text style={s.primaryBtnTxt}>Add Driver (Auto ID)</Text>
      </TouchableOpacity>
    </ModalShell>
  );
};

export const DriverDetailModal: React.FC<{ driver: Driver | null; onClose: () => void }> = ({ driver, onClose }) => {
  const { updateDriver } = useApp();
  if (!driver) return null;

  return (
    <ModalShell visible={!!driver} title={driver.name} onClose={onClose}>
      <View style={s.rowBetween}>
        <Text style={s.sub}>{driver.id} • {driver.companyId}</Text>
        <StatusBadge status={driver.accountStatus} />
      </View>
      <View style={s.kvRow}><Text style={s.sub}>Email</Text><Text style={s.val}>{driver.email}</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Phone</Text><Text style={s.val}>{driver.phone}</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>License</Text><Text style={s.val}>{driver.licenseNumber}</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Assigned EV</Text><Text style={s.val}>{driver.assignedVehicleId || 'Unassigned'}</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Efficiency Score</Text><Text style={[s.val, { color: C.primary }]}>{driver.avgEfficiencyScore}/100</Text></View>
      <View style={s.kvRow}><Text style={s.sub}>Total Trips</Text><Text style={s.val}>{driver.totalJourneys}</Text></View>

      <TouchableOpacity
        style={driver.accountStatus === 'Active' ? s.dangerBtn : s.primaryBtn}
        onPress={() => {
          updateDriver(driver.id, {
            accountStatus: driver.accountStatus === 'Active' ? 'Deactivated' : 'Active',
          });
          onClose();
        }}
      >
        <Text style={driver.accountStatus === 'Active' ? s.dangerBtnTxt : s.primaryBtnTxt}>
          {driver.accountStatus === 'Active' ? 'Deactivate Driver Account' : 'Activate Driver Account'}
        </Text>
      </TouchableOpacity>
    </ModalShell>
  );
};

export const ScheduleJourneyModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  editJourney?: Journey | null;
}> = ({ visible, onClose, editJourney }) => {
  const { vehicles, drivers, stations, journeys, orders, addJourney, updateJourney, addToast, liveTraffic } = useApp();
  const [origin, setOrigin] = useState(editJourney?.origin || 'MIHAN Central Depot');
  const [destination, setDestination] = useState(editJourney?.destination || 'Sitabuldi Zero Mile');
  const [cargoKg, setCargoKg] = useState('250');
  const [departure, setDeparture] = useState(editJourney?.scheduledDeparture || '2026-12-21 09:00');
  const [manualVehicleId, setManualVehicleId] = useState<string | null>(editJourney?.vehicleId || null);
  const [manualStationId, setManualStationId] = useState<string | null>(editJourney?.recommendedStationId || null);

  useEffect(() => {
    if (editJourney) {
      setOrigin(editJourney.origin);
      setDestination(editJourney.destination);
      setDeparture(editJourney.scheduledDeparture);
      setManualVehicleId(editJourney.vehicleId);
      setManualStationId(editJourney.recommendedStationId || null);
    } else {
      setManualVehicleId(null);
      setManualStationId(null);
    }
  }, [editJourney, visible]);

  const nagpurHubs = [
    'MIHAN Central Depot',
    'Sitabuldi Zero Mile',
    'Hingna MIDC Hub',
    'Dharampeth Hub',
    'Kamptee Road Hub',
    'Butibori MIDC',
    'Itwari Market Hub',
  ];

  const payloadNum = Number(cargoKg) || 200;
  const routeKm = computeNagpurDistanceKm(getLocationCoords(origin), getLocationCoords(destination));

  const alloc = allocateVehicleByLocation({
    vehicles,
    drivers,
    stations,
    journeys,
    orders,
    pickupLocation: origin,
    dropLocation: destination,
    payloadKg: payloadNum,
    distanceOverrideKm: routeKm,
  });

  const activeRec = alloc.recommendation || alloc.queuedRecommendation || null;
  const chosenVehicle =
    (manualVehicleId ? vehicles.find((v) => v.id === manualVehicleId) : null) ||
    activeRec?.vehicle ||
    null;

  const chosenBusy = chosenVehicle ? getVehicleBusyInfo(chosenVehicle, journeys, orders) : null;
  const isQueuedAfterFirst = !editJourney && Boolean(chosenBusy?.isBusy);

  const chosenDrop = chosenVehicle
    ? predictTripBatteryDrop({
        vehicle: chosenVehicle,
        distanceKm: activeRec && chosenVehicle.id === activeRec.vehicle.id ? activeRec.totalDistanceKm : routeKm,
        payloadKg: payloadNum,
      })
    : null;

  const chosenEta = chosenVehicle
    ? estimateDeliveryEtaFromEnergySpeedTraffic({
        vehicle: chosenVehicle,
        distanceKm: activeRec && chosenVehicle.id === activeRec.vehicle.id ? activeRec.totalDistanceKm : routeKm,
        payloadKg: payloadNum,
        traffic: liveTraffic,
        stations,
      })
    : null;

  const chosenDriver = chosenVehicle
    ? drivers.find((d) => d.id === chosenVehicle.assignedDriverId) || drivers.find((d) => d.accountStatus === 'Active')
    : activeRec?.driver || null;

  const effectiveStationId = manualStationId ?? activeRec?.recommendedStation?.id;
  const isHardBlocked = !chosenVehicle || !chosenDriver || !chosenDrop || chosenVehicle.status === 'Maintenance';

  const handleSchedule = () => {
    if (!origin.trim() || !destination.trim()) return;
    if (isHardBlocked || !chosenVehicle || !chosenDriver || !chosenDrop) {
      addToast('No Compatible EV', alloc.busyMessage || 'No available vehicle right now.', 'warning');
      return;
    }

    const totalKm = activeRec && chosenVehicle.id === activeRec.vehicle.id
      ? activeRec.totalDistanceKm
      : routeKm;
    const estDur = chosenEta?.totalDeliveryTimeMin ?? Math.max(15, Math.round((totalKm / 24) * 60));

    if (editJourney) {
      updateJourney(editJourney.id, {
        driverId: chosenDriver.id,
        vehicleId: chosenVehicle.id,
        origin: origin.trim(),
        destination: destination.trim(),
        scheduledDeparture: departure,
        distanceKm: totalKm,
        initialBatteryPct: chosenVehicle.currentBatteryPct,
        expectedEnergyKwh: chosenDrop.estimatedEnergyKwh,
        expectedArrivalBatteryPct: chosenDrop.expectedArrivalBatteryPct,
        estimatedDurationMin: estDur,
        recommendedStationId: effectiveStationId,
      });
      onClose();
      return;
    }

    const finalDeparture = isQueuedAfterFirst && chosenBusy
      ? `After 1st trip (${chosenBusy.availableAfterClock})`
      : departure;

    addJourney({
      driverId: chosenDriver.id,
      vehicleId: chosenVehicle.id,
      origin: origin.trim(),
      destination: destination.trim(),
      scheduledDeparture: finalDeparture,
      expectedArrival: isQueuedAfterFirst && chosenBusy
        ? `~${chosenBusy.firstDeliveryMin + estDur}m total`
        : departure.replace(/\d{2}:\d{2}/, '12:30'),
      distanceKm: totalKm,
      initialBatteryPct: chosenVehicle.currentBatteryPct,
      expectedEnergyKwh: chosenDrop.estimatedEnergyKwh,
      expectedArrivalBatteryPct: chosenDrop.expectedArrivalBatteryPct,
      status: 'Scheduled',
      estimatedDurationMin: estDur,
      recommendedStationId: effectiveStationId,
    });
    if (isQueuedAfterFirst && chosenBusy) {
      addToast(
        `${chosenVehicle.id} Queued After 1st Delivery`,
        `Starts after ${chosenBusy.reasonLabel} finishes (~${chosenBusy.firstDeliveryMin}m). New trip takes ~${estDur}m.`,
        'info'
      );
    }
    onClose();
  };

  return (
    <ModalShell visible={visible} title={editJourney ? `Edit Trip Plan • ${editJourney.id}` : 'Allocate & Plan Delivery Trip'} onClose={onClose}>
      <Text style={s.label}>Pickup Location *</Text>
      <TextInput style={s.input} value={origin} onChangeText={setOrigin} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        {nagpurHubs.map((loc) => (
          <TouchableOpacity key={`orig-${loc}`} onPress={() => setOrigin(loc)} style={[s.chip, origin === loc && s.chipActive]}>
            <Text style={[s.chipTxt, origin === loc && { color: '#FFFFFF' }]}>{loc.split(' ')[0]}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={s.label}>Delivery Destination *</Text>
      <TextInput style={s.input} value={destination} onChangeText={setDestination} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        {nagpurHubs.map((loc) => (
          <TouchableOpacity key={`dest-${loc}`} onPress={() => setDestination(loc)} style={[s.chip, destination === loc && s.chipActive]}>
            <Text style={[s.chipTxt, destination === loc && { color: '#FFFFFF' }]}>{loc.split(' ')[0]}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={s.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>Cargo Weight (kg)</Text>
          <TextInput style={s.input} value={cargoKg} onChangeText={setCargoKg} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>Departure</Text>
          <TextInput style={s.input} value={departure} onChangeText={setDeparture} />
        </View>
      </View>

      {/* Location Allocation Result or Busy After-1st-Delivery Guard */}
      {chosenVehicle && chosenDrop ? (
        <View style={[s.recBox, isQueuedAfterFirst && { backgroundColor: C.amberSoft, borderColor: '#FDE68A' }]}>
          <View style={s.rowBetween}>
            <Text style={[s.recTitle, isQueuedAfterFirst && { color: C.amber }]}>
              {isQueuedAfterFirst
                ? `Only After 1st Delivery • ${chosenVehicle.id}`
                : manualVehicleId
                  ? `Manual Vehicle Selected • ${chosenVehicle.id}`
                  : `Available Vehicle Matched • ${chosenVehicle.id}`}
            </Text>
            <StatusBadge status={isQueuedAfterFirst ? 'Busy' : chosenVehicle.status} />
          </View>
          <Text style={s.recText}>
            {isQueuedAfterFirst && chosenBusy
              ? `${chosenVehicle.id} is already busy on ${chosenBusy.reasonLabel}. It CANNOT start now — it can only be allotted AFTER the 1st delivery completes (~${chosenBusy.firstDeliveryMin} min, around ${chosenBusy.availableAfterClock}).`
              : activeRec && chosenVehicle.id === activeRec.vehicle.id
                ? activeRec.reason
                : `${chosenVehicle.model} at ${chosenVehicle.location}. Estimated route: ${routeKm} km with ${chosenDriver?.name || 'Driver'}.`}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.primaryBorder }}>
            <Text style={s.recMeta}>Start: {chosenDrop.startBatteryPct}%</Text>
            <Text style={[s.recMeta, { color: C.rose }]}>Drop: -{chosenDrop.batteryDropPct}%</Text>
            <Text style={s.recMeta}>Arrival: {chosenDrop.expectedArrivalBatteryPct}%</Text>
          </View>
          {chosenEta && (
            <Text style={[s.recMeta, { color: C.indigo, marginTop: 6 }]}>
              ⏱ New Delivery Est.: {chosenEta.totalDeliveryTimeMin} min ({chosenEta.effectiveSpeedKmh} km/h • +{chosenEta.trafficDelayMin}m {chosenEta.congestionLevel})
              {isQueuedAfterFirst && chosenBusy ? ` • Total incl. 1st delivery: ${chosenBusy.firstDeliveryMin + chosenEta.totalDeliveryTimeMin} min` : ` • ETA ~${chosenEta.estimatedArrivalClock}`}
            </Text>
          )}
        </View>
      ) : (
        <View style={[s.recBox, { backgroundColor: C.roseSoft, borderColor: '#FECDD3' }]}>
          <View style={s.rowBetween}>
            <Text style={[s.recTitle, { color: C.rose }]}>No Vehicle Ready</Text>
            <StatusBadge status="Busy" />
          </View>
          <Text style={s.recText}>{alloc.busyMessage}</Text>
        </View>
      )}

      {/* Manual Override: Choose Vehicle (Free vs After 1st Delivery) */}
      <Text style={s.label}>Change Vehicle Manually (Free Now or Queued After 1st Delivery)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <TouchableOpacity
          onPress={() => setManualVehicleId(null)}
          style={[s.chip, !manualVehicleId && s.chipActive]}
        >
          <Text style={[s.chipTxt, !manualVehicleId && { color: '#FFFFFF' }]}>Auto Best</Text>
        </TouchableOpacity>
        {vehicles.map((v) => {
          const bInfo = getVehicleBusyInfo(v, journeys, orders);
          const isMaint = v.status === 'Maintenance';
          const active = manualVehicleId === v.id;
          return (
            <TouchableOpacity
              key={`pick-${v.id}`}
              disabled={isMaint && !editJourney}
              onPress={() => setManualVehicleId(v.id)}
              style={[s.chip, active && s.chipActive, isMaint && !editJourney && { opacity: 0.4 }]}
            >
              <Text style={[s.chipTxt, active && { color: '#FFFFFF' }]}>
                {isMaint ? `${v.id} (Service)` : bInfo.isBusy ? `${v.id} (Busy +${bInfo.firstDeliveryMin}m)` : `${v.id} (Free ${v.currentBatteryPct}%)`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Text style={s.label}>Charging Stop Along Route</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <TouchableOpacity
          onPress={() => setManualStationId(null)}
          style={[s.chip, !effectiveStationId && s.chipActive]}
        >
          <Text style={[s.chipTxt, !effectiveStationId && { color: '#FFFFFF' }]}>Direct (No Stop)</Text>
        </TouchableOpacity>
        {stations.slice(0, 6).map((st) => {
          const active = effectiveStationId === st.id;
          return (
            <TouchableOpacity
              key={`st-${st.id}`}
              onPress={() => setManualStationId(st.id)}
              style={[s.chip, active && s.chipActive]}
            >
              <Text style={[s.chipTxt, active && { color: '#FFFFFF' }]}>
                {st.name.split(' ')[0]} ({st.availableConnectors}/{st.totalConnectors})
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity
        style={[s.primaryBtn, isHardBlocked && { backgroundColor: C.textMuted }]}
        onPress={handleSchedule}
      >
        <Text style={s.primaryBtnTxt}>
          {isHardBlocked
            ? 'Unavailable — Cannot Schedule Now'
            : editJourney
              ? 'Save Edited Trip Plan'
              : isQueuedAfterFirst && chosenBusy
                ? `Queue After 1st Delivery (+${chosenBusy.firstDeliveryMin}m)`
                : 'Confirm & Schedule Trip'}
        </Text>
      </TouchableOpacity>
    </ModalShell>
  );
};

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '86%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: C.text },
  closeBtn: { padding: 6, borderRadius: 10, backgroundColor: '#F1F5F9' },
  label: { fontSize: 12, fontWeight: '700', color: C.textSec, marginBottom: 5 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: C.text, marginBottom: 12 },
  twoCol: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  box: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  sub: { fontSize: 12, color: C.textSec },
  val: { fontSize: 13, fontWeight: '700', color: C.text },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: '#F1F5F9', marginRight: 8 },
  chipActive: { backgroundColor: C.primary },
  chipTxt: { fontSize: 12, fontWeight: '700', color: C.textSec },
  recBox: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 14, padding: 12, marginBottom: 14 },
  recTitle: { fontSize: 12, fontWeight: '800', color: C.primaryDark },
  recText: { fontSize: 12, color: C.text, lineHeight: 17, marginTop: 4 },
  recMeta: { fontSize: 11, fontWeight: '700', color: C.primaryDark, marginTop: 6 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  primaryBtnTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  dangerBtn: { flexDirection: 'row', gap: 6, justifyContent: 'center', backgroundColor: C.roseSoft, borderWidth: 1, borderColor: '#FECDD3', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  dangerBtnTxt: { color: C.rose, fontSize: 13, fontWeight: '700' },
});
