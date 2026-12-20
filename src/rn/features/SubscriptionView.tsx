import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUBSCRIPTION_PLANS, useApp } from '../../context/AppContext';
import { C } from '../theme';
import { StatusBadge } from '../components';
import { SubscriptionPlanOption } from '../../types';

const PAYMENT_METHODS = [
  'Visa Corporate •••• 4242',
  'Mastercard Fleet •••• 8819',
  'Corporate UPI Autopay',
  'Monthly Invoice / Net-15',
];

export const SubscriptionView: React.FC = () => {
  const {
    company,
    subscription,
    subscribeToPlan,
    toggleSubscriptionAutoRenew,
    cancelSubscription,
  } = useApp();

  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlanOption | null>(null);
  const [selectedMethod, setSelectedMethod] = useState(subscription.paymentMethod || PAYMENT_METHODS[0]);

  const handleConfirmPay = () => {
    if (!checkoutPlan) return;
    subscribeToPlan(checkoutPlan.id, selectedMethod);
    setCheckoutPlan(null);
  };

  return (
    <View>
      <Text style={s.sectionTitle}>Subscription &amp; Fleet Billing</Text>

      {/* Active Subscription Summary Card */}
      <View style={[s.card, { borderColor: C.primaryBorder, backgroundColor: '#F0FDF4' }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.tag}>CURRENT MANAGER PLAN</Text>
            <Text style={s.heroTitle}>
              {subscription.planName} — ${subscription.priceUsd} / {subscription.durationMonths}{' '}
              {subscription.durationMonths === 1 ? 'month' : 'months'}
            </Text>
            <Text style={s.sub}>
              {company.name} • Next renewal: {subscription.renewsOn}
            </Text>
          </View>
          <StatusBadge status={subscription.status === 'Active' ? 'Active' : 'Cancelled'} />
        </View>

        <View style={s.metaBar}>
          <View style={{ flex: 1 }}>
            <Text style={s.metaLbl}>Payment Method</Text>
            <Text style={s.metaVal}>{subscription.paymentMethod}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.metaLbl}>Auto-Renew</Text>
            <Switch
              value={subscription.autoRenew}
              onValueChange={toggleSubscriptionAutoRenew}
              trackColor={{ false: '#CBD5E1', true: C.primaryBorder }}
              thumbColor={subscription.autoRenew ? C.primary : '#64748B'}
            />
          </View>
        </View>

        {subscription.status === 'Active' && (
          <TouchableOpacity style={s.cancelLink} onPress={cancelSubscription}>
            <Text style={s.cancelTxt}>Pause / Cancel Auto-Renewal</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Subscription Pricing Plans */}
      <Text style={s.subHeader}>Choose Billing Cycle</Text>
      {SUBSCRIPTION_PLANS.map((plan) => {
        const isCurrent = subscription.activePlanId === plan.id && subscription.status === 'Active';
        return (
          <View
            key={plan.id}
            style={[
              s.card,
              isCurrent && { borderColor: C.primary, borderWidth: 1.8 },
              plan.badge && !isCurrent && { borderColor: C.indigoSoft },
            ]}
          >
            <View style={s.rowBetween}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={s.planName}>{plan.name}</Text>
                  {plan.badge && (
                    <View style={s.badgePill}>
                      <Text style={s.badgeTxt}>{plan.badge}</Text>
                    </View>
                  )}
                </View>
                <Text style={s.sub}>
                  {plan.durationMonths} {plan.durationMonths === 1 ? 'Month' : 'Months'} access • $
                  {plan.effectiveMonthlyUsd.toFixed(2)}/mo effective
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.price}>${plan.priceUsd}</Text>
                {plan.savingsLabel && <Text style={s.saveTxt}>{plan.savingsLabel}</Text>}
              </View>
            </View>

            <View style={s.featureList}>
              {plan.features.map((f) => (
                <View key={f} style={s.featureRow}>
                  <Ionicons name="checkmark-circle" size={15} color={C.primary} />
                  <Text style={s.featureTxt}>{f}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[s.payBtn, isCurrent && s.payBtnCurrent]}
              onPress={() => setCheckoutPlan(plan)}
            >
              <Ionicons name={isCurrent ? 'refresh' : 'card-outline'} size={16} color={isCurrent ? C.primaryDark : '#FFFFFF'} />
              <Text style={[s.payBtnTxt, isCurrent && { color: C.primaryDark }]}>
                {isCurrent ? `Renew for $${plan.priceUsd}` : `Subscribe • $${plan.priceUsd}`}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })}

      {/* Billing & Invoice History */}
      <Text style={s.subHeader}>Billing History</Text>
      <View style={s.card}>
        {subscription.invoices.map((inv) => (
          <View key={inv.id} style={s.invRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.metaVal}>{inv.planName}</Text>
              <Text style={s.sub}>{inv.id} • {inv.date}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[s.metaVal, { color: C.primaryDark }]}>${inv.amountUsd.toFixed(2)}</Text>
              <Text style={[s.sub, { color: C.primary, fontWeight: '700' }]}>{inv.status}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Simulated Payment Checkout Modal */}
      <Modal
        visible={!!checkoutPlan}
        transparent
        animationType="slide"
        onRequestClose={() => setCheckoutPlan(null)}
      >
        <View style={s.backdrop}>
          <View style={s.modalSheet}>
            <View style={s.rowBetween}>
              <Text style={s.modalTitle}>Complete Plan Payment</Text>
              <TouchableOpacity onPress={() => setCheckoutPlan(null)} style={s.closeBtn}>
                <Ionicons name="close" size={18} color={C.textSec} />
              </TouchableOpacity>
            </View>

            {checkoutPlan && (
              <>
                <View style={s.summaryBox}>
                  <View style={s.rowBetween}>
                    <Text style={s.planName}>{checkoutPlan.name}</Text>
                    <Text style={s.price}>${checkoutPlan.priceUsd}.00</Text>
                  </View>
                  <Text style={s.sub}>
                    Billing cycle: {checkoutPlan.durationMonths}{' '}
                    {checkoutPlan.durationMonths === 1 ? 'month' : 'months'} (${checkoutPlan.effectiveMonthlyUsd.toFixed(2)}/mo)
                  </Text>
                </View>

                <Text style={[s.metaLbl, { marginBottom: 8 }]}>Select Payment Method (Demo Checkout)</Text>
                {PAYMENT_METHODS.map((m) => {
                  const active = selectedMethod === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setSelectedMethod(m)}
                      style={[s.methodRow, active && s.methodRowActive]}
                    >
                      <Ionicons
                        name={active ? 'radio-button-on' : 'radio-button-off'}
                        size={17}
                        color={active ? C.primary : C.textMuted}
                      />
                      <Text style={s.methodTxt}>{m}</Text>
                    </TouchableOpacity>
                  );
                })}

                <TouchableOpacity style={[s.payBtn, { marginTop: 14 }]} onPress={handleConfirmPay}>
                  <Ionicons name="lock-closed" size={15} color="#FFFFFF" />
                  <Text style={s.payBtnTxt}>Confirm &amp; Pay ${checkoutPlan.priceUsd}.00</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const s = StyleSheet.create({
  sectionTitle: { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 12 },
  subHeader: { fontSize: 14, fontWeight: '800', color: C.text, marginTop: 6, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 15, borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tag: { fontSize: 10, fontWeight: '800', color: C.primaryDark, letterSpacing: 0.6 },
  heroTitle: { fontSize: 17, fontWeight: '800', color: C.text, marginTop: 3 },
  sub: { fontSize: 11, color: C.textSec, marginTop: 2 },
  metaBar: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.primaryBorder },
  metaLbl: { fontSize: 11, color: C.textSec, fontWeight: '600' },
  metaVal: { fontSize: 13, fontWeight: '700', color: C.text, marginTop: 2 },
  cancelLink: { marginTop: 8, alignSelf: 'flex-start' },
  cancelTxt: { fontSize: 11, fontWeight: '700', color: C.rose },
  planName: { fontSize: 15, fontWeight: '800', color: C.text },
  badgePill: { backgroundColor: C.indigoSoft, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  badgeTxt: { fontSize: 10, fontWeight: '800', color: C.indigo },
  price: { fontSize: 22, fontWeight: '800', color: C.primaryDark },
  saveTxt: { fontSize: 10, fontWeight: '800', color: C.primary },
  featureList: { marginTop: 10, gap: 5 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  featureTxt: { fontSize: 12, color: C.textSec },
  payBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
  payBtnCurrent: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder },
  payBtnTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  invRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: C.text },
  closeBtn: { padding: 6, borderRadius: 10, backgroundColor: '#F1F5F9' },
  summaryBox: { backgroundColor: C.primarySoft, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: C.primaryBorder, marginVertical: 14 },
  methodRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 11, marginBottom: 8 },
  methodRowActive: { borderColor: C.primary, backgroundColor: C.primarySoft },
  methodTxt: { fontSize: 13, fontWeight: '700', color: C.text },
});
