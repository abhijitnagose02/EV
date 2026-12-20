import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Building2,
  UserCheck,
  ArrowRight,
  Copy,
  Check,
  ShieldCheck,
  BatteryCharging,
  Route,
  Zap,
  ArrowLeft,
} from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { useApp } from '../../context/AppContext';
import { Modal } from '../../components/common/Modal';

type AuthMode = 'login' | 'register' | 'registered';

export const AuthScreen: React.FC = () => {
  const { loginManager, loginDriver, registerCompany, company, addToast } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [role, setRole] = useState<'manager' | 'driver'>('manager');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [generatedId, setGeneratedId] = useState('');
  const [copied, setCopied] = useState(false);

  // Manager login state
  const [email, setEmail] = useState('aarav.mehta@greengridlogistics.io');
  const [password, setPassword] = useState('voltfleet123');
  const [remember, setRemember] = useState(true);

  // Driver login state
  const [driverCompanyId, setDriverCompanyId] = useState(company.companyId);
  const [driverId, setDriverId] = useState('DRV-001');
  const [driverPassword, setDriverPassword] = useState('driver123');

  // Registration state
  const [reg, setReg] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pinCode: '',
    type: 'Enterprise EV Fleet & Corridor Mobility',
    fleetSize: '12',
    website: '',
    managerName: '',
    managerEmail: '',
    managerPhone: '',
    managerDesignation: 'Fleet Operations Manager',
    password: '',
    confirmPassword: '',
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setTimeout(() => {
      if (role === 'manager') {
        if (!email.trim() || !email.includes('@')) {
          setError('Please enter a valid manager email address.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }
        loginManager(email, password);
      } else {
        if (!driverCompanyId.trim() || !driverId.trim() || driverPassword.length < 4) {
          setError('Please enter your Company ID, Driver ID, and Password.');
          setLoading(false);
          return;
        }
        const res = loginDriver(driverCompanyId, driverId, driverPassword);
        if (!res.ok) {
          setError(res.error || 'Invalid driver credentials.');
        }
      }
      setLoading(false);
    }, 350);
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!reg.name.trim() || !reg.email.includes('@') || reg.phone.trim().length < 8) {
      setError('Please fill in a valid company name, email, and contact number.');
      return;
    }
    if (!reg.address.trim() || !reg.city.trim() || !reg.state.trim() || !reg.pinCode.trim()) {
      setError('Please complete all company address fields.');
      return;
    }
    if (!reg.managerName.trim() || !reg.managerEmail.includes('@') || reg.managerPhone.trim().length < 8) {
      setError('Please provide valid manager contact details.');
      return;
    }
    if (reg.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (reg.password !== reg.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      const newId = registerCompany({
        name: reg.name.trim(),
        email: reg.email.trim(),
        phone: reg.phone.trim(),
        address: reg.address.trim(),
        city: reg.city.trim(),
        state: reg.state.trim(),
        pinCode: reg.pinCode.trim(),
        type: reg.type,
        fleetSize: Number(reg.fleetSize) || 10,
        website: reg.website.trim() || undefined,
        managerName: reg.managerName.trim(),
        managerEmail: reg.managerEmail.trim(),
        managerPhone: reg.managerPhone.trim(),
        managerDesignation: reg.managerDesignation.trim() || 'Fleet Manager',
      });
      setGeneratedId(newId);
      setDriverCompanyId(newId);
      setEmail(reg.managerEmail.trim());
      setMode('registered');
      setLoading(false);
    }, 450);
  };

  const handleCopyId = () => {
    navigator.clipboard?.writeText(generatedId);
    setCopied(true);
    addToast('Copied', `${generatedId} copied to clipboard`, 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-[44%] bg-slate-950 text-white p-10 flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 bottom-0 w-96 h-96 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Logo variant="light" size="lg" showSubtitle />
          <h1 className="mt-12 text-3xl xl:text-4xl font-bold tracking-tight leading-tight">
            Sustainable EV Fleet Scheduling & Energy Management
          </h1>
          <p className="mt-4 text-slate-400 text-sm leading-relaxed max-w-md">
            Optimize electric vehicle routes, balance battery utilization across journeys, and coordinate depot & highway charging infrastructure from one unified workspace.
          </p>

          <div className="mt-10 space-y-4 max-w-md">
            {[
              { icon: BatteryCharging, title: 'Smart Battery Utilization', desc: 'Track state of charge, estimated range, and energy per km across every EV.' },
              { icon: Route, title: 'Route & Journey Optimization', desc: 'Compare baseline vs optimized routes with simulated energy savings.' },
              { icon: ShieldCheck, title: 'Role-Based Workspaces', desc: 'Dedicated desktop dashboard for Company Managers and mobile app for Drivers.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <item.icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-500 border-t border-white/10 pt-5">
          <span>VoltFleet Platform • Frontend Demo Mode</span>
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <Zap className="w-3.5 h-3.5" /> Zero Emission Ready
          </span>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-5 sm:p-8 lg:p-12 overflow-y-auto">
        <div className="w-full max-w-lg animate-fade-in">
          <div className="lg:hidden mb-6 flex justify-center">
            <Logo variant="dark" size="lg" showSubtitle />
          </div>

          {mode === 'login' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 sm:p-8">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign in to VoltFleet</h2>
                <p className="text-sm text-slate-500 mt-1">Select your role to access your workspace</p>
              </div>

              {/* Role Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setRole('manager');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${
                    role === 'manager'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  Company Manager
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRole('driver');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${
                    role === 'driver'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  Driver
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                {role === 'manager' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Manager Email
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="manager@company.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Company ID
                        </label>
                        <input
                          type="text"
                          value={driverCompanyId}
                          onChange={(e) => setDriverCompanyId(e.target.value.toUpperCase())}
                          placeholder="COMP-10024"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Driver ID
                        </label>
                        <input
                          type="text"
                          value={driverId}
                          onChange={(e) => setDriverId(e.target.value.toUpperCase())}
                          placeholder="DRV-001"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={driverPassword}
                          onChange={(e) => setDriverPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      Drivers cannot self-register. Use <span className="font-semibold text-slate-700">{company.companyId}</span> / <span className="font-semibold text-slate-700">DRV-001</span> (or DRV-002) for demo access.
                    </p>
                  </>
                )}

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  {loading ? (
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      Sign in as {role === 'manager' ? 'Company Manager' : 'Driver'}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {role === 'manager' && (
                <div className="mt-6 pt-5 border-t border-slate-100 text-center">
                  <p className="text-xs text-slate-500">
                    New logistics company?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('register');
                      }}
                      className="font-semibold text-emerald-600 hover:text-emerald-700"
                    >
                      Register your company
                    </button>
                  </p>
                </div>
              )}
            </div>
          )}

          {mode === 'register' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 sm:p-8 max-h-[88vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign in
              </button>

              <h2 className="text-xl font-bold text-slate-900">Register your company</h2>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                Create a VoltFleet organization and receive your unique Company ID for drivers.
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-5">
                {/* Company Information */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                    1. Company Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      placeholder="Company Name *"
                      value={reg.name}
                      onChange={(e) => setReg({ ...reg, name: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="email"
                      placeholder="Company Email *"
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="Contact Number *"
                      value={reg.phone}
                      onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="Company Address *"
                      value={reg.address}
                      onChange={(e) => setReg({ ...reg, address: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="City *"
                      value={reg.city}
                      onChange={(e) => setReg({ ...reg, city: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="State *"
                      value={reg.state}
                      onChange={(e) => setReg({ ...reg, state: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="PIN Code *"
                      value={reg.pinCode}
                      onChange={(e) => setReg({ ...reg, pinCode: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="number"
                      placeholder="Fleet Size *"
                      value={reg.fleetSize}
                      onChange={(e) => setReg({ ...reg, fleetSize: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="Website (optional)"
                      value={reg.website}
                      onChange={(e) => setReg({ ...reg, website: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Manager Information */}
                <div className="pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                    2. Manager Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      placeholder="Manager Full Name *"
                      value={reg.managerName}
                      onChange={(e) => setReg({ ...reg, managerName: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="Designation *"
                      value={reg.managerDesignation}
                      onChange={(e) => setReg({ ...reg, managerDesignation: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="email"
                      placeholder="Manager Email *"
                      value={reg.managerEmail}
                      onChange={(e) => setReg({ ...reg, managerEmail: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      placeholder="Manager Phone *"
                      value={reg.managerPhone}
                      onChange={(e) => setReg({ ...reg, managerPhone: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Security */}
                <div className="pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                    3. Account Security
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      placeholder="Password (min 6 chars) *"
                      value={reg.password}
                      onChange={(e) => setReg({ ...reg, password: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="password"
                      placeholder="Confirm Password *"
                      value={reg.confirmPassword}
                      onChange={(e) => setReg({ ...reg, confirmPassword: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {loading ? 'Creating organization...' : 'Create VoltFleet Account'}
                </button>
              </form>
            </div>
          )}

          {mode === 'registered' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-8 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
                <Check className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Registration Successful!</h2>
              <p className="text-sm text-slate-500 mt-1.5">
                Share this Company ID with your drivers so they can log in to the VoltFleet Driver App.
              </p>

              <div className="mt-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="text-left">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-700">
                    Your Company ID
                  </p>
                  <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums mt-0.5">
                    {generatedId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="px-3.5 py-2 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-100 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy ID'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setRole('manager');
                  setMode('login');
                }}
                className="w-full mt-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-colors"
              >
                Continue to Sign In
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Password" subtitle="Mock reset flow — no real email is sent.">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Enter your account email and we will simulate sending a password reset link.
          </p>
          <input
            type="email"
            placeholder="you@company.com"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setForgotOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setForgotOpen(false);
                addToast('Reset link simulated', `Password reset instructions sent to ${forgotEmail || 'your email'}.`, 'info');
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Send Reset Link
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
