import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { C } from '../theme';
import { StatusBadge, BatteryBar } from '../components';
import { FleetMapExperience } from './FleetMapExperience';
import { ExcelImportModal } from './ExcelImportModal';

export const LiveTrackingView: React.FC = () => <FleetMapExperience />;

export const DeliveriesView: React.FC = () => {
  const { deliveries, drivers, vehicles, addDelivery, updateDeliveryStatus } = useApp();
  const [customer, setCustomer] = useState('');
  const [drop, setDrop] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [parcelExcelOpen, setParcelExcelOpen] = useState(false);

  const handleAdd = () => {
    if (!customer.trim() || !drop.trim()) return;
    addDelivery({
      customerName: customer.trim(),
      customerPhone: '+91 98800 00000',
      pickupLocation: 'MIHAN Central Depot',
      dropLocation: drop.trim(),
      packageDetails: 'EV hardware crate • 30 kg',
      priority: 'Medium',
      driverId: drivers[0].id,
      vehicleId: vehicles[0].id,
      expectedTime: '2026-12-21 15:00',
      status: 'Assigned',
    });
    setCustomer('');
    setDrop('');
    setShowForm(false);
  };

  return (
    <View>
      <View style={s.rowBetween}>
        <Text style={s.title}>Deliveries &amp; Parcels ({deliveries.length})</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TouchableOpacity
            style={[s.addPill, { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder }]}
            onPress={() => setParcelExcelOpen(true)}
          >
            <Ionicons name="document-text-outline" size={15} color={C.primary} />
            <Text style={[s.addPillTxt, { color: C.primaryDark }]}>Excel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.addPill} onPress={() => setShowForm(!showForm)}>
            <Ionicons name={showForm ? 'close' : 'add'} size={16} color={C.textOnPrimary} />
            <Text style={s.addPillTxt}>{showForm ? 'Close' : 'New'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ExcelImportModal
        visible={parcelExcelOpen}
        initialMode="parcel"
        onClose={() => setParcelExcelOpen(false)}
      />

      {showForm && (
        <View style={s.card}>
          <TextInput style={s.input} placeholder="Customer name" placeholderTextColor={C.textMuted} value={customer} onChangeText={setCustomer} />
          <TextInput style={s.input} placeholder="Drop-off location" placeholderTextColor={C.textMuted} value={drop} onChangeText={setDrop} />
          <TouchableOpacity style={s.primaryBtn} onPress={handleAdd}>
            <Text style={s.primaryBtnTxt}>Create Delivery</Text>
          </TouchableOpacity>
        </View>
      )}

      {deliveries.map((d) => (
        <View key={d.id} style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.cardTitle}>{d.id} • {d.customerName}</Text>
            <StatusBadge status={d.status} />
          </View>
          <Text style={[s.sub, { marginTop: 4 }]}>{d.pickupLocation} → {d.dropLocation}</Text>
          <View style={s.dividerRow}>
            <Text style={s.sub}>{d.driverId} • {d.vehicleId}</Text>
            <StatusBadge status={d.priority} />
          </View>
          {d.status !== 'Delivered' && d.status !== 'Cancelled' && (
            <TouchableOpacity style={s.secondaryBtn} onPress={() => updateDeliveryStatus(d.id, 'Delivered', 'Completed by manager', true)}>
              <Text style={s.secondaryBtnTxt}>Mark Delivered</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );
};

export const MaintenanceView: React.FC = () => {
  const { maintenanceRecords, completeMaintenance } = useApp();
  return (
    <View>
      <Text style={s.title}>Maintenance ({maintenanceRecords.length})</Text>
      {maintenanceRecords.map((m) => (
        <View key={m.id} style={s.card}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{m.title}</Text>
              <Text style={s.sub}>{m.id} • {m.vehicleId} • {m.category}</Text>
            </View>
            <StatusBadge status={m.status} />
          </View>
          <Text style={[s.sub, { marginTop: 6 }]}>{m.notes}</Text>
          <View style={s.dividerRow}>
            <Text style={s.sub}>Date: {m.scheduledDate}</Text>
            <Text style={[s.val, { color: C.primary }]}>₹{m.cost.toLocaleString()}</Text>
          </View>
          {m.status !== 'Completed' && (
            <TouchableOpacity style={s.primaryBtn} onPress={() => completeMaintenance(m.id)}>
              <Text style={s.primaryBtnTxt}>Mark Completed</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );
};

export const ExpensesView: React.FC = () => {
  const { expenses, vehicles, addExpense } = useApp();
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const total = expenses.reduce((a, e) => a + e.amount, 0);

  const handleAdd = () => {
    const val = Number(amount);
    if (!desc.trim() || !val) return;
    addExpense({
      date: new Date().toISOString().slice(0, 10),
      category: 'Charging',
      vehicleId: vehicles[0].id,
      description: desc.trim(),
      amount: val,
    });
    setDesc('');
    setAmount('');
  };

  return (
    <View>
      <Text style={s.title}>Expenses & OpEx</Text>
      <View style={[s.card, { backgroundColor: C.primarySoft, borderColor: C.primaryBorder }]}>
        <Text style={{ color: C.primary, fontSize: 11, fontWeight: '700' }}>TOTAL OPERATIONAL SPEND</Text>
        <Text style={{ color: C.text, fontSize: 28, fontWeight: '800', marginTop: 2 }}>₹{total.toLocaleString()}</Text>
        <Text style={s.sub}>{expenses.length} recorded entries</Text>
      </View>

      <View style={s.card}>
        <Text style={[s.cardTitle, { marginBottom: 8 }]}>Quick Record Expense</Text>
        <TextInput style={s.input} placeholder="Description" placeholderTextColor={C.textMuted} value={desc} onChangeText={setDesc} />
        <TextInput style={s.input} placeholder="Amount (₹)" placeholderTextColor={C.textMuted} keyboardType="numeric" value={amount} onChangeText={setAmount} />
        <TouchableOpacity style={s.primaryBtn} onPress={handleAdd}>
          <Text style={s.primaryBtnTxt}>Add Expense</Text>
        </TouchableOpacity>
      </View>

      {expenses.map((e) => (
        <View key={e.id} style={s.card}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{e.description}</Text>
              <Text style={s.sub}>{e.date} • {e.vehicleId} • {e.category}</Text>
            </View>
            <Text style={[s.val, { color: C.primary, fontSize: 15 }]}>₹{e.amount}</Text>
          </View>
        </View>
      ))}
    </View>
  );
};

export const AlertsView: React.FC = () => {
  const { notifications, markNotificationRead, clearNotifications } = useApp();
  const list = notifications.filter((n) => n.role === 'manager' || n.role === 'both');
  return (
    <View>
      <View style={s.rowBetween}>
        <Text style={s.title}>Alerts & Notifications</Text>
        <TouchableOpacity onPress={clearNotifications}>
          <Text style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>Mark all read</Text>
        </TouchableOpacity>
      </View>
      {list.map((n) => (
        <TouchableOpacity
          key={n.id}
          onPress={() => markNotificationRead(n.id)}
          style={[s.card, !n.read && { borderColor: C.primary }]}
        >
          <View style={s.rowBetween}>
            <Text style={s.cardTitle}>{n.title}</Text>
            {!n.read && <View style={s.unreadDot} />}
          </View>
          <Text style={[s.sub, { marginTop: 4 }]}>{n.message}</Text>
          <Text style={[s.sub, { marginTop: 6, color: C.textMuted }]}>{n.category} • {n.timestamp}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export const AnalyticsView: React.FC = () => {
  const { vehicles, drivers, journeys, expenses } = useApp();
  const totalKm = journeys.reduce((a, j) => a + j.distanceKm, 0);
  const totalEnergy = journeys.reduce((a, j) => a + (j.actualEnergyKwh ?? j.expectedEnergyKwh), 0);
  const totalCost = expenses.reduce((a, e) => a + e.amount, 0);
  const co2SavedKg = Math.round(totalKm * 0.21); // deterministic EV vs diesel estimate
  const sortedDrivers = [...drivers].sort((a, b) => b.avgEfficiencyScore - a.avgEfficiencyScore);

  return (
    <View>
      <Text style={s.title}>Analytics & Carbon Insights</Text>
      <View style={s.grid}>
        <View style={[s.statCard, { backgroundColor: C.primarySoft, borderColor: C.primaryBorder }]}>
          <Text style={[s.sub, { color: C.primary }]}>CO₂ Saved (Est.)</Text>
          <Text style={s.statVal}>{co2SavedKg} kg</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.sub}>Total Distance</Text>
          <Text style={s.statVal}>{totalKm} km</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.sub}>Energy Used</Text>
          <Text style={s.statVal}>{totalEnergy.toFixed(0)} kWh</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.sub}>Cost / km</Text>
          <Text style={s.statVal}>₹{totalKm ? (totalCost / totalKm).toFixed(1) : '0'}</Text>
        </View>
      </View>

      <View style={s.card}>
        <Text style={[s.cardTitle, { marginBottom: 10 }]}>Driver Efficiency Leaderboard</Text>
        {sortedDrivers.map((d, idx) => (
          <View key={d.id} style={s.kvRow}>
            <Text style={s.val}>#{idx + 1}  {d.name}</Text>
            <Text style={[s.val, { color: C.primary }]}>{d.avgEfficiencyScore}/100</Text>
          </View>
        ))}
      </View>
      <View style={s.card}>
        <Text style={[s.cardTitle, { marginBottom: 8 }]}>Avg Battery Health</Text>
        <BatteryBar
          percentage={vehicles.reduce((a, v) => a + v.batteryHealthPct, 0) / Math.max(1, vehicles.length)}
          height={10}
        />
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 12 },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: C.text },
  sub: { fontSize: 12, color: C.textSec },
  val: { fontSize: 13, fontWeight: '700', color: C.text },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.border },
  dividerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: C.border },
  input: { backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: C.text, fontSize: 13, marginBottom: 10 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 11, alignItems: 'center', marginTop: 6 },
  primaryBtnTxt: { color: C.textOnPrimary, fontSize: 13, fontWeight: '800' },
  secondaryBtn: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 10, paddingVertical: 9, alignItems: 'center', marginTop: 10 },
  secondaryBtnTxt: { color: C.primary, fontSize: 12, fontWeight: '700' },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99 },
  addPillTxt: { color: C.textOnPrimary, fontSize: 12, fontWeight: '800' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  statCard: { width: '48.2%', backgroundColor: C.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.border },
  statVal: { fontSize: 22, fontWeight: '800', color: C.text, marginTop: 4 },
});
