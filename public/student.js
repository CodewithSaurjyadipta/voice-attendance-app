// Student Portal JavaScript
class StudentPortal {
    constructor() {
        this.currentStudent = null;
        this.bindEvents();
        this.initializeFooter();
    }

    bindEvents() {
        document.getElementById('loadBtn').addEventListener('click', () => this.loadStudent());
        document.getElementById('studentIdInput').addEventListener('keyup', (e) => {
            if (e.key === 'Enter') this.loadStudent();
        });
    }

    async loadStudent() {
        const studentId = document.getElementById('studentIdInput').value.trim();
        if (!studentId || isNaN(studentId)) {
            alert('Please enter a valid numeric Student ID');
            return;
        }

        try {
            const summary = await this.fetchAPI(`/students/self/${studentId}/summary`);
            this.currentStudent = summary;
            this.displaySummary(summary);
            document.getElementById('studentSummary').style.display = 'block';
            this.ensureFooterPosition();
        } catch (error) {
            console.error('Load student error:', error);
            alert('Failed to load student data. Please check the Student ID and try again.');
            document.getElementById('studentSummary').style.display = 'none';
            this.ensureFooterPosition();
        }
    }

    displaySummary({ student, totals, attendance_rate, recent }) {
        document.getElementById('studentName').textContent = student.name;
        document.getElementById('studentMeta').textContent = `${student.class_name} • Roll ${student.roll_number}`;
        
        const rateBadge = document.getElementById('attendanceRateBadge');
        rateBadge.textContent = `${attendance_rate}%`;
        rateBadge.className = `badge ${attendance_rate >= 75 ? 'present' : 'absent'}`;
        
        document.getElementById('statTotal').textContent = totals.total || 0;
        document.getElementById('statPresent').textContent = totals.present || 0;
        document.getElementById('statAbsent').textContent = totals.absent || 0;
        
        this.populateRecordsTable(recent || []);
        this.ensureFooterPosition();
    }

    populateRecordsTable(records) {
        const tbody = document.querySelector('#recordsTable tbody');
        tbody.innerHTML = '';

        if (records.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #666;">No attendance records found</td></tr>';
            this.ensureFooterPosition();
            return;
        }

        records.forEach(record => {
            const row = document.createElement('tr');
            const date = new Date(record.recorded_at).toLocaleDateString();
            
            row.innerHTML = `
                <td>${date}</td>
                <td>${record.session_name || 'Unnamed Session'}</td>
                <td>${record.class_name}</td>
                <td><span class="badge ${record.status}">${record.status.charAt(0).toUpperCase() + record.status.slice(1)}</span></td>
                <td><button class="btn btn-outline btn-sm" onclick="portal.requestCorrection(${record.attendance_id}, '${record.status}')">
                    <i class="fas fa-edit"></i> Request Correction
                </button></td>
            `;
            tbody.appendChild(row);
        });
        this.ensureFooterPosition();
    }

    async requestCorrection(attendanceId, currentStatus) {
        const newStatus = currentStatus === 'present' ? 'absent' : 'present';
        const reason = prompt(`Request to change from '${currentStatus}' to '${newStatus}'.\n\nPlease provide a reason for this correction:`);
        
        if (!reason || reason.trim() === '') {
            alert('A reason is required for correction requests.');
            return;
        }

        try {
            await this.fetchAPI('/students/correction-requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    student_id: this.currentStudent.student.id,
                    attendance_id: attendanceId,
                    requested_status: newStatus,
                    reason: reason.trim()
                })
            });
            
            alert('✅ Correction request submitted successfully! An admin will review it soon.');
        } catch (error) {
            console.error('Correction request error:', error);
            alert('Failed to submit correction request. Please try again.');
        }
    }

    initializeFooter() {
        this.updateFooter();
        
        // Recompute on resize
        window.addEventListener('resize', () => {
            this.ensureFooterPosition();
        });
    }
    
    updateFooter() {
        // Set the exact requested text in the centered bottom area
        const copyTarget = document.querySelector('.footer-bottom .footer-bottom-content.center p');
        if (copyTarget) {
            copyTarget.textContent = '©AlgoBreakers. | 2025 | All rights reserved';
        }
        
        // Update footer build info for student portal (no-op if not present)
        const footerBuild = document.querySelector('.footer-build');
        if (footerBuild) {
            footerBuild.textContent = 'Student Portal';
        }
        
        this.ensureFooterPosition();
    }
    
    // Ensure footer always appears after "much" scrolling, even on empty content.
    ensureFooterPosition() {
        try {
            const app = document.querySelector('.app-container') || document.body;
            const footer = document.getElementById('footer');
            if (!footer || !app) return;

            let spacer = document.getElementById('footer-spacer');
            if (!spacer) {
                spacer = document.createElement('div');
                spacer.id = 'footer-spacer';
                spacer.style.width = '100%';
                spacer.style.height = '0px';
                spacer.style.pointerEvents = 'none';
                spacer.style.flexShrink = '0';
                app.insertBefore(spacer, footer);
            }

            spacer.style.height = '0px';

            const MIN_SCROLL_BEFORE_FOOTER = Math.max(1000, Math.round(window.innerHeight * 1.5));
            const docEl = document.documentElement;
            const currentScrollable = (docEl.scrollHeight - window.innerHeight);
            const neededExtra = Math.max(0, MIN_SCROLL_BEFORE_FOOTER - currentScrollable);
            spacer.style.height = neededExtra + 'px';
        } catch (e) {
            // Silent fail
        }
    }

    async fetchAPI(endpoint, options = {}) {
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        };

        const response = await fetch(endpoint, { ...defaultOptions, ...options });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json();
    }
}

// Initialize portal
const portal = new StudentPortal();

// Auto-load if student ID is in URL
const urlParams = new URLSearchParams(window.location.search);
const studentIdFromUrl = urlParams.get('id');
if (studentIdFromUrl) {
    document.getElementById('studentIdInput').value = studentIdFromUrl;
    portal.loadStudent();
}
