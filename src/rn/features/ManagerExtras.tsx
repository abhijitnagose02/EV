import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  Modal,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { C } from '../theme';
import { StatusBadge } from '../components';
import { FleetMapExperience } from './FleetMapExperience';
import { ExcelImportModal } from './ExcelImportModal';
import { Priority } from '../../types';

export const LiveTrackingView: React.FC = () => <FleetMapExperience />;

const NAGPUR_PLACES = [
  'MIHAN Central Depot',
  'Sitabuldi Zero Mile',
  'Hingna MIDC Hub',
  'Dharampeth Hub',
  'Kamptee Road Hub',
  'Butibori MIDC',
  'Itwari Market Hub',
  'Manish Nagar',
];

export const DeliveriesView: React.FC<{ onOpenOptimize?: () => void }> = ({ onOpenOptimize }) => {
  const { deliveries, orders, createPendingOrder } = useApp();
  const [customer, setCustomer] = useState('');
  const [pickup, setPickup] = useState('MIHAN Central Depot');
  const [drop, setDrop] = useState('Sitabuldi Zero Mile');
  const [weightKg, setWeightKg] = useState('220');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<Priority>('High');
  const [requiresReefer, setRequiresReefer] = useState(false);
  const [showForm, setShowForm] = useState(true);
  const [parcelExcelOpen, setParcelExcelOpen] = useState(false);

  const pendingCount = orders.filter((o) => o.status === 'Pending').length;

  const handleAdd = () => {
    if (!customer.trim() || !drop.trim()) return;
    createPendingOrder({
      customerName: customer.trim(),
      pickupLocation: pickup.trim() || 'MIHAN Central Depot',
      dropLocation: drop.trim(),
      weightKg: Math.max(10, Number(weightKg) || 120),
      packageDetails: details.trim() || `Parcel order • ${weightKg} kg`,
      priority,
      requiresReefer,
    });
    setCustomer('');
    setDetails('');
  };

  return (
    <View>
      <View style={s.rowBetween}>
        <Text style={s.title}>Orders ({orders.length})</Text>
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
            <Text style={s.addPillTxt}>{showForm ? 'Hide' : 'New Order'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pending Optimize Queue Banner */}
      <View style={[s.card, { backgroundColor: C.primarySoft, borderColor: C.primaryBorder }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[s.cardTitle, { color: C.primaryDark }]}>
              {pendingCount} Order(s) Awaiting AI Allocation
            </Text>
            <Text style={[s.sub, { color: C.primaryDark }]}>
              Orders added here appear automatically in Optimize for AI allocation, 3x simulation &amp; review.
            </Text>
          </View>
          {onOpenOptimize && (
            <TouchableOpacity style={s.addPill} onPress={onOpenOptimize}>
              <Text style={s.addPillTxt}>Optimize →</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ExcelImportModal
        visible={parcelExcelOpen}
        initialMode="parcel"
        defaultAutoAllocate={false}
        onClose={() => setParcelExcelOpen(false)}
      />

      {showForm && (
        <View style={s.card}>
          <Text style={[s.cardTitle, { marginBottom: 8 }]}>Create Delivery Order</Text>
          <TextInput
            style={s.input}
            placeholder="Customer / Business Name *"
            placeholderTextColor={C.textMuted}
            value={customer}
            onChangeText={setCustomer}
          />
          <Text style={s.lbl}>Pickup Hub</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {NAGPUR_PLACES.map((loc) => (
              <TouchableOpacity
                key={`ord-p-${loc}`}
                onPress={() => setPickup(loc)}
                style={[s.chip, pickup === loc && s.chipActive]}
              >
                <Text style={[s.chipTxt, pickup === loc && { color: '#FFFFFF' }]}>{loc.split(' ')[0]}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput
            style={s.input}
            placeholder="Pickup location"
            placeholderTextColor={C.textMuted}
            value={pickup}
            onChangeText={setPickup}
          />

          <Text style={s.lbl}>Delivery Destination</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {NAGPUR_PLACES.map((loc) => (
              <TouchableOpacity
                key={`ord-d-${loc}`}
                onPress={() => setDrop(loc)}
                style={[s.chip, drop === loc && s.chipActive]}
              >
                <Text style={[s.chipTxt, drop === loc && { color: '#FFFFFF' }]}>{loc.split(' ')[0]}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput
            style={s.input}
            placeholder="Drop-off location *"
            placeholderTextColor={C.textMuted}
            value={drop}
            onChangeText={setDrop}
          />

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              placeholder="Weight (kg)"
              placeholderTextColor={C.textMuted}
              keyboardType="numeric"
              value={weightKg}
              onChangeText={setWeightKg}
            />
            <TextInput
              style={[s.input, { flex: 1.4 }]}
              placeholder="Parcel details (optional)"
              placeholderTextColor={C.textMuted}
              value={details}
              onChangeText={setDetails}
            />
          </View>

          <View style={[s.rowBetween, { marginBottom: 10 }]}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setPriority(p)}
                  style={[s.chip, priority === p && s.chipActive]}
                >
                  <Text style={[s.chipTxt, priority === p && { color: '#FFFFFF' }]}>{p}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={s.sub}>Reefer</Text>
              <Switch
                value={requiresReefer}
                onValueChange={setRequiresReefer}
                trackColor={{ false: '#CBD5E1', true: C.primaryBorder }}
                thumbColor={requiresReefer ? C.primary : '#64748B'}
              />
            </View>
          </View>

          <TouchableOpacity style={s.primaryBtn} onPress={handleAdd}>
            <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
            <Text style={s.primaryBtnTxt}>Add Order to Optimize Queue</Text>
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
          <Text style={[s.sub, { marginTop: 2, color: C.textMuted }]}>{d.packageDetails}</Text>
          <View style={s.dividerRow}>
            <Text style={s.sub}>
              {d.status === 'Pending'
                ? 'Awaiting manager decision in Optimize'
                : `${d.vehicleId} • ${d.driverId}`}
            </Text>
            <StatusBadge status={d.priority} />
          </View>
        </View>
      ))}
    </View>
  );
};

/**
 * Merged Service & Operational Expenses section.
 */
export const ServiceAndExpensesView: React.FC = () => {
  const { maintenanceRecords, completeMaintenance, expenses, vehicles, addExpense } = useApp();
  const [section, setSection] = useState<'all' | 'service' | 'expenses'>('all');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');

  const totalOpex = expenses.reduce((a, e) => a + e.amount, 0);
  const serviceSpend = maintenanceRecords.reduce((a, m) => a + m.cost, 0);
  const openServiceCount = maintenanceRecords.filter((m) => m.status !== 'Completed').length;

  const handleAddExpense = () => {
    const val = Number(amount);
    if (!desc.trim() || !val) return;
    addExpense({
      date: new Date().toISOString().slice(0, 10),
      category: 'Charging',
      vehicleId: vehicles[0]?.id || 'EV-101',
      description: desc.trim(),
      amount: val,
    });
    setDesc('');
    setAmount('');
  };

  return (
    <View>
      <Text style={s.title}>Service &amp; Expenses</Text>

      <View style={s.grid}>
        <View style={[s.statCard, { backgroundColor: C.primarySoft, borderColor: C.primaryBorder }]}>
          <Text style={[s.sub, { color: C.primaryDark }]}>Total OpEx Spend</Text>
          <Text style={s.statVal}>₹{totalOpex.toLocaleString()}</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.sub}>Service &amp; Repairs</Text>
          <Text style={s.statVal}>₹{serviceSpend.toLocaleString()}</Text>
        </View>
      </View>

      <View style={[s.rowBetween, { marginBottom: 12, gap: 6 }]}>
        {([
          { id: 'all', label: `All (${maintenanceRecords.length + expenses.length})` },
          { id: 'service', label: `Service (${openServiceCount} open)` },
          { id: 'expenses', label: `Expenses (${expenses.length})` },
        ] as const).map((tabOpt) => (
          <TouchableOpacity
            key={tabOpt.id}
            onPress={() => setSection(tabOpt.id)}
            style={[s.chip, { flex: 1, alignItems: 'center' }, section === tabOpt.id && s.chipActive]}
          >
            <Text style={[s.chipTxt, section === tabOpt.id && { color: '#FFFFFF' }]}>{tabOpt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {section !== 'service' && (
        <View style={s.card}>
          <Text style={[s.cardTitle, { marginBottom: 8 }]}>Quick Record Operational Expense</Text>
          <TextInput style={s.input} placeholder="Description (e.g. Fast charge or toll)" placeholderTextColor={C.textMuted} value={desc} onChangeText={setDesc} />
          <TextInput style={s.input} placeholder="Amount (₹)" placeholderTextColor={C.textMuted} keyboardType="numeric" value={amount} onChangeText={setAmount} />
          <TouchableOpacity style={s.primaryBtn} onPress={handleAddExpense}>
            <Text style={s.primaryBtnTxt}>Add Expense Entry</Text>
          </TouchableOpacity>
        </View>
      )}

      {section !== 'expenses' && (
        <>
          <Text style={s.subHead}>Vehicle Service &amp; Maintenance</Text>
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
                  <Text style={s.primaryBtnTxt}>Mark Service Completed</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </>
      )}

      {section !== 'service' && (
        <>
          <Text style={s.subHead}>Recorded Expenses</Text>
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
        </>
      )}
    </View>
  );
};

/**
 * Notification Form Drawer / Modal (alerts kept solely inside notifications form).
 */
export const NotificationsModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { notifications, markNotificationRead, clearNotifications } = useApp();
  const list = notifications.filter((n) => n.role === 'manager' || n.role === 'both');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.notifSheet}>
          <View style={[s.rowBetween, { marginBottom: 12 }]}>
            <Text style={s.title}>Notifications</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TouchableOpacity onPress={clearNotifications}>
                <Text style={{ color: C.primary, fontSize: 12, fontWeight: '700' }}>Mark all read</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={s.closeBtn}>
                <Ionicons name="close" size={19} color={C.textSec} />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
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
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 10 },
  subHead: { fontSize: 13, fontWeight: '800', color: C.textSec, marginTop: 6, marginBottom: 8 },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: C.text },
  sub: { fontSize: 12, color: C.textSec },
  lbl: { fontSize: 11, fontWeight: '700', color: C.textSec, marginBottom: 5 },
  val: { fontSize: 13, fontWeight: '700', color: C.text },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: C.border },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  addPillTxt: { color: C.textOnPrimary, fontSize: 12, fontWeight: '700' },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: '#F1F5F9', marginRight: 6 },
  chipActive: { backgroundColor: C.primary },
  chipTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  input: { backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: C.text, marginBottom: 10 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  primaryBtnTxt: { color: C.textOnPrimary, fontSize: 13, fontWeight: '800' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  grid: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: C.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border },
  statVal: { fontSize: 21, fontWeight: '800', color: C.text, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  notifSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '82%' },
  closeBtn: { padding: 6, borderRadius: 10, backgroundColor: '#F1F5F9' },
});
