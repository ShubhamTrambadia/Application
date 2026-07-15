const SHIFT_HOURS = 8; // Default shift duration in hours

class ScheduleSolver {
    static generate(config, data) {
        const dates = this.getDatesInRange(config.startDate, config.endDate);
        if (dates.length === 0) {
            return { feasible: false, schedule: [], violations: ["Plan period has 0 days."] };
        }

        const staffIds = data.staff.map(s => s["Resource ID"]);
        const depts = data.departments;
        const deptIds = depts.map(d => d["Department ID"]);

        // Build availability lookup
        const availability = this.buildAvailabilityLookup(dates, staffIds, data.leave, config);
        
        // Build feasibility mapping lookup: { resourceId: Set of deptIds }
        const feasibility = this.buildFeasibilityLookup(staffIds, data.mappings);

        // Run local search optimizer (Simulated Annealing)
        const result = this.optimize(dates, data.staff, depts, availability, feasibility);

        return result;
    }

    // Generate date strings between start and end date
    static getDatesInRange(startStr, endStr) {
        const dates = [];
        const start = new Date(startStr);
        const end = new Date(endStr);
        
        if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return dates;

        const curr = new Date(start);
        while (curr <= end) {
            dates.push(curr.toISOString().split('T')[0]);
            curr.setDate(curr.getDate() + 1);
        }
        return dates;
    }

    // Determine availability per resource per day
    static buildAvailabilityLookup(dates, staffIds, leaveData, config) {
        const lookup = {};
        
        staffIds.forEach(id => {
            lookup[id] = {};
            dates.forEach(dateStr => {
                const dateObj = new Date(dateStr);
                const dayOfWeek = dateObj.getDay(); // 0 = Sunday, 6 = Saturday
                
                let isAbsent = false;
                if (config.absentSat && dayOfWeek === 6) isAbsent = true;
                if (config.absentSun && dayOfWeek === 0) isAbsent = true;
                
                lookup[id][dateStr] = !isAbsent; // true = Available, false = Absent
            });
        });

        // Apply explicit Leave list
        leaveData.forEach(row => {
            const resId = String(row["Resource ID"]).trim();
            const dateStr = String(row["Date"]).trim();
            const status = String(row["Status"]).trim().toLowerCase();

            if (lookup[resId] && lookup[resId][dateStr] !== undefined) {
                lookup[resId][dateStr] = (status === 'available');
            }
        });

        return lookup;
    }

    // Build resource mapping set
    static buildFeasibilityLookup(staffIds, mappings) {
        const lookup = {};
        staffIds.forEach(id => lookup[id] = new Set());

        mappings.forEach(row => {
            const resId = String(row["Resource ID"]).trim();
            const deptId = String(row["Department ID"]).trim();
            const feasible = String(row["Feasible (Yes/No)"]).trim().toLowerCase();

            if (lookup[resId] && feasible === 'yes') {
                lookup[resId].add(deptId);
            }
        });
        return lookup;
    }

    // Simulated Annealing local search
    static optimize(dates, staff, depts, availability, feasibility) {
        const staffIds = staff.map(s => s["Resource ID"]);
        const deptIds = depts.map(d => d["Department ID"]);

        // Helper to clone state
        const cloneState = (s) => {
            const copy = {};
            for (const r in s) {
                copy[r] = { ...s[r] };
            }
            return copy;
        };

        // 1. Initial State: Random valid assignments
        let currentState = {};
        staffIds.forEach(rId => {
            currentState[rId] = {};
            dates.forEach(date => {
                currentState[rId][date] = null; // Unassigned
            });
        });

        // Greedy initial populate to reduce early search space
        dates.forEach(date => {
            deptIds.forEach(deptId => {
                // Find an available and feasible resource
                const candidates = staffIds.filter(rId => availability[rId][date] && feasibility[rId].has(deptId));
                if (candidates.length > 0) {
                    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
                    if (currentState[chosen][date] === null) {
                        currentState[chosen][date] = deptId;
                    }
                }
            });
        });

        let currentCostObj = this.calculateCost(currentState, dates, staff, depts, availability, feasibility);
        let bestState = cloneState(currentState);
        let bestCostObj = currentCostObj;

        // Simulated Annealing Parameters
        let temp = 100.0;
        const coolingRate = 0.995;
        const minTemp = 0.01;
        const maxIterations = 20000;

        for (let iter = 0; iter < maxIterations && temp > minTemp; iter++) {
            // Tweak: change one random assignment
            const rId = staffIds[Math.floor(Math.random() * staffIds.length)];
            const date = dates[Math.floor(Math.random() * dates.length)];
            
            const originalVal = currentState[rId][date];
            
            // Gather possible choices (null or feasible departments)
            const choices = [null, ...Array.from(feasibility[rId])];
            const newVal = choices[Math.floor(Math.random() * choices.length)];

            if (newVal === originalVal) continue;

            // Apply tweak
            currentState[rId][date] = newVal;

            const nextCostObj = this.calculateCost(currentState, dates, staff, depts, availability, feasibility);

            // Metropolis acceptance criterion
            const delta = nextCostObj.cost - currentCostObj.cost;
            if (delta < 0 || Math.random() < Math.exp(-delta / temp)) {
                // Accept
                currentCostObj = nextCostObj;
                if (currentCostObj.cost < bestCostObj.cost) {
                    bestState = cloneState(currentState);
                    bestCostObj = currentCostObj;
                }
            } else {
                // Revert
                currentState[rId][date] = originalVal;
            }

            temp *= coolingRate;
        }

        // Return best found state and its statistics
        const finalSchedule = [];
        for (const rId in bestState) {
            for (const date in bestState[rId]) {
                const deptId = bestState[rId][date];
                if (deptId !== null) {
                    finalSchedule.push({
                        resourceId: rId,
                        resourceName: staff.find(s => s["Resource ID"] === rId)["Name"],
                        date: date,
                        departmentId: deptId,
                        departmentName: depts.find(d => d["Department ID"] === deptId)["Name"],
                        hours: SHIFT_HOURS
                    });
                }
            }
        }

        return {
            feasible: bestCostObj.cost === 0,
            schedule: finalSchedule,
            violations: bestCostObj.violations,
            statistics: this.calculateStatistics(bestState, dates, staff, depts)
        };
    }

    // Evaluate constraints and calculate cost score
    static calculateCost(state, dates, staff, depts, availability, feasibility) {
        let cost = 0;
        const violations = [];

        // Track totals
        const resourceHours = {};
        const resourceDays = {};
        const departmentHours = {};

        staff.forEach(s => {
            resourceHours[s["Resource ID"]] = 0;
            resourceDays[s["Resource ID"]] = 0;
        });

        depts.forEach(d => {
            departmentHours[d["Department ID"]] = 0;
        });

        // 1. Check daily constraints (Leave & Feasibility mapping)
        for (const rId in state) {
            for (const date in state[rId]) {
                const deptId = state[rId][date];
                if (deptId !== null) {
                    // Check availability
                    if (!availability[rId][date]) {
                        cost += 1000;
                        violations.push({
                            type: "Availability Violation",
                            message: `Resource '${rId}' is scheduled on date '${date}' but is marked as Absent.`
                        });
                    }

                    // Check feasibility mapping
                    if (!feasibility[rId].has(deptId)) {
                        cost += 1000;
                        violations.push({
                            type: "Mapping Violation",
                            message: `Resource '${rId}' is scheduled in Department '${deptId}' but is not feasible.`
                        });
                    }

                    resourceHours[rId] += SHIFT_HOURS;
                    resourceDays[rId] += 1;
                    departmentHours[deptId] += SHIFT_HOURS;
                }
            }
        }

        // 2. Check Resource Horizon limits
        staff.forEach(s => {
            const rId = s["Resource ID"];
            const hrs = resourceHours[rId];
            const dys = resourceDays[rId];

            const minHrs = Number(s["Min Hours"]);
            const maxHrs = Number(s["Max Hours"]);
            const minDys = Number(s["Min Days"]);
            const maxDys = Number(s["Max Days"]);

            if (hrs < minHrs) {
                cost += (minHrs - hrs) * 100;
                violations.push({
                    type: "Resource Min Hours",
                    message: `Resource '${rId}' ('${s["Name"]}') is scheduled for ${hrs} hrs, below minimum of ${minHrs} hrs.`
                });
            }
            if (hrs > maxHrs) {
                cost += (hrs - maxHrs) * 100;
                violations.push({
                    type: "Resource Max Hours",
                    message: `Resource '${rId}' ('${s["Name"]}') is scheduled for ${hrs} hrs, exceeding maximum of ${maxHrs} hrs.`
                });
            }

            if (dys < minDys) {
                cost += (minDys - dys) * 100;
                violations.push({
                    type: "Resource Min Days",
                    message: `Resource '${rId}' ('${s["Name"]}') is scheduled for ${dys} days, below minimum of ${minDys} days.`
                });
            }
            if (dys > maxDys) {
                cost += (dys - maxDys) * 100;
                violations.push({
                    type: "Resource Max Days",
                    message: `Resource '${rId}' ('${s["Name"]}') is scheduled for ${dys} days, exceeding maximum of ${maxDys} days.`
                });
            }
        });

        // 3. Check Department limits
        depts.forEach(d => {
            const deptId = d["Department ID"];
            const hrs = departmentHours[deptId];
            const minHrs = Number(d["Min Hours Required"]);
            const maxHrs = Number(d["Max Hours Required"]);

            if (hrs < minHrs) {
                cost += (minHrs - hrs) * 100;
                violations.push({
                    type: "Department Min Hours",
                    message: `Department '${deptId}' ('${d["Name"]}') has ${hrs} hrs total, below minimum required of ${minHrs} hrs.`
                });
            }
            if (hrs > maxHrs) {
                cost += (hrs - maxHrs) * 100;
                violations.push({
                    type: "Department Max Hours",
                    message: `Department '${deptId}' ('${d["Name"]}') has ${hrs} hrs total, exceeding maximum of ${maxHrs} hrs.`
                });
            }
        });

        return { cost, violations };
    }

    // Calculate aggregated utilization stats
    static calculateStatistics(state, dates, staff, depts) {
        const stats = {
            totalAssignments: 0,
            totalHoursScheduled: 0,
            resourceUtilization: [],
            departmentAllocation: []
        };

        const resourceHours = {};
        const departmentHours = {};

        staff.forEach(s => resourceHours[s["Resource ID"]] = 0);
        depts.forEach(d => departmentHours[d["Department ID"]] = 0);

        for (const rId in state) {
            for (const date in state[rId]) {
                const deptId = state[rId][date];
                if (deptId !== null) {
                    stats.totalAssignments++;
                    stats.totalHoursScheduled += SHIFT_HOURS;
                    resourceHours[rId] += SHIFT_HOURS;
                    departmentHours[deptId] += SHIFT_HOURS;
                }
            }
        }

        stats.resourceUtilization = staff.map(s => ({
            resourceId: s["Resource ID"],
            name: s["Name"],
            hoursScheduled: resourceHours[s["Resource ID"]],
            minHours: Number(s["Min Hours"]),
            maxHours: Number(s["Max Hours"])
        }));

        stats.departmentAllocation = depts.map(d => ({
            departmentId: d["Department ID"],
            name: d["Name"],
            hoursScheduled: departmentHours[d["Department ID"]],
            minHours: Number(d["Min Hours Required"]),
            maxHours: Number(d["Max Hours Required"])
        }));

        return stats;
    }
}

window.ScheduleSolver = ScheduleSolver;
