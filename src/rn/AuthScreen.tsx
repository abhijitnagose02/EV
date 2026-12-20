import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { C } from './theme';

const TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 10 : 14;

export const AuthScreen: React.FC = () => {
  const { loginManager, loginDriver, registerCompany, company, addToast } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'registered'>('login');
  const [role, setRole] = useState<'manager' | 'driver'>('manager');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [generatedId, setGeneratedId] = useState('');

  const [email, setEmail] = useState('aarav.mehta@greengridlogistics.io');
  const [password, setPassword] = useState('voltfleet123');
  const [companyId, setCompanyId] = useState(company.companyId);
  const [driverId, setDriverId] = useState('DRV-001');
  const [driverPw, setDriverPw] = useState('driver123');

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regManager, setRegManager] = useState('');
  const [regPw, setRegPw] = useState('');

  const handleLogin = () => {
    setError('');
    if (role === 'manager') {
      if (!email.includes('@')) return setError('Please enter a valid email address.');
      if (password.length < 6) return setError('Password must be at least 6 characters.');
      loginManager(email, password);
    } else {
      const res = loginDriver(companyId, driverId, driverPw);
      if (!res.ok) setError(res.error || 'Invalid driver credentials.');
    }
  };

  const handleRegister = () => {
    setError('');
    if (!regName.trim() || !regEmail.includes('@') || regPw.length < 6) {
      return setError('Fill in company name, valid email, and password (6+ chars).');
    }
    const newId = registerCompany({
      name: regName.trim(),
      email: regEmail.trim(),
      phone: regPhone.trim() || '+91 98765 00000',
      address: 'Tech Park Road',
      city: regCity.trim() || 'Nagpur',
      state: 'Maharashtra',
      pinCode: '441108',
      type: 'Enterprise EV Fleet',
      fleetSize: 12,
      managerName: regManager.trim() || 'Fleet Manager',
      managerEmail: regEmail.trim(),
      managerPhone: regPhone.trim() || '+91 98765 00000',
      managerDesignation: 'Head of Fleet Operations',
    });
    setGeneratedId(newId);
    setCompanyId(newId);
    setMode('registered');
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Fresh Emerald Hero Header */}
          <View style={s.hero}>
            <View style={s.decorCircle1} />
            <View style={s.decorCircle2} />

            <View style={s.brandRow}>
              <View style={s.brandIcon}>
                <Ionicons name="flash" size={24} color={C.primary} />
              </View>
              <View>
                <Text style={s.brandName}>
                  Volt<Text style={{ color: '#A7F3D0' }}>Fleet</Text>
                </Text>
                <Text style={s.brandTag}>EV Fleet & Energy Platform</Text>
              </View>
            </View>

            <Text style={s.heroTitle}>Smart EV Scheduling,{'\n'}Simplified.</Text>
            <View style={s.featureRow}>
              <View style={s.featurePill}>
                <Ionicons name="battery-charging" size={12} color="#ECFDF5" />
                <Text style={s.featureTxt}>Live SoC</Text>
              </View>
              <View style={s.featurePill}>
                <Ionicons name="navigate" size={12} color="#ECFDF5" />
                <Text style={s.featureTxt}>Smart Routes</Text>
              </View>
              <View style={s.featurePill}>
                <Ionicons name="leaf" size={12} color="#ECFDF5" />
                <Text style={s.featureTxt}>Zero Emission</Text>
              </View>
            </View>
          </View>

          {/* Elevated Floating White Card */}
          <View style={s.cardWrap}>
            <View style={s.card}>
              {mode === 'login' && (
                <>
                  <Text style={s.title}>Sign in</Text>
                  <Text style={s.subtitle}>Choose your workspace role to continue</Text>

                  {/* Segmented Role Switcher */}
                  <View style={s.roleWrap}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[s.roleBtn, role === 'manager' && s.roleBtnActive]}
                      onPress={() => { setRole('manager'); setError(''); }}
                    >
                      <Ionicons name="business" size={16} color={role === 'manager' ? C.primary : C.textSec} />
                      <Text style={[s.roleTxt, role === 'manager' && s.roleTxtActive]}>Manager</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[s.roleBtn, role === 'driver' && s.roleBtnActive]}
                      onPress={() => { setRole('driver'); setError(''); }}
                    >
                      <Ionicons name="person" size={16} color={role === 'driver' ? C.primary : C.textSec} />
                      <Text style={[s.roleTxt, role === 'driver' && s.roleTxtActive]}>Driver</Text>
                    </TouchableOpacity>
                  </View>

                  {error ? (
                    <View style={s.errorBox}>
                      <Ionicons name="alert-circle" size={16} color={C.rose} />
                      <Text style={s.errorTxt}>{error}</Text>
                    </View>
                  ) : null}

                  {role === 'manager' ? (
                    <>
                      <Text style={s.label}>Manager Email</Text>
                      <View style={s.inputWrap}>
                        <Ionicons name="mail-outline" size={18} color={C.textMuted} />
                        <TextInput
                          style={s.inputInner}
                          value={email}
                          onChangeText={setEmail}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder="manager@company.com"
                          placeholderTextColor={C.textMuted}
                        />
                      </View>
                      <Text style={s.label}>Password</Text>
                      <View style={s.inputWrap}>
                        <Ionicons name="lock-closed-outline" size={18} color={C.textMuted} />
                        <TextInput
                          style={s.inputInner}
                          value={password}
                          onChangeText={setPassword}
                          secureTextEntry={!showPw}
                          placeholder="Enter password"
                          placeholderTextColor={C.textMuted}
                        />
                        <TouchableOpacity onPress={() => setShowPw(!showPw)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={C.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={s.twoCol}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.label}>Company ID</Text>
                          <View style={s.inputWrap}>
                            <Ionicons name="business-outline" size={16} color={C.textMuted} />
                            <TextInput
                              style={s.inputInner}
                              value={companyId}
                              onChangeText={setCompanyId}
                              autoCapitalize="characters"
                              placeholder="COMP-10024"
                              placeholderTextColor={C.textMuted}
                            />
                          </View>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.label}>Driver ID</Text>
                          <View style={s.inputWrap}>
                            <Ionicons name="id-card-outline" size={16} color={C.textMuted} />
                            <TextInput
                              style={s.inputInner}
                              value={driverId}
                              onChangeText={setDriverId}
                              autoCapitalize="characters"
                              placeholder="DRV-001"
                              placeholderTextColor={C.textMuted}
                            />
                          </View>
                        </View>
                      </View>
                      <Text style={s.label}>Password</Text>
                      <View style={s.inputWrap}>
                        <Ionicons name="lock-closed-outline" size={18} color={C.textMuted} />
                        <TextInput
                          style={s.inputInner}
                          value={driverPw}
                          onChangeText={setDriverPw}
                          secureTextEntry={!showPw}
                          placeholder="Enter password"
                          placeholderTextColor={C.textMuted}
                        />
                        <TouchableOpacity onPress={() => setShowPw(!showPw)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={C.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </>
                  )}

                  {/* Remember / Forgot row */}
                  <View style={s.metaRow}>
                    <TouchableOpacity style={s.checkRow} onPress={() => setRemember(!remember)} activeOpacity={0.7}>
                      <Ionicons
                        name={remember ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={remember ? C.primary : C.textMuted}
                      />
                      <Text style={s.checkTxt}>Remember me</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => addToast('Password Reset', 'Demo reset link simulated.', 'info')}
                    >
                      <Text style={s.forgotTxt}>Forgot password?</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity activeOpacity={0.88} style={s.primaryBtn} onPress={handleLogin}>
                    <Text style={s.primaryBtnTxt}>
                      Sign in as {role === 'manager' ? 'Manager' : 'Driver'}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>

                  {role === 'driver' ? (
                    <View style={s.demoBox}>
                      <Ionicons name="sparkles" size={14} color={C.primary} />
                      <Text style={s.demoTxt}>
                        Demo: <Text style={s.demoBold}>{company.companyId}</Text> / <Text style={s.demoBold}>DRV-001</Text>
                      </Text>
                    </View>
                  ) : (
                    <View style={s.footer}>
                      <Text style={s.footerTxt}>New logistics company?</Text>
                      <TouchableOpacity onPress={() => { setError(''); setMode('register'); }}>
                        <Text style={s.footerLink}>Register your company →</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}

              {mode === 'register' && (
                <>
                  <TouchableOpacity onPress={() => setMode('login')} style={s.backBtn}>
                    <Ionicons name="arrow-back" size={17} color={C.textSec} />
                    <Text style={s.backTxt}>Back to Sign in</Text>
                  </TouchableOpacity>
                  <Text style={s.title}>Register Company</Text>
                  <Text style={s.subtitle}>Generate a unique Company ID for your drivers</Text>
                  {error ? (
                    <View style={s.errorBox}>
                      <Ionicons name="alert-circle" size={16} color={C.rose} />
                      <Text style={s.errorTxt}>{error}</Text>
                    </View>
                  ) : null}

                  <Text style={s.label}>Company Name *</Text>
                  <View style={s.inputWrap}>
                    <Ionicons name="business-outline" size={17} color={C.textMuted} />
                    <TextInput style={s.inputInner} placeholder="e.g. GreenGrid Logistics" placeholderTextColor={C.textMuted} value={regName} onChangeText={setRegName} />
                  </View>
                  <Text style={s.label}>Company Email *</Text>
                  <View style={s.inputWrap}>
                    <Ionicons name="mail-outline" size={17} color={C.textMuted} />
                    <TextInput style={s.inputInner} placeholder="fleet@company.com" placeholderTextColor={C.textMuted} value={regEmail} onChangeText={setRegEmail} autoCapitalize="none" keyboardType="email-address" />
                  </View>
                  <View style={s.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.label}>Phone</Text>
                      <View style={s.inputWrap}>
                        <TextInput style={s.inputInner} placeholder="+91 98765..." placeholderTextColor={C.textMuted} value={regPhone} onChangeText={setRegPhone} keyboardType="phone-pad" />
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.label}>City</Text>
                      <View style={s.inputWrap}>
                        <TextInput style={s.inputInner} placeholder="Nagpur" placeholderTextColor={C.textMuted} value={regCity} onChangeText={setRegCity} />
                      </View>
                    </View>
                  </View>
                  <Text style={s.label}>Manager Full Name</Text>
                  <View style={s.inputWrap}>
                    <Ionicons name="person-outline" size={17} color={C.textMuted} />
                    <TextInput style={s.inputInner} placeholder="Full Name" placeholderTextColor={C.textMuted} value={regManager} onChangeText={setRegManager} />
                  </View>
                  <Text style={s.label}>Password (6+ chars) *</Text>
                  <View style={s.inputWrap}>
                    <Ionicons name="lock-closed-outline" size={17} color={C.textMuted} />
                    <TextInput style={s.inputInner} placeholder="Create password" placeholderTextColor={C.textMuted} value={regPw} onChangeText={setRegPw} secureTextEntry />
                  </View>

                  <TouchableOpacity activeOpacity={0.88} style={s.primaryBtn} onPress={handleRegister}>
                    <Text style={s.primaryBtnTxt}>Create VoltFleet Account</Text>
                    <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </>
              )}

              {mode === 'registered' && (
                <View style={{ alignItems: 'center', paddingVertical: 14 }}>
                  <View style={s.successIcon}>
                    <Ionicons name="checkmark" size={34} color={C.primary} />
                  </View>
                  <Text style={s.title}>You're all set!</Text>
                  <Text style={[s.subtitle, { textAlign: 'center', marginTop: 4 }]}>
                    Share this Company ID with your drivers:
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => addToast('Company ID ready', `Share ${generatedId} with your drivers`, 'info')}
                    style={s.idBox}
                  >
                    <Text style={s.idLabel}>COMPANY ID</Text>
                    <Text style={s.idValue}>{generatedId}</Text>
                    <Text style={s.idHint}>Tap to confirm</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.primaryBtn, { width: '100%' }]} onPress={() => setMode('login')}>
                    <Text style={s.primaryBtnTxt}>Continue to Sign In</Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
            <Text style={s.bottomNote}>VoltFleet • Frontend Demo Mode</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { flexGrow: 1, paddingBottom: 28 },
  hero: {
    backgroundColor: C.primary,
    paddingHorizontal: 24,
    paddingTop: TOP_PAD + 14,
    paddingBottom: 56,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle1: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.1)', top: -50, right: -40 },
  decorCircle2: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(167,243,208,0.18)', bottom: -20, left: -30 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  brandIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  brandName: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5 },
  brandTag: { fontSize: 12, color: '#D1FAE5', fontWeight: '500' },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', lineHeight: 31, letterSpacing: -0.4 },
  featureRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  featurePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  featureTxt: { fontSize: 11, color: '#FFFFFF', fontWeight: '600' },
  cardWrap: { paddingHorizontal: 16, marginTop: -34 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: C.border,
    ...Platform.select({
      ios: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 20 },
      android: { elevation: 6 },
    }),
  },
  title: { fontSize: 22, fontWeight: '800', color: C.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: C.textSec, marginTop: 2, marginBottom: 18 },
  roleWrap: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 14, padding: 4, marginBottom: 18 },
  roleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 11, borderRadius: 10 },
  roleBtnActive: {
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      ios: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 4 },
      android: { elevation: 2 },
    }),
  },
  roleTxt: { fontSize: 13, fontWeight: '700', color: C.textSec },
  roleTxtActive: { color: C.primary },
  twoCol: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', color: C.textSec, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 13,
    paddingHorizontal: 13,
    marginBottom: 13,
  },
  inputInner: { flex: 1, paddingVertical: 12, fontSize: 14, color: C.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, marginTop: 2 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkTxt: { fontSize: 12, color: C.textSec, fontWeight: '500' },
  forgotTxt: { fontSize: 12, color: C.primary, fontWeight: '700' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.roseSoft, borderWidth: 1, borderColor: '#FECDD3', padding: 11, borderRadius: 12, marginBottom: 14 },
  errorTxt: { fontSize: 12, color: C.rose, fontWeight: '600', flex: 1 },
  primaryBtn: {
    backgroundColor: C.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      ios: { shadowColor: C.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8 },
      android: { elevation: 3 },
    }),
  },
  primaryBtnTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  demoBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, padding: 10, borderRadius: 12, marginTop: 14 },
  demoTxt: { fontSize: 12, color: C.primaryDark },
  demoBold: { fontWeight: '800' },
  footer: { alignItems: 'center', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 4 },
  footerTxt: { fontSize: 12, color: C.textMuted },
  footerLink: { fontSize: 13, color: C.primary, fontWeight: '700' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  backTxt: { fontSize: 13, fontWeight: '600', color: C.textSec },
  successIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  idBox: { width: '100%', backgroundColor: C.primarySoft, borderWidth: 1.5, borderColor: C.primary, borderRadius: 16, padding: 18, alignItems: 'center', marginVertical: 18 },
  idLabel: { fontSize: 11, fontWeight: '700', color: C.primaryDark, letterSpacing: 1.2 },
  idValue: { fontSize: 28, fontWeight: '800', color: C.text, marginTop: 4 },
  idHint: { fontSize: 11, color: C.primary, marginTop: 4, fontWeight: '600' },
  bottomNote: { textAlign: 'center', fontSize: 11, color: C.textMuted, marginTop: 18 },
});
