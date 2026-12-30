# 🚕 Driver Hisob — Driver Expense Tracking & Audit Management System

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-Playwright-6E9F18?logo=vitest&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-Repository-black?logo=github)

A full-stack **driver expense tracking, fleet accounting, salary register, and audit management system** built for travel agencies (**Shree Travels**) using **Next.js, React, TypeScript, Express, Prisma, and PostgreSQL**.

Driver Hisob replaces scattered spreadsheets with a unified, audit-safe financial ledger covering daily driver trip advances/expenses, vehicle-wise P&L sheets, office expenses, staff attendance & salary registers, and multi-section monthly company reports.

---

# 📌 Overview

Travel agencies often track driver advances, fuel bills, toll/parking, car maintenance, EMIs, and staff salaries across multiple disconnected Excel sheets, leading to calculation errors, missing audit trails, and slow month-end reconciliation.

Driver Hisob brings the entire workflow into one place:

- **Dashboard** with net driver balance, grouped expense totals, trip counts, and recent activity
- **Drivers Entry (Quick Entry)** for fast daily trip advance, fuel, toll, DA, cash jama, and start KM logging
- **Car Entry** for vehicle-wise trip sales (Cash/Credit), expenses, and fixed monthly car costs
- **Office Expenses** for maintenance, vehicle papers, rent/bills, operating pay, outside car sales, salaries, and loans/EMIs
- **Driver Salary Register** with daily attendance (`P / H / A / Off`), DA, advances, and date-range auto-calculated pay
- **Driver Summary & Single Driver Ledger** with chronological running balances and WhatsApp-ready entry copy
- **9-Section Company Monthly Sheet & Particular Car Sheet** with context-aware **Excel & PDF exports**
- **Role-Based Access Control (Admin & BPO)** with single-device session enforcement and full audit logging

```text
Browser (Next.js App Router)
       │
       ▼
 AppShell ──► Pages (Dashboard, Drivers Entry, Car Entry, Office Expenses, Salary, Reports)
       │
       ▼
   REST API (Express + Zod)
       │
 ┌─────┴──────────────┐
 ▼                    ▼
Auth & RBAC      Ledger / Report Services (Decimal.js)
(httpOnly cookie)     │
                      ▼
             PostgreSQL (Prisma ORM)
```

---

# ⭐ Project Highlights

- 🔐 **Single-device session enforcement** with `httpOnly` cookies, `bcryptjs` password hashing, and login rate-limiting
- 🛡️ **Role-Based Access Control (RBAC)** separating **Admin** and **BPO** permissions (BPO cannot delete records or manage staff)
- 🧮 **Exact financial math** using `decimal.js` (`NUMERIC` in PostgreSQL) with chronological running balance recalculation
- 🧾 **Immutable audit trail** requiring edit reasons and supporting offsetting reversal entries instead of silent overwrites
- 📊 **Unified 3-form reporting**: Drivers Entry, Car Entry, Office Expenses, and Salary Register automatically roll up into the **9-section Company Monthly Sheet** and **Particular Car Sheet**
- 📥 **Context-aware Excel & PDF downloads**: exporting from any tab on `/reports` downloads the exact table(s) and filters currently displayed on screen
- 📋 **One-click WhatsApp-formatted copy** for driver trip entries
- 📤 **Excel bulk import** (`POST /api/import/excel`) and downloadable **Excel (`.xlsx`) / PDF (`.pdf`)** reports
- ✅ **Automated test suite** with Vitest + Supertest (backend integration/unit), React Testing Library (frontend), and Playwright (E2E)

---

# ✨ Features

### 📊 Dashboard (`/dashboard`)

- Overall net driver balance summary panel
- Grouped money totals: Office Advances, Customer Advances, Fuel, Toll/Parking, Other, DA, and Cash Jama
- Active driver, trip, and BPO staff counts
- Date-range filtering and recent trip entries

---

### 🚕 Drivers Entry & Master Entries (`/quick-entry`, `/master-entries`)

- Fast trip entry form with **Driver**, **Car**, **Date**, **Trip Details**, **Start KM**, **Off Adv**, **Cust Adv**, **Fuel**, **Toll/P**, **Other**, **DA**, **Cash Jama**, and **Remark**
- Live calculation of Trip Balance before saving
- Duplicate-submission protection within 15 seconds
- Master Entries table with search, driver/vehicle/date filters, sorting, **Copy** button, **Edit** (with mandatory audit reason), **Reverse Entry**, and **Excel export**

---

### 🚘 Car Entry (`/car-entry`)

- Vehicle selector and **Trip Entry (Sale + Expense)** vs **Fixed Monthly Expense** modes
- Tracks Credit Sale, Cash Sale, Start KM, Fuel, Toll/P, Other, DA, and Trip Balance
- Displays vehicle-wise KPIs (Total Sale, Total Expense, Net Balance, Trip Count) and **Export CSV**

---

### 🏢 Office Expenses (`/office-expenses`)

- Categorized office & fleet expense entry:
  - Maintenance, Papers (Insurance/PUC/Permit/Tax), Rent & Bills, Operating Pay, Outside Car Sale, Salary, Loan / EMI, and Other
- Automatically feeds into sections 4–9 (and Outside Car Sales in section 1) of the Company Monthly Sheet

---

### 💼 Driver Salary Register (`/salary`)

- Manage salary employees (Monthly or Daily rate)
- Daily quick attendance entry (`Present`, `Half`, `Absent`, `Off`), DA, and Advance
- Auto-calculated date-range salary statement (`Basic + DA - Advance = Net Pay`) that syncs into the Company Monthly Sheet

---

### 📈 Reports & Exports (`/reports`, `/summary`, `/drivers/[id]`)

- **Company Monthly Sheet (9 sections):** Monthly Sale, All Fuel Details (with ₹/L, KM/L, ₹/KM), Toll/Parking & Other, Maintenance, Papers, Rent & Bills, Operating Pay, Employee Salary, and Loan/EMI + P&L Totals
- **Particular Car Sheet:** Per-vehicle trip statement + fixed/office expenses + Net Profit
- **Driver-wise & Closing Balances**, **Vehicle-wise Expenses**, **Date-wise Summary**, and **BPO Activity** (Admin only)
- **Excel**, **PDF**, and **Print** actions export the active tab and filters

---

### 🔐 Authentication, Staff & Audit (`/login`, `/staff`, `/audit`, `/settings`)

- Cookie-based authentication with automatic sign-out of previous device on new login
- Rate-limited login protection after failed attempts
- Admin-only Staff management (create/deactivate BPO accounts, revoke active sessions, reset passwords with Admin credential verification)
- Complete Audit Log viewer tracking creates, updates, reversals, imports, and security actions

---

# 🧠 Application Flow

```text
Open app
   │
   ▼
Check session (GET /api/auth/me)
   │
 ┌─┴──────────────────┐
 ▼                    ▼
Logged out          Logged in (ADMIN / BPO)
 │                    │
 ▼                    ▼
Login (/login)     AppShell Workspace
                      │
                      ├──► Drivers Entry / Car Entry / Office Expenses / Salary
                      │         │
                      │         ▼
                      │    Recalculate Ledgers & Aggregates
                      │         │
                      └──► Dashboard · Driver Summary · Reports · Excel/PDF Export
```

---

# 🛠️ Tech Stack

| Category | Technology |
|---|---|
| 🎨 Frontend | Next.js 15 (App Router), React 19, TypeScript 5.7 |
| 💅 Styling & Icons | Tailwind CSS v4, `lucide-react` |
| 🖥️ Backend | Node.js, Express 4, TypeScript 5.7 (`tsx`) |
| 🗄️ Database & ORM | PostgreSQL, Prisma ORM (`@prisma/client` v6.6) |
| 🧮 Financial Precision | `decimal.js` |
| 📄 Import / Export | `exceljs`, `jspdf`, `jspdf-autotable`, `multer` |
| 🔐 Auth & Security | `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `zod` |
| 🧪 Testing | Vitest, Supertest, React Testing Library, Playwright |
| 🧹 Code Quality | ESLint 9 (`eslint-config-next`) |
| 🔧 Version Control | Git |

---

# 🗄️ Database

Managed with Prisma ORM ([schema.prisma](file:///c:/Users/harsh/d%20drive/d%20backup/project/driver%20mngmt/backend/prisma/schema.prisma)):

| Model | Purpose |
|---|---|
| `User` | Admin and BPO user accounts |
| `Session` | Active single-device session tokens |
| `LoginAttempt` | Failed login tracking for rate limiting |
| `PasswordResetToken` | Admin password reset tokens |
| `Driver` | Driver master records and opening balances |
| `Vehicle` | Fleet vehicles (registration number, type, status) |
| `TripEntry` | Daily driver trip advances, expenses, cash jama, and running balance |
| `CarEntry` | Vehicle-wise trip sales/expenses and fixed monthly car costs |
| `OfficeExpense` | Categorized office, maintenance, paper, rent, EMI, and outside sale records |
| `SalaryEmployee` | Staff/driver salary profiles (Monthly or Daily rate) |
| `SalaryAttendance` | Daily attendance (`PRESENT`, `HALF`, `ABSENT`, `OFF`), DA, and advance |
| `AuditLog` | Immutable trail of data changes and security events |
| `AppSetting` | Application-level configuration |

---

# 🔌 API

| Group | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |
| **Users** | `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id`, `POST /api/users/:id/revoke-session` |
| **Drivers** | `GET /api/drivers`, `POST /api/drivers`, `GET /api/drivers/:id`, `PATCH /api/drivers/:id`, `DELETE /api/drivers/:id` |
| **Vehicles** | `GET /api/vehicles`, `POST /api/vehicles`, `PATCH /api/vehicles/:id`, `DELETE /api/vehicles/:id` |
| **Trip Entries** | `GET /api/entries`, `POST /api/entries`, `GET /api/entries/:id`, `PATCH /api/entries/:id`, `POST /api/entries/:id/reverse` |
| **Car Entries** | `GET /api/car-entries`, `POST /api/car-entries`, `PATCH /api/car-entries/:id`, `DELETE /api/car-entries/:id` |
| **Office Expenses** | `GET /api/office-expenses`, `POST /api/office-expenses`, `PATCH /api/office-expenses/:id`, `DELETE /api/office-expenses/:id` |
| **Salary** | `GET /api/salary/employees`, `POST /api/salary/employees`, `GET /api/salary/statement`, `POST /api/salary/entries`, `DELETE /api/salary/entries/:id` |
| **Reports & Audit** | `GET /api/summary`, `GET /api/dashboard`, `GET /api/reports`, `GET /api/reports/company-sheet`, `GET /api/audit`, `GET /api/settings`, `PATCH /api/settings` |
| **Import / Export** | `POST /api/import/excel`, `GET /api/export/excel`, `GET /api/export/pdf` |

---

# 📂 Project Structure

```text
driver-hisob/
├── frontend/                  # Next.js 15 App Router, React 19, Tailwind CSS v4
│   ├── src/
│   │   ├── app/               # Pages (dashboard, quick-entry, car-entry, office-expenses,
│   │   │                      #        salary, summary, master-entries, reports, drivers,
│   │   │                      #        vehicles, staff, audit, import, settings, login)
│   │   └── components/        # AppShell, MoneyCell, QuickEntryForm, CopyEntryButton
│   └── tests/                 # Frontend unit tests (Vitest + Testing Library)
│
├── backend/                   # Express + TypeScript API
│   ├── prisma/
│   │   ├── schema.prisma      # PostgreSQL schema
│   │   ├── migrations/        # Prisma SQL migrations
│   │   ├── seed.ts            # Login credentials seed
│   │   └── seed-demo.ts       # Full demo dataset seed
│   ├── src/
│   │   ├── controllers/       # Route handlers
│   │   ├── middleware/        # Auth, RBAC, error handling
│   │   ├── routes/            # Express API router
│   │   ├── services/          # Ledger, summary, report-data, audit, excel-import
│   │   └── validators/        # Zod request schemas
│   └── tests/                 # Integration & unit tests (Vitest + Supertest)
│
├── shared/                    # Shared TypeScript types & Decimal utilities
├── e2e/                       # Playwright end-to-end tests
├── docs/                      # API reference & changelog
└── package.json               # Workspace scripts
```

---

# 🚀 Installation

## 1. Clone the Repository

```bash
git clone https://github.com/harsh8767/driver-hisob.git
cd driver-hisob
```

## 2. Configure Environment Variables

Copy the example env files and configure `backend/.env` with your PostgreSQL `DATABASE_URL` and `SESSION_SECRET`:

```powershell
# backend/.env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require"
SESSION_SECRET="a-long-random-secret-string"
```

> `.env` files are listed in `.gitignore`. Never commit them.

## 3. Install Dependencies

```powershell
npm.cmd --prefix backend install
npm.cmd --prefix frontend install
```

## 4. Generate Prisma Client, Run Migrations & Seed

From the project root:

```powershell
# Generate Prisma client & apply migrations
npm.cmd run db:generate
npm.cmd run db:migrate

# Seed login credentials only
npm.cmd run db:seed

# OR seed login credentials + full demo data
npm.cmd run db:seed:demo
```

*(On macOS/Linux or Git Bash, you can use `npm` instead of `npm.cmd`. On Windows PowerShell, `npm.cmd` avoids script execution policy errors.)*

---

# ▶️ Run the Application

### Development Mode (2 separate terminals)

```powershell
# Terminal 1 — Backend API on http://localhost:4000
npm.cmd run dev:backend

# Terminal 2 — Frontend on http://localhost:3000 (proxies /api/* to backend)
npm.cmd run dev:frontend
```

### Production Mode

First, build both apps:

```powershell
npm.cmd run build
```

Then start both servers in 2 separate terminals:

```powershell
# Terminal 1 — Backend on http://localhost:4000
npm.cmd --prefix backend run start

# Terminal 2 — Frontend on http://localhost:3000
npm.cmd --prefix frontend run start
```

Open **http://localhost:3000** in your browser.

---

# 🧪 Testing

```powershell
# Run backend + frontend unit & integration tests
npm.cmd test

# Run Playwright E2E tests
npm.cmd run test:e2e
```

---

# 💡 Key Insights

What this project demonstrates:

- **Decimal-safe accounting:** all monetary calculations use `decimal.js` and PostgreSQL `NUMERIC` columns to avoid floating-point drift
- **Chronological ledger recalculation:** inserting, editing, or reversing a trip entry automatically recalculates subsequent running balances for that driver
- **Audit-first mutations:** edits require an explicit reason, and entries are reversed via offsetting records rather than hard deletion
- **Single-service aggregation:** `report-data.service.ts` powers both the interactive UI tables and the Excel/PDF export endpoints so exported files always match what is on screen
- **Single-session security:** logging in from a new device invalidates the previous session token

---

# 🚀 Future Improvements

- Automated cloud backup & scheduled report emails
- Receipt / fuel bill image uploads with cloud object storage
- Multi-branch / multi-agency workspace support
- Role-customizable permission matrix

---

# 🙏 Acknowledgements

This project makes use of the following open-source technologies:

- Next.js & React
- TypeScript
- Tailwind CSS
- Express & Node.js
- Prisma ORM & PostgreSQL
- Decimal.js, ExcelJS & jsPDF
- Vitest, Supertest & Playwright

---

# 👨‍💻 Developer

## Harsh Chavan

Computer Engineering Student

Passionate about **Artificial Intelligence, Machine Learning, Data Analytics, SQL, Power BI, and Full-Stack Development**.

### GitHub

https://github.com/harsh8767

### LinkedIn

https://www.linkedin.com/in/harsh-chavan-1646a2257/

---

# 📜 License

This project is licensed under the MIT License.

See the `LICENSE` file for more information.
