# REDPULSE – Backend & Database Foundation

Backend, PostgreSQL database schema, Row Level Security (RLS) policies, Storage, Realtime, and TypeScript service layer for **REDPULSE** (Blood Availability & Coordination Platform), built on **Supabase**.

---

## 1. Project Structure

```text
RedPulse-Backend/
├── supabase/
│   ├── config.toml                                        # Local Supabase CLI config
│   ├── seed.sql                                           # DEMO seed data (local testing only)
│   └── migrations/
│       ├── 20261229000100_extensions_and_enums.sql        # Extensions & domain enums
│       ├── 20261229000200_core_tables.sql                 # profiles, hospitals, blood_banks, donors, blood_inventory
│       ├── 20261229000300_workflows_and_matching_tables.sql # blood_requests, request_matches, request_responses, donor_appointments, notifications, audit_logs
│       ├── 20261229000400_functions_triggers_and_urgency.sql # Auth sync, role guards, server-side urgency, expiry & audit triggers
│       ├── 20261229000500_matching_and_rpc.sql            # Haversine distance, Level 1 & Level 2 matching RPCs, stock summary view
│       ├── 20261229000600_rls_policies.sql                # Comprehensive Row Level Security policies
│       └── 20261229000700_storage_and_realtime.sql        # Private verification-documents bucket & Realtime publications
├── src/
│   ├── config/
│   │   ├── env.ts                                         # Environment variable loader
│   │   └── supabase.ts                                    # Public (RLS-enforced) & service-role client factories
│   ├── services/
│   │   ├── admin.service.ts                               # Institution verification & audit log queries
│   │   ├── auth.service.ts                                # Sign up (admin blocked), sign in, profile management
│   │   ├── blood-bank.service.ts                          # Inventory management, incoming inquiries, appointment approvals
│   │   ├── donor.service.ts                               # Donor registration, consent/availability, appointments
│   │   ├── hospital.service.ts                            # Hospital profile, blood requests, fulfilment confirmation
│   │   ├── matching.service.ts                            # Level 1 & Level 2 matching RPC wrappers
│   │   └── notification.service.ts                        # Notifications & Supabase Realtime subscription
│   ├── types/
│   │   ├── database.types.ts                              # Strict Supabase Database TypeScript definitions
│   │   └── domain.types.ts                                # Domain enums and shared interfaces
│   ├── utils/
│   │   ├── errors.ts                                      # RedPulseError & Supabase assertion helper
│   │   ├── geo.ts                                         # Haversine distance calculation
│   │   └── urgency.ts                                     # Urgency preview helper (DB trigger is authoritative)
│   └── validation/
│       └── schemas.ts                                     # Zod input validation schemas
├── tests/
│   ├── sql-migration-lint.test.ts                         # SQL schema, RLS & security lint checks
│   ├── urgency-and-geo.test.ts                            # Urgency & Haversine distance unit tests
│   └── validation.test.ts                                 # Zod schema & security validation tests
├── .env.example
├── .gitignore
├── package.json
└── tsconfig.json
```

---

## 2. Environment Variables

Copy `.env.example` to `.env`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

For your **React + Vite + TypeScript** frontend, only expose the `VITE_` prefixed public variables in your frontend `.env`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

> **Security Rule:** Never expose `SUPABASE_SERVICE_ROLE_KEY` or database passwords in frontend code or `VITE_` variables.

---

## 3. Database Setup Commands

### Option A: Local Development with Supabase CLI

1. Install Supabase CLI (<https://supabase.com/docs/guides/cli>) and Docker Desktop.
2. Start local Supabase and apply all migrations + demo seed data:
   ```bash
   supabase start
   supabase db reset
   ```
3. Check status and local API URL / anon key:
   ```bash
   supabase status
   ```

### Option B: Push to a Hosted Supabase Project

1. Link your project:
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   ```
2. Push migrations:
   ```bash
   supabase db push
   ```
3. *(Optional, testing only)* Load `supabase/seed.sql` via the Supabase SQL Editor if you want demo data.

### Backend Typecheck & Tests

```bash
npm install
npm run build
npm test
```

---

## 4. Core Security & Business Rules Enforced in PostgreSQL

- **No Public Admin Signup:** `handle_new_user()` ignores `'admin'` in signup metadata and `prevent_profile_role_escalation` blocks users from modifying `profiles.role` or `is_active`. Promote admins only via SQL or `service_role`.
- **Institutional Verification Gate:** `hospitals` and `blood_banks` default to `verification_status = 'pending'`. Triggers block self-verification, and RLS restricts inventory management, request creation, and Level 1/2 matching to `verified` institutions.
- **Server-Side Automatic Urgency:** `trg_blood_requests_compute_urgency` always computes `urgency` from `required_at - now()`:
  - `> 24 hours` → `routine`
  - `6–24 hours` → `urgent`
  - `0–6 hours` → `emergency`
  - `<= 0` → `expired` (blocked on `INSERT`)
- **Strict Inventory Availability:** `blood_inventory.available_units` is a generated column (`GREATEST(total_units - reserved_units, 0)`). Expired (`expiry_date < CURRENT_DATE`), reserved, quarantined, or discarded batches are never returned as available in `available_blood_stock_summary` or `find_level_1_blood_bank_matches`.
- **Two-Level Matching Only (No Level 3):**
  - **Level 1:** `find_level_1_blood_bank_matches(request_id, max_distance_km)` searches verified blood banks with matching non-expired available stock, ranked by distance.
  - **Level 2:** `find_level_2_coordination_matches(request_id, max_distance_km)` searches verified hospitals/authorized blood centres/approved storage arrangements (`can_coordinate_level2 = true`). Ordinary hospital stock is never assumed transferable automatically.
- **Donor Privacy & Consent:** `donors` rows are readable only by the donor and admins. Live location (`latitude`/`longitude`) is cleared when `share_live_location_consent` is `false`.
- **Append-Only Audit Logs:** Critical mutations on `hospitals`, `blood_banks`, `blood_inventory`, `blood_requests`, `request_responses`, and `donor_appointments` are automatically logged to `audit_logs`.

---

## 5. Frontend Integration Guide (React + Vite + TypeScript)

Do not modify this repository from your frontend; instead install `@supabase/supabase-js` in your React + Vite project and copy `src/types/database.types.ts` (or import the types/services).

### 5.1 Supabase Client Initialization (Frontend)

```ts
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types/database.types';

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

### 5.2 Authentication Example

```ts
import { AuthService } from './services/auth.service';
import { supabase } from './lib/supabase';

const authService = new AuthService(supabase);

// Register a hospital, blood_bank, or donor ('admin' is rejected)
await authService.signUp({
  email: 'hospital@example.org',
  password: 'StrongPassword123!',
  fullName: 'CityCare Medical Center',
  phone: '+91-9811000002',
  role: 'hospital',
});

// Sign in
await authService.signInWithPassword('hospital@example.org', 'StrongPassword123!');
const profile = await authService.getCurrentProfile();
```

### 5.3 Hospital Request Creation & Matching (Level 1 → Level 2)

```ts
import { HospitalService } from './services/hospital.service';
import { MatchingService } from './services/matching.service';
import { supabase } from './lib/supabase';

const hospitalService = new HospitalService(supabase);
const matchingService = new MatchingService(supabase);

// 1. Create blood request (urgency is computed automatically by PostgreSQL)
const request = await hospitalService.createBloodRequest(hospitalId, {
  patient_reference: 'PAT-2026-441',
  blood_group: 'O-',
  component: 'packed_rbc',
  units_required: 3,
  required_at: new Date(Date.now() + 4 * 3600 * 1000).toISOString(), // Emergency (0-6h)
  country: 'India',
  state: 'Maharashtra',
  district: 'Mumbai Suburban',
  city: 'Mumbai',
  pin_code: '400053',
  complete_address: '120 Link Road, Andheri West, Mumbai',
  latitude: 19.1363,
  longitude: 72.8277,
});

// 2. Level 1 Matching: Verified Blood Banks
const level1Banks = await matchingService.findLevel1BloodBanks(request.id, 100);

if (level1Banks.length > 0) {
  await matchingService.sendLevel1Inquiry(
    request.id,
    level1Banks[0],
    'Emergency O- Packed RBC needed within 4 hours.'
  );
} else {
  // 3. Level 2 Fallback: Verified Hospitals / Authorized Blood Centres
  const level2Centres = await matchingService.findLevel2Institutions(request.id, 150);
  if (level2Centres.length > 0) {
    await matchingService.sendLevel2Inquiry(
      request.id,
      level2Centres[0],
      'No Level 1 blood bank available. Requesting Level 2 coordination.'
    );
  }
}
```

### 5.4 Blood Bank Inventory & Request Response Example

```ts
import { BloodBankService } from './services/blood-bank.service';
import { supabase } from './lib/supabase';

const bloodBankService = new BloodBankService(supabase);

// Add new inventory batch
await bloodBankService.addInventoryBatch(bloodBankId, {
  blood_group: 'O-',
  component: 'packed_rbc',
  total_units: 10,
  reserved_units: 0,
  expiry_date: '2027-01-20',
  batch_number: 'BB-2026-889',
  storage_location: 'Fridge A-1',
});

// Respond to an incoming hospital inquiry
await bloodBankService.respondToMatch({
  match_id: matchId,
  request_id: requestId,
  decision: 'stock_confirmed',
  offered_units: 3,
  notes: '3 units reserved and ready for dispatch.',
});
```

### 5.5 Realtime Notifications Example

```ts
import { NotificationService } from './services/notification.service';
import { supabase } from './lib/supabase';

const notificationService = new NotificationService(supabase);
const channel = notificationService.subscribeToNotifications(profile.id, (notification) => {
  console.log('New notification:', notification.title, notification.message);
});

// On component unmount:
// supabase.removeChannel(channel);
```
