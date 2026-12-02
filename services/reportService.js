// ==============================================================================
// Phase 8A: Task Export & Report Generation Service (CSV & PDF)
// File: services/reportService.js
// ==============================================================================

const PDFDocument = require('pdfkit');

const VALID_STATUSES = ['all', 'completed', 'pending', 'overdue'];
const VALID_PRIORITIES = ['all', 'high', 'medium', 'low'];
const MAX_REPORT_TASKS = 500;

function isValidDateKey(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const [y, m, d] = value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
    );
}

function getTodayDateKey() {
    return new Date().toISOString().slice(0, 10);
}

function parseReportFilters(query = {}) {
    const status = String(query.status || 'all').trim().toLowerCase();
    const priority = String(query.priority || 'all').trim().toLowerCase();
    const from = query.from ? String(query.from).trim() : '';
    const to = query.to ? String(query.to).trim() : '';
    const today = query.today ? String(query.today).trim() : getTodayDateKey();

    if (!VALID_STATUSES.includes(status)) {
        const err = new Error(`status must be one of: ${VALID_STATUSES.join(', ')}`);
        err.statusCode = 400;
        throw err;
    }
    if (!VALID_PRIORITIES.includes(priority)) {
        const err = new Error(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
        err.statusCode = 400;
        throw err;
    }
    if (from && !isValidDateKey(from)) {
        const err = new Error('from date must be a valid YYYY-MM-DD date');
        err.statusCode = 400;
        throw err;
    }
    if (to && !isValidDateKey(to)) {
        const err = new Error('to date must be a valid YYYY-MM-DD date');
        err.statusCode = 400;
        throw err;
    }
    if (from && to && from > to) {
        const err = new Error('from date cannot be later than to date');
        err.statusCode = 400;
        throw err;
    }
    if (!isValidDateKey(today)) {
        const err = new Error('today must be a valid YYYY-MM-DD date');
        err.statusCode = 400;
        throw err;
    }

    return { status, priority, from, to, today };
}

function isTaskOverdue(task, todayKey) {
    return Boolean(!task.completed && task.dueDate && task.dueDate < todayKey);
}

function getTaskStatusLabel(task, todayKey) {
    if (task.completed) return 'Completed';
    if (isTaskOverdue(task, todayKey)) return 'Overdue';
    return 'Pending';
}

function filterTasks(tasks, filters) {
    return tasks.filter((task) => {
        if (filters.priority !== 'all' && (task.priority || 'medium') !== filters.priority) {
            return false;
        }
        if (filters.from || filters.to) {
            const due = task.dueDate || '';
            if (!due) return false;
            if (filters.from && due < filters.from) return false;
            if (filters.to && due > filters.to) return false;
        }
        if (filters.status === 'completed' && !task.completed) return false;
        if (filters.status === 'pending' && task.completed) return false;
        if (filters.status === 'overdue' && !isTaskOverdue(task, filters.today)) return false;
        return true;
    });
}

function calculateReportStats(tasks, todayKey) {
    let completedTasks = 0;
    let pendingTasks = 0;
    let overdueTasks = 0;
    const priorityDistribution = { high: 0, medium: 0, low: 0 };

    for (const task of tasks) {
        if (task.completed) {
            completedTasks += 1;
        } else {
            pendingTasks += 1;
            if (isTaskOverdue(task, todayKey)) {
                overdueTasks += 1;
            }
        }
        const prio = task.priority || 'medium';
        if (Object.prototype.hasOwnProperty.call(priorityDistribution, prio)) {
            priorityDistribution[prio] += 1;
        } else {
            priorityDistribution.medium += 1;
        }
    }

    const totalTasks = tasks.length;
    const completionPercentage = totalTasks > 0
        ? Math.round((completedTasks / totalTasks) * 100)
        : 0;

    return {
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        completionPercentage,
        priorityDistribution
    };
}

function sanitizeCsvCell(value) {
    let str = value === null || value === undefined ? '' : String(value);
    str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Prevent spreadsheet formula injection (=, +, -, @, leading tab/CR)
    if (/^[\t ]*[=+\-@]/.test(str) || str.startsWith('\t')) {
        str = `'${str}`;
    }

    if (/[",\n']/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function formatCreatedDate(createdAt) {
    if (!createdAt) return '';
    const d = new Date(createdAt);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
}

function buildTasksCsv(tasks, todayKey) {
    const header = ['Title', 'Description', 'Priority', 'Due Date', 'Status', 'Created Date']
        .map(sanitizeCsvCell)
        .join(',');

    const rows = tasks.map((task) => {
        const cells = [
            task.title || '',
            task.description || '',
            (task.priority || 'medium').toUpperCase(),
            task.dueDate || '-',
            getTaskStatusLabel(task, todayKey),
            formatCreatedDate(task.createdAt) || '-'
        ];
        return cells.map(sanitizeCsvCell).join(',');
    });

    // Prefix UTF-8 BOM for clean Unicode handling in Excel
    return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

function buildTasksPdfBuffer({ userName, generatedAt, filters, stats, tasks, todayKey }) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: 'A4',
            margin: 42,
            bufferPages: true,
            info: {
                Title: 'TaskFlow Task Report',
                Author: 'TaskFlow'
            }
        });

        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const left = doc.page.margins.left;
        const bottomLimit = doc.page.height - doc.page.margins.bottom - 28;

        // Heading
        doc.font('Helvetica-Bold').fontSize(20).fillColor('#1e293b')
            .text('TaskFlow — Student Task Report', left, 42);
        doc.font('Helvetica').fontSize(10).fillColor('#475569')
            .text(`Prepared for: ${userName || 'Student'}`, left, 68)
            .text(`Generated on: ${generatedAt}`, left, 82);

        // Selected Filters
        const filterSummary = [
            `Status: ${filters.status.toUpperCase()}`,
            `Priority: ${filters.priority.toUpperCase()}`,
            `Due From: ${filters.from || 'Any'}`,
            `Due To: ${filters.to || 'Any'}`
        ].join('   |   ');

        doc.roundedRect(left, 102, pageWidth, 26, 4).fillAndStroke('#f1f5f9', '#cbd5e1');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#334155')
            .text(filterSummary, left + 10, 111, { width: pageWidth - 20 });

        // Statistics & Priority Breakdown
        const statsY = 140;
        doc.roundedRect(left, statsY, pageWidth, 56, 4).fillAndStroke('#f8fafc', '#e2e8f0');

        doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a')
            .text('Summary Statistics', left + 12, statsY + 10);
        doc.font('Helvetica').fontSize(9.5).fillColor('#334155')
            .text(
                `Total: ${stats.totalTasks}   |   Completed: ${stats.completedTasks}   |   Pending: ${stats.pendingTasks}   |   Overdue: ${stats.overdueTasks}   |   Completion: ${stats.completionPercentage}%`,
                left + 12,
                statsY + 26,
                { width: pageWidth - 24 }
            )
            .text(
                `Priority Breakdown — High: ${stats.priorityDistribution.high}   |   Medium: ${stats.priorityDistribution.medium}   |   Low: ${stats.priorityDistribution.low}`,
                left + 12,
                statsY + 40,
                { width: pageWidth - 24 }
            );

        // Table layout
        const cols = [
            { label: '#', x: left, width: 24 },
            { label: 'Task Title', x: left + 26, width: 220 },
            { label: 'Priority', x: left + 250, width: 64 },
            { label: 'Due Date', x: left + 318, width: 70 },
            { label: 'Status', x: left + 392, width: 64 },
            { label: 'Created', x: left + 458, width: 54 }
        ];

        const drawTableHeader = (yPos) => {
            doc.rect(left, yPos, pageWidth, 22).fill('#1e293b');
            doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
            for (const col of cols) {
                doc.text(col.label, col.x + 4, yPos + 6, { width: col.width - 6, ellipsis: true });
            }
            return yPos + 24;
        };

        let currentY = drawTableHeader(212);

        if (tasks.length === 0) {
            doc.roundedRect(left, currentY + 6, pageWidth, 40, 4).fillAndStroke('#f8fafc', '#e2e8f0');
            doc.font('Helvetica').fontSize(10).fillColor('#64748b')
                .text('No tasks match the selected filters.', left, currentY + 20, {
                    width: pageWidth,
                    align: 'center'
                });
        } else {
            tasks.forEach((task, idx) => {
                const titleText = String(task.title || 'Untitled Task');
                const titleHeight = doc.font('Helvetica').fontSize(9)
                    .heightOfString(titleText, { width: cols[1].width - 8 });
                const rowHeight = Math.max(22, Math.ceil(titleHeight) + 10);

                if (currentY + rowHeight > bottomLimit) {
                    doc.addPage();
                    currentY = drawTableHeader(doc.page.margins.top);
                }

                if (idx % 2 === 1) {
                    doc.rect(left, currentY, pageWidth, rowHeight).fill('#f8fafc');
                }

                const statusText = getTaskStatusLabel(task, todayKey);
                const priorityText = (task.priority || 'medium').toUpperCase();

                doc.font('Helvetica').fontSize(9).fillColor('#1e293b');
                doc.text(String(idx + 1), cols[0].x + 4, currentY + 6, { width: cols[0].width - 6 });
                doc.text(titleText, cols[1].x + 4, currentY + 6, { width: cols[1].width - 8 });
                doc.text(priorityText, cols[2].x + 4, currentY + 6, { width: cols[2].width - 6 });
                doc.text(task.dueDate || '-', cols[3].x + 4, currentY + 6, { width: cols[3].width - 6 });
                doc.text(statusText, cols[4].x + 4, currentY + 6, { width: cols[4].width - 6 });
                doc.text(formatCreatedDate(task.createdAt) || '-', cols[5].x + 4, currentY + 6, {
                    width: cols[5].width - 6
                });

                doc.moveTo(left, currentY + rowHeight)
                    .lineTo(left + pageWidth, currentY + rowHeight)
                    .strokeColor('#e2e8f0')
                    .lineWidth(0.5)
                    .stroke();

                currentY += rowHeight;
            });
        }

        // Stamp page numbers across all buffered pages
        const range = doc.bufferedPageRange();
        for (let i = 0; i < range.count; i++) {
            doc.switchToPage(range.start + i);
            doc.font('Helvetica').fontSize(8.5).fillColor('#64748b')
                .text(
                    `TaskFlow Report  |  Page ${i + 1} of ${range.count}`,
                    left,
                    doc.page.height - doc.page.margins.bottom - 14,
                    { width: pageWidth, align: 'center', lineBreak: false }
                );
        }

        doc.end();
    });
}

module.exports = {
    VALID_STATUSES,
    VALID_PRIORITIES,
    MAX_REPORT_TASKS,
    parseReportFilters,
    filterTasks,
    calculateReportStats,
    sanitizeCsvCell,
    buildTasksCsv,
    buildTasksPdfBuffer
};
