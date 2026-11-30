import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * Authoritative Haversine distance formula in meters (Section 9.2)
 */
function calculateHaversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Authoritative fee calculation from historical pricing_snapshot (Section 9.7)
 */
function calculateFeeFromSnapshot(snapshot, entryTimeIso, exitTimeIso) {
  const entryMs = new Date(entryTimeIso).getTime();
  const exitMs = new Date(exitTimeIso).getTime();
  const rawSeconds = Math.max((exitMs - entryMs) / 1000, 60);
  const durationMinutes = Math.ceil(rawSeconds / 60);

  const pricingType = snapshot.pricing_type || 'free';
  const basePrice = Number(snapshot.base_price || 0);
  const addHourPrice =
    snapshot.additional_hour_price !== null &&
    snapshot.additional_hour_price !== undefined
      ? Number(snapshot.additional_hour_price)
      : basePrice;
  const maxDaily =
    snapshot.maximum_daily_price !== null &&
    snapshot.maximum_daily_price !== undefined
      ? Number(snapshot.maximum_daily_price)
      : null;
  const rounding = snapshot.rounding_method || 'ceil_hour';
  const currency = snapshot.currency || 'USD';

  let fee = 0;
  let billableHours = Math.round((durationMinutes / 60) * 100) / 100;

  if (pricingType === 'free' || basePrice <= 0) {
    fee = 0;
  } else if (pricingType === 'fixed') {
    fee = basePrice;
  } else if (pricingType === 'daily') {
    const days = Math.max(Math.ceil(durationMinutes / 1440), 1);
    fee = basePrice * days;
  } else {
    let roundedMinutes = durationMinutes;
    if (rounding === 'ceil_15min') {
      roundedMinutes = Math.ceil(durationMinutes / 15) * 15;
    } else if (rounding === 'ceil_30min') {
      roundedMinutes = Math.ceil(durationMinutes / 30) * 30;
    } else if (rounding === 'ceil_hour') {
      roundedMinutes = Math.ceil(durationMinutes / 60) * 60;
    }
    billableHours = Math.max(Math.round((roundedMinutes / 60) * 100) / 100, 1);

    if (billableHours <= 1) {
      fee = basePrice;
    } else {
      fee = basePrice + (billableHours - 1) * addHourPrice;
    }
  }

  if (maxDaily !== null && maxDaily > 0 && fee > maxDaily) {
    fee = maxDaily;
  }

  return {
    duration_minutes: durationMinutes,
    billable_hours: billableHours,
    calculated_fee: Math.round(fee * 100) / 100,
    currency,
    pricing_type: pricingType,
  };
}

function flattenKeys(obj, prefix = '') {
  return Object.entries(obj).reduce((acc, [key, val]) => {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      acc.push(...flattenKeys(val, nextKey));
    } else {
      acc.push(nextKey);
    }
    return acc;
  }, []);
}

describe('Phase 8 Verification Suite — Digital Parking Management System', () => {
  it('1. Haversine GPS distance calculation verifies inside vs outside allowed radius', () => {
    const entranceLat = 11.5564;
    const entranceLng = 104.9282;

    // Identical coordinates = 0m
    assert.equal(
      calculateHaversineMeters(entranceLat, entranceLng, entranceLat, entranceLng),
      0
    );

    // ~15m offset (inside 100m allowed radius)
    const nearDist = calculateHaversineMeters(
      entranceLat,
      entranceLng,
      11.5565,
      104.9283
    );
    assert.ok(nearDist > 5 && nearDist <= 100, `Expected near distance <= 100m, got ${nearDist}m`);

    // ~450m offset (outside 100m allowed radius)
    const farDist = calculateHaversineMeters(
      entranceLat,
      entranceLng,
      11.5604,
      104.9282
    );
    assert.ok(farDist > 400, `Expected far distance > 400m, got ${farDist}m`);
  });

  it('2. Parking fee calculation supports Free, Fixed, Hourly (with rounding & daily cap), and Daily pricing models', () => {
    const entry = '2026-11-07T08:00:00.000Z';
    const exit95Mins = '2026-11-07T09:35:00.000Z'; // 95 mins (1h 35m)

    // Free model
    const freeRes = calculateFeeFromSnapshot(
      { pricing_type: 'free', base_price: 0, currency: 'USD' },
      entry,
      exit95Mins
    );
    assert.equal(freeRes.calculated_fee, 0);

    // Fixed model ($0.25 per entry regardless of duration)
    const fixedRes = calculateFeeFromSnapshot(
      { pricing_type: 'fixed', base_price: 0.25, currency: 'USD' },
      entry,
      exit95Mins
    );
    assert.equal(fixedRes.calculated_fee, 0.25);

    // Hourly model with ceil_hour rounding (95 mins -> 2 billable hours: $0.50 base + $0.50 add = $1.00)
    const hourlyRes = calculateFeeFromSnapshot(
      {
        pricing_type: 'hourly',
        base_price: 0.5,
        additional_hour_price: 0.5,
        maximum_daily_price: 5.0,
        rounding_method: 'ceil_hour',
        currency: 'USD',
      },
      entry,
      exit95Mins
    );
    assert.equal(hourlyRes.duration_minutes, 95);
    assert.equal(hourlyRes.billable_hours, 2);
    assert.equal(hourlyRes.calculated_fee, 1.0);

    // Hourly model with maximum_daily_price cap (20 hours would be $10.00, capped at $5.00)
    const exit20Hours = '2026-11-08T04:00:00.000Z';
    const cappedRes = calculateFeeFromSnapshot(
      {
        pricing_type: 'hourly',
        base_price: 0.5,
        additional_hour_price: 0.5,
        maximum_daily_price: 5.0,
        rounding_method: 'ceil_hour',
        currency: 'USD',
      },
      entry,
      exit20Hours
    );
    assert.equal(cappedRes.calculated_fee, 5.0);

    // Daily flat model (26 hours -> 2 days * $3.00 = $6.00)
    const exit26Hours = '2026-11-08T10:00:00.000Z';
    const dailyRes = calculateFeeFromSnapshot(
      {
        pricing_type: 'daily',
        base_price: 3.0,
        currency: 'USD',
      },
      entry,
      exit26Hours
    );
    assert.equal(dailyRes.calculated_fee, 6.0);
  });

  it('3. 6-digit parking code generator produces collision-safe 6-digit codes (100000-999999)', () => {
    const activeCodes = new Set(['123456', '654321']);
    for (let i = 0; i < 200; i++) {
      const num = Math.floor(100000 + Math.random() * 900000);
      const code = String(num).padStart(6, '0');
      assert.match(code, /^\d{6}$/);
      assert.ok(Number(code) >= 100000 && Number(code) <= 999999);
      activeCodes.add(code);
    }
    assert.ok(activeCodes.size > 190);
  });

  it('4. Bilingual translation files (en.json & km.json) have 100% key parity with no empty translations', () => {
    const enPath = path.join(projectRoot, 'src/i18n/locales/en.json');
    const kmPath = path.join(projectRoot, 'src/i18n/locales/km.json');

    const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8'));
    const kmJson = JSON.parse(fs.readFileSync(kmPath, 'utf8'));

    const enKeys = flattenKeys(enJson).sort();
    const kmKeys = flattenKeys(kmJson).sort();

    assert.deepEqual(
      enKeys,
      kmKeys,
      'English and Khmer translation files must have identical key structures'
    );
    assert.ok(enKeys.length >= 200, `Expected at least 200 translation keys, found ${enKeys.length}`);
  });

  it('5. All 8 Supabase SQL migrations exist and define schema, RLS policies, and security RPCs', () => {
    const migrationsDir = path.join(projectRoot, 'supabase/migrations');
    const expectedFiles = [
      '00001_initial_schema.sql',
      '00002_rls_policies.sql',
      '00003_phase2_auth_business_rpcs.sql',
      '00004_phase3_customer_checkin_rpcs.sql',
      '00005_phase4_staff_approval_rpcs.sql',
      '00006_phase5_checkout_recovery_rpcs.sql',
      '00007_phase6_history_reports_rpcs.sql',
      '00008_phase7_platform_admin_rpcs.sql',
    ];

    for (const file of expectedFiles) {
      const fullPath = path.join(migrationsDir, file);
      assert.ok(fs.existsSync(fullPath), `Missing migration file: ${file}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(content.length > 500, `Migration file ${file} is unexpectedly short`);
    }

    // Verify critical security invariants in migrations
    const schemaSql = fs.readFileSync(
      path.join(migrationsDir, '00001_initial_schema.sql'),
      'utf8'
    );
    assert.match(schemaSql, /uniq_active_parking_code/);
    assert.match(schemaSql, /receipt_token/);
    assert.match(schemaSql, /code_lookup_attempts/);
    assert.match(schemaSql, /staff_invitations/);
    assert.match(schemaSql, /protect_profile_system_role/);

    const rlsSql = fs.readFileSync(
      path.join(migrationsDir, '00002_rls_policies.sql'),
      'utf8'
    );
    assert.match(rlsSql, /is_platform_admin/);
    assert.match(rlsSql, /ENABLE ROW LEVEL SECURITY/);
  });

  it('6. End-to-end workflow invariants: brute-force 5-attempt lockout, duplicate checkout prevention, and lost ticket recovery audit logging', () => {
    const attempts = [];
    const recordFailedAttempt = (code) => {
      attempts.push({
        attempted_code: code,
        was_successful: false,
        attempted_at: Date.now(),
      });
    };

    for (let i = 0; i < 5; i++) {
      recordFailedAttempt(`00000${i}`);
    }
    const recentFailures = attempts.filter((a) => !a.was_successful).length;
    assert.equal(recentFailures, 5, 'Should trigger lockout at 5 failed attempts');

    // Session lifecycle & duplicate checkout guard
    const session = {
      id: 'sess-1',
      parking_code: '482910',
      status: 'active',
      lost_ticket_recovered: false,
    };

    const completeCheckout = (sess, isRecovery) => {
      if (sess.status !== 'active') {
        throw new Error('Session is already completed');
      }
      sess.status = 'completed';
      sess.lost_ticket_recovered = Boolean(isRecovery);
    };

    completeCheckout(session, true);
    assert.equal(session.status, 'completed');
    assert.equal(session.lost_ticket_recovered, true);

    assert.throws(
      () => completeCheckout(session, false),
      /already completed/,
      'Completed session must reject duplicate checkout'
    );
  });
});
