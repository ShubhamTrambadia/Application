# Stage Walkthrough: Timetable Scheduler Web Application

This document summarizes the changes completed for Stages 1, 2, 3, 4, and 5 of the Timetable Scheduler.

---

## Stage 1: Excel Upload, Validation, and Parsing

### Changes Made
1. **Offline SheetJS Integration**: Downloaded `xlsx.full.min.js` to `lib/` to enable fully client-side and offline parsing.
2. **User Interface (`index.html`, `styles.css`)**: Built a card-based dashboard with a premium dark slate/indigo theme, Inter typography, interactive tooltips, and a step-by-step modal.
3. **Dynamic Template Downloader**: Generates standard multi-sheet Excel templates matching validation expectations exactly.
4. **Validation Logic (`app.js`)**: Evaluates columns, rows, data types, duplicates, and primary/foreign key relationships, showing error reports down to row and column indicators.

---

## Stage 2: Database Structure and Data Storage

### Changes Made
1. **Local Persistent Storage Database (`db.js`)**:
   * Created a database service managing a browser-based IndexedDB database named `RadiantScheduleDB`.
   * Standardized three object stores: `settings`, `datasets`, and `schedules`.
2. **State & Load Lifecycle (`app.js`)**:
   * Restores dates/weekend settings and successfully validated data tables on page reload.
   * Auto-saves configuration preferences on input changes.
   * Stores validated datasets in IndexedDB.
3. **UI Reset Capability**:
   * Added a **"Reset Dashboard Data"** button to clear all object stores and restore default configurations.

---

## Stage 3: Schedule Generation Engine

### Changes Made
1. **Constraint Optimization Solver (`solver.js`)**:
   * Designed a scheduling optimizer using **Simulated Annealing** that runs local search state adjustments in the browser.
   * Enforces all hard constraints (at most one assignment per person per day, no scheduling on absent/leave days, mapping feasibility checks).
   * Enforces soft capacity constraints (individual min/max work hours and days, department min/max capacity requirements).
   * Penalty-weighted objective function ensures it returns a perfectly clean schedule if one exists, or a schedule with the **minimal violations possible** if the problem is mathematically infeasible.
2. **Interactive UI Integration (`app.js`, `styles.css`)**:
   * Replaced the locked button state with an active **"⚡ Generate Timetable Schedule"** action button once data is loaded.
   * Displays a loading spinner while the constraint satisfaction solver runs in the background.
   * On success: Displays a success status card detailing total assignments, hours scheduled, and a 100% feasibility score.
   * On failure/infeasibility: Shows a warning status card and lists **exactly which constraints were violated and why**, identifying the resource/department and the specific threshold broken.
3. **Storage Persistence**:
   * Stores solver outputs into the IndexedDB `schedules` store under `latest_run`.

---

## Stage 4: Constraint Validation & Optimization Report

### Changes Made
1. **Alternative Schedule Solutions**:
   * Updated solver initiation to run 3 independent solver cycles, generating three unique alternative schedules (Options A, B, and C) to handle cases where multiple valid schedules are possible.
2. **Hard Constraints Checkbox Panel**:
   * Adds an automatic green/red checkbox summary panel indicating if crucial hard constraints (No Overlaps, Leaves Respected, Mapping Feasibility, Rest Periods) are passing or failing.
3. **Resource Utilization Tables**:
   * Renders utilization bars (0-100%) showing how close each staff member is to their maximum hours.
   * Highlights under-utilized (yellow) or over-utilized (red) staff based on input template range thresholds.
4. **Department Coverage Tables**:
   * Displays target department hours vs. allocated hours.
   * Classifies departments as *Optimal*, *Under-staffed*, or *Over-staffed*.
5. **Session Recovery**:
   * Restores the selected schedule option and its validation reports automatically on page refresh.

---

## Stage 5: Schedule Visualization (Timetable Grid)

### Changes Made
1. **Timetable Calendar Grid UI Card (`index.html`)**:
   * Added a dedicated card for calendar grid rendering containing controls to toggle between views.
2. **Toggled Layout Modes (`app.js`)**:
   * **By Resource View**: Renders staff names as rows, dates as columns. Shades off-days (leave/weekends) in gray with a label ("Off") and schedules as colored badges representing departments (e.g. CARDIO, PEDI).
   * **By Department View**: Renders departments as rows, dates as columns. Shows resource badges allocated to each day for that department.
3. **Glow Color Assignments**:
   * Computes clean, distinct background colors dynamically from department IDs to differentiate shift coverages in the visual grid.
4. **Sticky Readability Columns (`styles.css`)**:
   * Implemented custom CSS sticky layout styles so the first column (Resource name or Department name) remains frozen in place when scrolling a large timetable grid horizontally.
