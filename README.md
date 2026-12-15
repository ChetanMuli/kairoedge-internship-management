# KairoEdge Internship Management System (IMS)

A full-stack **Node.js + Express + React (Vite + Tailwind CSS) + MySQL** platform designed for **KairoEdge Technologies Private Limited** to run OJT and College Internships end to end.

## Folder Structure

- `backend/` — Express.js REST API, MySQL connection pool & schema, JWT RBAC, PDF/Word/ZIP letter engine, Excel/CSV/PDF report center, audit logger, and JSON backup/restore.
- `frontend/` — React 18 + Tailwind CSS dashboard styled with KairoEdge's official `#07152E` / `#0062E6` / `#0EC5F3` / `#F4F8FD` brand palette and a clean, modern executive layout.

## Quick Start

### 1. Database Setup
Ensure MySQL / MariaDB is running locally (configured in `backend/.env`, defaulting to `127.0.0.1:3306`, user `root`, database `kairoedge_ims`).
The backend automatically creates the `kairoedge_ims` database, tables, default 12 domains, company settings, letter templates, and demo users on first run.

### 2. Start Backend
```bash
cd backend
npm install
npm run dev
```
Backend runs on `http://localhost:5000`.

### 3. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

## Pre-Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| Super Admin | `superadmin@kairoedge.com` | `Admin@1234` |
| Admin | `admin@kairoedge.com` | `Admin@1234` |
| Teacher / Mentor | `aarav.mentor@kairoedge.com` | `Teacher@1234` |
| Student (Active) | `rohan.intern@kairoedge.com` | `Student@1234` |
| Student (Completed) | `vikram.intern@kairoedge.com` | `Student@1234` |
| Student (Pending) | `kabir.intern@kairoedge.com` | `Student@1234` |

*(You can also click any role pill on the Login page for instant demo access.)*
