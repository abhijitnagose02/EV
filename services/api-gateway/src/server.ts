import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { requireRole, signAuthToken } from './middleware/authGuard';
import { checkTelemetrySanity } from './guards/telemetrySanity';

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://volt_user:volt_dev_password@localhost:5432/smartev_fleet',
});
const OPTIMIZER_URL = process.env.OPTIMIZER_URL || 'http://localhost:8000';

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'smartev-api-gateway' }));

// Company Registration (creates COMPANY_MANAGER only)
app.post('/api/v1/auth/company/register', async (req, res) => {
  const { companyName, companyEmail, companyPhone, address, city, state, pinCode, managerName, managerEmail, managerPhone, password } = req.body;
  if (!companyName || !companyEmail || !managerEmail || !password || password.length < 6) {
    return res.status(400).json({ error: 'Invalid company or manager registration payload' });
  }
  const companyId = `COMP-${Math.floor(10025 + Math.random() * 89000)}`;
  const passwordHash = await bcrypt.hash(password, 12);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO companies (company_id, company_name, company_email, company_phone, address, city, state, pin_code, depot_geog)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, ST_GeogFromText('POINT(77.6762 12.9279)'))`,
      [companyId, companyName, companyEmail, companyPhone || '', address || '', city || 'Bengaluru', state || 'Karnataka', pinCode || '560103']
    );
    const userRes = await client.query(
      `INSERT INTO users (company_id, role, full_name, email, phone, password_hash, must_change_password, status)
       VALUES ($1,'COMPANY_MANAGER',$2,$3,$4,$5,FALSE,'ACTIVE') RETURNING user_id`,
      [companyId, managerName || 'Fleet Manager', managerEmail, managerPhone || '', passwordHash]
    );
    await client.query('COMMIT');
    const token = signAuthToken({ userId: userRes.rows[0].user_id, companyId, role: 'COMPANY_MANAGER' });
    return res.status(201).json({ companyId, token, role: 'COMPANY_MANAGER' });
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(409).json({ error: 'Company or manager email already exists' });
  } finally {
    client.release();
  }
});

// Unified Two-Role Login
app.post('/api/v1/auth/login', async (req, res) => {
  const { accountType, companyId, email, driverId, password } = req.body;
  if (!password) return res.status(400).json({ error: 'Password required' });

  const q =
    accountType === 'DRIVER'
      ? await pool.query(
          `SELECT * FROM users WHERE company_id=$1 AND driver_id=$2 AND role='DRIVER'`,
          [companyId, driverId]
        )
      : await pool.query(
          `SELECT * FROM users WHERE email=$1 AND role='COMPANY_MANAGER'`,
          [email]
        );

  const user = q.rows[0];
  if (!user || user.status !== 'ACTIVE') {
    return res.status(401).json({ error: 'Invalid credentials or deactivated account' });
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signAuthToken({
    userId: user.user_id,
    companyId: user.company_id,
    role: user.role,
    driverId: user.driver_id || undefined,
  });

  return res.json({
    token,
    role: user.role,
    companyId: user.company_id,
    mustChangePassword: user.must_change_password,
  });
});

// Driver First-Time Password Change
app.post('/api/v1/auth/driver/change-password', requireRole('DRIVER'), async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const hash = await bcrypt.hash(newPassword, 12);
  await pool.query(
    `UPDATE users SET password_hash=$1, must_change_password=FALSE WHERE user_id=$2 AND company_id=$3`,
    [hash, req.auth!.userId, req.auth!.companyId]
  );
  return res.json({ mustChangePassword: false });
});

// Depot Grid Derate Control (COMPANY_MANAGER only)
app.post('/api/v1/depot/grid-status', requireRole('COMPANY_MANAGER'), async (req, res) => {
  const { gridStatus } = req.body;
  const status = gridStatus === 'DERATED' ? 'DERATED' : 'NORMAL';
  const result = await pool.query(
    `UPDATE companies
     SET grid_status=$1,
         active_cap_kw = CASE WHEN $1='DERATED' THEN derated_load_kw ELSE sanctioned_load_kw END
     WHERE company_id=$2
     RETURNING company_id, grid_status, active_cap_kw`,
    [status, req.auth!.companyId]
  );
  return res.json(result.rows[0]);
});

// Delegate Optimization to Python FastAPI Worker
app.post('/api/v1/optimization/run', requireRole('COMPANY_MANAGER'), async (req, res) => {
  const response = await fetch(`${OPTIMIZER_URL}/internal/v1/solve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...req.body, companyId: req.auth!.companyId }),
  });
  const data = await response.json();
  return res.status(response.status).json(data);
});

// Driver Offline-First Sync Batch with Sanity Guard
app.post('/api/v1/driver/sync-batch', requireRole('DRIVER'), async (req, res) => {
  const events = Array.isArray(req.body.events) ? req.body.events : [];
  const acceptedIds: string[] = [];
  const flaggedEvents: Array<{ clientEventId: string; reason: string }> = [];

  for (const evt of events) {
    const vRes = await pool.query(
      `SELECT current_soc, battery_kwh, max_charge_kw FROM vehicles WHERE vehicle_id=$1 AND company_id=$2`,
      [evt.vehicleId, req.auth!.companyId]
    );
    const v = vRes.rows[0];
    if (!v) continue;

    const sanity = checkTelemetrySanity({
      previousSocPct: Number(v.current_soc),
      reportedSocPct: evt.reportedSocPct,
      reportedKwhAdded: evt.reportedKwhAdded,
      elapsedMin: evt.elapsedMin || 5,
      batteryKwh: Number(v.battery_kwh),
      maxChargeKw: Number(v.max_charge_kw),
      activeChargingSession: Boolean(evt.activeChargingSession),
    });

    await pool.query(
      `INSERT INTO driver_telemetry_events
       (recorded_at, client_event_id, company_id, vehicle_id, driver_id, event_type, reported_soc_pct, reported_kwh, offline_queued, sanity_flagged, sanity_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (recorded_at, client_event_id) DO NOTHING`,
      [
        evt.recordedAt || new Date().toISOString(),
        evt.clientEventId,
        req.auth!.companyId,
        evt.vehicleId,
        req.auth!.userId,
        evt.type,
        evt.reportedSocPct ?? null,
        evt.reportedKwhAdded ?? null,
        Boolean(evt.offlineQueued),
        sanity.sanityFlagged,
        sanity.reason || null,
      ]
    );

    if (sanity.sanityFlagged) {
      flaggedEvents.push({ clientEventId: evt.clientEventId, reason: sanity.reason! });
    } else {
      acceptedIds.push(evt.clientEventId);
      if (evt.reportedSocPct !== undefined) {
        await pool.query(
          `UPDATE vehicles SET current_soc=$1 WHERE vehicle_id=$2 AND company_id=$3`,
          [evt.reportedSocPct, evt.vehicleId, req.auth!.companyId]
        );
      }
    }
  }

  return res.json({ acceptedIds, flaggedEvents });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`SmartEV API Gateway listening on :${port}`));
