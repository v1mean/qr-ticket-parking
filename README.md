# QR Ticket — Digital Parking Management System

A multi-tenant SaaS web application that replaces traditional paper parking tickets with instant QR code check-in, Haversine GPS entrance verification, staff visual approval, 6-digit parking codes, digital PDF receipts, and lost-ticket recovery.

- **100% Free for Parking Businesses** (no subscription or registration fees)
- **Full Bilingual Support**: English (`en`) & Khmer (`km` / ខ្មែរ) with `Inter` and `Noto Sans Khmer` typography
- **Notion-Inspired Design System**: Warm paper surfaces (`#f6f5f4`), hairline borders (`#e6e6e6`), and clean semantic badges per [`DESIGN-notion.md`](./DESIGN-notion.md)
- **Hybrid Execution**: Runs with **Supabase Live** (PostgreSQL + Auth + RLS + Realtime) or immediately out-of-the-box in **Local Preview Mode** without `.env` credentials

---

## Core Architecture & Features

### 1. Customer Check-in Flow (No Account Required)
1. **Scan Entrance QR (`/checkin/:qrToken`)**: Validates active QR token, location status, and business status.
2. **GPS Distance Verification**: Computes exact Haversine distance on the server (`verify_customer_location`) against the location's configured radius (e.g., 50m–150m) and rejects weak GPS signals (`accuracy > 300m`).
3. **Vehicle Selection**: Motorcycle or Car with live pricing display (`Free`, `Fixed`, `Hourly`, or `Daily`).
4. **Real-Time Approval Status (`/checkin/:qrToken/status/:receiptToken`)**: Subscribes via Supabase Realtime (and polling fallback) until staff approves or rejects the request.
5. **Digital Parking Receipt & PDF (`/receipt/:receiptToken`)**: Displays the 6-digit parking code, entry timestamp, location details, and one-tap **Download PDF Receipt** supporting both English and Khmer Unicode script.

### 2. Staff & Business Owner Workspace (`/dashboard`)
- **Staff Dashboard (`/dashboard`)**: Live KPIs (Currently Parked, Entries Today, Exits Today, Pending Requests, Today's Revenue) and recent activity table.
- **Check-in Requests Queue (`/dashboard/requests`)**: Real-time incoming queue with GPS distance badge, visual verification prompt, and one-click **Approve & Issue 6-Digit Code** or **Reject**.
- **Parking Checkout (`/dashboard/checkout`)**:
  - **6-Digit Code Lookup** with brute-force protection (5 failed attempts within 5 minutes triggers a temporary security lockout).
  - **Lost Parking Ticket Recovery** searching active sessions by vehicle type, entry date, approximate entry hour (`±2h`), and location, with mandatory visual verification notes recorded in `audit_logs`.
  - **Immutable Fee Calculation** using the session's `pricing_snapshot` captured at entry time.
- **Parking History (`/dashboard/history`)**: Filterable session log by 6-digit code, date, vehicle type, status, and Lost Ticket Recovery flag.
- **Business Reports & Audit Logs (`/dashboard/reports`)**: Daily, Weekly, and Monthly analytics, vehicle breakdown bars, daily revenue table, and immutable security audit log.
- **Staff Management (`/dashboard/staff`)**: Role-based access control (`owner`, `manager`, `staff`) and tokenized staff onboarding invitations (`/accept-invite?token=...`).
- **Parking Settings (`/dashboard/settings`)**: Location GPS coordinates & radius, printable Entrance QR Code with regenerate/revoke controls, and Motorcycle/Car pricing rules.

### 3. Platform Administrator Interface (`/admin`)
- Separate governance console enforcing strict tenant privacy boundaries (platform admins view aggregate statistics and business accounts without accessing private customer 6-digit parking codes).
- Suspend or reactivate businesses with immediate effect across customer check-ins and staff operations.

---

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Start development server (works immediately in Local Preview Mode or with Supabase .env)
npm run dev

# 3. Run automated verification test suite
npm test

# 4. Build for production
npm run build
```

---

## Connecting a Live Supabase Project

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in your Supabase project credentials in `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   ```
3. Run the 8 SQL migrations in `supabase/migrations/` in numerical order in the Supabase SQL Editor (or via `supabase db push`):
   - `00001_initial_schema.sql` — 9 core tables, partial unique index on active 6-digit codes, constraints, and indexes
   - `00002_rls_policies.sql` — Row Level Security (RLS) policies and privilege-escalation protection trigger
   - `00003_phase2_auth_business_rpcs.sql` — Business registration, location setup, QR regeneration/revocation, and staff invitation RPCs
   - `00004_phase3_customer_checkin_rpcs.sql` — Server-side Haversine GPS verification and customer check-in RPCs
   - `00005_phase4_staff_approval_rpcs.sql` — Collision-safe 6-digit code generation and staff approval/rejection RPCs
   - `00006_phase5_checkout_recovery_rpcs.sql` — Rate-limited 6-digit code lookup, fee calculation, checkout, and lost ticket recovery RPCs
   - `00007_phase6_history_reports_rpcs.sql` — Paginated history search and daily/weekly/monthly business report RPCs
   - `00008_phase7_platform_admin_rpcs.sql` — Platform statistics and business suspension/reactivation RPCs
4. Enable **Realtime** replication in Supabase for `public.parking_requests` and `public.parking_sessions`.

---

## Production Deployment (Vercel / Cloudflare Pages / Netlify)

- **Vercel**: Included [`vercel.json`](./vercel.json) configures SPA rewrites and security headers automatically.
- **Netlify / Cloudflare Pages**: Included [`public/_redirects`](./public/_redirects) routes all deep links (`/checkin/*`, `/receipt/*`, `/dashboard/*`, `/admin`) to `index.html`.

