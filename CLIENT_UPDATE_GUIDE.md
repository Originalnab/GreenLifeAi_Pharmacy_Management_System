# GreenLife AI — Client Machine Update & Data Safety Guide

This guide outlines the production deployment rules and safe update procedures for client pharmacy workstations to ensure **zero data loss** and **zero database pollution**.

---

## 1. The GreenLife AI Update Matrix

When deploying improvements or fixes to a client workstation, determine which component is changing:

| Component | Files Involved | When Needed? | Database Impact | How to Deploy via TeamViewer |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend UI** | `Frontend/dist/` | New UI buttons, receipt layout editor, sales report date selectors, reset modal | **0% DB Impact.** Completely safe. | Unzip new `dist/` into `Frontend/dist/`. Run `docker compose restart frontend` (takes 2 seconds). |
| **Backend Code** | `Backend/apps/`, `Backend/greenlife/` | New API endpoints, calculation formulas, report aggregations | **0% DB Record Impact.** Business logic only. | Copy updated Python files into `Backend/`. Run `docker compose restart backend`. |
| **Database Migrations** | `Backend/apps/*/migrations/` | Adding new columns/tables (e.g., receipt custom tender toggles) | **Non-destructive.** Adds new schema fields without touching existing rows. | Run `docker compose exec -T backend python manage.py migrate`. |
| **Seed Data** | `Backend/seed_all.py`, `seed_*.py` | **ONLY for brand new, empty systems.** | **POLLUTION RISK.** Injects dummy products, fake stock batches, and test accounts. | **NEVER RUN ON LIVE CLIENTS!** Gated behind `Import-Starter-Seed-Data.bat` with manual confirmation. |

---

## 2. Safe Update Procedure via TeamViewer (Standard Update)

### Step 1: Copy Update Package
Transfer `GreenLife_TeamViewer_Update_v2026.zip` to the client desktop via TeamViewer file transfer.

### Step 2: Extract Files
Extract the zip into the client installation folder:
```
C:\GreenLife\GreenLifeAi_Pharmacy_Management_System - Copy\
```
This updates:
- `docker-compose.yml` (pinned to project `name: greenlifeai_pharmacy_management_system-copy` to ensure 100% volume and network match)
- `Frontend/dist/` (compiled UI with receipt canvas, sales reports, reset center)
- `Backend/` (updated views, serializers, entrypoint safeguards)
- `Update-GreenLife-System.bat`
- `Install-Desktop-Icon.bat` (optional desktop shortcut updater)

### Step 3: Run the Updater
Double-click `Update-GreenLife-System.bat`.
1. It automatically creates a pre-update safety backup in `database/backups/`.
2. It stops previous containers cleanly (preserving the persistent PostgreSQL volume).
3. It starts the updated containers.
4. It applies non-destructive schema migrations (`migrate`).
5. **It guarantees 0% seed data injection**, keeping the client's real inventory, sales, suppliers, and customer profiles 100% intact.

---

## 3. Quick Component Updates (Without Full Container Re-creation)

If only the Frontend UI was modified (e.g. receipt design changes, printer tab, reports):
1. Overwrite `Frontend/dist/` with the new build.
2. In PowerShell or Command Prompt, run:
   ```cmd
   docker compose restart frontend
   ```
3. Hard-refresh the browser: `Ctrl + F5`. Done!

If only Backend Python code was modified:
1. Overwrite the specific `Backend/apps/...` files.
2. Run:
   ```cmd
   docker compose restart backend
   ```
3. Done!

---

## 4. Disaster Recovery & Selective Reset

If the client pharmacy ever wants to reset their system for fresh operations (e.g., clearing test sales after staff training):
1. Log in as Super Admin (`Admink19`).
2. Go to **Settings** -> **Disaster Recovery, Automated Backups & System Reset**.
3. Click **"Open System Reset Center..."**.
4. The system lets the user selectively choose which modules to wipe:
   - Check **Sales & POS Transactions** and **Inventory Batches** to clear test data.
   - Uncheck **Product Catalogue**, **Suppliers**, **Staff Accounts**, and **Company Profile** to keep all their real medications, prices, and licenses.
5. The system automatically creates a timestamped safety backup before resetting any tables.
