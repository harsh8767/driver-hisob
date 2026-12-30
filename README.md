# Driver Hisob — Driver Expense Tracking & Audit Management System

Centralized web-based Driver Expense Tracking, Ledger & Audit Management System for travel agencies, organized into independent `frontend/`, `backend/`, and `shared/` modules.

## Project Structure

```text
PROJECT/
├── frontend/          # Next.js (App Router), React, TypeScript, Tailwind CSS
├── backend/           # Express + Node.js + TypeScript API, Prisma ORM, PostgreSQL
├── shared/            # Shared TypeScript types and Decimal financial utilities
├── docs/              # API documentation
└── package.json       # Workspace helper scripts
```

## Local Setup

1. **Configure Backend Environment**:
   Ensure `backend/.env` is configured (see `backend/.env.example`) with your PostgreSQL `DATABASE_URL` and `SESSION_SECRET`.

2. **Install Dependencies**:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

3. **Run Migrations & Seed**:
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

4. **Run in Development Mode** (2 separate terminals):
   - Terminal 1 (Backend on `http://localhost:4000`):
     ```powershell
     npm.cmd run dev:backend
     ```
   - Terminal 2 (Frontend on `http://localhost:3000`, proxies `/api/*` to backend):
     ```powershell
     npm.cmd run dev:frontend
     ```

5. **Run in Production Mode**:
   - First, build both apps:
     ```powershell
     npm.cmd run build
     ```
   - Then start both servers in 2 separate terminals:
     ```powershell
     # Terminal 1 (Backend on http://localhost:4000)
     npm.cmd --prefix backend run start

     # Terminal 2 (Frontend on http://localhost:3000)
     npm.cmd --prefix frontend run start
     ```

6. **Run Automated Tests**:
   ```powershell
   npm.cmd test
   ```
