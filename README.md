<p align="center">
  <img src="./github-social-preview.png" alt="EduPay Financial System Banner" width="100%" />
</p>

<h1 align="center">EduPay Financial System</h1>

<p align="center">
  <b>Next-Generation Educational Fintech, MFS Wallet & Payment Aggregator Core</b><br>
  <i>Immutable PostgreSQL Double-Entry Ledger • Live Supabase RPC Engine • Expo SDK 58 Mobile App</i>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Android%20%7C%20iOS%20%7C%20Web-0D3822?style=for-the-badge" alt="Platforms" />
  <img src="https://img.shields.io/badge/Framework-Expo%20SDK%2058-A8F53B?style=for-the-badge&logo=expo&logoColor=0D3822" alt="Expo" />
  <img src="https://img.shields.io/badge/Language-TypeScript%20(Strict)-3178C6?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Ledger-PostgreSQL%20Double--Entry-10B981?style=for-the-badge&logo=postgresql&logoColor=white" alt="Ledger" />
</p>

---

## 📌 About EduPay (BrainCampus Pay)

**EduPay** is a security-first financial mobile application and double-entry ledger engine engineered for educational institutions, parents, students, and campus merchants in Bangladesh.

It unifies **MFS Digital Wallet**, **School Fee Settlement**, **BanglaQR Merchant Payments**, and a **Multi-Merchant Payment Aggregator Layer** on top of an auditable PostgreSQL accounting core:

1. **For Parents & Students:**
   - **Tap-to-Reveal Balance:** Privacy-first balance pill (`#0D3822` + `#A8F53B`) with auto-hide protection.
   - **1-Tap School Fee Settlement:** Live invoice fetching (`My EduPay`) with instant double-entry settlement and digital receipts.
   - **Full MFS Suite:** Send Money (P2P), Add Money (NPSB / Card / MFS), Cash Out, Mobile Recharge, Pay Bill, DPS & Savings, and Nano Loan.
   - **Campus BanglaQR:** Instant merchant checkout for campus canteens and bookstores.
2. **For Schools & Campus Merchants (Aggregator Layer):**
   - Multi-merchant registry (`parties.merchants`) with SHA-256 hashed API keys (`payments.merchant_api_keys`).
   - Unified idempotent payment intents (`payments.payment_intents`) and HMAC-SHA256 signed webhook outbox (`payments.webhook_deliveries`).
3. **For Financial & Regulatory Integrity:**
   - **100% Double-Entry Accounting:** Every balance movement posts balanced debit/credit journal lines via `ledger.post_transaction_journal(...)` in integer minor units (`BIGINT` poisha).
   - **Trial Balance Self-Audit:** `verify_ledger_trial_balance()` guarantees `SUM(Debits) == SUM(Credits)` with zero imbalance.
   - **Minor Spending Guard:** Per-transaction and daily limits enforced at the database layer (`identity.check_minor_spending_guard`).

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Mobile App** | **React Native 0.88 + Expo SDK 58** | Cross-platform Android, iOS, and Web client |
| **Navigation** | **Expo Router** | 5-tab navigation (`Home`, `Inbox`, `Scan QR`, `Activity`, `Profile`) + `Services` |
| **Language** | **TypeScript (Strict)** | Compile-time safety across all screens and RPC calls |
| **Backend & Ledger** | **Supabase (PostgreSQL + PL/pgSQL)** | Atomic double-entry ledger, row-level locking, `pgcrypto` HMAC/SHA-256 |
| **Design System** | **Forest & Lime Fintech Tokens** | Deep Forest Green (`#0D3822`), Vibrant Lime (`#A8F53B`), Soft Surface (`#F4F6F4`) |

---

## 📂 Project Structure

```text
EduPay-Financial_app/
├── github-social-preview.png              # Repository social preview & README hero banner (1280x640)
├── supabase_schema.sql                    # Multi-schema financial database DDL
├── deploy_all_financial_engines.sql       # All-in-one double-entry RPCs (Fee, P2P, Cash-In, QR, Audit)
├── aggregator_layer_migration.sql         # Multi-merchant API keys, Payment Intents & HMAC Webhooks
├── test_complete_financial_engine.sql     # Automated SQL verification suite (6/6 tests)
└── mobile/                                # React Native / Expo SDK 58 Application
    ├── app.json                           # Expo configuration & scheme (edupay)
    ├── package.json                       # SDK 58 dependencies
    └── src/
        ├── app/
        │   ├── _layout.tsx                # 5-tab navigation with elevated Scan QR button
        │   ├── index.tsx                  # Home dashboard (Quick Access, My EduPay, Offers, Recent)
        │   ├── inbox.tsx                  # Offers, fee reminders & live e-receipts
        │   ├── pay.tsx                    # BanglaQR scanner, Send Money & School Fees
        │   ├── activity.tsx               # Cash In/Spent analytics & live statements
        │   ├── profile.tsx                # e-KYC status, limits, linked banks & security
        │   └── services.tsx               # Mobile Recharge, Pay Bill, Cash Out, DPS & Nano Loan
        ├── components/                    # PinModal, PaymentResultModal, ReceiptModal, AddMoneyModal, ModernAlertModal
        ├── services/                      # supabase.ts & live RPC client walletService.ts
        ├── constants/theme.ts             # Color & spacing tokens
        └── utils/currency.ts              # Poisha (BIGINT) <-> BDT (৳) formatter
```

---

## ⚡ Getting Started

### Prerequisites
- Node.js `v20.x` or higher
- Expo Go on Android / iOS (**SDK 58**)
- A configured Supabase project (apply `supabase_schema.sql`, `deploy_all_financial_engines.sql`, and `aggregator_layer_migration.sql`)

### 1. Clone & Install
```bash
git clone https://github.com/Shrenio/EduPay-Financial_System.git
cd EduPay-Financial_System/mobile
npm install
```

### 2. Configure Environment (`mobile/.env`)
```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Run the App
```bash
npx expo start --tunnel --clear
```
*Scan the QR code with **Expo Go (SDK 58)** on your device, or press **`w`** to open the web preview.*

---

## 📄 License

Copyright © 2026 **Atul Paul** / BrainCampus Financial Engineering. All rights reserved.
