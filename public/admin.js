// Admin page client script
(function () {
  const state = {
    programs: [],
    teachers: [],
    courses: [],
    depts: [],
    attendance: [],
    sort: {
      programs: { key: 'department_name', dir: 'asc' },
      teachers: { key: 'name', dir: 'asc' },
      courses: { key: 'department_name', dir: 'asc' }
    }
  };

  function $(id) { return document.getElementById(id); }

  // Toast notification system - Safari compatible with traditional JS (globalized)
  // Use an existing global showToast if present (e.g., Safari override), otherwise define a safe fallback.
  (function initializeToastGlobal() {
    var showToast;
    if (typeof window.showToast === 'function') {
      showToast = window.showToast; // use Safari override
    } else {
      window.showToast = function (message, type) {
        try { console.log('showToast called:', message, type); } catch (_) { }
        if (!type) type = 'info';
        var toastContainer = document.getElementById('toast-container');
        if (!toastContainer) {
          toastContainer = document.createElement('div');
          toastContainer.id = 'toast-container';
          toastContainer.className = 'toast-container';
          toastContainer.style.position = 'fixed';
          toastContainer.style.top = '20px';
          toastContainer.style.right = '20px';
          toastContainer.style.zIndex = '20000';
          toastContainer.style.maxWidth = '400px';
          toastContainer.style.pointerEvents = 'none';
          document.body.appendChild(toastContainer);
        }

        var toast = document.createElement('div');
        toast.className = 'toast toast-' + type;
        toast.style.pointerEvents = 'auto';

        var iconMap = { 'success': 'fas fa-check-circle', 'error': 'fas fa-exclamation-triangle', 'warning': 'fas fa-exclamation-circle', 'info': 'fas fa-info-circle' };
        var icon = iconMap[type] || iconMap['info'];

        var toastContent = document.createElement('div');
        toastContent.className = 'toast-content';
        toastContent.style.display = 'flex';
        toastContent.style.alignItems = 'flex-start';
        toastContent.style.gap = '0.75rem';
        toastContent.style.padding = '1rem 1.25rem';

        var iconEl = document.createElement('i');
        iconEl.className = icon;
        iconEl.style.fontSize = '1.25rem';
        iconEl.style.marginTop = '0.125rem';
        iconEl.style.flexShrink = '0';

        var messageEl = document.createElement('span');
        messageEl.className = 'toast-message';
        messageEl.style.flex = '1';
        messageEl.style.fontSize = '0.85rem';
        messageEl.style.lineHeight = '1.4';
        messageEl.textContent = message;

        var closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.innerHTML = '\u00D7';
        closeBtn.style.background = 'none';
        closeBtn.style.border = 'none';
        closeBtn.style.fontSize = '1.25rem';
        closeBtn.style.cursor = 'pointer';
        closeBtn.style.padding = '0.25rem';
        closeBtn.style.marginLeft = '0.5rem';
        closeBtn.style.flexShrink = '0';

        var closeHandler = function () { if (toast.parentNode) toast.parentNode.removeChild(toast); };
        closeBtn.addEventListener('click', closeHandler);
        closeBtn.onclick = closeHandler;

        toastContent.appendChild(iconEl);
        toastContent.appendChild(messageEl);
        toastContent.appendChild(closeBtn);
        toast.appendChild(toastContent);

        toast.style.position = 'relative';
        toast.style.width = '100%';
        toast.style.minWidth = '300px';
        toast.style.background = 'rgba(255, 255, 255, 0.98)';
        toast.style.borderRadius = '12px';
        toast.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.2)';
        toast.style.border = '1px solid rgba(255, 255, 255, 0.3)';
        toast.style.marginBottom = '0.75rem';
        toast.style.overflow = 'hidden';
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        toast.style.transition = 'all 0.3s ease';

        var borderColors = { 'success': '#10b981', 'error': '#ef4444', 'warning': '#f59e0b', 'info': '#3b82f6' };
        var borderColor = borderColors[type] || borderColors['info'];
        toast.style.borderTop = '4px solid ' + borderColor;

        var iconColors = { 'success': '#10b981', 'error': '#ef4444', 'warning': '#f59e0b', 'info': '#3b82f6' };
        var iconColor = iconColors[type] || iconColors['info'];
        iconEl.style.color = iconColor;

        toastContainer.appendChild(toast);

        setTimeout(function () { toast.style.opacity = '1'; toast.style.transform = 'translateX(0)'; }, 50);
        setTimeout(function () {
          if (toast.parentNode) {
            toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)';
            setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 300);
          }
        }, 10000);
      };
      showToast = window.showToast;
    }

    // Expose local alias bound to the global function to ensure consistent behavior
    try { window.showToast = window.showToast || showToast; } catch (_) { }
  })();

  // Local alias to global toast for internal calls
  var showToast = (function () { try { return window.showToast; } catch (_) { return function () { }; } })();

  // Footer positioning utility for admin page
  // Ensures the footer always appears after "much" scrolling.
  // If content is short, we insert a spacer before the footer to create extra scroll distance.
  // Ensure the footer always appears after "much" scrolling.
  // If content is short, insert a spacer before the footer to create extra scroll distance.
  function ensureFooterPosition() {
    try {
      const app = document.querySelector('.app-container');
      const footer = document.querySelector('footer.footer');
      if (!app || !footer) return;

      // Create spacer node just before the footer if missing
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

      // Reset height to measure true content height
      spacer.style.height = '0px';

      // Define what "much scroll" means
      const MIN_SCROLL_BEFORE_FOOTER = Math.max(1000, Math.round(window.innerHeight * 1.5));

      // Current available scroll distance
      const docEl = document.documentElement;
      const currentScrollable = (docEl.scrollHeight - window.innerHeight);

      // If current scrollable area is less than required, grow the spacer
      const neededExtra = Math.max(0, MIN_SCROLL_BEFORE_FOOTER - currentScrollable);
      spacer.style.height = neededExtra + 'px';
    } catch (e) {
      // Swallow errors to avoid breaking the UI
      try { console.warn('ensureFooterPosition warning:', e?.message || e); } catch (_) { }
    }
  }

  // Update footer information
  function updateFooter() {
    const copyTarget = document.querySelector('.footer-bottom .footer-bottom-content.center p');
    if (copyTarget) {
      copyTarget.textContent = '©AlgoBreakers. | 2025 | All rights reserved';
    }

    const footerBuild = document.querySelector('.footer-build');
    if (footerBuild) {
      footerBuild.textContent = 'Admin Console';
    }

    ensureFooterPosition();
  }

  function sortBy(arr, key, dir) {
    const m = dir === 'desc' ? -1 : 1;
    return [...arr].sort((a, b) => {
      const av = (a[key] ?? '').toString().toLowerCase();
      const bv = (b[key] ?? '').toString().toLowerCase();
      if (av < bv) return -1 * m; if (av > bv) return 1 * m; return 0;
    });
  }

  function renderPrograms() {
    const term = $("programSearch").value || '';
    const sorted = sortBy(state.programs, state.sort.programs.key, state.sort.programs.dir);
    const filtered = sorted.filter(p => `${p.department_name} ${p.program_name}`.toLowerCase().includes(term.toLowerCase()));
    const tbody = $("programsBody");
    tbody.innerHTML = '';
    if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#666;padding:1rem">No programs</td></tr>'; setTimeout(ensureFooterPosition, 0); return; }
    filtered.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${p.department_name}</td><td>${p.program_name}</td><td>${p.courses_count}</td><td>${p.students_count}</td>
        <td><button class=\"btn btn-outline btn-sm btn-danger\" data-del-program=\"${p.id}\"><i class=\"fas fa-trash\"></i> Delete</button></td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-del-program]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-program');
        if (!confirm('Delete this program? Courses under it will be removed as well.')) return;
        await fetch(`/admin/programs/${id}`, { method: 'DELETE' });
        await reloadPrograms();
      });
    });
    setTimeout(ensureFooterPosition, 0);
  }

  async function reloadPrograms() {
    const res = await fetch('/admin/programs/all');
    const progs = await res.json();
    state.programs = Array.isArray(progs) ? progs : [];
    renderPrograms();
  }

  async function addProgramQuick() {
    const deptName = $("quickProgramDept").value;
    const name = $("quickProgramName").value.trim();
    if (!deptName || !name) { showToast('Select department and program name', 'warning'); return; }
    const dept = state.depts.find(d => d.name === deptName);
    if (!dept) { showToast('Invalid department', 'error'); return; }
    try {
      await fetch('/admin/programs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ department_id: dept.id, name }) });
      $("quickProgramName").value = '';
      await reloadPrograms();
      showToast(`Program '${name}' added successfully`, 'success');
    } catch (error) {
      showToast('Failed to add program', 'error');
    }
  }

  function renderTeachers() {
    const term = $("teacherSearch").value || '';
    const sorted = sortBy(state.teachers, state.sort.teachers.key, state.sort.teachers.dir);
    const filtered = sorted.filter(t => `${t.id} ${t.name} ${t.email || ''} ${t.department || ''} ${t.subject || ''} ${t.role}`.toLowerCase().includes(term.toLowerCase()));
    const tbody = $("teachersBody");
    tbody.innerHTML = '';
    if (filtered.length === 0) { tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#666;padding:1rem">No teachers</td></tr>'; setTimeout(ensureFooterPosition, 0); return; }
    filtered.forEach(t => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${t.id}</td>
        <td>${t.name}</td>
        <td>${t.email || '-'}</td>
        <td>${t.department || '-'}</td>
        <td>${t.subject || '-'}</td>
        <td>${t.role}</td>
        <td>${t.sessions_count}</td>
        <td>${t.attendance_records}</td>
        <td>
          ${t.id !== 'admin' ? `<button class=\"btn btn-outline btn-sm\" data-edit-teacher=\"${t.id}\"><i class=\"fas fa-edit\"></i></button>
          <button class=\"btn btn-outline btn-sm btn-danger\" data-del-teacher=\"${t.id}\" style=\"margin-left:0.25rem\"><i class=\"fas fa-trash\"></i></button>` : ''}
        </td>
      `;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-del-teacher]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-teacher');
        if (!confirm('Delete teacher ' + id + '?')) return;
        await fetch('/teachers/' + id, { method: 'DELETE' });
        await reloadTeachers();
      });
    });
    tbody.querySelectorAll('[data-edit-teacher]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-teacher');
        const name = prompt('Name:');
        const email = prompt('Email:');
        const phone = prompt('Phone:');
        const department = prompt('Department:');
        const subject = prompt('Subject:');
        await fetch('/profile/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, phone, department, subject }) });
        await reloadTeachers();
      });
    });
    setTimeout(ensureFooterPosition, 0);
  }

  async function reloadTeachers() {
    const res = await fetch('/admin/teachers/overview');
    const teachers = await res.json();
    state.teachers = Array.isArray(teachers) ? teachers : [];
    renderTeachers();
  }

  async function addTeacherQuick() {
    const id = $("quickTeacherId").value.trim();
    const name = $("quickTeacherName").value.trim();
    const password = $("quickTeacherPassword").value.trim();
    const email = $("quickTeacherEmail").value.trim();
    const phone = $("quickTeacherPhone").value.trim();
    const department = $("quickTeacherDept").value.trim();
    const subject = $("quickTeacherSubject").value.trim();
    if (!id || !name || !password) { showToast('ID, Name, Password required', 'warning'); return; }
    try {
      await fetch('/teachers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, name, password, email, phone, department, subject, role: 'teacher' }) });
      ["quickTeacherId", "quickTeacherName", "quickTeacherPassword", "quickTeacherEmail", "quickTeacherPhone", "quickTeacherDept", "quickTeacherSubject"].forEach(x => $(x).value = '');
      await reloadTeachers();
      showToast(`Teacher '${name}' added successfully`, 'success');
    } catch (error) {
      showToast('Failed to add teacher', 'error');
    }
  }

  // Clear all academic data
  async function clearAcademicData() {
    // Prevent concurrent clears and duplicate prompts
    if (window.__clearAcademicBusy) return;
    window.__clearAcademicBusy = true;
    try {
      if (!confirm('WARNING: This will permanently delete ALL departments, programs, courses, and teacher-course mappings. This action cannot be undone. Are you sure?')) {
        return;
      }

      try {
        showToast('Clearing academic data...', 'info');
        const response = await fetch('/admin/clear-academic-data', { method: 'POST' });
        const result = await response.json();

        if (response.ok) {
          showToast(result.message, 'success');
          // Reload all data
          await loadDepartments();
          await reloadPrograms();
          await reloadCourses();
          await loadOverviewStats();
        } else {
          showToast(result.error || 'Failed to clear academic data', 'error');
        }
      } catch (error) {
        showToast('Failed to clear academic data: ' + error.message, 'error');
      }
    } finally {
      window.__clearAcademicBusy = false;
    }
  }

  // View all students
  async function viewAllStudents() {
    try {
      showToast('Loading all students...', 'info');
      const response = await fetch('/admin/students/all');
      const students = await response.json();

      if (response.ok && Array.isArray(students)) {
        showToast(`Loaded ${students.length} students`, 'success');
        showStudentsModal(students);
      } else {
        showToast('Failed to load students', 'error');
      }
    } catch (error) {
      showToast('Error loading students: ' + error.message, 'error');
    }
  }

  // Show students in a modal
  function showStudentsModal(students) {
    // Create modal if it doesn't exist
    let modal = document.getElementById('studentsModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'studentsModal';
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-content" style="max-width: 95vw; width: 1400px;">
          <div class="modal-header">
            <h3><i class="fas fa-users"></i> All Students (${students.length})</h3>
            <button class="modal-close" onclick="document.getElementById('studentsModal').classList.remove('active')">&times;</button>
          </div>
          <div class="modal-body">
            <div class="table-container" style="max-height: 70vh; overflow-y: auto; overflow-x: auto;">
              <table class="analytics-table" style="font-size: 0.85em; white-space: nowrap;">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Name</th>
                    <th>Enrollment No.</th>
                    <th>Registration No.</th>
                    <th>Email</th>
                    <th>Class</th>
                    <th>Department</th>
                    <th>Program</th>
                    <th>Semester</th>
                  </tr>
                </thead>
                <tbody id="studentsModalBody"></tbody>
              </table>
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" onclick="document.getElementById('studentsModal').classList.remove('active')">Close</button>
            <button class="btn btn-primary" onclick="exportStudentsCSV()"><i class="fas fa-download"></i> Export CSV</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    // Populate table
    const tbody = document.getElementById('studentsModalBody');
    tbody.innerHTML = '';

    students.forEach(student => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${student.roll_number}</td>
        <td>${student.name}</td>
        <td>${student.enrollment_number || '-'}</td>
        <td>${student.registration_number || '-'}</td>
        <td>${student.email || '-'}</td>
        <td>${student.class_name || '-'}</td>
        <td>${student.department_name || '-'}</td>
        <td>${student.program_name || '-'}</td>
        <td>${student.semester || '-'}</td>
      `;
      tbody.appendChild(tr);
    });

    // Show modal
    modal.classList.add('active');

    // Store students data for export
    window.currentStudentsData = students;
  }

  // Export students to CSV
  window.exportStudentsCSV = function () {
    if (!window.currentStudentsData) return;
    const headers = [
      { key: 'roll_number', label: 'Roll Number' },
      { key: 'name', label: 'Student Name' },
      { key: 'enrollment_number', label: 'Enrollment Number' },
      { key: 'registration_number', label: 'Registration Number' },
      { key: 'email', label: 'Email' },
      { key: 'class_name', label: 'Class' },
      { key: 'department_name', label: 'Department' },
      { key: 'program_name', label: 'Program' },
      { key: 'semester', label: 'Semester' }
    ];
    download('all-students.csv', toCSV(window.currentStudentsData, headers));
  };

  // Load departments
  async function loadDepartments() {
    try {
      const deptRes = await fetch('/admin/departments');
      const depts = await deptRes.json();
      state.depts = Array.isArray(depts) ? depts : [];

      // Update selects with new data
      populateSelect('adminUMProgramDept', state.depts, 'name', 'name', 'Select department...');
      populateSelect('adminUMCourseDept', state.depts, 'name', 'name', 'Select department...');
      populateSelect('mapUMDept', state.depts, 'name', 'name', 'Dept');
      populateSelect('teacherUMDept', state.depts, 'name', 'name', 'Dept');
      populateSelect('quickProgramDept', state.depts, 'name', 'name', 'Select Dept');
      populateSelect('quickCourseDept', state.depts, 'name', 'name', 'Dept');
      populateSelect('coursesDeptFilter', state.depts, 'name', 'name', 'All Depts');
    } catch (error) {
      console.error('Load departments error:', error);
      showToast('Failed to reload departments', 'error');
    }
  }

  // Load overview stats
  async function loadOverviewStats() {
    try {
      const statsRes = await fetch('/admin/stats');
      const stats = await statsRes.json();

      if (statsRes.ok) {
        $("statDepartments").textContent = stats.departments ?? 0;
        $("statPrograms").textContent = stats.programs ?? 0;
        $("statCourses").textContent = stats.courses ?? 0;
        $("statTeachers").textContent = stats.teachers ?? 0;
        $("statStudents").textContent = stats.students ?? 0;
      }
    } catch (error) {
      console.error('Load overview stats error:', error);
      showToast('Failed to reload stats', 'error');
    }
  }

  function renderCourses() {
    const term = ($("courseSearch").value || '').toLowerCase();
    const dept = $("coursesDeptFilter").value || '';
    const prog = $("coursesProgramFilter").value || '';
    const sem = $("coursesSemesterFilter").value || '';
    let rows = sortBy(state.courses, state.sort.courses.key, state.sort.courses.dir);
    rows = rows.filter(c =>
      (!dept || c.department_name == dept) &&
      (!prog || c.program_name == prog) &&
      (!sem || String(c.semester) == String(sem)) &&
      (`${c.department_name} ${c.program_name} ${c.course_name}`.toLowerCase().includes(term))
    );
    const tbody = $("coursesBody");
    tbody.innerHTML = '';
    if (rows.length === 0) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#666;padding:1rem">No courses</td></tr>'; setTimeout(ensureFooterPosition, 0); return; }
    rows.forEach(c => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${c.department_name}</td><td>${c.program_name}</td><td>${c.semester}</td><td>${c.course_name}</td><td>${c.teachers_count}</td>
        <td>
          <button class=\"btn btn-outline btn-sm\" data-select-course=\"${c.id}\"><i class=\"fas fa-eye\"></i></button>
          <button class=\"btn btn-outline btn-sm btn-danger\" data-del-course=\"${c.id}\" style=\"margin-left:0.25rem\"><i class=\"fas fa-trash\"></i></button>
        </td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-del-course]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-course');
        if (!confirm('Delete course?')) return;
        await fetch('/admin/courses/' + id, { method: 'DELETE' });
        await reloadCourses();
      });
    });
    tbody.querySelectorAll('[data-select-course]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.getAttribute('data-select-course'));
        await selectCourse(id);
      });
    });
    setTimeout(ensureFooterPosition, 0);
  }

  async function reloadCourses() {
    const res = await fetch('/admin/courses/all');
    const courses = await res.json();
    state.courses = Array.isArray(courses) ? courses : [];
    renderCourses();
  }

  // Attendance rendering and loading
  function renderAttendance() {
    const tbody = $("attendanceBody");
    if (!tbody) { setTimeout(ensureFooterPosition, 0); return; }
    const term = ($("attSearch")?.value || '').toLowerCase();
    const status = $("attStatusFilter")?.value || '';
    const from = $("attFrom")?.value ? new Date($("attFrom").value) : null;
    const to = $("attTo")?.value ? new Date($("attTo").value) : null;

    let rows = [...(state.attendance || [])];
    rows = rows.filter(r => {
      const hay = `${r.student_name || ''} ${r.class_name || ''} ${r.session_name || ''} ${r.roll_number || ''}`.toLowerCase();
      if (term && !hay.includes(term)) return false;
      if (status && r.status !== status) return false;
      if ((from || to) && r.recorded_at) {
        const d = new Date(r.recorded_at);
        if (from && d < from) return false;
        if (to) { const dt = new Date(to); dt.setDate(dt.getDate() + 1); if (d >= dt) return false; }
      }
      return true;
    });

    tbody.innerHTML = '';
    if (rows.length === 0) { tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#666;padding:1rem">No attendance records</td></tr>'; setTimeout(ensureFooterPosition, 0); return; }

    rows.forEach(r => {
      const tr = document.createElement('tr');
      const dateStr = r.recorded_at ? new Date(r.recorded_at).toLocaleString() : '';
      tr.innerHTML = `
        <td>${dateStr}</td>
        <td>${r.class_name || '-'}</td>
        <td>${r.session_name || '-'}</td>
        <td>${r.roll_number}</td>
        <td>${r.student_name || '-'}</td>
        <td><span class="status-badge ${r.status === 'present' ? 'excellent' : 'poor'}">${r.status}</span></td>
        <td>
          <button class=\"btn btn-outline btn-sm\" data-toggle-att=\"${r.id}\" data-next=\"${r.status === 'present' ? 'absent' : 'present'}\">Toggle</button>
          <button class=\"btn btn-outline btn-sm btn-danger\" data-del-att=\"${r.id}\" style=\"margin-left:0.25rem\"><i class=\"fas fa-trash\"></i></button>
        </td>`;
      tbody.appendChild(tr);
    });

    // Wire actions
    tbody.querySelectorAll('[data-toggle-att]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.getAttribute('data-toggle-att'));
        const next = btn.getAttribute('data-next');
        try {
          await fetch('/attendance/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }) });
          await reloadAttendance();
        } catch (e) { alert('Failed to update'); }
      });
    });
    tbody.querySelectorAll('[data-del-att]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.getAttribute('data-del-att'));
        if (!confirm('Delete this attendance record?')) return;
        try { await fetch('/attendance/' + id, { method: 'DELETE' }); await reloadAttendance(); } catch (e) { alert('Failed to delete'); }
      });
    });
    setTimeout(ensureFooterPosition, 0);
  }

  async function reloadAttendance() {
    try {
      const res = await fetch('/records');
      const rows = await res.json();
      state.attendance = Array.isArray(rows) ? rows : [];
      renderAttendance();
    } catch (e) { console.warn('Attendance load failed', e); }
  }

  async function addCourseQuick() {
    const deptName = $("quickCourseDept").value;
    const progName = $("quickCourseProgram").value;
    const semester = $("quickCourseSemester").value;
    const name = $("quickCourseName").value.trim();
    if (!deptName || !progName || !semester || !name) { alert('Select dept, program, semester and name'); return; }
    const program = state.programs.find(p => p.program_name === progName && p.department_name === deptName);
    if (!program) { alert('Invalid program'); return; }
    await fetch('/admin/courses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ program_id: program.id, semester: parseInt(semester), name }) });
    $("quickCourseName").value = '';
    await reloadCourses();
  }

  async function selectCourse(courseId) {
    const course = state.courses.find(c => c.id == courseId);
    if (!course) return;
    $("selectedCourseLabel").textContent = `${course.department_name} • ${course.program_name} • Sem ${course.semester} • ${course.course_name}`;
    // load mappings
    const res = await fetch(`/admin/course-teachers?course_id=${courseId}`);
    const mappings = await res.json();
    const list = $("courseTeachersList"); list.innerHTML = '';
    (mappings || []).forEach(m => {
      const tag = document.createElement('div');
      tag.style.cssText = 'padding:0.3rem 0.5rem;border:1px solid #cbd5e0;border-radius:9999px;display:flex;align-items:center;gap:0.4rem;';
      tag.innerHTML = `<span>${m.teacher_id} — ${m.teacher_name}</span><button class=\"btn btn-outline btn-sm btn-danger\" data-unmap=\"${m.teacher_id}\"><i class=\"fas fa-times\"></i></button>`;
      tag.querySelector('[data-unmap]')?.addEventListener('click', async () => {
        await fetch(`/admin/course-teachers?course_id=${courseId}&teacher_id=${m.teacher_id}`, { method: 'DELETE' });
        await selectCourse(courseId);
        await reloadCourses();
      });
      list.appendChild(tag);
    });
    $("mapTeacherBtn").onclick = async () => {
      const teacher_id = $("mapTeacherId").value.trim();
      const teacher_name = $("mapTeacherName").value.trim();
      if (!teacher_id || !teacher_name) { alert('Enter teacher ID and name'); return; }
      await fetch('/admin/add-teacher-to-course', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teacher_id, teacher_name, course_id: courseId }) });
      $("mapTeacherId").value = ''; $("mapTeacherName").value = '';
      await selectCourse(courseId);
      await reloadCourses();
    };
  }

  function attachSort(tableId, stateKey) {
    document.querySelectorAll(`#${tableId} thead th`).forEach(th => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (!key) return;
        const s = state.sort[stateKey];
        if (s.key === key) { s.dir = s.dir === 'asc' ? 'desc' : 'asc'; }
        else { s.key = key; s.dir = 'asc'; }
        if (stateKey === 'programs') renderPrograms();
        else renderTeachers();
      });
    });
  }

  function toCSV(rows, headers) {
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = headers.map(h => esc(h.label)).join(',');
    const body = rows.map(r => headers.map(h => esc(r[h.key])).join(',')).join('\n');
    return head + '\n' + body;
  }

  function download(filename, text) {
    const blob = new Blob([text], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  }

  function populateSelect(id, items, valueKey, labelKey, placeholder) {
    const sel = $(id); if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '';
    if (placeholder) { const opt = document.createElement('option'); opt.value = ''; opt.textContent = placeholder; sel.appendChild(opt); }
    (items || []).forEach(it => { const o = document.createElement('option'); o.value = it[valueKey]; o.textContent = it[labelKey]; sel.appendChild(o); });
    if ([...sel.options].some(o => o.value === current)) sel.value = current;
  }

  function switchSection(section) {
    const sections = ['overview', 'university', 'programs', 'teachers', 'courses', 'attendance'];
    sections.forEach(s => {
      const map = {
        overview: 'adminOverviewSection',
        university: 'adminUniversitySection',
        programs: 'adminProgramsSection',
        teachers: 'adminTeachersSection',
        courses: 'adminCoursesSection',
        attendance: 'adminAttendanceSection'
      };
      const el = $(map[s]);
      if (!el) return; el.style.display = (s === section ? 'block' : 'none'); el.classList.toggle('active', s === section);
    });
    document.querySelectorAll('[data-admin-section]').forEach(node => node.classList.toggle('active', node.getAttribute('data-admin-section') === section));
    setTimeout(ensureFooterPosition, 0);
  }

  async function init() {
    try {
      console.log('=== ADMIN INIT STARTING ===');
      console.log('User Agent:', navigator.userAgent);
      console.log('DOM ready state:', document.readyState);
      console.log('Is Safari:', /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent));

      // Wait a bit for Safari to fully load DOM
      await new Promise(resolve => setTimeout(resolve, 100));

      // Check if key buttons exist early
      const clearBtn = document.getElementById('clearAcademicDataBtn');
      const viewBtn = document.getElementById('viewAllStudentsBtnUM');
      console.log('Early button check - Clear button:', clearBtn ? 'found' : 'NOT FOUND');
      console.log('Early button check - View button:', viewBtn ? 'found' : 'NOT FOUND');

      if (clearBtn) {
        console.log('Clear button element:', clearBtn);
        console.log('Clear button onclick:', clearBtn.onclick);
        console.log('Clear button disabled:', clearBtn.disabled);
      }

      if (viewBtn) {
        console.log('View button element:', viewBtn);
        console.log('View button onclick:', viewBtn.onclick);
        console.log('View button disabled:', viewBtn.disabled);
      }

      const [statsRes, deptRes, progRes, teachRes, courseRes, recordsRes] = await Promise.all([
        fetch('/admin/stats'),
        fetch('/admin/departments'),
        fetch('/admin/programs/all'),
        fetch('/admin/teachers/overview'),
        fetch('/admin/courses/all'),
        fetch('/records')
      ]);
      const stats = await statsRes.json();
      const depts = await deptRes.json();
      const progs = await progRes.json();
      const teachers = await teachRes.json();
      const courses = await courseRes.json();
      const records = await recordsRes.json();

      state.depts = Array.isArray(depts) ? depts : [];
      state.programs = Array.isArray(progs) ? progs : [];
      state.teachers = Array.isArray(teachers) ? teachers : [];
      state.courses = Array.isArray(courses) ? courses : [];
      state.attendance = Array.isArray(records) ? records : [];

      console.log('Admin state loaded:');
      console.log('- Departments:', state.depts);
      console.log('- Programs:', state.programs);
      console.log('- Courses:', state.courses);

      // Stats
      $("statDepartments").textContent = stats.departments ?? 0;
      $("statPrograms").textContent = stats.programs ?? 0;
      $("statCourses").textContent = stats.courses ?? 0;
      $("statTeachers").textContent = stats.teachers ?? 0;
      $("statStudents").textContent = stats.students ?? 0;

      // Render tables
      renderPrograms();
      renderTeachers();
      renderCourses();

      // Sorting
      attachSort('programsTable', 'programs');
      attachSort('teachersTable', 'teachers');
      attachSort('coursesTable', 'courses');

      // Quick add selects
      populateSelect('quickProgramDept', state.depts, 'name', 'name', 'Select Dept');
      populateSelect('quickCourseDept', state.depts, 'name', 'name', 'Dept');

      // University Mgmt selects
      populateSelect('adminUMProgramDept', state.depts, 'name', 'name', 'Select department...');
      populateSelect('adminUMCourseDept', state.depts, 'name', 'name', 'Select department...');
      populateSelect('mapUMDept', state.depts, 'name', 'name', 'Dept');
      populateSelect('teacherUMDept', state.depts, 'name', 'name', 'Dept');

      // Searches
      $("programSearch").addEventListener('input', renderPrograms);
      $("teacherSearch").addEventListener('input', renderTeachers);
      $("courseSearch").addEventListener('input', renderCourses);

      // Add buttons
      // Add event listeners with proper element checks for Safari compatibility
      const addProgramBtn = $("addProgramBtn");
      if (addProgramBtn) addProgramBtn.addEventListener('click', addProgramQuick);

      const addCourseBtn = $("addCourseBtn");
      if (addCourseBtn) addCourseBtn.addEventListener('click', addCourseQuick);

      const addTeacherQuickBtn = $("addTeacherQuickBtn");
      if (addTeacherQuickBtn) addTeacherQuickBtn.addEventListener('click', addTeacherQuick);

      // Safari-compatible event listener attachment
      const clearAcademicDataBtn = $("clearAcademicDataBtn");
      if (clearAcademicDataBtn && !(clearAcademicDataBtn.dataset.bound === '1' || clearAcademicDataBtn.dataset.safariBound === '1')) {
        console.log('Clear Academic Data button found, attaching listener');

        const clearHandler = function (e) {
          console.log('Clear Academic Data clicked - event:', e);
          if (e && e.preventDefault) e.preventDefault();
          if (e && e.stopPropagation) e.stopPropagation();
          console.log('Calling clearAcademicData function...');
          clearAcademicData();
          return false;
        };

        // Attach exactly once
        clearAcademicDataBtn.addEventListener('click', clearHandler, false);
        clearAcademicDataBtn.dataset.bound = '1';
        console.log('Clear button listener attached');
      } else if (!clearAcademicDataBtn) {
        console.warn('Clear Academic Data button not found');
      }

      const viewAllStudentsBtnUM = $("viewAllStudentsBtnUM");
      if (viewAllStudentsBtnUM && !(viewAllStudentsBtnUM.dataset.bound === '1' || viewAllStudentsBtnUM.dataset.safariBound === '1')) {
        console.log('View All Students button found, attaching listener');

        const viewHandler = function (e) {
          console.log('View All Students clicked - event:', e);
          if (e && e.preventDefault) e.preventDefault();
          if (e && e.stopPropagation) e.stopPropagation();
          console.log('Calling viewAllStudents function...');
          viewAllStudents();
          return false;
        };

        // Attach exactly once
        viewAllStudentsBtnUM.addEventListener('click', viewHandler, false);
        viewAllStudentsBtnUM.dataset.bound = '1';
        console.log('View button listener attached');
      } else if (!viewAllStudentsBtnUM) {
        console.warn('View All Students button not found');
      }

      // University Mgmt actions
      const createUMDeptBtn = $("createUMDeptBtn");
      if (createUMDeptBtn && !((createUMDeptBtn.dataset.bound === '1') || (createUMDeptBtn.dataset.safariBound === '1'))) {
        createUMDeptBtn.addEventListener('click', async () => {
          if (createUMDeptBtn.dataset.busy === '1') return; // in-flight guard
          const name = $("adminUMDeptName").value.trim();
          if (!name) { showToast('Enter department name', 'warning'); return; }
          createUMDeptBtn.dataset.busy = '1';
          createUMDeptBtn.disabled = true;
          try {
            await fetch('/admin/departments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
            $("adminUMDeptName").value = '';
            showToast(`Department '${name}' added successfully`, 'success');
            const deptRes = await fetch('/admin/departments'); state.depts = await deptRes.json();
            populateSelect('adminUMProgramDept', state.depts, 'name', 'name', 'Select department...');
            populateSelect('adminUMCourseDept', state.depts, 'name', 'name', 'Select department...');
            populateSelect('mapUMDept', state.depts, 'name', 'name', 'Dept');
            populateSelect('teacherUMDept', state.depts, 'name', 'name', 'Dept');
          } catch (error) {
            showToast('Failed to add department', 'error');
          } finally {
            createUMDeptBtn.disabled = false;
            delete createUMDeptBtn.dataset.busy;
          }
        });
        createUMDeptBtn.dataset.bound = '1';
      }
      const createUMProgramBtn = $("createUMProgramBtn");
      if (createUMProgramBtn && !((createUMProgramBtn.dataset.bound === '1') || (createUMProgramBtn.dataset.safariBound === '1'))) {
        createUMProgramBtn.addEventListener('click', async () => {
          if (createUMProgramBtn.dataset.busy === '1') return; // in-flight guard
          const deptName = $("adminUMProgramDept").value;
          const name = $("adminUMProgramName").value.trim();
          if (!deptName || !name) { showToast('Select department and enter program name', 'warning'); return; }
          const dept = state.depts.find(d => d.name === deptName);
          if (!dept) { showToast('Invalid department selected', 'error'); return; }
          createUMProgramBtn.dataset.busy = '1';
          createUMProgramBtn.disabled = true;
          try {
            const response = await fetch('/admin/programs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ department_id: dept.id, name }) });
            if (!response.ok) {
              const error = await response.json();
              showToast(error.error || 'Failed to create program', 'error');
              return;
            }
            $("adminUMProgramName").value = '';
            showToast(`Program '${name}' added successfully to ${deptName}`, 'success');
            await reloadPrograms();
          } catch (error) {
            showToast('Failed to add program', 'error');
          } finally {
            createUMProgramBtn.disabled = false;
            delete createUMProgramBtn.dataset.busy;
          }
        });
        createUMProgramBtn.dataset.bound = '1';
      }
      $("createUMCourseBtn")?.addEventListener('click', async () => {
        const deptName = $("adminUMCourseDept").value;
        const progName = $("adminUMCourseProgram").value;
        const semester = $("adminUMCourseSemester").value;
        const name = $("adminUMCourseName").value.trim();
        if (!deptName || !progName || !semester || !name) {
          showToast('Select department, program, semester and enter course name', 'warning');
          return;
        }
        const program = state.programs.find(p => p.program_name === progName && p.department_name === deptName);
        if (!program) {
          showToast('Invalid program selected', 'error');
          return;
        }
        try {
          const response = await fetch('/admin/courses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ program_id: program.id, semester: parseInt(semester), name })
          });
          if (!response.ok) {
            const error = await response.json();
            showToast(error.error || 'Failed to create course', 'error');
            return;
          }
          $("adminUMCourseName").value = '';
          showToast(`Course '${name}' added successfully to ${progName} (Semester ${semester})`, 'success');
          await reloadCourses();
        } catch (error) {
          showToast('Failed to add course', 'error');
        }
      });
      $("uploadUMStudentsBtn")?.addEventListener('click', async () => {
        const btn = $("uploadUMStudentsBtn");
        const deptName = $("mapUMDept").value;
        const progName = $("mapUMProgram").value;
        const semester = $("mapUMSemester").value;
        const fileInput = $("mapUMStudentsFile");
        const status = $("mapUMStudentsStatus");

        // Basic validation
        if (!deptName || !progName || !semester) { showToast('Select department, program and semester', 'warning'); return; }
        if (!fileInput?.files?.[0]) { showToast('Choose an Excel file (.xlsx)', 'warning'); return; }

        try {
          const dept = (state.depts || []).find(d => d.name === deptName);
          const program = (state.programs || []).find(p => p.program_name === progName && p.department_name === deptName);
          if (!dept) { showToast('Invalid department selected', 'error'); return; }
          if (!program) { showToast('Invalid program selected for the chosen department', 'error'); return; }

          // Prevent double submit
          if (btn) { btn.disabled = true; btn.dataset.busy = '1'; }

          const form = new FormData();
          form.append('department_id', String(dept.id));
          form.append('program_id', String(program.id));
          form.append('semester', String(semester));
          form.append('file', fileInput.files[0]);

          status.textContent = 'Uploading and processing...';
          const resp = await fetch('/admin/students/upload', { method: 'POST', body: form, cache: 'no-store' });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(data.error || 'Upload failed');

          const ins = Number(data.inserted || 0);
          const upd = Number(data.updated || 0);
          const skipped = Number(data.skipped || 0);
          status.textContent = `Result → Inserted: ${ins} | Updated: ${upd} | Skipped: ${skipped}`;

          if (ins + upd > 0) {
            showToast(`Students mapped successfully (Inserted: ${ins}, Updated: ${upd}, Skipped: ${skipped})`, 'success');
            try { await loadOverviewStats(); } catch (_) { }
          } else {
            showToast(`No rows imported. Please check the header names and data. Skipped: ${skipped}`, 'warning');
          }
        } catch (e) {
          status.textContent = '';
          showToast(e?.message || 'Failed to map students', 'error');
        } finally {
          if (btn) { btn.disabled = false; delete btn.dataset.busy; }
        }
      });
      $("addUMTeacherToCourseBtn")?.addEventListener('click', async () => {
        const deptName = $("teacherUMDept").value;
        const progName = $("teacherUMProgram").value;
        const semester = $("teacherUMSemester").value;
        const courseId = $("teacherUMCourse").value;
        const teacher_id = $("teacherUMUserId").value.trim();
        const teacher_name = $("teacherUMName").value.trim();
        if (!deptName || !progName || !semester || !courseId) return alert('Select dept, program, semester and course');
        if (!teacher_id || !teacher_name) return alert('Enter teacher user ID and name');
        await fetch('/admin/add-teacher-to-course', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teacher_id, teacher_name, course_id: parseInt(courseId) }) });
        $("teacherUMUserId").value = ''; $("teacherUMName").value = '';
        alert('Teacher mapped to course');
      });

      // Course filters
      populateSelect('coursesDeptFilter', state.depts, 'name', 'name', 'All Depts');
      function updateProgramQuickLists() {
        const deptName1 = $("quickCourseDept").value;
        const programs1 = deptName1 ? state.programs.filter(p => p.department_name === deptName1) : [];
        const unique1 = programs1.map(p => ({ name: p.program_name, id: p.id })).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        populateSelect('quickCourseProgram', unique1, 'name', 'name', 'Program');
      }

      $("quickCourseDept").addEventListener('change', () => { updateProgramQuickLists(); });

      // University Mgmt chained selects
      $("adminUMCourseDept")?.addEventListener('change', () => {
        const deptName = $("adminUMCourseDept").value;
        const programs = deptName ? state.programs.filter(p => p.department_name === deptName) : [];
        const unique = programs.map(p => ({ name: p.program_name, id: p.id })).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        populateSelect('adminUMCourseProgram', unique, 'name', 'name', 'Select program...');
      });
      $("mapUMDept")?.addEventListener('change', () => {
        const deptName = $("mapUMDept").value;
        const programs = deptName ? state.programs.filter(p => p.department_name === deptName) : [];
        const unique = programs.map(p => ({ name: p.program_name, id: p.id })).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        populateSelect('mapUMProgram', unique, 'name', 'name', 'Program');
      });
      $("teacherUMDept")?.addEventListener('change', () => {
        const deptName = $("teacherUMDept").value;
        console.log('Teacher mapping dept changed - deptName:', deptName);
        const programs = deptName ? state.programs.filter(p => p.department_name === deptName) : [];
        console.log('Filtered programs for dept:', programs);
        const unique = programs.map(p => ({ name: p.program_name, id: p.id, program_id: p.id })).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        console.log('Unique programs mapped:', unique);
        populateSelect('teacherUMProgram', unique, 'id', 'name', 'Program');
      });
      // Function to load courses for teacher mapping
      async function loadCoursesForTeacherMapping() {
        const progId = $("teacherUMProgram").value;
        const semester = $("teacherUMSemester").value;
        console.log('Loading courses for teacher mapping - progId:', progId, 'semester:', semester);

        const sel = $("teacherUMCourse");
        if (!sel) {
          console.error('Course select element not found');
          return;
        }

        // Clear current options
        sel.innerHTML = '';
        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = 'Course';
        sel.appendChild(defaultOpt);

        if (!progId || !semester) {
          console.log('Missing progId or semester - not loading courses');
          return;
        }

        try {
          const url = `/admin/courses?program_id=${progId}&semester=${semester}`;
          console.log('Fetching courses from URL:', url);
          const response = await fetch(url);

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }

          const courses = await response.json();
          console.log('Courses loaded:', courses);

          if (!Array.isArray(courses)) {
            console.error('Expected array of courses, got:', courses);
            return;
          }

          courses.forEach(course => {
            const option = document.createElement('option');
            option.value = course.id;
            option.textContent = course.name;
            sel.appendChild(option);
            console.log('Added course option:', course.name, 'with value:', course.id);
          });

          console.log('Course dropdown populated with', courses.length, 'courses');

        } catch (error) {
          console.error('Failed to load courses:', error);
        }
      }

      $("teacherUMProgram")?.addEventListener('change', loadCoursesForTeacherMapping);
      $("teacherUMSemester")?.addEventListener('change', loadCoursesForTeacherMapping);

      $("coursesDeptFilter").addEventListener('change', () => {
        const deptName = $("coursesDeptFilter").value;
        const programsForDept = deptName ? state.programs.filter(p => p.department_name === deptName) : [];
        const uniquePrograms = programsForDept.map(p => ({ name: p.program_name })).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        populateSelect('coursesProgramFilter', uniquePrograms, 'name', 'name', 'All Programs');
        renderCourses();
      });
      $("coursesProgramFilter").addEventListener('change', renderCourses);
      $("coursesSemesterFilter").addEventListener('change', renderCourses);

      // CSV exports
      $("exportProgramsCsv").addEventListener('click', () => {
        const headers = [
          { key: 'department_name', label: 'Department' },
          { key: 'program_name', label: 'Program' },
          { key: 'courses_count', label: 'Courses' },
          { key: 'students_count', label: 'Students' },
        ];
        download('programs.csv', toCSV(state.programs, headers));
      });
      $("exportTeachersCsv").addEventListener('click', () => {
        const headers = [
          { key: 'id', label: 'ID' },
          { key: 'name', label: 'Name' },
          { key: 'email', label: 'Email' },
          { key: 'department', label: 'Department' },
          { key: 'subject', label: 'Subject' },
          { key: 'role', label: 'Role' },
          { key: 'sessions_count', label: 'Sessions' },
          { key: 'attendance_records', label: 'Attendance Records' },
        ];
        download('teachers.csv', toCSV(state.teachers, headers));
      });
      $("exportCoursesCsv").addEventListener('click', () => {
        const headers = [
          { key: 'department_name', label: 'Department' },
          { key: 'program_name', label: 'Program' },
          { key: 'semester', label: 'Semester' },
          { key: 'course_name', label: 'Course' },
          { key: 'teachers_count', label: 'Teachers' },
        ];
        download('courses.csv', toCSV(state.courses, headers));
      });

      // Download mapping template
      const dlTemplateBtn = document.getElementById('downloadStudentMapTemplateBtn');
      if (dlTemplateBtn) {
        dlTemplateBtn.addEventListener('click', (e) => {
          try { e.preventDefault(); e.stopPropagation(); } catch (_) { }
          // Create an anchor and programmatically click to ensure download works across browsers
          const a = document.createElement('a');
          a.href = '/admin/mapping-template.xlsx';
          a.download = 'student-mapping-template.xlsx';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { try { document.body.removeChild(a); } catch (_) { } }, 0);
        }, false);
        dlTemplateBtn.setAttribute('data-bound', '1');
      }

      // Attendance filters and export
      $("attSearch")?.addEventListener('input', renderAttendance);
      $("attStatusFilter")?.addEventListener('change', renderAttendance);
      $("attFrom")?.addEventListener('change', renderAttendance);
      $("attTo")?.addEventListener('change', renderAttendance);
      $("attRefreshBtn")?.addEventListener('click', reloadAttendance);
      $("exportAttendanceCsv")?.addEventListener('click', () => {
        const headers = [
          { key: 'recorded_at', label: 'Date' },
          { key: 'class_name', label: 'Class' },
          { key: 'session_name', label: 'Session' },
          { key: 'roll_number', label: 'Roll' },
          { key: 'student_name', label: 'Student' },
          { key: 'status', label: 'Status' },
        ];
        download('attendance.csv', toCSV(state.attendance, headers));
      });

      // Sidebar nav
      document.querySelectorAll('[data-admin-section]').forEach(el => {
        el.addEventListener('click', () => {
          const section = el.getAttribute('data-admin-section');
          switchSection(section);
          if (section === 'attendance') { reloadAttendance(); }
        });
      });

      // Initialize collapsed sidebar state and toggle
      try {
        const sidebar = document.querySelector('aside.sidebar');
        const footer = document.querySelector('footer.footer');
        const toggleBtn = document.getElementById('adminCollapseSidebarBtn');

        // Ensure tooltip text shows when collapsed or icons-only
        document.querySelectorAll('aside.sidebar .nav-item').forEach(node => {
          if (!node.getAttribute('data-tooltip')) {
            const t = node.querySelector('span')?.textContent?.trim();
            if (t) node.setAttribute('data-tooltip', t);
          }
        });

        const applyCollapsed = (collapsed) => {
          if (!sidebar) return;
          sidebar.classList.toggle('collapsed', collapsed);
          if (footer) footer.classList.toggle('sidebar-collapsed', collapsed);
          try { localStorage.setItem('adminSidebarCollapsed', collapsed ? '1' : '0'); } catch (e) { }
          // Recalculate spacer when layout changes
          setTimeout(ensureFooterPosition, 0);
        };

        const initialCollapsed = (() => {
          try {
            const v = localStorage.getItem('adminSidebarCollapsed');
            return v ? (v === '1') : true; // default collapsed (icons-only)
          } catch (e) { return true; }
        })();

        applyCollapsed(initialCollapsed);

        if (toggleBtn) {
          toggleBtn.addEventListener('click', () => {
            const next = !sidebar.classList.contains('collapsed');
            applyCollapsed(next);
          });
        }
      } catch (e) {
        console.warn('Admin sidebar toggle setup issue:', e);
      }

      // University header display and logout + editor
      (function () {
        function getUni() { try { return JSON.parse(localStorage.getItem('universityProfile') || '{}'); } catch (_) { return {}; } }
        function setUni(p) { try { localStorage.setItem('universityProfile', JSON.stringify(p || {})); } catch (_) { } }
        async function loadUniversityProfile() {
          // Prefer server profile; fallback to localStorage
          try {
            const res = await fetch('/university/profile');
            if (res.ok) { const sv = await res.json(); if (sv) setUni(sv); }
          } catch (_) { }
          const prof = getUni();
          const name = prof.name || 'Yes Sir University';
          const nameEl = document.getElementById('universityName');
          if (nameEl) nameEl.textContent = name;
          const avatar = document.getElementById('universityAvatar');
          if (avatar) {
            avatar.innerHTML = '';
            if (prof.image) { const img = new Image(); img.src = prof.image; img.alt = 'University Avatar'; avatar.appendChild(img); }
            else { const ph = document.createElement('div'); ph.className = 'header-avatar-placeholder'; ph.innerHTML = '<i class="fas fa-university"></i>'; avatar.appendChild(ph); }
          }
        }

        function fillForm() {
          const prof = getUni();
          document.getElementById('uniName').value = prof.name || '';
          document.getElementById('uniTagline').value = prof.tagline || '';
          document.getElementById('uniEmail').value = prof.email || '';
          document.getElementById('uniPhone').value = prof.phone || '';
          document.getElementById('uniWebsite').value = prof.website || '';
          document.getElementById('uniAddress').value = prof.address || '';
          const prev = document.getElementById('uniAvatarPreview');
          if (prev) { prev.innerHTML = prof.image ? `<img src="${prof.image}" alt="University Logo"/>` : '<i class="fas fa-university"></i>'; }
        }

        function closeModal() { document.getElementById('universityProfileModal')?.classList.remove('active'); }
        function openModal() { fillForm(); document.getElementById('universityProfileModal')?.classList.add('active'); }

        // Wire header click to open editor
        document.getElementById('adminUniversityProfile')?.addEventListener('click', openModal);
        document.getElementById('closeUniversityProfileModal')?.addEventListener('click', closeModal);
        document.getElementById('cancelUniProfileBtn')?.addEventListener('click', closeModal);

        // Live logo preview
        document.getElementById('uniLogo')?.addEventListener('change', (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => { const prev = document.getElementById('uniAvatarPreview'); if (prev) prev.innerHTML = `<img src="${reader.result}" alt="University Logo"/>`; };
          reader.readAsDataURL(file);
        });

        // Remove logo
        document.getElementById('removeUniLogoBtn')?.addEventListener('click', () => {
          const prev = document.getElementById('uniAvatarPreview'); if (prev) prev.innerHTML = '<i class="fas fa-university"></i>';
          const input = document.getElementById('uniLogo'); if (input) input.value = '';
        });

        // Save handler
        document.getElementById('universityProfileForm')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const prof = getUni();
          prof.name = document.getElementById('uniName').value.trim() || 'Yes Sir University';
          prof.tagline = document.getElementById('uniTagline').value.trim();
          prof.email = document.getElementById('uniEmail').value.trim();
          prof.phone = document.getElementById('uniPhone').value.trim();
          prof.website = document.getElementById('uniWebsite').value.trim();
          prof.address = document.getElementById('uniAddress').value.trim();
          // Image: use preview if file chosen
          const fileInput = document.getElementById('uniLogo');
          if (fileInput && fileInput.files && fileInput.files[0]) {
            const dataUrl = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(fileInput.files[0]); });
            prof.image = dataUrl;
          } else {
            // If preview has icon, clear image
            const prev = document.getElementById('uniAvatarPreview');
            if (prev && !prev.querySelector('img')) prof.image = '';
          }
          // Persist server-side
          try { await fetch('/university/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prof) }); } catch (_) { }
          setUni(prof);
          loadUniversityProfile();
          closeModal();
          showToast('University profile updated successfully', 'success');
        });

        // Initial load and logout behavior
        loadUniversityProfile();
        const doLogout = () => { window.location.href = 'index.html'; };
        document.getElementById('adminLogoutBtn')?.addEventListener('click', doLogout);
        document.getElementById('adminLogoutSideBtn')?.addEventListener('click', doLogout);
      })();

      // Initialize footer
      updateFooter();

      // Add window resize listener for footer positioning
      window.addEventListener('resize', () => {
        ensureFooterPosition();
      });

      // Default section
      switchSection('overview');
      // Prime attendance on load
      reloadAttendance();

      // Final adjustment once initial content is rendered
      setTimeout(ensureFooterPosition, 0);

    } catch (e) {
      console.error('Admin init error', e);
    }
  }

  // Ensure init runs exactly once across all browser events
  function runInitOnce() {
    if (window.__adminInitDone) return;
    window.__adminInitDone = true;
    try {
      init();
    } catch (err) {
      console.error('Admin init error (runInitOnce):', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInitOnce, { once: true });
  } else {
    console.log('DOM already ready, initializing immediately');
    runInitOnce();
  }
  // As a backup, attempt once more on window load (no-op if already done)
  window.addEventListener('load', runInitOnce, { once: true });
})();
