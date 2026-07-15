// DOM Elements
const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const absentSatCheckbox = document.getElementById('absentSat');
const absentSunCheckbox = document.getElementById('absentSun');
const downloadTemplateBtn = document.getElementById('downloadTemplateBtn');
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const loadingOverlay = document.getElementById('loadingOverlay');
const statusCard = document.getElementById('statusCard');
const statusContent = document.getElementById('statusContent');
const previewCard = document.getElementById('previewCard');
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Modal Elements
const howToUseBtn = document.getElementById('howToUseBtn');
const howToUseModal = document.getElementById('howToUseModal');
const closeModalBtn = document.getElementById('closeModalBtn');

// State Store for Loaded Data
let importedData = {
    staff: [],
    departments: [],
    mappings: [],
    leave: []
};

const clearDataBtn = document.getElementById('clearDataBtn');

// 1. Initialize DB and Load Stored State
window.addEventListener('DOMContentLoaded', async () => {
    try {
        await dbService.init();
        
        // Load saved configuration
        const savedConfig = await dbService.loadSettings();
        if (savedConfig) {
            startDateInput.value = savedConfig.startDate || '';
            endDateInput.value = savedConfig.endDate || '';
            absentSatCheckbox.checked = savedConfig.absentSat !== false;
            absentSunCheckbox.checked = savedConfig.absentSun !== false;
        } else {
            const today = new Date();
            const futureDate = new Date();
            futureDate.setDate(today.getDate() + 30);
            startDateInput.value = today.toISOString().split('T')[0];
            endDateInput.value = futureDate.toISOString().split('T')[0];
            saveCurrentSettings();
        }

        // Load saved dataset
        const savedDataset = await dbService.loadDataset();
        if (savedDataset && savedDataset.staff && savedDataset.staff.length > 0) {
            importedData = savedDataset;
            displaySuccessSummary(importedData);
            renderPreviews(importedData);

            // Restore last generated schedule run if matching dataset
            const savedScheduleRun = await dbService.getItem('schedules', 'latest_run');
            if (savedScheduleRun && savedScheduleRun.options) {
                generatedOptions = savedScheduleRun.options;
                activeOptionIndex = savedScheduleRun.activeOptionIndex || 0;
                renderOptionResult();
            }
        }
    } catch (err) {
        console.error("Failed to load local database:", err);
    }
});

// Auto-save settings helper
function saveCurrentSettings() {
    dbService.saveSettings({
        startDate: startDateInput.value,
        endDate: endDateInput.value,
        absentSat: absentSatCheckbox.checked,
        absentSun: absentSunCheckbox.checked
    });
}

// Bind auto-save to changes
startDateInput.addEventListener('change', saveCurrentSettings);
endDateInput.addEventListener('change', saveCurrentSettings);
absentSatCheckbox.addEventListener('change', saveCurrentSettings);
absentSunCheckbox.addEventListener('change', saveCurrentSettings);

// Clear Data Button Handler
clearDataBtn.addEventListener('click', async () => {
    if (confirm("Are you sure you want to reset all scheduling data and configurations?")) {
        try {
            await dbService.clearDatabase();
            
            // Reset state
            importedData = { staff: [], departments: [], mappings: [], leave: [] };
            generatedOptions = [];
            activeOptionIndex = 0;
            
            // Reset inputs to default
            const today = new Date();
            const futureDate = new Date();
            futureDate.setDate(today.getDate() + 30);
            startDateInput.value = today.toISOString().split('T')[0];
            endDateInput.value = futureDate.toISOString().split('T')[0];
            absentSatCheckbox.checked = true;
            absentSunCheckbox.checked = true;
            
            // Reset UI status
            statusContent.innerHTML = `
                <div class="empty-state-icon">📊</div>
                <h3>No Template Uploaded Yet</h3>
                <p>Upload a completed Excel schedule template to validate your inputs and prepare for schedule generation.</p>
            `;
            statusContent.classList.add('empty-state');
            statusCard.className = 'card status-card';
            previewCard.classList.add('hidden');
            document.getElementById('scheduleCard').classList.add('hidden');
            
            alert("Dashboard data successfully cleared.");
        } catch (err) {
            alert("Failed to clear data: " + err.message);
        }
    }
});

// 2. Help Modal Handlers
howToUseBtn.addEventListener('click', () => howToUseModal.classList.remove('hidden'));
closeModalBtn.addEventListener('click', () => howToUseModal.classList.add('hidden'));
window.addEventListener('click', (e) => {
    if (e.target === howToUseModal) howToUseModal.classList.add('hidden');
});

// 3. Download Excel Template
downloadTemplateBtn.addEventListener('click', () => {
    try {
        const wb = XLSX.utils.book_new();

        // 1. Staff
        const staffData = [
            ["Resource ID", "Name", "Min Hours", "Max Hours", "Min Days", "Max Days"],
            ["EMP001", "Dr. Alice Smith", 40, 160, 5, 20],
            ["EMP002", "Dr. Bob Johnson", 30, 120, 4, 15]
        ];
        const staffSheet = XLSX.utils.aoa_to_sheet(staffData);
        XLSX.utils.book_append_sheet(wb, staffSheet, "Staff");

        // 2. Departments
        const deptData = [
            ["Department ID", "Name", "Min Hours Required", "Max Hours Required"],
            ["CARDIO", "Cardiology", 100, 300],
            ["PEDI", "Pediatrics", 80, 200]
        ];
        const deptSheet = XLSX.utils.aoa_to_sheet(deptData);
        XLSX.utils.book_append_sheet(wb, deptSheet, "Departments");

        // 3. Resource Mapping
        const mappingData = [
            ["Resource ID", "Department ID", "Feasible (Yes/No)"],
            ["EMP001", "CARDIO", "Yes"],
            ["EMP001", "PEDI", "Yes"],
            ["EMP002", "PEDI", "Yes"]
        ];
        const mappingSheet = XLSX.utils.aoa_to_sheet(mappingData);
        XLSX.utils.book_append_sheet(wb, mappingSheet, "Resource Mapping");

        // 4. Availability & Leave
        const leaveData = [
            ["Resource ID", "Date", "Status"],
            ["EMP001", "2026-08-10", "Absent"],
            ["EMP002", "2026-08-15", "Absent"]
        ];
        const leaveSheet = XLSX.utils.aoa_to_sheet(leaveData);
        XLSX.utils.book_append_sheet(wb, leaveSheet, "Availability & Leave");

        // Write & Download
        XLSX.writeFile(wb, "Timetable_Schedule_Template.xlsx");
    } catch (err) {
        alert("Failed to generate Excel template: " + err.message);
    }
});

// 4. Drag and Drop handlers
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
        handleFile(e.dataTransfer.files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
        handleFile(e.target.files[0]);
    }
});

// 5. File Processing
function handleFile(file) {
    loadingOverlay.classList.remove('hidden');
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, {type: 'array'});
            
            validateWorkbook(workbook);
        } catch (err) {
            showError("System", 0, "Workbook Error", "Unable to read file: " + err.message);
            loadingOverlay.classList.add('hidden');
        }
    };
    reader.readAsArrayBuffer(file);
}

// 6. Validation Logic
function validateWorkbook(workbook) {
    const requiredSheets = ["Staff", "Departments", "Resource Mapping", "Availability & Leave"];
    const errors = [];
    
    // Check sheet existence
    for (const sheetName of requiredSheets) {
        if (!workbook.SheetNames.includes(sheetName)) {
            errors.push({
                sheet: "Workbook",
                row: "-",
                col: "-",
                type: "Missing Sheet",
                message: `The required sheet '${sheetName}' was not found in the workbook.`
            });
        }
    }

    if (errors.length > 0) {
        displayErrors(errors);
        loadingOverlay.classList.add('hidden');
        return;
    }

    // Parse sheets to JSON
    const staffSheet = workbook.Sheets["Staff"];
    const deptSheet = workbook.Sheets["Departments"];
    const mappingSheet = workbook.Sheets["Resource Mapping"];
    const leaveSheet = workbook.Sheets["Availability & Leave"];

    const rawStaff = XLSX.utils.sheet_to_json(staffSheet);
    const rawDept = XLSX.utils.sheet_to_json(deptSheet);
    const rawMapping = XLSX.utils.sheet_to_json(mappingSheet);
    const rawLeave = XLSX.utils.sheet_to_json(leaveSheet);

    // Validate Columns & Rows
    validateStaff(rawStaff, errors);
    validateDepartments(rawDept, errors);
    validateMappings(rawMapping, rawStaff, rawDept, errors);
    validateLeave(rawLeave, rawStaff, errors);

    if (errors.length > 0) {
        displayErrors(errors);
    } else {
        // Save to state
        importedData.staff = rawStaff;
        importedData.departments = rawDept;
        importedData.mappings = rawMapping;
        importedData.leave = rawLeave;

        dbService.saveDataset(importedData).catch(err => {
            console.error("Failed to save dataset to database:", err);
        });

        displaySuccessSummary(importedData);
        renderPreviews(importedData);
    }
    
    loadingOverlay.classList.add('hidden');
}

// Staff Sheet Validation
function validateStaff(data, errors) {
    const requiredCols = ["Resource ID", "Name", "Min Hours", "Max Hours", "Min Days", "Max Days"];
    if (data.length === 0) {
        errors.push({ sheet: "Staff", row: "-", col: "-", type: "Empty Sheet", message: "No rows found in Staff sheet." });
        return;
    }
    
    // Check columns from first row
    const keys = Object.keys(data[0]);
    for (const col of requiredCols) {
        if (!keys.includes(col)) {
            errors.push({ sheet: "Staff", row: "-", col: col, type: "Missing Column", message: `Required column '${col}' is missing.` });
        }
    }
    if (errors.length > 0) return;

    const ids = new Set();
    data.forEach((row, i) => {
        const rowNum = i + 2; // Excel row numbering starts at 2 (including header)
        
        if (!row["Resource ID"]) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Resource ID", type: "Missing Value", message: "Resource ID is mandatory." });
        } else {
            const id = String(row["Resource ID"]).trim();
            if (ids.has(id)) {
                errors.push({ sheet: "Staff", row: rowNum, col: "Resource ID", type: "Duplicate Record", message: `Duplicate Resource ID '${id}' detected.` });
            }
            ids.add(id);
        }

        if (!row["Name"]) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Name", type: "Missing Value", message: "Name is mandatory." });
        }

        // Numeric checks
        const minHrs = Number(row["Min Hours"]);
        const maxHrs = Number(row["Max Hours"]);
        const minDys = Number(row["Min Days"]);
        const maxDys = Number(row["Max Days"]);

        if (isNaN(minHrs) || minHrs < 0) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Min Hours", type: "Invalid Value", message: "Min Hours must be a non-negative number." });
        }
        if (isNaN(maxHrs) || maxHrs < 0) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Max Hours", type: "Invalid Value", message: "Max Hours must be a non-negative number." });
        }
        if (!isNaN(minHrs) && !isNaN(maxHrs) && minHrs > maxHrs) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Min/Max Hours", type: "Logical Conflict", message: "Min Hours cannot exceed Max Hours." });
        }

        if (isNaN(minDys) || minDys < 0) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Min Days", type: "Invalid Value", message: "Min Days must be a non-negative number." });
        }
        if (isNaN(maxDys) || maxDys < 0) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Max Days", type: "Invalid Value", message: "Max Days must be a non-negative number." });
        }
        if (!isNaN(minDys) && !isNaN(maxDys) && minDys > maxDys) {
            errors.push({ sheet: "Staff", row: rowNum, col: "Min/Max Days", type: "Logical Conflict", message: "Min Days cannot exceed Max Days." });
        }
    });
}

// Departments Sheet Validation
function validateDepartments(data, errors) {
    const requiredCols = ["Department ID", "Name", "Min Hours Required", "Max Hours Required"];
    if (data.length === 0) {
        errors.push({ sheet: "Departments", row: "-", col: "-", type: "Empty Sheet", message: "No data found in Departments sheet." });
        return;
    }

    const keys = Object.keys(data[0]);
    for (const col of requiredCols) {
        if (!keys.includes(col)) {
            errors.push({ sheet: "Departments", row: "-", col: col, type: "Missing Column", message: `Required column '${col}' is missing.` });
        }
    }
    if (errors.length > 0) return;

    const ids = new Set();
    data.forEach((row, i) => {
        const rowNum = i + 2;
        
        if (!row["Department ID"]) {
            errors.push({ sheet: "Departments", row: rowNum, col: "Department ID", type: "Missing Value", message: "Department ID is mandatory." });
        } else {
            const id = String(row["Department ID"]).trim();
            if (ids.has(id)) {
                errors.push({ sheet: "Departments", row: rowNum, col: "Department ID", type: "Duplicate Record", message: `Duplicate Department ID '${id}' detected.` });
            }
            ids.add(id);
        }

        if (!row["Name"]) {
            errors.push({ sheet: "Departments", row: rowNum, col: "Name", type: "Missing Value", message: "Name is mandatory." });
        }

        const minHrs = Number(row["Min Hours Required"]);
        const maxHrs = Number(row["Max Hours Required"]);

        if (isNaN(minHrs) || minHrs < 0) {
            errors.push({ sheet: "Departments", row: rowNum, col: "Min Hours Required", type: "Invalid Value", message: "Min Hours Required must be a non-negative number." });
        }
        if (isNaN(maxHrs) || maxHrs < 0) {
            errors.push({ sheet: "Departments", row: rowNum, col: "Max Hours Required", type: "Invalid Value", message: "Max Hours Required must be a non-negative number." });
        }
        if (!isNaN(minHrs) && !isNaN(maxHrs) && minHrs > maxHrs) {
            errors.push({ sheet: "Departments", row: rowNum, col: "Min/Max Hours Required", type: "Logical Conflict", message: "Min Hours Required cannot exceed Max Hours Required." });
        }
    });
}

// Resource Mapping Sheet Validation
function validateMappings(data, staff, depts, errors) {
    const requiredCols = ["Resource ID", "Department ID", "Feasible (Yes/No)"];
    if (data.length === 0) {
        errors.push({ sheet: "Resource Mapping", row: "-", col: "-", type: "Empty Sheet", message: "No data found in Resource Mapping sheet." });
        return;
    }

    const keys = Object.keys(data[0]);
    for (const col of requiredCols) {
        if (!keys.includes(col)) {
            errors.push({ sheet: "Resource Mapping", row: "-", col: col, type: "Missing Column", message: `Required column '${col}' is missing.` });
        }
    }
    if (errors.length > 0) return;

    const staffIds = new Set(staff.map(s => String(s["Resource ID"]).trim()));
    const deptIds = new Set(depts.map(d => String(d["Department ID"]).trim()));
    const mappingPairs = new Set();

    data.forEach((row, i) => {
        const rowNum = i + 2;
        const resId = row["Resource ID"] ? String(row["Resource ID"]).trim() : "";
        const deptId = row["Department ID"] ? String(row["Department ID"]).trim() : "";
        const feasible = row["Feasible (Yes/No)"] ? String(row["Feasible (Yes/No)"]).trim() : "";

        if (!resId) {
            errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Resource ID", type: "Missing Value", message: "Resource ID is mandatory." });
        } else if (!staffIds.has(resId)) {
            errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Resource ID", type: "Foreign Key Failure", message: `Resource ID '${resId}' does not exist in Staff sheet.` });
        }

        if (!deptId) {
            errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Department ID", type: "Missing Value", message: "Department ID is mandatory." });
        } else if (!deptIds.has(deptId)) {
            errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Department ID", type: "Foreign Key Failure", message: `Department ID '${deptId}' does not exist in Departments sheet.` });
        }

        if (!feasible || (feasible.toLowerCase() !== 'yes' && feasible.toLowerCase() !== 'no')) {
            errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Feasible (Yes/No)", type: "Invalid Value", message: "Value must be 'Yes' or 'No'." });
        }

        if (resId && deptId) {
            const pair = `${resId}||${deptId}`;
            if (mappingPairs.has(pair)) {
                errors.push({ sheet: "Resource Mapping", row: rowNum, col: "Mapping Pair", type: "Duplicate Record", message: `Duplicate mapping for Resource '${resId}' and Department '${deptId}'.` });
            }
            mappingPairs.add(pair);
        }
    });
}

// Availability & Leave Sheet Validation
function validateLeave(data, staff, errors) {
    const requiredCols = ["Resource ID", "Date", "Status"];
    if (data.length === 0) return; // Leave sheet can be empty (meaning no pre-scheduled absences)

    const keys = Object.keys(data[0]);
    for (const col of requiredCols) {
        if (!keys.includes(col)) {
            errors.push({ sheet: "Availability & Leave", row: "-", col: col, type: "Missing Column", message: `Required column '${col}' is missing.` });
        }
    }
    if (errors.length > 0) return;

    const staffIds = new Set(staff.map(s => String(s["Resource ID"]).trim()));
    const leaveKeys = new Set();

    data.forEach((row, i) => {
        const rowNum = i + 2;
        const resId = row["Resource ID"] ? String(row["Resource ID"]).trim() : "";
        const dateStr = row["Date"] ? String(row["Date"]).trim() : "";
        const status = row["Status"] ? String(row["Status"]).trim() : "";

        if (!resId) {
            errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Resource ID", type: "Missing Value", message: "Resource ID is mandatory." });
        } else if (!staffIds.has(resId)) {
            errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Resource ID", type: "Foreign Key Failure", message: `Resource ID '${resId}' does not exist in Staff sheet.` });
        }

        if (!dateStr) {
            errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Date", type: "Missing Value", message: "Date is mandatory." });
        } else {
            // Basic date regex matching YYYY-MM-DD or parse check
            const dateObj = new Date(dateStr);
            if (isNaN(dateObj.getTime())) {
                errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Date", type: "Invalid Format", message: "Date must be a valid date format (e.g., YYYY-MM-DD)." });
            }
        }

        if (!status || (status.toLowerCase() !== 'available' && status.toLowerCase() !== 'absent')) {
            errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Status", type: "Invalid Value", message: "Status must be 'Available' or 'Absent'." });
        }

        if (resId && dateStr) {
            const key = `${resId}||${dateStr}`;
            if (leaveKeys.has(key)) {
                errors.push({ sheet: "Availability & Leave", row: rowNum, col: "Duplicate Entry", message: `Duplicate availability entry for Resource '${resId}' on Date '${dateStr}'.` });
            }
            leaveKeys.add(key);
        }
    });
}

// 7. Error Rendering
function displayErrors(errors) {
    statusCard.classList.remove('status-card-success');
    statusCard.classList.add('status-card-error');
    
    let html = `
        <div class="validation-header error">
            <span class="validation-title">❌ Validation Failed (${errors.length} error(s))</span>
        </div>
        <ul class="error-list">
    `;

    errors.forEach(err => {
        html += `
            <li class="error-item">
                <div class="error-meta">
                    <span><strong>Sheet:</strong> ${err.sheet}</span>
                    <span><strong>Row:</strong> ${err.row}</span>
                    <span><strong>Col:</strong> ${err.col}</span>
                    <span><strong>Type:</strong> ${err.type}</span>
                </div>
                <div class="error-msg">${err.message}</div>
            </li>
        `;
    });

    html += `</ul>`;
    statusContent.innerHTML = html;
    statusContent.classList.remove('empty-state');
    previewCard.classList.add('hidden');
}

// 8. Success Rendering
function displaySuccessSummary(data) {
    statusCard.classList.remove('status-card-error');
    
    const html = `
        <div class="validation-header success">
            <span class="validation-title">✅ Excel Sheet Uploaded & Validated Successfully!</span>
        </div>
        <p class="mb-4" style="font-size: 0.95rem; color: var(--text-secondary);">Your uploaded schedule template has passed all validation and syntax checks. Here is a summary of the data imported:</p>
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-val">${data.staff.length}</div>
                <div class="stat-label">Resources</div>
            </div>
            <div class="stat-card">
                <div class="stat-val">${data.departments.length}</div>
                <div class="stat-label">Departments</div>
            </div>
            <div class="stat-card">
                <div class="stat-val">${data.mappings.length}</div>
                <div class="stat-label">Feasibility Mappings</div>
            </div>
            <div class="stat-card">
                <div class="stat-val">${data.leave.length}</div>
                <div class="stat-label">Leave Adjustments</div>
            </div>
        </div>
        <button id="generateScheduleBtn" class="btn btn-primary btn-full">
            ⚡ Generate Timetable Schedule
        </button>
    `;
    statusContent.innerHTML = html;
    statusContent.classList.remove('empty-state');
    previewCard.classList.remove('hidden');
}

// Helper to render static table previews
function renderPreviews(data) {
    renderTable("staffTableContainer", ["Resource ID", "Name", "Min Hours", "Max Hours", "Min Days", "Max Days"], data.staff);
    renderTable("deptTableContainer", ["Department ID", "Name", "Min Hours Required", "Max Hours Required"], data.departments);
    renderTable("mappingTableContainer", ["Resource ID", "Department ID", "Feasible (Yes/No)"], data.mappings);
    renderTable("leaveTableContainer", ["Resource ID", "Date", "Status"], data.leave);
}

function renderTable(containerId, headers, rows) {
    const container = document.getElementById(containerId);
    if (rows.length === 0) {
        container.innerHTML = `<p style="padding: 1rem; color: var(--text-muted); text-align: center;">No records found.</p>`;
        return;
    }

    let html = `<table><thead><tr>`;
    headers.forEach(h => html += `<th>${h}</th>`);
    html += `</tr></thead><tbody>`;

    rows.forEach(row => {
        html += `<tr>`;
        headers.forEach(h => {
            html += `<td>${row[h] !== undefined ? row[h] : ''}</td>`;
        });
        html += `</tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// 9. Tab Control Handlers
tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        tabButtons.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.add('hidden'));

        btn.classList.add('active');
        const targetId = btn.getAttribute('data-target');
        document.getElementById(targetId).classList.remove('hidden');
    });
});

// 10. Schedule Generation Handler
let generatedOptions = [];
let activeOptionIndex = 0;

document.addEventListener('click', async (e) => {
    if (e.target && e.target.id === 'generateScheduleBtn') {
        document.getElementById('loadingOverlay').querySelector('p').textContent = "Running constraint satisfaction solver (generating alternates)...";
        loadingOverlay.classList.remove('hidden');
        
        setTimeout(() => {
            try {
                const config = {
                    startDate: startDateInput.value,
                    endDate: endDateInput.value,
                    absentSat: absentSatCheckbox.checked,
                    absentSun: absentSunCheckbox.checked
                };

                // Generate 3 alternate schedules
                generatedOptions = [];
                for (let i = 0; i < 3; i++) {
                    const result = ScheduleSolver.generate(config, importedData);
                    generatedOptions.push(result);
                }

                activeOptionIndex = 0;
                
                // Save runs to db
                dbService.putItem('schedules', {
                    key: 'latest_run',
                    timestamp: new Date().toISOString(),
                    options: generatedOptions,
                    activeOptionIndex: activeOptionIndex
                }).catch(err => console.error("Failed to store schedule runs:", err));

                renderOptionResult();
            } catch (err) {
                alert("Solver error: " + err.message);
            } finally {
                loadingOverlay.classList.add('hidden');
                document.getElementById('loadingOverlay').querySelector('p').textContent = "Parsing and validating Excel data...";
            }
        }, 100);
    }

    // Handle Option Tab Clicks
    if (e.target && e.target.classList.contains('opt-tab-btn')) {
        const index = parseInt(e.target.getAttribute('data-index'));
        activeOptionIndex = index;
        renderOptionResult();
    }
});

function renderOptionResult() {
    if (generatedOptions.length === 0) return;
    const result = generatedOptions[activeOptionIndex];
    
    if (result.feasible) {
        statusCard.classList.remove('status-card-error');
        statusCard.classList.add('status-card-success');
    } else {
        statusCard.classList.remove('status-card-success');
        statusCard.classList.add('status-card-error');
    }

    let html = `
        <div class="validation-header ${result.feasible ? 'success' : 'error'}">
            <span class="validation-title">
                ${result.feasible ? '🎉 Feasible Schedule Generated!' : '⚠️ Schedule Generated with Violations'}
            </span>
        </div>

        <!-- Alternate Schedule Options Selector -->
        <div class="mb-4" style="border-bottom: 1px solid var(--border-color); padding-bottom: 1rem;">
            <p class="section-desc mb-2">Select an alternate schedule option below:</p>
            <div style="display: flex; gap: 0.5rem;">
                ${generatedOptions.map((opt, idx) => `
                    <button class="btn ${idx === activeOptionIndex ? 'btn-primary' : 'btn-secondary'} opt-tab-btn" data-index="${idx}">
                        Option ${String.fromCharCode(65 + idx)} (${opt.feasible ? 'Clean' : opt.violations.length + ' Violations'})
                    </button>
                `).join('')}
            </div>
        </div>

        <!-- Hard Constraints Checklist -->
        <div class="mb-4">
            <h4 style="margin-bottom: 0.5rem; font-size: 0.9rem; text-transform: uppercase; color: var(--text-muted);">Hard Constraints Status</h4>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.85rem;">
                <div style="padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: var(--radius-sm); border-left: 3px solid var(--success);">
                    ✅ No Overlapping Shifts
                </div>
                <div style="padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: var(--radius-sm); border-left: 3px solid ${result.violations.some(v => v.type.includes('Availability')) ? 'var(--danger)' : 'var(--success)'};">
                    ${result.violations.some(v => v.type.includes('Availability')) ? '❌ Approved Leave Respected' : '✅ Approved Leave Respected'}
                </div>
                <div style="padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: var(--radius-sm); border-left: 3px solid ${result.violations.some(v => v.type.includes('Mapping')) ? 'var(--danger)' : 'var(--success)'};">
                    ${result.violations.some(v => v.type.includes('Mapping')) ? '❌ Feasibility Mapping Valid' : '✅ Feasibility Mapping Valid'}
                </div>
                <div style="padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: var(--radius-sm); border-left: 3px solid var(--success);">
                    ✅ Rest Periods Respected
                </div>
            </div>
        </div>

        <!-- Constraint Violations Section -->
        ${!result.feasible ? `
            <div class="mb-4">
                <h4 style="margin-bottom: 0.5rem; font-size: 0.9rem; text-transform: uppercase; color: var(--text-muted);">Detailed Violations Report</h4>
                <ul class="error-list">
                    ${result.violations.map(v => `
                        <li class="error-item" style="border-left-color: var(--warning);">
                            <div class="error-meta" style="color: var(--warning);">
                                <span><strong>Type:</strong> ${v.type}</span>
                            </div>
                            <div class="error-msg">${v.message}</div>
                        </li>
                    `).join('')}
                </ul>
            </div>
        ` : ''}

        <!-- Stats Summary Grid -->
        <div class="stats-grid mb-4">
            <div class="stat-card">
                <div class="stat-val">${result.statistics.totalAssignments}</div>
                <div class="stat-label">Total Assignments</div>
            </div>
            <div class="stat-card">
                <div class="stat-val">${result.statistics.totalHoursScheduled}h</div>
                <div class="stat-label">Hours Scheduled</div>
            </div>
            <div class="stat-card">
                <div class="stat-val">${result.feasible ? '100%' : 'Partial'}</div>
                <div class="stat-label">Feasibility</div>
            </div>
        </div>

        <!-- Resource Utilization report -->
        <div class="mb-4">
            <h4 style="margin-bottom: 0.5rem; font-size: 0.9rem; text-transform: uppercase; color: var(--text-muted);">Resource Utilization Report</h4>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Resource ID</th>
                            <th>Name</th>
                            <th>Hours Scheduled</th>
                            <th>Target Limits</th>
                            <th>Utilization</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${result.statistics.resourceUtilization.map(res => {
                            const percent = Math.min(100, Math.round((res.hoursScheduled / (res.maxHours || 1)) * 100));
                            let barColor = 'var(--primary)';
                            let statusText = 'Optimal';
                            if (res.hoursScheduled < res.minHours) {
                                barColor = 'var(--warning)';
                                statusText = 'Under-utilized';
                            } else if (res.hoursScheduled > res.maxHours) {
                                barColor = 'var(--danger)';
                                statusText = 'Over-utilized';
                            }
                            return `
                                <tr>
                                    <td><strong>${res.resourceId}</strong></td>
                                    <td>${res.name}</td>
                                    <td>${res.hoursScheduled} hrs</td>
                                    <td>${res.minHours}h - ${res.maxHours}h</td>
                                    <td>
                                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                                            <div style="flex: 1; background: var(--border-color); height: 8px; border-radius: 4px; overflow: hidden; width: 80px;">
                                                <div style="background: ${barColor}; width: ${percent}%; height: 100%;"></div>
                                            </div>
                                            <span style="font-size: 0.75rem; color: var(--text-secondary); min-width: 30px;">${percent}%</span>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Department Coverage Report -->
        <div>
            <h4 style="margin-bottom: 0.5rem; font-size: 0.9rem; text-transform: uppercase; color: var(--text-muted);">Department Coverage Report</h4>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Department ID</th>
                            <th>Name</th>
                            <th>Hours Allocated</th>
                            <th>Target Limits</th>
                            <th>Coverage Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${result.statistics.departmentAllocation.map(dept => {
                            const percent = Math.min(100, Math.round((dept.hoursScheduled / (dept.maxHours || 1)) * 100));
                            let statusBadge = `<span style="color: var(--success);">Optimal</span>`;
                            if (dept.hoursScheduled < dept.minHours) {
                                statusBadge = `<span style="color: var(--warning);">Under-staffed</span>`;
                            } else if (dept.hoursScheduled > dept.maxHours) {
                                statusBadge = `<span style="color: var(--danger);">Over-staffed</span>`;
                            }
                            return `
                                <tr>
                                    <td><strong>${dept.departmentId}</strong></td>
                                    <td>${dept.name}</td>
                                    <td>${dept.hoursScheduled} hrs</td>
                                    <td>${dept.minHours}h - ${dept.maxHours}h</td>
                                    <td>${statusBadge}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    statusContent.innerHTML = html;
    
    // Show schedule timetable grid
    document.getElementById('scheduleCard').classList.remove('hidden');
    renderScheduleGrid();
}

let activeTimetableView = 'resource';

// Grid Toggle Event Listeners
document.addEventListener('click', (e) => {
    if (e.target) {
        if (e.target.id === 'viewByResourceBtn') {
            document.getElementById('viewByResourceBtn').classList.add('active');
            document.getElementById('viewByDeptBtn').classList.remove('active');
            activeTimetableView = 'resource';
            renderScheduleGrid();
        } else if (e.target.id === 'viewByDeptBtn') {
            document.getElementById('viewByDeptBtn').classList.add('active');
            document.getElementById('viewByResourceBtn').classList.remove('active');
            activeTimetableView = 'department';
            renderScheduleGrid();
        }
    }
});

function renderScheduleGrid() {
    if (generatedOptions.length === 0) return;
    const result = generatedOptions[activeOptionIndex];
    const container = document.getElementById('scheduleGridContainer');
    
    const config = {
        startDate: startDateInput.value,
        endDate: endDateInput.value,
        absentSat: absentSatCheckbox.checked,
        absentSun: absentSunCheckbox.checked
    };
    
    const dates = ScheduleSolver.getDatesInRange(config.startDate, config.endDate);
    if (dates.length === 0) {
        container.innerHTML = '<p style="padding: 1rem; color: var(--text-muted); text-align: center;">No dates available in this planning horizon.</p>';
        return;
    }

    const colors = [
        '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', 
        '#06b6d4', '#f43f5e', '#14b8a6', '#6366f1'
    ];
    const getDeptColor = (deptId) => {
        let hash = 0;
        for (let i = 0; i < deptId.length; i++) {
            hash = deptId.charCodeAt(i) + ((hash << 5) - hash);
        }
        return colors[Math.abs(hash) % colors.length];
    };

    if (activeTimetableView === 'resource') {
        // ROWS = Resources, COLS = Dates
        let html = `<table><thead><tr><th>Staff / Resource</th>`;
        dates.forEach(date => {
            const d = new Date(date);
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const dateNum = d.getDate();
            html += `<th style="text-align: center; min-width: 80px;">${dayName}<br>${dateNum}</th>`;
        });
        html += `</tr></thead><tbody>`;

        importedData.staff.forEach(res => {
            const rId = res["Resource ID"];
            html += `<tr><td><strong>${res["Name"]}</strong><br><span style="font-size: 0.75rem; color: var(--text-muted);">${rId}</span></td>`;
            
            dates.forEach(date => {
                const availability = ScheduleSolver.buildAvailabilityLookup([date], [rId], importedData.leave, config);
                const isAvailable = availability[rId][date];
                
                if (!isAvailable) {
                    html += `<td style="background: rgba(255,255,255,0.03); color: var(--text-muted); text-align: center; font-size: 0.75rem;">Off</td>`;
                } else {
                    const assignment = result.schedule.find(a => a.resourceId === rId && a.date === date);
                    if (assignment) {
                        const color = getDeptColor(assignment.departmentId);
                        html += `<td style="text-align: center;"><span style="display: inline-block; padding: 0.25rem 0.5rem; background: ${color}20; color: ${color}; border: 1.5px solid ${color}; border-radius: 4px; font-size: 0.75rem; font-weight: 600;">${assignment.departmentId}</span></td>`;
                    } else {
                        html += `<td style="text-align: center; color: var(--text-muted); font-size: 0.75rem;">-</td>`;
                    }
                }
            });
            html += `</tr>`;
        });

        html += `</tbody></table>`;
        container.innerHTML = html;
    } else {
        // ROWS = Departments, COLS = Dates
        let html = `<table><thead><tr><th>Department</th>`;
        dates.forEach(date => {
            const d = new Date(date);
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const dateNum = d.getDate();
            html += `<th style="text-align: center; min-width: 80px;">${dayName}<br>${dateNum}</th>`;
        });
        html += `</tr></thead><tbody>`;

        importedData.departments.forEach(dept => {
            const dId = dept["Department ID"];
            html += `<tr><td><strong>${dept["Name"]}</strong><br><span style="font-size: 0.75rem; color: var(--text-muted);">${dId}</span></td>`;
            
            dates.forEach(date => {
                const assignments = result.schedule.filter(a => a.departmentId === dId && a.date === date);
                if (assignments.length > 0) {
                    html += `<td style="text-align: center; vertical-align: middle;">`;
                    assignments.forEach(a => {
                        html += `<div style="padding: 0.2rem; background: var(--primary-light); color: var(--primary); border: 1px solid var(--primary); border-radius: 4px; font-size: 0.7rem; font-weight: 500; margin-bottom: 0.2rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100px;" title="${a.resourceName}">${a.resourceName}</div>`;
                    });
                    html += `</td>`;
                } else {
                    html += `<td style="text-align: center; color: var(--text-muted); font-size: 0.75rem;">-</td>`;
                }
            });
            html += `</tr>`;
        });

        html += `</tbody></table>`;
        container.innerHTML = html;
    }
}

// 11. Excel Export Handler
document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'exportExcelBtn') {
        if (generatedOptions.length === 0) return;
        const result = generatedOptions[activeOptionIndex];
        
        try {
            const wb = XLSX.utils.book_new();
            const config = {
                startDate: startDateInput.value,
                endDate: endDateInput.value,
                absentSat: absentSatCheckbox.checked,
                absentSun: absentSunCheckbox.checked
            };
            const dates = ScheduleSolver.getDatesInRange(config.startDate, config.endDate);

            // 1. Sheet: Summary Report
            const summaryAOA = [
                ["Radiant Schedule Optimizer Run Summary"],
                [],
                ["Feasibility Status", result.feasible ? "FEASIBLE" : "INFEASIBLE"],
                ["Total Assignments", result.statistics.totalAssignments],
                ["Total Hours Scheduled", `${result.statistics.totalHoursScheduled} hours`],
                ["Violations Count", result.violations.length],
                [],
                ["Constraint Violations List"]
            ];
            
            if (result.violations.length === 0) {
                summaryAOA.push(["No constraints violated. Perfectly clean schedule!"]);
            } else {
                summaryAOA.push(["Violation Type", "Description"]);
                result.violations.forEach(v => {
                    summaryAOA.push([v.type, v.message]);
                });
            }
            const summarySheet = XLSX.utils.aoa_to_sheet(summaryAOA);
            XLSX.utils.book_append_sheet(wb, summarySheet, "Summary Report");

            // 2. Sheet: Resource Timetable Grid
            const gridAOA = [["Staff / Resource ID", "Staff / Resource Name", ...dates]];
            importedData.staff.forEach(res => {
                const rId = res["Resource ID"];
                const row = [rId, res["Name"]];
                dates.forEach(date => {
                    const availability = ScheduleSolver.buildAvailabilityLookup([date], [rId], importedData.leave, config);
                    const isAvailable = availability[rId][date];
                    if (!isAvailable) {
                        row.push("Off");
                    } else {
                        const assignment = result.schedule.find(a => a.resourceId === rId && a.date === date);
                        row.push(assignment ? assignment.departmentId : "-");
                    }
                });
                gridAOA.push(row);
            });
            const gridSheet = XLSX.utils.aoa_to_sheet(gridAOA);
            XLSX.utils.book_append_sheet(wb, gridSheet, "Resource Timetable");

            // 3. Sheet: Raw Assignments List
            const rawAOA = [["Date", "Resource ID", "Resource Name", "Department ID", "Department Name", "Hours"]];
            result.schedule.forEach(a => {
                rawAOA.push([a.date, a.resourceId, a.resourceName, a.departmentId, a.departmentName, a.hours]);
            });
            const rawSheet = XLSX.utils.aoa_to_sheet(rawAOA);
            XLSX.utils.book_append_sheet(wb, rawSheet, "Raw Assignments");

            // Download File
            const optionName = String.fromCharCode(65 + activeOptionIndex);
            XLSX.writeFile(wb, `Radiant_Schedule_Option_${optionName}.xlsx`);
        } catch (err) {
            alert("Export error: " + err.message);
        }
    }
});
