================================================================================
   GREENLIFE AI PHARMACY MANAGEMENT SYSTEM - UPDATE v2026.11
================================================================================

WHAT THIS UPDATE INCLUDES:
1. PERMANENT ZERO DEMO DATA GUARANTEE:
   - Operating mode is strictly locked to PRODUCTION (Live PostgreSQL 16 database).
   - Mock demo data is completely suppressed. No sample products, sample sales,
     or demo transactions will ever appear or resurrect upon page refresh (F5).
   - System reset state is permanently memorized in browser storage.

2. ATOMIC SELECTIVE DATA RESET WITH SUB-FEATURE LEVEL CONTROL:
   - Single-click master "Select All / Wipe Everything (Full Clean Reset)" option.
   - Granular sub-feature checkboxes allow you to selectively wipe or keep:
     * Product Categories (wipe products but keep categories, or wipe both)
     * Units of Measure & Packaging Tiers
     * Dosage Forms (Tablets, Syrups, Injections, etc.)
     * Cashier Work Shifts & Float records
     * Operating Expense Categories
     * Storage Bins & Shelving Locations
   - Automated safety backup snapshot (.json) downloaded immediately before any purge.

3. HARDWARE RECEIPT PRINTER & CANVAS TAB:
   - "Printer & Canvas" tab integrated into the Administration profile.
   - Live visual layout designer for 58mm and 80mm thermal receipt rolls.
   - Customizable store branding, header, footer, tax ID, and barcode/QR codes.

4. REAL-TIME POSTGRESQL 16 PERSISTENCE:
   - Top navigation bar now displays a live status badge:
     "🟢 PostgreSQL 16 (Live DB)"
   - All newly added medications, bulk-imported items, and category definitions
     are directly committed to PostgreSQL on port 5434.

--------------------------------------------------------------------------------
HOW TO APPLY THIS UPDATE ON CLIENT WORKSTATION (2 MINUTES):
--------------------------------------------------------------------------------

STEP 1: Extract all files from this ZIP directly into your installation directory:
        C:\GreenLife\GreenLifeAi_Pharmacy_Management_System - Copy\
        (Choose "Replace files in destination" if prompted)

STEP 2: Double-click either of these scripts:
        Option A (Instant UI & Logic Sync - 10 seconds):
           Double-click:  Sync-Frontend-UI-Now.bat

        Option B (Full System Re-load & Database Migrations - 30 seconds):
           Double-click:  Update-GreenLife-System.bat

STEP 3: Force your browser to reload the fresh interface:
        - When the browser opens at http://localhost
        - Click anywhere on the webpage and press:
          [ Ctrl + Shift + R ]   OR   [ Ctrl + F5 ]
        - Or test in an Incognito / Private window: [ Ctrl + Shift + N ]

Your database, products, inventory, and sales are 100% safe and preserved.
================================================================================
