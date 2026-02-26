// Voice Attendance App - Frontend JavaScript

class VoiceAttendanceApp {
  constructor() {
    this.currentTeacher = null;
    this.currentSession = null;
    this.currentClass = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.recordingStartTime = null;
    this.recordingTimer = null;
    this.attendanceData = [];
    this.editMode = false;
    this.speechRecognition = null;
    this.isListening = false;
    this.finalTranscript = "";
    this.interimTranscript = "";
    this.currentLoginType = "teacher";
    this.currentSection = "dashboard";
    this.sidebarOpen = false;
    this.sidebarCollapsed = true; // default collapsed (icons-only)
    this.breadcrumbHistory = [];
    this.sectionTitles = {
      dashboard: { title: "Dashboard", icon: "fas fa-tachometer-alt" },
      classes: { title: "Class Management", icon: "fas fa-chalkboard-teacher" },
      students: { title: "Student Management", icon: "fas fa-users" },
      recording: { title: "Voice Recording", icon: "fas fa-microphone" },
      analytics: { title: "Analytics", icon: "fas fa-chart-line" },
      history: { title: "History", icon: "fas fa-history" },
      profile: { title: "Profile", icon: "fas fa-user-circle" },
      admin: { title: "University Management System", icon: "fas fa-cogs" },
      adminCourses: { title: "Courses Management", icon: "fas fa-book" },
      adminTeachers: { title: "Teacher Management", icon: "fas fa-user-tie" },
      adminAttendance: {
        title: "Attendance Management",
        icon: "fas fa-user-check",
      },
    };

    this.init();
  }

  init() {
    console.log("Initializing VoiceAttendanceApp...");

    // Ensure only login is visible until a successful login
    try {
      document.getElementById("loginSection").style.display = "flex";
      document.getElementById("sidebar").style.display = "none";
      document.getElementById("contentArea").style.display = "none";
      document.getElementById("footer")?.classList.remove("sidebar-collapsed");
      document.getElementById("footer")?.style.removeProperty("display");
      document.getElementById("breadcrumbNav").style.display = "none";
      document.getElementById("teacherInfo").style.display = "none";
    } catch (_) { }

    this.setupEventListeners();
    this.initSpeechRecognition();
    try {
      this.updateFooter();
    } catch (e) {
      console.warn("Footer update skipped:", e?.message);
    }

    // Register service worker (PWA)
    this.registerServiceWorker();

    // Add window resize listener for footer positioning (handled mostly by CSS)
    window.addEventListener("resize", () => {
      /* no-op: layout handled by CSS flex model */
    });

    // Load initial data and test network after a small delay
    setTimeout(() => {
      this.addDebugInfo("🔧 App initialized successfully");
      this.testNetworkConnectivity();
      this.loadInitialData();
    }, 100);
  }

  registerServiceWorker() {
    try {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            console.log("SW registered", reg.scope);
          })
          .catch((err) => console.log("SW registration failed", err));
      }
    } catch (e) {
      console.log("SW registration skipped:", e.message);
    }
  }

  async testNetworkConnectivity() {
    try {
      this.addDebugInfo("🌐 Testing server connectivity...");
      const response = await fetch("/analytics/dashboard", { method: "GET" });
      if (response.ok) {
        this.addDebugInfo("✅ Server is reachable and responding");
      } else {
        this.addDebugInfo(
          `⚠️ Server responded with status: ${response.status}`
        );
      }
    } catch (error) {
      this.addDebugInfo(`❌ Network test failed: ${error.message}`);
      this.showToast(
        "Server connection test failed: " + error.message,
        "error"
      );
    }
  }

  async testLogin() {
    this.addDebugInfo("🧪 Manual login test initiated");

    try {
      const testData = { teacherId: "teacher1", password: "demo123" };
      this.addDebugInfo(
        `📤 Testing with: ${JSON.stringify(testData, null, 2)}`
      );

      const response = await fetch("/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(testData),
      });

      this.addDebugInfo(
        `📥 Response status: ${response.status} ${response.statusText}`
      );

      const responseData = await response.json();
      this.addDebugInfo(
        `📥 Response body: ${JSON.stringify(responseData, null, 2)}`
      );

      if (response.ok && responseData.teacher) {
        this.addDebugInfo(
          "✅ API test successful! Setting teacher and showing interface..."
        );
        this.currentTeacher = responseData.teacher;
        this.showTeacherInterface();
        this.showToast(
          `Manual test successful! Welcome, ${responseData.teacher.name}!`,
          "success"
        );
      } else {
        this.addDebugInfo(
          "❌ API test failed - response missing teacher object"
        );
        this.showToast("Manual test failed: Invalid response", "error");
      }
    } catch (error) {
      this.addDebugInfo(`💥 Manual test error: ${error.message}`);
      this.addDebugInfo(`📋 Error stack: ${error.stack}`);
      this.showToast("Manual test error: " + error.message, "error");
    }
  }

  setupEventListeners() {
    console.log("Setting up event listeners...");

    // Login type selector
    const loginTypeBtns = document.querySelectorAll(".login-type-btn");
    loginTypeBtns.forEach((btn) => {
      btn.addEventListener("click", (e) =>
        this.switchLoginType(e.target.closest(".login-type-btn").dataset.type)
      );
    });

    // University details badge (teacher header)
    document
      .getElementById("uniHeaderLogo")
      ?.addEventListener("click", () => this.openUniversityDetailsModal());
    document
      .getElementById("closeUniversityDetails")
      ?.addEventListener("click", () => this.closeUniversityDetailsModal());
    document
      .getElementById("closeUniversityDetails2")
      ?.addEventListener("click", () => this.closeUniversityDetailsModal());

    // Login form
    const loginForm = document.getElementById("loginForm");
    const userIdInput = document.getElementById("userId");
    const passwordInput = document.getElementById("userPassword");

    console.log("Login form found:", !!loginForm);
    if (loginForm) {
      // Robustly prevent native form submission to avoid page refresh
      loginForm.addEventListener(
        "submit",
        (e) => {
          try {
            e.preventDefault();
            e.stopPropagation();
          } catch (_) { }
          console.log("Login form submitted");
          this.handleLogin(e);
        },
        true
      ); // use capture to intercept early
    }

    // Add input validation
    if (userIdInput) {
      userIdInput.addEventListener("input", () =>
        this.validateInput(userIdInput)
      );
      userIdInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter" && passwordInput) {
          e.preventDefault();
          passwordInput.focus();
        }
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener("input", () =>
        this.validateInput(passwordInput)
      );
      passwordInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          loginForm?.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      });
    }

    // Logout
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => this.handleLogout());
    }
    const sidebarLogoutBtn = document.getElementById("sidebarLogoutBtn");
    if (sidebarLogoutBtn) {
      sidebarLogoutBtn.addEventListener("click", () => this.handleLogout());
    }

    // Admin button
    const adminBtn = document.getElementById("adminBtn");
    if (adminBtn) {
      adminBtn.addEventListener("click", () => {
        if (!this.currentTeacher || this.currentTeacher.role !== "admin") {
          this.showToast("Access denied. Admin privileges required.", "error");
          return;
        }
        window.location.href = "admin.html";
      });
    }

    // Admin tools
    const seedClassesBtn = document.getElementById("seedClassesBtn");
    const clearAttendanceBtn = document.getElementById("clearAttendanceBtn");
    const resetDatabaseBtn = document.getElementById("resetDatabaseBtn");
    if (seedClassesBtn)
      seedClassesBtn.addEventListener("click", () => this.adminSeedClasses());
    if (clearAttendanceBtn)
      clearAttendanceBtn.addEventListener("click", () =>
        this.adminClearAttendance()
      );
    if (resetDatabaseBtn)
      resetDatabaseBtn.addEventListener("click", () =>
        this.adminResetDatabase()
      );
    document
      .getElementById("downloadStudentMapTemplateBtn")
      ?.addEventListener("click", (e) => {
        e.preventDefault();
        window.location.href = "/admin/mapping-template.xlsx";
      });

    // Profile button
    const profileBtn = document.getElementById("profileBtn");
    if (profileBtn) {
      profileBtn.addEventListener("click", () => this.showProfilePage());
    }

    // Back to main button
    const backToMainBtn = document.getElementById("backToMainBtn");
    if (backToMainBtn) {
      backToMainBtn.addEventListener("click", () => this.showMainContent());
    }

    // Profile form
    const profileUpdateForm = document.getElementById("profileUpdateForm");
    if (profileUpdateForm) {
      profileUpdateForm.addEventListener("submit", (e) =>
        this.handleProfileUpdate(e)
      );
    }

    // Avatar upload
    const uploadImageBtn = document.getElementById("uploadImageBtn");
    const profileImageInput = document.getElementById("profileImageInput");
    const removeImageBtn = document.getElementById("removeImageBtn");

    if (uploadImageBtn && profileImageInput) {
      uploadImageBtn.addEventListener("click", () => profileImageInput.click());
      profileImageInput.addEventListener("change", (e) =>
        this.handleImageUpload(e)
      );
    }

    if (removeImageBtn) {
      removeImageBtn.addEventListener("click", () => this.removeProfileImage());
    }

    // New: Class Mgmt chained selects for teacher mapped courses
    document
      .getElementById("cmDept")
      ?.addEventListener("change", () => this.updateCmPrograms());
    document
      .getElementById("cmProgram")
      ?.addEventListener("change", () => this.updateCmSemesters());
    document
      .getElementById("cmSemester")
      ?.addEventListener("change", () => this.updateCmCourses());

    // ── Recording page: cascading Dept→Program→Sem→Course selectors ───────────
    document.getElementById("recDept")
      ?.addEventListener("change", () => this.recOnDeptChange());
    document.getElementById("recProgram")
      ?.addEventListener("change", () => this.recOnProgramChange());
    document.getElementById("recSemester")
      ?.addEventListener("change", () => this.recOnSemesterChange());
    document.getElementById("recCourse")
      ?.addEventListener("change", () => {
        const val = document.getElementById("recCourse")?.value;
        const btn = document.getElementById("recStartSessionBtn");
        if (btn) btn.disabled = !val;
      });
    document.getElementById("recStartSessionBtn")
      ?.addEventListener("click", () => this.startRecSession());

    // Reset profile button
    const resetProfileBtn = document.getElementById("resetProfileBtn");
    if (resetProfileBtn) {
      resetProfileBtn.addEventListener("click", () => this.resetProfileForm());
    }

    // Class and session management
    const classSelect = document.getElementById("classSelect");
    if (classSelect) {
      classSelect.addEventListener("change", (e) =>
        this.loadStudents(e.target.value)
      );
    }

    const startSessionBtn = document.getElementById("startSessionBtn");
    if (startSessionBtn) {
      startSessionBtn.addEventListener("click", () => this.startSession());
    }

    // File upload
    const uploadArea = document.getElementById("uploadArea");
    const audioFile = document.getElementById("audioFile");
    const browseBtn = document.getElementById("browseBtn");

    if (uploadArea && audioFile) {
      uploadArea.addEventListener("click", () => audioFile.click());
      uploadArea.addEventListener("dragover", (e) => this.handleDragOver(e));
      const dlBtn = document.getElementById("downloadMappingTemplateBtn");
      if (dlBtn)
        dlBtn.addEventListener("click", (e) => {
          e.preventDefault();
          window.location.href = "/admin/mapping-template.xlsx";
        });
      uploadArea.addEventListener("dragleave", (e) => this.handleDragLeave(e));
      uploadArea.addEventListener("drop", (e) => this.handleFileDrop(e));
      audioFile.addEventListener("change", (e) => this.handleFileSelect(e));
    }

    if (browseBtn) {
      browseBtn.addEventListener("click", () => audioFile.click());
    }

    // Recording
    const recordBtn = document.getElementById('recordBtn');
    if (recordBtn) {
      recordBtn.addEventListener('click', () => this.toggleRecording());
    }
    let pauseResumeBtn = document.getElementById('pauseResumeBtn');
    if (!pauseResumeBtn) {
      // Fallback: dynamically inject Pause/Resume button if it's missing in the DOM
      const container = document.querySelector('.recording-controls');
      if (container) {
        pauseResumeBtn = document.createElement('button');
        pauseResumeBtn.id = 'pauseResumeBtn';
        pauseResumeBtn.className = 'btn btn-secondary btn-large';
        pauseResumeBtn.style.display = 'none';
        pauseResumeBtn.innerHTML = '<i class="fas fa-pause"></i> <span>Pause</span>';
        // Insert right after the main record button if present
        if (recordBtn && recordBtn.parentNode === container) {
          // place as second child (index 1) to appear just below Stop/Start button
          container.insertBefore(pauseResumeBtn, container.children[1] || null);
        } else {
          container.appendChild(pauseResumeBtn);
        }
      }
    }
    if (pauseResumeBtn) {
      pauseResumeBtn.addEventListener('click', () => this.togglePauseResume());
    }

    // Attendance management
    const editModeBtn = document.getElementById("editModeBtn");
    if (editModeBtn) {
      editModeBtn.addEventListener("click", () => this.toggleEditMode());
    }

    const saveAttendanceBtn = document.getElementById("saveAttendanceBtn");
    if (saveAttendanceBtn) {
      saveAttendanceBtn.addEventListener("click", () => this.saveAttendance());
    }

    // Manual entry
    const addManualEntryBtn = document.getElementById("addManualEntryBtn");
    if (addManualEntryBtn) {
      addManualEntryBtn.addEventListener("click", () => this.addManualEntry());
    }

    // Student management
    const addStudentBtn = document.getElementById("addStudentBtn");
    const addStudentModal = document.getElementById("addStudentModal");
    const closeStudentModal = document.getElementById("closeStudentModal");
    const cancelStudentBtn = document.getElementById("cancelStudentBtn");
    const addStudentForm = document.getElementById("addStudentForm");
    const studentManagementClassFilter = document.getElementById(
      "studentManagementClassFilter"
    );

    if (addStudentBtn && addStudentModal) {
      addStudentBtn.addEventListener("click", () => this.openAddStudentModal());
      closeStudentModal?.addEventListener("click", () =>
        this.closeAddStudentModal()
      );
      cancelStudentBtn?.addEventListener("click", () =>
        this.closeAddStudentModal()
      );
      addStudentForm?.addEventListener("submit", (e) =>
        this.handleAddStudent(e)
      );
    }

    if (studentManagementClassFilter) {
      studentManagementClassFilter.addEventListener("change", (e) =>
        this.filterStudentsByClass(e.target.value)
      );
    }

    // Advanced student filters
    document
      .getElementById("filterDept")
      ?.addEventListener("change", async (e) => {
        const deptId = e.target.value;
        await this.populateProgramsFor(deptId, "filterProgram");
        // Clear downstream
        this.populateSelect("filterCourse", [], "Course");
      });
    document
      .getElementById("filterProgram")
      ?.addEventListener("change", async (e) => {
        const programId = e.target.value;
        const sem = document.getElementById("filterSemester")?.value;
        if (programId && sem)
          await this.populateCoursesFor(programId, sem, "filterCourse");
      });
    document
      .getElementById("filterSemester")
      ?.addEventListener("change", async (e) => {
        const programId = document.getElementById("filterProgram")?.value;
        const sem = e.target.value;
        if (programId && sem)
          await this.populateCoursesFor(programId, sem, "filterCourse");
      });
    document
      .getElementById("applyStudentFiltersBtn")
      ?.addEventListener("click", () => this.applyAdvancedStudentFilters());
    document
      .getElementById("clearStudentFiltersBtn")
      ?.addEventListener("click", () => this.clearAdvancedStudentFilters());

    // Admin modal listeners (existing teacher management modal)
    const adminModal = document.getElementById("adminModal");
    const closeAdminModal = document.getElementById("closeAdminModal");
    const addTeacherBtn = document.getElementById("addTeacherBtn");
    const addTeacherModal = document.getElementById("addTeacherModal");
    const closeAddTeacherModalBtn = document.getElementById(
      "closeAddTeacherModal"
    );
    const cancelAddTeacherBtn = document.getElementById("cancelAddTeacherBtn");
    const addTeacherForm = document.getElementById("addTeacherForm");

    closeAdminModal?.addEventListener("click", () =>
      adminModal.classList.remove("active")
    );
    addTeacherBtn?.addEventListener("click", () =>
      addTeacherModal.classList.add("active")
    );
    closeAddTeacherModalBtn?.addEventListener("click", () =>
      addTeacherModal.classList.remove("active")
    );
    cancelAddTeacherBtn?.addEventListener("click", () =>
      addTeacherModal.classList.remove("active")
    );
    addTeacherForm?.addEventListener("submit", (e) => this.handleAddTeacher(e));

    // New Admin page listeners
    document
      .getElementById("openTeacherMgmtBtn")
      ?.addEventListener("click", () => this.showAdminPanel());
    document
      .getElementById("createDeptBtn")
      ?.addEventListener("click", () => this.createDepartment());
    document
      .getElementById("createProgramBtn")
      ?.addEventListener("click", () => this.createProgram());
    document
      .getElementById("createCourseBtn")
      ?.addEventListener("click", () => this.createCourse());
    document
      .getElementById("uploadStudentsBtn")
      ?.addEventListener("click", () => this.uploadStudentsExcel());
    document
      .getElementById("addTeacherToCourseBtn")
      ?.addEventListener("click", () => this.addTeacherToCourse());

    // View-all admin list buttons
    document
      .getElementById("viewAllStudentsBtn")
      ?.addEventListener("click", () => this.openStudentsList());
    document
      .getElementById("viewAllCoursesBtn")
      ?.addEventListener("click", () => this.openCoursesList());
    document
      .getElementById("viewAllCoursesBtnTop")
      ?.addEventListener("click", () => this.openCoursesList());
    document
      .getElementById("viewAllTeachersBtn")
      ?.addEventListener("click", () => this.openTeachersList());
    document
      .getElementById("viewAllTeachersBtnTop")
      ?.addEventListener("click", () => this.openTeachersList());
    document
      .getElementById("viewAttendanceBtn")
      ?.addEventListener("click", () => this.openAttendanceList());

    // Admin page chained dropdowns
    document
      .getElementById("adminCourseDept")
      ?.addEventListener("change", async (e) => {
        const deptId = e.target.value;
        await this.populateProgramsFor(deptId, "adminCourseProgram");
      });
    document
      .getElementById("mapDept")
      ?.addEventListener("change", async (e) => {
        const deptId = e.target.value;
        await this.populateProgramsFor(deptId, "mapProgram");
      });
    document
      .getElementById("teacherDept")
      ?.addEventListener("change", async (e) => {
        const deptId = e.target.value;
        await this.populateProgramsFor(deptId, "teacherProgram");
      });
    const teacherProgram = document.getElementById("teacherProgram");
    const teacherSemester = document.getElementById("teacherSemester");
    teacherProgram?.addEventListener("change", async () => {
      if (teacherProgram.value && teacherSemester.value) {
        await this.populateCoursesFor(
          teacherProgram.value,
          teacherSemester.value,
          "teacherCourse"
        );
      }
    });
    teacherSemester?.addEventListener("change", async () => {
      if (teacherProgram.value && teacherSemester.value) {
        await this.populateCoursesFor(
          teacherProgram.value,
          teacherSemester.value,
          "teacherCourse"
        );
      }
    });

    // Password setup toggle & submit
    document
      .getElementById("toggleSetPasswordBtn")
      ?.addEventListener("click", () => {
        const panel = document.getElementById("setPasswordPanel");
        if (panel)
          panel.style.display =
            panel.style.display === "none" ? "block" : "none";
      });
    document
      .getElementById("setPasswordForm")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const teacherId = document
          .getElementById("setPasswordTeacherId")
          ?.value?.trim();
        const pwd = document.getElementById("setPasswordNew")?.value || "";
        const pwd2 = document.getElementById("setPasswordConfirm")?.value || "";
        if (!teacherId || !pwd)
          return this.showToast("Enter teacher ID and password", "warning");
        if (pwd !== pwd2)
          return this.showToast("Passwords do not match", "error");
        try {
          await this.fetchAPI("/auth/set-password", {
            method: "PUT",
            body: JSON.stringify({ teacherId, newPassword: pwd }),
          });
          this.showToast(
            "Password set successfully! You can login now.",
            "success"
          );
        } catch (err) {
          this.showToast(err.message || "Failed to set password", "error");
        }
      });

    // Admin tabs
    document.querySelectorAll(".admin-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document
          .querySelectorAll(".admin-tabs .tab-btn")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.getAttribute("data-tab");
        document
          .querySelectorAll(".admin-content .tab-content")
          .forEach((c) => c.classList.remove("active"));
        document.getElementById(tab + "Tab")?.classList.add("active");
      });
    });

    // Analytics
    const refreshAnalyticsBtn = document.getElementById("refreshAnalyticsBtn");
    const analyticsClass = document.getElementById("analyticsClass");
    const analyticsTimeframe = document.getElementById("analyticsTimeframe");

    if (refreshAnalyticsBtn) {
      refreshAnalyticsBtn.addEventListener("click", () =>
        this.refreshAnalytics()
      );
    }

    if (analyticsClass) {
      analyticsClass.addEventListener("change", () => this.refreshAnalytics());
    }

    if (analyticsTimeframe) {
      analyticsTimeframe.addEventListener("change", () =>
        this.refreshAnalytics()
      );
    }

    // History and export
    const exportBtn = document.getElementById("exportBtn");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => this.exportAttendance());
    }

    // Navigation
    const navItems = document.querySelectorAll(".nav-item");
    navItems.forEach((item) => {
      item.addEventListener("click", (e) => {
        const section = e.currentTarget.dataset.section;
        if (section) {
          this.switchSection(section);
        }
      });
    });

    // Mobile navigation toggle
    const mobileNavToggle = document.getElementById("mobileNavToggle");
    if (mobileNavToggle) {
      mobileNavToggle.addEventListener("click", () => this.toggleMobileNav());
    }

    // Sidebar collapse toggle
    const collapseSidebarBtn = document.getElementById("collapseSidebarBtn");
    if (collapseSidebarBtn) {
      collapseSidebarBtn.addEventListener("click", () =>
        this.toggleSidebarCollapse()
      );
    } else {
      console.warn("collapseSidebarBtn not found");
    }

    // Sidebar settings
    const sidebarSettingsBtn = document.getElementById("sidebarSettingsBtn");
    if (sidebarSettingsBtn) {
      sidebarSettingsBtn.addEventListener("click", () =>
        this.showSidebarSettings()
      );
    }

    // Close sidebar when clicking outside on mobile
    document.addEventListener("click", (e) => {
      if (window.innerWidth <= 768 && this.sidebarOpen) {
        const sidebar = document.getElementById("sidebar");
        const mobileToggle = document.getElementById("mobileNavToggle");
        if (!sidebar?.contains(e.target) && !mobileToggle?.contains(e.target)) {
          this.toggleMobileNav(false);
        }
      }
    });
  }

  initSpeechRecognition() {
    // Initialize audio context and processing chain
    this.initAudioProcessing();

    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      this.speechRecognition = new SpeechRecognition();

      // Enhanced speech recognition configuration
      this.speechRecognition.continuous = true;
      this.speechRecognition.interimResults = true;
      this.speechRecognition.lang = "en-US";
      this.speechRecognition.maxAlternatives = 1;

      // Add restart mechanism for continuous listening
      this.speechRecognitionRestart = null;

      this.speechRecognition.onstart = () => {
        console.log("Speech recognition started");
        this.isListening = true;
        this.updateTranscriptStatus("listening", "Listening...");

        // Clear any pending restart
        if (this.speechRecognitionRestart) {
          clearTimeout(this.speechRecognitionRestart);
          this.speechRecognitionRestart = null;
        }
      };

      this.speechRecognition.onresult = (event) => {
        this.interimTranscript = "";
        let finalText = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0].transcript;
          const confidence = result[0].confidence;

          console.log(
            `Speech result ${i}: "${transcript}" (confidence: ${confidence})`
          );

          if (result.isFinal) {
            // Only add high-confidence final results
            if (confidence === undefined || confidence > 0.3) {
              finalText += transcript + " ";
            }
          } else {
            this.interimTranscript += transcript;
          }
        }

        if (finalText) {
          this.finalTranscript += finalText;
        }

        this.updateRealtimeTranscript();
      };

      this.speechRecognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        this.updateTranscriptStatus(
          "error",
          "Recognition error: " + event.error
        );

        // Auto-restart on certain errors
        if (event.error === "network" || event.error === "audio-capture") {
          this.scheduleRecognitionRestart();
        }
      };

      this.speechRecognition.onend = () => {
        console.log("Speech recognition ended");
        this.isListening = false;

        // Auto-restart if we're still supposed to be recording
        if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
          this.scheduleRecognitionRestart();
        } else {
          this.updateTranscriptStatus("completed", "Recognition completed");
        }
      };
    } else {
      console.warn("Speech recognition not supported in this browser");
      this.showToast(
        "Real-time transcription not supported in this browser",
        "warning"
      );
    }
  }

  initAudioProcessing() {
    this.audioContext = null;
    this.audioWorkletSupported = false;
    this.noiseGate = null;
    this.compressor = null;
    this.highPassFilter = null;
  }

  async setupNoiseReduction(stream) {
    try {
      // Create audio context if not already created
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext ||
          window.webkitAudioContext)({
            sampleRate: 44100,
            latencyHint: "interactive",
          });
      }

      // Resume audio context if suspended
      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
      }

      // Create audio processing chain
      const source = this.audioContext.createMediaStreamSource(stream);

      // High-pass filter to remove low-frequency noise (like air conditioning)
      this.highPassFilter = this.audioContext.createBiquadFilter();
      this.highPassFilter.type = "highpass";
      this.highPassFilter.frequency.setValueAtTime(
        80,
        this.audioContext.currentTime
      ); // Remove frequencies below 80Hz
      this.highPassFilter.Q.setValueAtTime(0.7, this.audioContext.currentTime);

      // Low-pass filter to remove high-frequency noise
      const lowPassFilter = this.audioContext.createBiquadFilter();
      lowPassFilter.type = "lowpass";
      lowPassFilter.frequency.setValueAtTime(
        8000,
        this.audioContext.currentTime
      ); // Keep frequencies below 8kHz
      lowPassFilter.Q.setValueAtTime(0.7, this.audioContext.currentTime);

      // Compressor for dynamic range control
      this.compressor = this.audioContext.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(
        -24,
        this.audioContext.currentTime
      );
      this.compressor.knee.setValueAtTime(30, this.audioContext.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.audioContext.currentTime);
      this.compressor.attack.setValueAtTime(
        0.003,
        this.audioContext.currentTime
      );
      this.compressor.release.setValueAtTime(
        0.25,
        this.audioContext.currentTime
      );

      // Gain node for volume control
      const gainNode = this.audioContext.createGain();
      gainNode.gain.setValueAtTime(2.0, this.audioContext.currentTime); // Amplify by 2x

      // Create destination for processed audio
      const destination = this.audioContext.createMediaStreamDestination();

      // Connect the processing chain
      source
        .connect(this.highPassFilter)
        .connect(lowPassFilter)
        .connect(this.compressor)
        .connect(gainNode)
        .connect(destination);

      // Set up audio analysis for visualizations
      this.setupAudioAnalysis(stream);

      console.log("Audio processing chain set up successfully");
      return destination.stream;
    } catch (error) {
      console.error("Failed to set up noise reduction:", error);
      this.showToast(
        "Audio processing setup failed, using original audio",
        "warning"
      );
      return stream; // Fallback to original stream
    }
  }

  scheduleRecognitionRestart() {
    if (this.speechRecognitionRestart) {
      clearTimeout(this.speechRecognitionRestart);
    }

    this.speechRecognitionRestart = setTimeout(() => {
      if (
        this.mediaRecorder &&
        this.mediaRecorder.state === "recording" &&
        this.speechRecognition
      ) {
        try {
          console.log("Restarting speech recognition...");
          this.speechRecognition.start();
        } catch (error) {
          console.error("Failed to restart speech recognition:", error);
        }
      }
    }, 1000); // Wait 1 second before restarting
  }

  async loadInitialData() {
    console.log("Loading initial data...");
    try {
      // Load classes for dropdowns (legacy)
      const classes = await this.fetchAPI("/classes");
      this.populateClassDropdowns(classes);
      this.populateAnalyticsClassDropdown(classes);
      // Load teacher mapped courses for new Class Management UI
      if (this.currentTeacher) {
        await this.loadTeacherCourseCombos();
        this.initCmDepts(); // pre-fill Dept dropdown for Dept→Program→Sem→Course cascade
      }

      // Load attendance history
      this.loadAttendanceHistory();

      // Load analytics if logged in
      if (this.currentTeacher) {
        this.refreshAnalytics();
      }
    } catch (error) {
      console.error("Failed to load initial data:", error);
      // Don't show toast on initial load failure as user might not be logged in yet
    }
  }

  validateInput(input) {
    if (!input) return;

    const value = input.value.trim();
    if (value.length === 0) {
      input.classList.remove("error");
      input.classList.remove("valid");
    } else if (input.type === "password" && value.length < 3) {
      input.classList.add("error");
      input.classList.remove("valid");
    } else {
      input.classList.remove("error");
      input.classList.add("valid");
    }
  }

  switchLoginType(type) {
    this.currentLoginType = type;

    // Update active button
    document.querySelectorAll(".login-type-btn").forEach((btn) => {
      btn.classList.remove("active");
    });
    document.querySelector(`[data-type="${type}"]`).classList.add("active");

    // Update demo sections
    document.querySelectorAll(".demo-section").forEach((section) => {
      section.classList.remove("active");
    });
    document.querySelector(`.${type}-demo`).classList.add("active");

    // Update login button text
    const loginButtonText = document.getElementById("loginButtonText");
    if (loginButtonText)
      loginButtonText.textContent =
        type === "admin" ? "Login as Admin" : "Login as Teacher";

    // Clear form validation
    const userIdInput = document.getElementById("userId");
    const passwordInput = document.getElementById("userPassword");
    if (userIdInput) {
      userIdInput.classList.remove("error", "valid");
      userIdInput.value = "";
    }
    if (passwordInput) {
      passwordInput.classList.remove("error", "valid");
      passwordInput.value = "";
    }
  }

  async handleLogin(e) {
    console.log("=== FRONTEND LOGIN ATTEMPT ===");
    this.addDebugInfo("🚀 Starting login process");
    e.preventDefault();

    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalBtnHTML = submitBtn ? submitBtn.innerHTML : "";
    this.addDebugInfo(`✓ Submit button found: ${!!submitBtn}`);

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML =
        '<i class="fas fa-spinner fa-spin"></i> Logging in...';
    }

    const userId = document.getElementById("userId").value.trim();
    const password = document.getElementById("userPassword").value;

    this.addDebugInfo(
      `📝 Form data: User ID = "${userId}", Password = ${password ? `"${password.length} chars"` : '"empty"'
      }`
    );
    this.addDebugInfo(`🏷️ Login type: ${this.currentLoginType}`);

    if (!userId || !password) {
      this.addDebugInfo("❌ Missing credentials detected");
      this.showToast("Please enter both ID and password", "warning");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHTML;
      }
      return;
    }

    try {
      this.addDebugInfo("🌐 Making API call to /auth/login...");
      const requestData = { teacherId: userId, password: password };

      const response = await this.fetchAPI("/auth/login", {
        method: "POST",
        body: JSON.stringify(requestData),
      });

      this.addDebugInfo(
        `📥 API response received: ${JSON.stringify(response, null, 2)}`
      );

      if (response.teacher) {
        this.addDebugInfo(
          `✅ Login successful! User: ${response.teacher.name} (${response.teacher.role})`
        );
        this.currentTeacher = response.teacher;
        // For admins, go straight to the separate Administrator Dashboard page
        if (response.teacher.role === "admin") {
          try {
            this.showToast(
              `Welcome, ${response.teacher.name}! Redirecting to Administrator Dashboard...`,
              "success"
            );
          } catch (_) { }
          window.location.href = "admin.html";
          return; // Skip rendering teacher dashboard
        }
        // Otherwise, show the regular teacher interface
        this.showTeacherInterface();
        this.showToast(`Welcome, ${response.teacher.name}!`, "success");
      } else {
        this.addDebugInfo("❌ Login failed: No teacher object in response");
        this.showToast("Login failed: Invalid server response", "error");
      }
    } catch (error) {
      this.addDebugInfo(`💥 Login error: ${error.message}`);
      this.addDebugInfo(
        `📋 Error details: ${JSON.stringify(
          {
            message: error.message,
            name: error.name,
            stack: error.stack?.split("\n")[0],
          },
          null,
          2
        )}`
      );

      console.error("Login error caught:", error);
      const message = error?.message?.includes("Failed to fetch")
        ? "Unable to reach server. Is it running?"
        : error.message;
      this.showToast("Login failed: " + message, "error");
    } finally {
      this.addDebugInfo("🏁 Login attempt completed, restoring button state");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHTML;
      }
    }
  }

  handleLogout() {
    this.currentTeacher = null;
    this.currentSession = null;
    this.currentClass = null;
    this.hideTeacherInterface();
    this.showToast("Logged out successfully", "success");
  }

  switchSection(section) {
    // Handle special cases
    if (section === "profile") {
      this.showProfilePage();
      return;
    }
    if (
      section === "admin" ||
      section === "adminCourses" ||
      section === "adminTeachers" ||
      section === "adminAttendance"
    ) {
      // Show the Admin page section instead of modal
      document.getElementById("profilePage").style.display = "none";
      document.getElementById("contentArea").style.display = "flex";

      this.currentSection = "admin";
      this.updateBreadcrumb("admin");

      document
        .querySelectorAll(".content-section")
        .forEach((contentSection) => {
          contentSection.classList.remove("active");
        });
      const map = {
        admin: "adminSection",
        adminCourses: "adminCoursesSection",
        adminTeachers: "adminTeachersSection",
        adminAttendance: "adminAttendanceSection",
      };
      const targetId = map[section] || "adminSection";
      const adminSection = document.getElementById(targetId);
      if (adminSection) {
        adminSection.classList.add("active");
        // Load initial data for each admin page
        if (section === "admin") {
          this.loadAdminCombos?.();
        } else if (section === "adminCourses") {
          this.openCoursesList(true); // auto-render table below header
        } else if (section === "adminTeachers") {
          this.openTeachersList(true);
        } else if (section === "adminAttendance") {
          this.openAttendanceList(true);
        }
      }
      // Close mobile nav if open
      if (window.innerWidth <= 768) {
        this.toggleMobileNav(false);
      }
      return;
    }

    // Ensure we're showing the main content area, not profile page
    document.getElementById("profilePage").style.display = "none";
    document.getElementById("contentArea").style.display = "flex";

    // Update current section
    this.currentSection = section;

    // Update breadcrumb
    this.updateBreadcrumb(section);

    // Update navigation active state
    document.querySelectorAll(".nav-item").forEach((item) => {
      item.classList.remove("active");
    });
    document
      .querySelector(`[data-section="${section}"]`)
      ?.classList.add("active");

    // Show/hide content sections
    document.querySelectorAll(".content-section").forEach((contentSection) => {
      contentSection.classList.remove("active");
    });

    const targetSection = document.getElementById(`${section}Section`);
    if (targetSection) {
      targetSection.classList.add("active");
    } else {
      console.warn(`Section ${section}Section not found`);
    }

    // Recompute footer spacer after section change
    this.ensureFooterPosition();

    // Handle special section logic
    if (section === "dashboard") {
      // Refresh dashboard stats when switching to dashboard
      this.loadDashboardStats();
    } else if (section === "recording") {
      // Show upload controls immediately (session already started from Class Management)
      const uploadSection = document.getElementById("uploadSection");
      if (uploadSection) uploadSection.style.display = "block";
      // Hide results section initially
      const resultsSection = document.getElementById("resultsSection");
      if (resultsSection) resultsSection.style.display = "none";
    } else if (section === "students") {
      // Load students for student management page
      this.loadStudentsForManagement();
    }

    // Close mobile nav if open
    if (window.innerWidth <= 768) {
      this.toggleMobileNav(false);
    }
  }

  updateBreadcrumb(section) {
    const breadcrumbItems = document.getElementById("breadcrumbItems");
    if (!breadcrumbItems) return;

    const sectionData = this.sectionTitles[section];
    if (!sectionData) return;

    // Build breadcrumb path
    const breadcrumbs = [
      {
        title: "Dashboard",
        icon: "fas fa-home",
        section: "dashboard",
        isActive: section === "dashboard",
      },
    ];

    // Add current section if not dashboard
    if (section !== "dashboard") {
      breadcrumbs.push({
        title: sectionData.title,
        icon: sectionData.icon,
        section: section,
        isActive: true,
      });
    }

    // Generate breadcrumb HTML
    const breadcrumbHTML = breadcrumbs
      .map((crumb, index) => {
        const isLast = index === breadcrumbs.length - 1;
        const classes = isLast ? "breadcrumb-item active" : "breadcrumb-item";
        const clickable = !isLast
          ? `onclick="app.switchSection('${crumb.section}')"`
          : "";

        return `
                <span class="${classes}" ${clickable}>
                    <i class="${crumb.icon}"></i>
                    <span>${crumb.title}</span>
                </span>
                ${!isLast
            ? '<i class="fas fa-chevron-right breadcrumb-separator"></i>'
            : ""
          }
            `;
      })
      .join("");

    breadcrumbItems.innerHTML = breadcrumbHTML;

    // Store breadcrumb history for complex navigation flows
    this.breadcrumbHistory = breadcrumbs;
  }

  applySidebarCollapsed(collapsed) {
    this.sidebarCollapsed = !!collapsed;
    const sidebar = document.getElementById("sidebar");
    const contentArea = document.getElementById("contentArea");
    const footer = document.getElementById("footer");
    const breadcrumbNav = document.getElementById("breadcrumbNav");

    if (this.sidebarCollapsed) {
      sidebar?.classList.add("collapsed");
      contentArea?.classList.add("sidebar-collapsed");
      footer?.classList.add("has-sidebar");
      footer?.classList.add("sidebar-collapsed");
      breadcrumbNav?.classList.add("collapsed");
      // Add tooltips to nav items
      document.querySelectorAll(".nav-item").forEach((item) => {
        const span = item.querySelector("span");
        if (span) item.setAttribute("data-tooltip", span.textContent || "");
      });
    } else {
      sidebar?.classList.remove("collapsed");
      contentArea?.classList.remove("sidebar-collapsed");
      footer?.classList.remove("sidebar-collapsed");
      footer?.classList.add("has-sidebar");
      breadcrumbNav?.classList.remove("collapsed");
      // Remove tooltips
      document
        .querySelectorAll(".nav-item")
        .forEach((item) => item.removeAttribute("data-tooltip"));
    }
    // Persist preference
    try {
      localStorage.setItem(
        "teacherSidebarCollapsed",
        this.sidebarCollapsed ? "1" : "0"
      );
    } catch (_) { }
    // Recalculate footer spacer after layout change
    this.ensureFooterPosition();
  }

  toggleSidebarCollapse() {
    this.applySidebarCollapsed(!this.sidebarCollapsed);
  }

  toggleMobileNav(force = null) {
    const sidebar = document.getElementById("sidebar");
    if (!sidebar) return;

    if (force !== null) {
      this.sidebarOpen = force;
    } else {
      this.sidebarOpen = !this.sidebarOpen;
    }

    if (this.sidebarOpen) {
      sidebar.classList.add("active");
    } else {
      sidebar.classList.remove("active");
    }
  }

  // Admin page data loaders/actions

  openAdminListModal({ title, columns, rows, toolbarHTML = "" }) {
    const modal = document.getElementById("adminListModal");
    const titleEl = document.getElementById("adminListTitle");
    const thead = document.getElementById("adminListThead");
    const tbody = document.getElementById("adminListTbody");
    const toolbar = document.getElementById("adminListToolbar");
    if (!modal || !titleEl || !thead || !tbody) return;
    titleEl.textContent = title;
    toolbar.innerHTML = toolbarHTML || "";
    thead.innerHTML = `<tr>${columns
      .map((c) => `<th>${c.label}</th>`)
      .join("")}</tr>`;
    tbody.innerHTML = (rows || [])
      .map(
        (r) =>
          `<tr>${columns
            .map((c) => `<td>${r[c.key] ?? ""}</td>`)
            .join("")}</tr>`
      )
      .join("");
    modal.classList.add("active");
    document
      .getElementById("closeAdminListModal")
      ?.addEventListener("click", () => modal.classList.remove("active"), {
        once: true,
      });
  }

  // Data loaders for view-all buttons
  async openStudentsList(embed = false) {
    try {
      const rows = await this.fetchAPI("/students");
      const columns = [
        { key: "roll_number", label: "Roll No." },
        { key: "name", label: "Name" },
        { key: "class_name", label: "Class" },
      ];
      if (embed)
        return this.renderEmbeddedTable(
          "adminTeachersCoursesEmbedFallback",
          "adminCoursesTable",
          "adminCoursesBody",
          columns,
          rows
        ); // no-op if id not present
      this.openAdminListModal({
        title: "All Registered Students",
        columns,
        rows,
      });
    } catch (e) {
      this.showToast(e.message || "Failed to load students", "error");
    }
  }

  async openCoursesList(embed = false) {
    try {
      const rows = await this.fetchAPI("/admin/courses/all");
      const columns = [
        { key: "department_name", label: "Department" },
        { key: "program_name", label: "Program" },
        { key: "semester", label: "Semester" },
        { key: "course_name", label: "Course" },
        { key: "teachers_count", label: "Teachers" },
      ];
      if (embed)
        return this.renderEmbeddedTable(
          "adminCoursesSection",
          "adminCoursesTable",
          "adminCoursesBody",
          columns,
          rows
        );
      this.openAdminListModal({ title: "All Enrolled Courses", columns, rows });
    } catch (e) {
      this.showToast(e.message || "Failed to load courses", "error");
    }
  }

  async openTeachersList(embed = false) {
    try {
      const rows = await this.fetchAPI("/admin/teachers/overview");
      const columns = [
        { key: "id", label: "ID" },
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "department", label: "Department" },
        { key: "subject", label: "Subject" },
        { key: "role", label: "Role" },
      ];
      if (embed)
        return this.renderEmbeddedTable(
          "adminTeachersSection",
          "adminTeachersTable",
          "adminTeachersBody",
          columns,
          rows
        );
      this.openAdminListModal({
        title: "All Enrolled Teachers",
        columns,
        rows,
      });
    } catch (e) {
      this.showToast(e.message || "Failed to load teachers", "error");
    }
  }

  async openAttendanceList(embed = false) {
    try {
      // Prefer analytics endpoint if available; fall back to students list
      let rows = [];
      let usedAnalytics = false;
      try {
        const resp = await fetch("/analytics/students");
        if (resp.ok) {
          rows = await resp.json();
          usedAnalytics = true;
        }
      } catch (_) { }
      if (!rows || rows.length === 0) {
        rows = await this.fetchAPI("/students");
      }
      // Normalize keys
      rows = rows.map((r) => ({
        name: r.name,
        class_name: r.class_name || r.className || "",
        present: r.present ?? r.present_count ?? "-",
        absent: r.absent ?? r.absent_count ?? "-",
        attendance_rate:
          r.attendance_rate ?? r.rate ?? r.attendanceRate ?? null,
      }));
      const columns = [
        { key: "name", label: "Student" },
        { key: "class_name", label: "Class" },
        { key: "present", label: "Present" },
        { key: "absent", label: "Absent" },
        { key: "attendance_rate", label: "Attendance %" },
      ];
      const toolbar = `
                <div style="display:flex;gap:0.5rem;align-items:center;">
                    <input type="number" id="minRate" placeholder="Min %" style="padding:0.4rem;border:1px solid #ddd;border-radius:6px;width:90px;" />
                    <button class="btn btn-outline btn-sm" id="applyRateFilter">Apply</button>
                </div>`;
      if (embed) {
        this.renderEmbeddedTable(
          "adminAttendanceSection",
          "adminAttendanceTable",
          "adminAttendanceBody",
          columns,
          rows
        );
        // simple inline filter
        const applyFilter = () => {
          const v =
            parseInt(
              document.getElementById("adminMinRate")?.value || "0",
              10
            ) || 0;
          const filtered = rows.filter(
            (r) => (parseFloat(r.attendance_rate) || 0) >= v
          );
          this.renderEmbeddedTable(
            "adminAttendanceSection",
            "adminAttendanceTable",
            "adminAttendanceBody",
            columns,
            filtered
          );
        };
        return;
      }
      this.openAdminListModal({
        title: "Attendance — View & Filter",
        columns,
        rows,
        toolbarHTML: toolbar,
      });
      document
        .getElementById("applyRateFilter")
        ?.addEventListener("click", () => {
          const min =
            parseInt(document.getElementById("minRate").value || "0", 10) || 0;
          const filtered = rows.filter(
            (r) => (parseFloat(r.attendance_rate) || 0) >= min
          );
          this.openAdminListModal({
            title: "Attendance — View & Filter",
            columns,
            rows: filtered,
            toolbarHTML: toolbar,
          });
        });
    } catch (e) {
      this.showToast(e.message || "Failed to load attendance", "error");
    }
  }

  // Render table inside page section (for admin pages)
  renderEmbeddedTable(sectionId, tableId, tbodyId, columns, rows) {
    const section = document.getElementById(sectionId);
    const thead = document.querySelector(`#${tableId} thead`);
    const tbody = document.getElementById(tbodyId);
    if (!section || !thead || !tbody) return;
    thead.innerHTML = `<tr>${columns
      .map((c) => `<th>${c.label}</th>`)
      .join("")}</tr>`;
    tbody.innerHTML = (rows || [])
      .map(
        (r) =>
          `<tr>${columns
            .map((c) => `<td>${r[c.key] ?? ""}</td>`)
            .join("")}</tr>`
      )
      .join("");
  }

  // Admin page data loaders/actions
  async loadAdminCombos() {
    try {
      // Populate all department selects on the admin page
      const depts = await this.fetchAPI("/admin/departments");
      const deptSelectIds = [
        "adminProgramDept",
        "adminCourseDept",
        "mapDept",
        "teacherDept",
      ];
      deptSelectIds.forEach((id) =>
        this.populateSelect(id, depts, "Select department...")
      );
    } catch (e) {
      console.error("Failed to load admin combos", e);
    }
  }

  populateSelect(
    selectId,
    items,
    placeholder,
    map = { value: "id", label: "name" }
  ) {
    const select = document.getElementById(selectId);
    if (!select) return;
    const first = select.firstElementChild; // keep first placeholder
    select.innerHTML = "";
    if (placeholder) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = placeholder;
      select.appendChild(opt);
    } else if (first) {
      select.appendChild(first);
    }
    (items || []).forEach((it) => {
      const option = document.createElement("option");
      option.value = it[map.value];
      option.textContent = it[map.label];
      select.appendChild(option);
    });
  }

  async populateProgramsFor(departmentId, selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    if (!departmentId) {
      this.populateSelect(selectId, [], "Select program...");
      return;
    }
    const programs = await this.fetchAPI(
      `/admin/programs?department_id=${departmentId}`
    );
    this.populateSelect(selectId, programs, "Select program...");
  }

  async populateCoursesFor(programId, semester, selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    if (!programId || !semester) {
      this.populateSelect(selectId, [], "Select course...");
      return;
    }
    const courses = await this.fetchAPI(
      `/admin/courses?program_id=${programId}&semester=${semester}`
    );
    this.populateSelect(selectId, courses, "Select course...");
  }

  async createDepartment() {
    const name = document.getElementById("adminDeptName")?.value?.trim();
    if (!name) return this.showToast("Enter department name", "warning");
    try {
      await this.fetchAPI("/admin/departments", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      this.showToast("Department added", "success");
      document.getElementById("adminDeptName").value = "";
      await this.loadAdminCombos();
    } catch (e) {
      this.showToast(e.message || "Failed to add department", "error");
    }
  }

  async createProgram() {
    const deptId = document.getElementById("adminProgramDept")?.value;
    const name = document.getElementById("adminProgramName")?.value?.trim();
    if (!deptId || !name)
      return this.showToast(
        "Select department and enter program name",
        "warning"
      );
    try {
      await this.fetchAPI("/admin/programs", {
        method: "POST",
        body: JSON.stringify({ department_id: parseInt(deptId), name }),
      });
      this.showToast("Program added", "success");
      document.getElementById("adminProgramName").value = "";
      // If course panel is on same dept, refresh its program list
      const courseDeptSel = document.getElementById("adminCourseDept");
      if (courseDeptSel && courseDeptSel.value === deptId) {
        await this.populateProgramsFor(deptId, "adminCourseProgram");
      }
    } catch (e) {
      this.showToast(e.message || "Failed to add program", "error");
    }
  }

  async createCourse() {
    const deptId = document.getElementById("adminCourseDept")?.value;
    const programId = document.getElementById("adminCourseProgram")?.value;
    const semester = document.getElementById("adminCourseSemester")?.value;
    const name = document.getElementById("adminCourseName")?.value?.trim();
    if (!deptId || !programId || !semester || !name)
      return this.showToast(
        "Select dept, program, semester and enter course name",
        "warning"
      );
    try {
      await this.fetchAPI("/admin/courses", {
        method: "POST",
        body: JSON.stringify({
          program_id: parseInt(programId),
          semester: parseInt(semester),
          name,
        }),
      });
      this.showToast("Course added", "success");
      document.getElementById("adminCourseName").value = "";
    } catch (e) {
      this.showToast(e.message || "Failed to add course", "error");
    }
  }

  async uploadStudentsExcel() {
    const deptId = document.getElementById("mapDept")?.value;
    const programId = document.getElementById("mapProgram")?.value;
    const semester = document.getElementById("mapSemester")?.value;
    const fileInput = document.getElementById("mapStudentsFile");
    const status = document.getElementById("mapStudentsStatus");
    if (!deptId || !programId || !semester)
      return this.showToast(
        "Select department, program and semester",
        "warning"
      );
    if (!fileInput?.files?.[0])
      return this.showToast("Choose an Excel file (.xlsx)", "warning");
    try {
      const form = new FormData();
      form.append("department_id", String(deptId));
      form.append("program_id", String(programId));
      form.append("semester", String(semester));
      form.append("file", fileInput.files[0]);
      status.textContent = "Uploading and processing...";
      const resp = await fetch("/admin/students/upload", {
        method: "POST",
        body: form,
        cache: "no-store",
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || "Upload failed");
      const ins = Number(data.inserted || 0);
      const upd = Number(data.updated || 0);
      const skipped = Number(data.skipped || 0);
      status.textContent = `Result → Inserted: ${ins} | Updated: ${upd} | Skipped: ${skipped}`;
      if (ins + upd > 0)
        this.showToast("Students mapped successfully", "success");
      else
        this.showToast(
          "No rows imported. Check column headers and data format.",
          "warning"
        );
    } catch (e) {
      status.textContent = "";
      this.showToast(e.message || "Failed to map students", "error");
    }
  }

  async addTeacherToCourse() {
    const deptId = document.getElementById("teacherDept")?.value;
    const programId = document.getElementById("teacherProgram")?.value;
    const semester = document.getElementById("teacherSemester")?.value;
    const courseId = document.getElementById("teacherCourse")?.value;
    const teacherUserId = document
      .getElementById("teacherUserId")
      ?.value?.trim();
    const teacherName = document.getElementById("teacherName")?.value?.trim();
    if (!deptId || !programId || !semester || !courseId)
      return this.showToast(
        "Select dept, program, semester and course",
        "warning"
      );
    if (!teacherUserId || !teacherName)
      return this.showToast("Enter teacher user ID and name", "warning");
    try {
      await this.fetchAPI("/admin/add-teacher-to-course", {
        method: "POST",
        body: JSON.stringify({
          teacher_id: teacherUserId,
          teacher_name: teacherName,
          course_id: parseInt(courseId),
        }),
      });
      this.showToast("Teacher mapped to course", "success");
      document.getElementById("teacherUserId").value = "";
      document.getElementById("teacherName").value = "";
    } catch (e) {
      this.showToast(e.message || "Failed to map teacher", "error");
    }
  }

  getUniversityProfile() {
    try {
      return JSON.parse(localStorage.getItem("universityProfile") || "{}");
    } catch (_) {
      return {};
    }
  }

  async updateUniversityHeaderLogo() {
    // Try server first
    try {
      const res = await fetch("/university/profile");
      if (res.ok) {
        const sv = await res.json();
        if (sv) localStorage.setItem("universityProfile", JSON.stringify(sv));
      }
    } catch (_) { }
    const uni = this.getUniversityProfile();
    const badge = document.getElementById("uniHeaderLogo");
    if (!badge) return;
    badge.innerHTML = "";
    if (uni.image) {
      const img = document.createElement("img");
      img.src = uni.image;
      img.alt = "University Logo";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      badge.appendChild(img);
    } else {
      const ph = document.createElement("div");
      ph.className = "header-avatar-placeholder";
      ph.innerHTML = '<i class="fas fa-university"></i>';
      badge.appendChild(ph);
    }
    badge.title = uni.name
      ? `${uni.name}${uni.tagline ? " — " + uni.tagline : ""}`
      : "University Details";
  }

  openUniversityDetailsModal() {
    const uni = this.getUniversityProfile();
    const modal = document.getElementById("universityDetailsModal");
    if (!modal) return;
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val || "";
    };
    // Avatar
    const avatar = document.getElementById("uniDetailAvatar");
    if (avatar) {
      avatar.innerHTML = "";
      if (uni.image) {
        const img = new Image();
        img.src = uni.image;
        avatar.appendChild(img);
      } else {
        avatar.innerHTML = '<i class="fas fa-university"></i>';
      }
    }
    set("uniDetailName", uni.name || "");
    set("uniDetailTagline", uni.tagline || "");
    set("uniDetailEmail", uni.email || "");
    set("uniDetailPhone", uni.phone || "");
    set("uniDetailWebsite", uni.website || "");
    const addr = document.getElementById("uniDetailAddress");
    if (addr) addr.value = uni.address || "";
    modal.classList.add("active");
  }

  closeUniversityDetailsModal() {
    document
      .getElementById("universityDetailsModal")
      ?.classList.remove("active");
  }

  updateFooter() {
    // Set the exact requested text and do not override it dynamically elsewhere
    const copyrightText = document.querySelector(
      ".footer-bottom .footer-bottom-content.center p"
    );
    if (copyrightText) {
      copyrightText.textContent = "©AlgoBreakers. | 2025 | All rights reserved";
    }

    // Update footer build info (kept no-op if element absent)
    const footerBuild = document.querySelector(".footer-build");
    if (footerBuild) {
      if (window.location.pathname.includes("admin.html")) {
        footerBuild.textContent = "Admin Console";
      } else if (window.location.pathname.includes("student.html")) {
        footerBuild.textContent = "Student Portal";
      } else {
        footerBuild.textContent = "Teacher Portal";
      }
    }

    // Ensure footer positioning is correct
    this.ensureFooterPosition();
  }

  // Ensure the footer always appears after "much" scroll.
  // If content is short, insert a spacer before the footer to create extra scroll distance.
  ensureFooterPosition() {
    try {
      const app = document.querySelector(".app-container") || document.body;
      const footer = document.getElementById("footer");
      if (!footer || !app) return;

      // Create spacer node just before the footer if missing
      let spacer = document.getElementById("footer-spacer");
      if (!spacer) {
        spacer = document.createElement("div");
        spacer.id = "footer-spacer";
        spacer.style.width = "100%";
        spacer.style.height = "0px";
        spacer.style.pointerEvents = "none";
        spacer.style.flexShrink = "0";
        app.insertBefore(spacer, footer);
      }

      // Reset height to measure true content height
      spacer.style.height = "0px";

      // Define minimum scroll amount before hitting footer
      const MIN_SCROLL_BEFORE_FOOTER = Math.max(
        1000,
        Math.round(window.innerHeight * 1.5)
      );

      // Current available scroll distance
      const docEl = document.documentElement;
      const currentScrollable = docEl.scrollHeight - window.innerHeight;

      // If current scrollable area is less than required, grow the spacer
      const neededExtra = Math.max(
        0,
        MIN_SCROLL_BEFORE_FOOTER - currentScrollable
      );
      spacer.style.height = neededExtra + "px";
    } catch (e) {
      try {
        console.warn("Teacher ensureFooterPosition warning:", e?.message || e);
      } catch (_) { }
    }
  }

  showTeacherInterface() {
    // Hide login section
    document.getElementById("loginSection").style.display = "none";

    // Hide profile page (make sure it's not showing)
    document.getElementById("profilePage").style.display = "none";

    // Show main interface
    document.getElementById("sidebar").style.display = "block";
    document.getElementById("contentArea").style.display = "flex";
    document.getElementById("footer")?.classList.remove("sidebar-collapsed");
    document.getElementById("footer")?.classList.add("has-sidebar");
    document.getElementById("breadcrumbNav").style.display = "block";
    const teacherInfo = document.getElementById("teacherInfo");
    if (teacherInfo) teacherInfo.style.display = "flex";
    const roleText =
      this.currentTeacher.role === "admin" ? "Administrator" : "Teacher";
    document.getElementById("teacherRole").textContent = roleText;
    // Update teacher name in header
    const nameEl = document.getElementById("teacherName");
    if (nameEl && this.currentTeacher)
      nameEl.textContent = this.currentTeacher.name || "Teacher";

    // Admin combos for filters (students section)
    this.loadStudentFilterCombos().catch(console.error);
    this.initStudentSearch();

    // Show admin button if user is admin
    const adminBtn = document.getElementById("adminBtn");
    const adminNavItem = document.querySelector(".nav-item.admin-only");

    if (this.currentTeacher.role === "admin") {
      if (adminBtn) {
        adminBtn.style.display = "inline-flex";
        adminBtn.disabled = false;
        adminBtn.classList.remove("btn-disabled");
      }
      if (adminNavItem) {
        adminNavItem.style.display = "flex";
      }
      // Show any other admin-only nav items
      document.querySelectorAll(".nav-item.admin-only").forEach((el) => {
        el.style.display = "flex";
      });
    } else {
      if (adminBtn) {
        adminBtn.style.display = "none";
        adminBtn.disabled = true;
      }
      // Hide all admin-only nav entries
      document.querySelectorAll(".nav-item.admin-only").forEach((el) => {
        el.style.display = "none";
      });
    }

    // Load profile image if available
    this.updateHeaderProfileImage();
    // Load university logo in header for teachers
    this.updateUniversityHeaderLogo();

    // Update footer
    try {
      this.updateFooter();
    } catch (e) { }

    // Apply default collapsed sidebar (icons-only)
    const initCollapsed = (() => {
      try {
        return (localStorage.getItem("teacherSidebarCollapsed") || "1") === "1";
      } catch (_) {
        return true;
      }
    })();
    this.applySidebarCollapsed(initCollapsed);

    // Initialize notifications system
    this.initializeNotifications();

    // Initialize default section: Admin for admins, Dashboard for teachers
    setTimeout(() => {
      if (this.currentTeacher?.role === "admin") {
        this.switchSection("admin");
      } else {
        this.switchSection("dashboard");
      }
    }, 300);

    // Load dashboard stats and initial analytics data
    setTimeout(() => {
      this.loadDashboardStats();
      this.refreshAnalytics();
      // Prime teacher course combos after UI visible
      this.loadTeacherCourseCombos().catch(() => { });
    }, 500);
  }

  hideTeacherInterface() {
    document.getElementById("loginSection").style.display = "flex";
    document.getElementById("sidebar").style.display = "none";
    document.getElementById("contentArea").style.display = "none";
    document.getElementById("footer").style.display = "none";
    document.getElementById("teacherInfo").style.display = "none";
    document.getElementById("breadcrumbNav").style.display = "none";
    document.getElementById("uploadSection").style.display = "none";
    document.getElementById("resultsSection").style.display = "none";

    // Hide admin elements
    const adminBtn = document.getElementById("adminBtn");
    const adminNavItem = document.querySelector(".nav-item.admin-only");
    if (adminBtn) {
      adminBtn.style.display = "none";
    }
    if (adminNavItem) {
      adminNavItem.style.display = "none";
    }

    // Reset navigation state
    this.currentSection = "dashboard";
    this.sidebarOpen = false;

    // Update footer
    try {
      this.updateFooter();
    } catch (e) { }
  }

  showSidebarSettings() {
    // Simple toast notification for now - can be expanded to full modal
    const features = [
      "✓ Collapsible sidebar (click the bars icon)",
      "✓ Responsive mobile navigation",
      "✓ Section-based navigation",
      "✓ Admin panel access (for admin users)",
      "✓ Profile management",
    ];

    this.showToast(
      `Sidebar Features Available:\n${features.join("\n")}`,
      "info"
    );
  }

  async loadDashboardStats() {
    try {
      const stats = await this.fetchAPI("/analytics/dashboard");

      // Update dashboard stat cards
      document.getElementById("dashTotalStudents").textContent =
        stats.totalStudents || 0;
      document.getElementById("dashTotalSessions").textContent =
        stats.sessionsToday || 0;
      document.getElementById("dashAttendanceRate").textContent = `${stats.attendanceRate || 0
        }%`;
      document.getElementById("dashActiveClasses").textContent =
        stats.activeClasses || 0;

      // Load recent activity
      this.loadRecentActivity();
      this.wireQuickActions();
    } catch (error) {
      console.error("Failed to load dashboard stats:", error);
      // Set default values on error
      document.getElementById("dashTotalStudents").textContent = "0";
      document.getElementById("dashTotalSessions").textContent = "0";
      document.getElementById("dashAttendanceRate").textContent = "0%";
      document.getElementById("dashActiveClasses").textContent = "0";
    }
  }

  async loadRecentActivity() {
    try {
      const history = await this.fetchAPI("/history");
      const list = document.getElementById("recentActivityList");
      if (!list) return;
      list.innerHTML = "";
      const items = (history || []).slice(0, 5);
      if (items.length === 0) {
        list.innerHTML = "<li>No recent sessions</li>";
        return;
      }
      items.forEach((rec) => {
        const date = new Date(rec.created_at).toLocaleDateString();
        const li = document.createElement("li");
        li.textContent = `${date} — ${rec.name || "Session"} (${rec.class_name
          }) • P:${rec.present_count || 0} / A:${rec.absent_count || 0}`;
        list.appendChild(li);
      });
    } catch (error) {
      const list = document.getElementById("recentActivityList");
      if (list) list.innerHTML = "<li>Failed to load activity</li>";
    }
  }

  wireQuickActions() {
    document
      .getElementById("qaStartSession")
      ?.addEventListener("click", () => this.switchSection("classes"));
    document
      .getElementById("qaManageStudents")
      ?.addEventListener("click", () => this.switchSection("students"));
    document
      .getElementById("qaUploadAudio")
      ?.addEventListener("click", () => this.switchSection("recording"));
    document
      .getElementById("qaViewHistory")
      ?.addEventListener("click", () => this.switchSection("history"));
  }

  async showAdminPanel() {
    if (!this.currentTeacher || this.currentTeacher.role !== "admin") {
      this.showToast("Access denied. Admin privileges required.", "error");
      return;
    }
    const modal = document.getElementById("adminModal");
    modal.classList.add("active");
    await this.loadTeachers();
  }

  populateClassDropdowns(classes) {
    const selects = [
      document.getElementById("classSelect"),
      document.getElementById("studentClass"),
      document.getElementById("studentManagementClassFilter"),
      document.getElementById("analyticsClass"),
    ];

    selects.forEach((select) => {
      if (select) {
        // Clear existing options (except first placeholder)
        const placeholder = select.firstElementChild;
        select.innerHTML = "";
        if (placeholder) select.appendChild(placeholder);

        classes.forEach((cls) => {
          const option = document.createElement("option");
          option.value = cls.id;
          option.textContent = cls.name;
          select.appendChild(option);
        });
      }
    });
  }

  async loadStudents(classId) {
    if (!classId) return;

    try {
      const students = await this.fetchAPI(`/students?class_id=${classId}`);
      this.displayStudents(students);
    } catch (error) {
      console.error("Failed to load students:", error);
      this.showToast("Failed to load students", "error");
    }
  }

  async loadStudentsForManagement(classId = null) {
    try {
      // Load students - either all or for specific class
      const endpoint = classId ? `/students?class_id=${classId}` : "/students";
      const students = await this.fetchAPI(endpoint);
      console.log("Loaded students for management:", students);
      this.displayStudentsForManagement(students, classId);
      this.updateStudentFilterInfo(classId);
    } catch (error) {
      console.error("Failed to load students for management:", error);
      this.showToast("Failed to load students", "error");
    }
  }

  async filterStudentsByClass(classId) {
    await this.loadStudentsForManagement(classId || null);
  }

  // ── Recording page: cascading selectors ────────────────────────────────────
  async initRecDepts() {
    const sel = document.getElementById("recDept");
    if (!sel) return;
    try {
      const depts = await this.fetchAPI("/api/departments");
      sel.innerHTML = '<option value="">Select department…</option>';
      depts.forEach(d => {
        const o = document.createElement("option");
        o.value = d.id; o.textContent = d.name;
        sel.appendChild(o);
      });
    } catch (e) { console.warn("initRecDepts:", e.message); }
  }

  async recOnDeptChange() {
    const deptId = document.getElementById("recDept")?.value;
    const progSel = document.getElementById("recProgram");
    const semSel = document.getElementById("recSemester");
    const courSel = document.getElementById("recCourse");
    const btn = document.getElementById("recStartSessionBtn");
    [progSel, semSel, courSel].forEach(s => { if (s) { s.innerHTML = '<option value="">—</option>'; s.disabled = true; } });
    if (btn) btn.disabled = true;
    if (!deptId) return;
    try {
      const progs = await this.fetchAPI(`/api/programs?department_id=${deptId}`);
      progSel.innerHTML = '<option value="">Select program…</option>';
      progs.forEach(p => {
        const o = document.createElement("option");
        o.value = p.id; o.textContent = p.name;
        progSel.appendChild(o);
      });
      progSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  async recOnProgramChange() {
    const progId = document.getElementById("recProgram")?.value;
    const semSel = document.getElementById("recSemester");
    const courSel = document.getElementById("recCourse");
    const btn = document.getElementById("recStartSessionBtn");
    [semSel, courSel].forEach(s => { if (s) { s.innerHTML = '<option value="">—</option>'; s.disabled = true; } });
    if (btn) btn.disabled = true;
    if (!progId) return;
    try {
      const sems = await this.fetchAPI(`/api/semesters?program_id=${progId}`);
      semSel.innerHTML = '<option value="">Select semester…</option>';
      sems.forEach(sem => {
        const o = document.createElement("option");
        o.value = sem; o.textContent = `Semester ${sem}`;
        semSel.appendChild(o);
      });
      semSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  async recOnSemesterChange() {
    const progId = document.getElementById("recProgram")?.value;
    const sem = document.getElementById("recSemester")?.value;
    const courSel = document.getElementById("recCourse");
    const btn = document.getElementById("recStartSessionBtn");
    if (courSel) { courSel.innerHTML = '<option value="">—</option>'; courSel.disabled = true; }
    if (btn) btn.disabled = true;
    if (!progId || !sem) return;
    try {
      const teacherId = this.currentTeacher?.id || null;
      const url = `/api/courses?program_id=${progId}&semester=${sem}${teacherId ? `&teacher_id=${teacherId}` : ""}`;
      const courses = await this.fetchAPI(url);
      courSel.innerHTML = '<option value="">Select course…</option>';
      courses.forEach(c => {
        const o = document.createElement("option");
        o.value = c.id; o.textContent = c.name;
        o.dataset.programId = c.program_id;
        o.dataset.semester = c.semester;
        courSel.appendChild(o);
      });
      courSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  async startRecSession() {
    const courseEl = document.getElementById("recCourse");
    const courseId = courseEl?.value;
    const room = document.getElementById("recRoom")?.value || "";
    if (!courseId) { this.showToast("Please select a course first.", "warning"); return; }

    const selOpt = courseEl.querySelector(`option[value="${courseId}"]`);
    const programId = selOpt?.dataset.programId || document.getElementById("recProgram")?.value;
    const semester = selOpt?.dataset.semester || document.getElementById("recSemester")?.value;
    const courseName = selOpt?.textContent || "Session";

    try {
      // Reuse existing startSession logic — find/create matching class
      const resp = await this.fetchAPI("/sessions/bycourse", {
        method: "POST",
        body: JSON.stringify({
          course_id: courseId,
          program_id: programId,
          semester,
          room_number: room,
          teacher_id: this.currentTeacher?.id || null,
        }),
      });

      this.currentSession = { id: resp.id, class_id: resp.class_id, name: courseName };
      this.currentClass = resp.class_id;
      this.recProgramId = parseInt(programId);
      this.recSemester = parseInt(semester);

      // Pre-load student names for this program+semester
      try {
        const students = await this.fetchAPI(`/students?program_id=${programId}&semester=${semester}`);
        this.classStudents = new Map();
        students.forEach(s => this.classStudents.set(Number(s.roll_number), s.name));
      } catch (_) { this.classStudents = new Map(); }

      // Swap selectors → badge
      document.getElementById("recSelectors").style.display = "none";
      const badge = document.getElementById("recSessionBadge");
      badge.style.display = "flex";
      document.getElementById("recSessionLabel").textContent =
        `🎓 ${courseName} | Sem ${semester} | ${room || "No room"}`;

      // Show the recording controls
      document.getElementById("uploadSection").style.display = "block";
      this.showToast(`Session started: ${courseName}`, "success");
    } catch (e) {
      this.showToast("Failed to start session: " + e.message, "error");
    }
  }

  endRecSession() {
    this.currentSession = null;
    this.currentClass = null;
    this.recProgramId = null;
    this.recSemester = null;
    this.classStudents = new Map();
    document.getElementById("uploadSection").style.display = "none";
    document.getElementById("resultsSection").style.display = "none";
    this.showToast("Session ended.", "info");
  }

  // ── Class Management page: Dept→Program→Sem→Course cascade ─────────────────
  async initCmDepts() {
    const sel = document.getElementById("cmDept");
    if (!sel || sel.options.length > 1) return; // already populated
    try {
      const depts = await this.fetchAPI("/api/departments");
      sel.innerHTML = '<option value="">Select department…</option>';
      depts.forEach(d => {
        const o = document.createElement("option");
        o.value = d.id; o.textContent = d.name;
        sel.appendChild(o);
      });
    } catch (e) { console.warn("initCmDepts:", e.message); }
  }

  async updateCmPrograms() {
    const deptId = document.getElementById("cmDept")?.value;
    const progSel = document.getElementById("cmProgram");
    const semSel = document.getElementById("cmSemester");
    const courSel = document.getElementById("cmCourse");
    [progSel, semSel, courSel].forEach(s => { if (s) { s.innerHTML = '<option value="">—</option>'; s.disabled = true; } });
    if (!deptId) return;
    try {
      const progs = await this.fetchAPI(`/api/programs?department_id=${deptId}`);
      progSel.innerHTML = '<option value="">Select program…</option>';
      progs.forEach(p => {
        const o = document.createElement("option");
        o.value = p.id; o.textContent = p.name;
        progSel.appendChild(o);
      });
      progSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  async updateCmSemesters() {
    const progId = document.getElementById("cmProgram")?.value;
    const semSel = document.getElementById("cmSemester");
    const courSel = document.getElementById("cmCourse");
    [semSel, courSel].forEach(s => { if (s) { s.innerHTML = '<option value="">—</option>'; s.disabled = true; } });
    if (!progId) return;
    try {
      const sems = await this.fetchAPI(`/api/semesters?program_id=${progId}`);
      semSel.innerHTML = '<option value="">Select semester…</option>';
      sems.forEach(sem => {
        const o = document.createElement("option");
        o.value = sem; o.textContent = `Semester ${sem}`;
        semSel.appendChild(o);
      });
      semSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  async updateCmCourses() {
    const progId = document.getElementById("cmProgram")?.value;
    const sem = document.getElementById("cmSemester")?.value;
    const courSel = document.getElementById("cmCourse");
    if (courSel) { courSel.innerHTML = '<option value="">—</option>'; courSel.disabled = true; }
    if (!progId || !sem) return;
    try {
      const tid = this.currentTeacher?.id || null;
      const url = `/api/courses?program_id=${progId}&semester=${sem}${tid ? `&teacher_id=${tid}` : ""}`;
      const courses = await this.fetchAPI(url);
      courSel.innerHTML = '<option value="">Select course…</option>';
      courses.forEach(c => {
        const o = document.createElement("option");
        o.value = c.id; o.textContent = c.name;
        o.dataset.programId = c.program_id;
        o.dataset.semester = c.semester;
        courSel.appendChild(o);
      });
      courSel.disabled = false;
    } catch (e) { console.warn(e); }
  }

  updateStudentFilterInfo(classId) {
    const filterInfo = document.getElementById("studentFilterText");
    if (!filterInfo) return;

    if (classId) {
      const classSelect = document.getElementById(
        "studentManagementClassFilter"
      );
      const selectedOption = classSelect?.querySelector(
        `option[value="${classId}"]`
      );
      const className = selectedOption?.textContent || "Selected Class";
      filterInfo.textContent = `Showing students from ${className}`;
    } else {
      filterInfo.textContent = "Showing all students from all classes";
    }
  }

  displayStudents(students) {
    const studentsGrid = document.getElementById("studentsGrid");
    if (!studentsGrid) return;

    studentsGrid.innerHTML = "";

    if (students.length === 0) {
      studentsGrid.innerHTML =
        "<p>No students found. Add some students to get started.</p>";
      this.ensureFooterPosition();
      return;
    }

    students.forEach((student) => {
      const card = document.createElement("div");
      card.className = "student-card";
      card.innerHTML = `
                <h4>${student.name}</h4>
                <p>Roll Number: ${student.roll_number}</p>
            `;
      studentsGrid.appendChild(card);
    });
    this.ensureFooterPosition();
  }

  displayStudentsForManagement(students, classId = null) {
    const studentsGrid = document.getElementById("studentsGrid");
    if (!studentsGrid) return;

    studentsGrid.innerHTML = "";

    if (students.length === 0) {
      const message = classId
        ? "No students found in this class. Add some students to get started."
        : "No students found in any class. Add some students to get started.";
      studentsGrid.innerHTML = `<p>${message}</p>`;
      this.ensureFooterPosition();
      return;
    }

    students.forEach((student) => {
      const card = document.createElement("div");
      card.className = "student-card";

      let cardContent = `
                <div class="student-info">
                    <h4>${student.name}</h4>
                    <p><strong>Roll Number:</strong> ${student.roll_number}</p>`;

      // Only show class info when viewing all students (not when filtered by class)
      if (!classId && student.class_name) {
        cardContent += `<p><strong>Class:</strong> ${student.class_name}</p>`;
      }

      if (student.email) {
        cardContent += `<p><strong>Email:</strong> ${student.email}</p>`;
      }

      cardContent += `
                </div>
                <div class="student-actions">
                    <button class="btn btn-outline btn-sm" onclick="app.editStudent(${student.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn btn-outline btn-sm btn-danger" onclick="app.deleteStudent(${student.id}, '${student.name}')" style="margin-left: 0.5rem;">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>`;

      card.innerHTML = cardContent;
      studentsGrid.appendChild(card);
    });
    this.ensureFooterPosition();
  }

  async startSession() {
    // New flow: if teacher Course Management fields exist, use them; else fallback to legacy class-based
    const cmCourse = document.getElementById("cmCourse");
    const roomNumber = document.getElementById("roomNumber")?.value || "";
    if (cmCourse) {
      const dept = document.getElementById("cmDept")?.value;
      const program = document.getElementById("cmProgram")?.value;
      const semester = document.getElementById("cmSemester")?.value;
      const courseId = cmCourse.value;
      if (!dept || !program || !semester || !courseId) {
        this.showToast(
          "Select department, program, semester and course",
          "warning"
        );
        return;
      }
      try {
        const resp = await this.fetchAPI("/teacher/start-session", {
          method: "POST",
          body: JSON.stringify({
            teacher_id: this.currentTeacher?.id,
            program_id: parseInt(program),
            semester: parseInt(semester),
            course_id: parseInt(courseId),
            room_number: roomNumber,
          }),
        });
        this.currentSession = {
          id: resp.id,
          class_id: resp.class_id,
          name: resp.name,
          room_number: roomNumber,
        };
        this.currentClass = resp.class_id;
        this.recProgramId = parseInt(program);   // ← store for upload enrichment
        this.recSemester = parseInt(semester);   // ← store for upload enrichment

        // Pre-load student name map for instant roll→name lookup
        try {
          const students = await this.fetchAPI(`/students?program_id=${program}&semester=${semester}`);
          this.classStudents = new Map();
          students.forEach(s => this.classStudents.set(Number(s.roll_number), s.name));
        } catch (_) { this.classStudents = new Map(); }

        this.switchSection("recording");
        document.getElementById("uploadSection").style.display = "block";
        this.showToast("Session started for course!", "success");
        return;
      } catch (e) {
        this.showToast("Failed to start session: " + e.message, "error");
        return;
      }
    }
    // Legacy fallback (existing UI)
    const classId = document.getElementById("classSelect")?.value;
    const sessionName = document.getElementById("sessionName")?.value || "";
    if (!classId) {
      this.showToast("Please select a class first", "warning");
      return;
    }
    try {
      const response = await this.fetchAPI("/sessions", {
        method: "POST",
        body: JSON.stringify({
          class_id: classId,
          name: sessionName,
          room_number: roomNumber,
          teacher_id: this.currentTeacher?.id || null,
        }),
      });
      this.currentSession = {
        id: response.id,
        class_id: classId,
        name: sessionName,
        room_number: roomNumber,
      };
      this.currentClass = classId;
      this.switchSection("recording");
      document.getElementById("uploadSection").style.display = "block";
      this.showToast(
        "Session started! You can now upload or record audio.",
        "success"
      );
    } catch (error) {
      this.showToast("Failed to start session: " + error.message, "error");
    }
  }

  // File handling
  handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add("dragover");
  }

  handleDragLeave(e) {
    e.currentTarget.classList.remove("dragover");
  }

  handleFileDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove("dragover");
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      this.processAudioFile(files[0]);
    }
  }

  handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
      this.processAudioFile(file);
    }
  }

  async processAudioFile(file) {
    if (!this.currentSession) {
      this.showToast("Please start a session first", "warning");
      return;
    }

    // Clear previous results immediately when starting new processing
    this.clearPreviousResults();

    this.showProcessing("Uploading and processing audio file...");

    const formData = new FormData();
    formData.append("audio", file);
    if (this.currentClass) formData.append("class_id", this.currentClass);

    try {
      const useAI = document.getElementById("useAiParsingToggle")?.checked;
      const url = useAI ? "/upload?use_ai=1" : "/upload";
      const response = await fetch(url, {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Upload failed");
      }

      this.hideProcessing();
      await this.displayResults(
        result.transcript || "",
        result.attendance || []
      );
      if (result.source) {
        console.log("Parsing source:", result.source);
        this.showToast(`Parsed by ${result.source.toUpperCase()}`, "info");
      }
      if (
        this.currentSession &&
        result.attendance &&
        result.attendance.length
      ) {
        await this.saveAttendance();
      }
    } catch (error) {
      this.hideProcessing();
      this.showToast("Upload failed: " + error.message, "error");
    }
  }

  // Recording functionality
  async toggleRecording() {
    const recordBtn = document.getElementById("recordBtn");
    const recordingInfo = document.getElementById("recordingInfo");

    if (!this.mediaRecorder || this.mediaRecorder.state === "inactive") {
      await this.startRecording();
    } else {
      this.stopRecording();
    }
  }

  clearPreviousResults() {
    console.log("Clearing previous results...");

    // Clear attendance data
    this.attendanceData = [];

    // Clear attendance table
    const tbody = document.getElementById("attendanceTableBody");
    if (tbody) {
      tbody.innerHTML = "";
    }

    // Clear stats
    const presentCount = document.getElementById("presentCount");
    const absentCount = document.getElementById("absentCount");
    if (presentCount) presentCount.textContent = "0";
    if (absentCount) absentCount.textContent = "0";

    // Clear transcript
    const transcriptContent = document.getElementById("transcriptContent");
    if (transcriptContent) {
      transcriptContent.textContent = "Processing new audio...";
    }

    // Hide results section initially
    const resultsSection = document.getElementById("resultsSection");
    if (resultsSection) {
      resultsSection.style.display = "none";
    }

    console.log("Previous results cleared successfully");
  }

  async startRecording() {
    if (!this.currentSession) {
      this.showToast("Please start a session first", "warning");
      return;
    }

    // Clear previous results when starting new recording
    this.clearPreviousResults();

    try {
      // Request microphone access with high-quality audio settings
      const originalStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 44100,
          channelCount: 1,
        },
      });

      // Apply additional noise reduction
      const processedStream = await this.setupNoiseReduction(originalStream);

      // Use processed stream for recording (choose best supported mime type per browser)
      const candidateTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4;codecs=mp4a.40.2",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/ogg",
      ];
      let chosenType = "";
      if (
        window.MediaRecorder &&
        typeof MediaRecorder.isTypeSupported === "function"
      ) {
        for (const t of candidateTypes) {
          try {
            if (MediaRecorder.isTypeSupported(t)) {
              chosenType = t;
              break;
            }
          } catch (_) { }
        }
      }
      const recOptions = chosenType
        ? { mimeType: chosenType, audioBitsPerSecond: 128000 }
        : { audioBitsPerSecond: 128000 };
      this.mediaRecorder = new MediaRecorder(processedStream, recOptions);
      this.recordMimeType = chosenType || "audio/webm";
      this.recordFileExt = this.recordMimeType.includes("mp4")
        ? "m4a"
        : this.recordMimeType.includes("ogg")
          ? "ogg"
          : "webm";

      this.audioChunks = [];
      this.recordingStartTime = Date.now();
      this.originalStream = originalStream; // Keep reference for cleanup

      // Reset transcript
      this.finalTranscript = "";
      this.interimTranscript = "";

      // Always show real-time transcript for visual feedback
      const realtimeTranscriptDiv =
        document.getElementById("realtimeTranscript");
      if (realtimeTranscriptDiv) {
        realtimeTranscriptDiv.style.display = "block";
        console.log("Real-time transcript area is now visible");
      }

      // Always try to start browser speech recognition for live transcript display (not used for final parsing)
      if (this.speechRecognition && !this.isListening) {
        try {
          console.log("Starting speech recognition...");
          this.speechRecognition.start();
          this.updateTranscriptStatus("listening", "Listening for speech...");
        } catch (recognitionError) {
          console.error(
            "Failed to start speech recognition:",
            recognitionError
          );
          this.showToast("Real-time transcription failed to start", "warning");
        }
      } else if (!this.speechRecognition) {
        this.updateTranscriptStatus(
          "error",
          "Speech recognition not available"
        );
      }

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
          console.log(`Audio chunk collected: ${event.data.size} bytes`);
        }
      };

      this.mediaRecorder.onstop = async () => {
        console.log(
          "MediaRecorder stopped, uploading recorded audio to backend for AI parsing..."
        );

        // Stop speech recognition if it was started
        if (this.speechRecognition && this.isListening) {
          this.speechRecognition.stop();
        }

        // Clear any pending restart
        if (this.speechRecognitionRestart) {
          clearTimeout(this.speechRecognitionRestart);
          this.speechRecognitionRestart = null;
        }

        // Hide real-time transcript (final parsing will be done by AI on the server)
        const realtimeTranscriptDiv =
          document.getElementById("realtimeTranscript");
        if (realtimeTranscriptDiv) {
          realtimeTranscriptDiv.style.display = "none";
        }

        try {
          // Show processing immediately for better UX
          this.clearPreviousResults();
          this.showProcessing("Uploading and processing recorded audio...");

          // Package audio chunks as a blob
          const mime =
            this.recordMimeType ||
            (this.mediaRecorder && this.mediaRecorder.mimeType) ||
            "audio/webm";
          console.log("Chosen recording mime:", mime);
          const blob = new Blob(this.audioChunks || [], { type: mime });
          console.log(
            "Recorded chunks:",
            (this.audioChunks || []).length,
            "Blob size:",
            blob.size
          );
          if (!blob || blob.size === 0) {
            throw new Error("Recorded audio buffer is empty");
          }
          const ext =
            this.recordFileExt ||
            (mime.includes("mp4")
              ? "m4a"
              : mime.includes("ogg")
                ? "ogg"
                : "webm");
          const fileName = `recording-${Date.now()}.${ext}`;

          // Build form data and call backend with AI forced.
          // Use FormData.append(name, blob, filename) to avoid File() constructor issues in some browsers.
          const formData = new FormData();
          formData.append("audio", blob, fileName);
          if (this.currentClass) formData.append("class_id", this.currentClass);
          if (this.recProgramId) formData.append("program_id", this.recProgramId);
          if (this.recSemester) formData.append("semester", this.recSemester);
          // Send browser speech transcript as fallback for server-side parsing
          const browserTranscript = (this.finalTranscript || "").trim();
          if (browserTranscript) formData.append("browser_transcript", browserTranscript);

          console.log("Uploading to /upload ...");
          const response = await fetch("/upload", {
            method: "POST",
            body: formData,
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok)
            throw new Error(
              result.error || `Upload failed (status ${response.status})`
            );

          this.hideProcessing();
          await this.displayResults(
            result.transcript || "",
            result.attendance || []
          );
          if (
            this.currentSession &&
            result.attendance &&
            result.attendance.length
          ) {
            await this.saveAttendance();
          }
          if (result.source) {
            this.showToast(
              `Parsed by ${String(result.source).toUpperCase()}`,
              "info"
            );
          }
        } catch (e) {
          this.hideProcessing();
          console.error("Failed to process recorded audio:", e);
          this.showToast(
            "Failed to process recorded audio: " + e.message,
            "error"
          );
        }

        // Clean up audio resources
        this.cleanupAudioResources();
      };

      this.mediaRecorder.onerror = (event) => {
        console.error("MediaRecorder error:", event.error);
        this.showToast("Recording error: " + event.error, "error");
      };

      this.mediaRecorder.start(1000); // Collect data every second
      this.isPaused = false;
      // Initialize pause tracking
      this.pausedDuration = 0;
      this.pauseStartedAt = null;

      const prBtn = document.getElementById("pauseResumeBtn");
      if (prBtn) {
        prBtn.style.display = "inline-flex";
        prBtn.innerHTML = '<i class="fas fa-pause"></i> <span>Pause</span>';
      }
      this.updateRecordingUI(true);
      this.startRecordingTimer();

      console.log("Recording started successfully");
      this.showToast("Recording started with noise reduction", "success");
    } catch (error) {
      console.error("Failed to start recording:", error);
      this.showToast("Failed to start recording: " + error.message, "error");
      this.cleanupAudioResources();
    }
  }

  cleanupAudioResources() {
    // Stop audio analysis
    if (this.audioAnalysisInterval) {
      clearInterval(this.audioAnalysisInterval);
      this.audioAnalysisInterval = null;
    }

    // Hide audio visualizations
    const audioQualityPanel = document.getElementById("audioQualityPanel");
    const audioVisualizer = document.getElementById("audioVisualizer");
    if (audioQualityPanel) audioQualityPanel.style.display = "none";
    if (audioVisualizer) audioVisualizer.style.display = "none";

    // Stop all tracks to free up microphone
    if (this.originalStream) {
      this.originalStream.getTracks().forEach((track) => {
        track.stop();
        console.log("Stopped audio track:", track.kind);
      });
      this.originalStream = null;
    }

    // Close audio context
    if (this.audioContext && this.audioContext.state !== "closed") {
      this.audioContext
        .close()
        .then(() => {
          console.log("Audio context closed");
          this.audioContext = null;
        })
        .catch((error) => {
          console.error("Error closing audio context:", error);
        });
    }
  }

  setupAudioAnalysis(stream) {
    try {
      if (!this.audioContext) return;

      const source = this.audioContext.createMediaStreamSource(stream);
      const analyser = this.audioContext.createAnalyser();

      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.3;

      source.connect(analyser);

      this.audioAnalyser = analyser;
      this.audioDataArray = new Uint8Array(analyser.frequencyBinCount);

      // Show audio visualizations
      const audioQualityPanel = document.getElementById("audioQualityPanel");
      const audioVisualizer = document.getElementById("audioVisualizer");
      if (audioQualityPanel) audioQualityPanel.style.display = "flex";
      if (audioVisualizer) {
        audioVisualizer.style.display = "flex";
        this.setupAudioVisualizationBars();
      }

      // Start audio analysis loop
      this.startAudioAnalysis();

      console.log("Audio analysis setup complete");
    } catch (error) {
      console.error("Failed to setup audio analysis:", error);
    }
  }

  setupAudioVisualizationBars() {
    const visualizer = document.getElementById("audioVisualizer");
    if (!visualizer) return;

    // Clear existing bars
    visualizer.innerHTML = "";

    // Create visualization bars
    for (let i = 0; i < 20; i++) {
      const bar = document.createElement("div");
      bar.className = "audio-bar";
      bar.style.height = "8px";
      visualizer.appendChild(bar);
    }
  }

  startAudioAnalysis() {
    if (!this.audioAnalyser) return;

    this.audioAnalysisInterval = setInterval(() => {
      this.audioAnalyser.getByteFrequencyData(this.audioDataArray);

      // Calculate volume level (RMS)
      let sum = 0;
      for (let i = 0; i < this.audioDataArray.length; i++) {
        sum += this.audioDataArray[i] * this.audioDataArray[i];
      }
      const volume = Math.sqrt(sum / this.audioDataArray.length);
      const volumePercent = Math.min((volume / 128) * 100, 100);

      // Calculate noise level (high frequency content)
      const highFreqStart = Math.floor(this.audioDataArray.length * 0.7);
      let highFreqSum = 0;
      for (let i = highFreqStart; i < this.audioDataArray.length; i++) {
        highFreqSum += this.audioDataArray[i];
      }
      const noiseLevel =
        highFreqSum / (this.audioDataArray.length - highFreqStart);
      const noisePercent = Math.min((noiseLevel / 128) * 100, 100);

      // Calculate clarity (signal-to-noise ratio)
      const lowFreqEnd = Math.floor(this.audioDataArray.length * 0.3);
      let signalSum = 0;
      for (let i = 0; i < lowFreqEnd; i++) {
        signalSum += this.audioDataArray[i];
      }
      const signalLevel = signalSum / lowFreqEnd;
      const clarity =
        noiseLevel > 0 ? Math.min((signalLevel / noiseLevel) * 20, 100) : 100;

      // Update UI
      this.updateAudioQualityIndicators(volumePercent, noisePercent, clarity);
      this.updateAudioVisualization();
    }, 100);
  }

  updateAudioQualityIndicators(volume, noise, clarity) {
    // Update volume indicator
    const volumeLevel = document.getElementById("volumeLevel");
    const volumeBar = document.getElementById("volumeBar");
    if (volumeLevel) volumeLevel.textContent = Math.round(volume);
    if (volumeBar) volumeBar.style.width = volume + "%";

    // Update noise indicator
    const noiseLevel = document.getElementById("noiseLevel");
    const noiseBar = document.getElementById("noiseBar");
    if (noiseLevel) {
      if (noise < 20) noiseLevel.textContent = "Low";
      else if (noise < 50) noiseLevel.textContent = "Medium";
      else noiseLevel.textContent = "High";
    }
    if (noiseBar) noiseBar.style.width = noise + "%";

    // Update clarity indicator
    const clarityLevel = document.getElementById("clarityLevel");
    const clarityBar = document.getElementById("clarityBar");
    if (clarityLevel) {
      if (clarity > 70) clarityLevel.textContent = "Excellent";
      else if (clarity > 50) clarityLevel.textContent = "Good";
      else if (clarity > 30) clarityLevel.textContent = "Fair";
      else clarityLevel.textContent = "Poor";
    }
    if (clarityBar) clarityBar.style.width = clarity + "%";

    // Provide feedback for optimal recording conditions
    if (volume < 10) {
      this.updateTranscriptStatus("error", "Volume too low - speak louder");
    } else if (volume > 90) {
      this.updateTranscriptStatus(
        "error",
        "Volume too high - reduce input gain"
      );
    } else if (noise > 60) {
      this.updateTranscriptStatus("error", "High background noise detected");
    } else if (this.isListening && clarity > 50) {
      this.updateTranscriptStatus(
        "listening",
        "Good audio quality - listening..."
      );
    }
  }

  updateAudioVisualization() {
    const visualizer = document.getElementById("audioVisualizer");
    if (!visualizer || !this.audioDataArray) return;

    const bars = visualizer.querySelectorAll(".audio-bar");
    const barCount = bars.length;
    const dataStep = Math.floor(this.audioDataArray.length / barCount);

    for (let i = 0; i < barCount; i++) {
      const dataIndex = i * dataStep;
      const value = this.audioDataArray[dataIndex] || 0;
      const height = Math.max(8, (value / 255) * 50);
      bars[i].style.height = height + "px";
    }
  }

  stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      console.log("Stopping recording...");
      this.mediaRecorder.stop();
      this.updateRecordingUI(false);
      this.stopRecordingTimer();
      // Hide pause/resume control and reset label
      const prBtn = document.getElementById("pauseResumeBtn");
      if (prBtn) {
        prBtn.style.display = "none";
        prBtn.innerHTML = '<i class="fas fa-pause"></i> <span>Pause</span>';
      }

      // Stop speech recognition if running
      if (this.speechRecognition && this.isListening) {
        this.speechRecognition.stop();
      }
    }
  }

  updateRecordingUI(recording) {
    const recordBtn = document.getElementById("recordBtn");
    const recordingInfo = document.getElementById("recordingInfo");

    if (recording) {
      recordBtn.innerHTML =
        '<i class="fas fa-stop"></i> <span>Stop Recording</span>';
      recordBtn.classList.add("btn-danger");
      recordBtn.classList.remove("btn-primary");
      recordingInfo.style.display = "block";
    } else {
      recordBtn.innerHTML =
        '<i class="fas fa-microphone"></i> <span>Start Voice Recording</span>';
      recordBtn.classList.add("btn-primary");
      recordBtn.classList.remove("btn-danger");
      recordingInfo.style.display = "none";
    }
  }

  startRecordingTimer() {
    this.recordingTimer = setInterval(() => {
      const pausedMs =
        (this.pausedDuration || 0) +
        (this.pauseStartedAt ? Date.now() - this.pauseStartedAt : 0);
      const elapsed = Math.max(
        0,
        Math.floor((Date.now() - this.recordingStartTime - pausedMs) / 1000)
      );
      const minutes = Math.floor(elapsed / 60)
        .toString()
        .padStart(2, "0");
      const seconds = (elapsed % 60).toString().padStart(2, "0");
      document.getElementById("recordingTime").textContent = `${minutes}:${seconds}`;
    }, 1000);
  }

  stopRecordingTimer() {
    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }
  }

  // Pause/Resume toggle for active recording
  togglePauseResume() {
    try {
      if (!this.mediaRecorder || this.mediaRecorder.state === "inactive") {
        return;
      }
      const prBtn = document.getElementById("pauseResumeBtn");

      if (this.mediaRecorder.state === "recording") {
        // Pause recording
        if (typeof this.mediaRecorder.pause === "function") {
          this.mediaRecorder.pause();
          this.isPaused = true;
          // mark pause start
          this.pauseStartedAt = Date.now();
          // stop timer updates during pause
          this.stopRecordingTimer();
          // update UI
          if (prBtn) {
            prBtn.innerHTML = '<i class="fas fa-play"></i> <span>Resume</span>';
          }
          // stop speech recognition while paused
          if (this.speechRecognition && this.isListening) {
            try {
              this.speechRecognition.stop();
            } catch (_) { }
          }
          this.updateTranscriptStatus("completed", "Paused");
        } else {
          // Fallback if pause not supported
          if (prBtn) prBtn.disabled = true;
          this.showToast("Pause is not supported in this browser", "warning");
        }
      } else if (this.mediaRecorder.state === "paused") {
        // Resume recording
        if (typeof this.mediaRecorder.resume === "function") {
          this.mediaRecorder.resume();
          this.isPaused = false;
          // accumulate paused duration
          if (this.pauseStartedAt) {
            this.pausedDuration = (this.pausedDuration || 0) + (Date.now() - this.pauseStartedAt);
            this.pauseStartedAt = null;
          }
          // restart timer
          this.startRecordingTimer();
          // update UI
          if (prBtn) {
            prBtn.innerHTML = '<i class="fas fa-pause"></i> <span>Pause</span>';
          }
          // restart speech recognition for live transcript
          if (this.speechRecognition && !this.isListening) {
            try {
              this.speechRecognition.start();
              this.updateTranscriptStatus("listening", "Listening...");
            } catch (_) { }
          } else {
            this.updateTranscriptStatus("listening", "Listening...");
          }
        } else {
          if (prBtn) prBtn.disabled = true;
          this.showToast("Resume is not supported in this browser", "warning");
        }
      }
    } catch (e) {
      console.error("Pause/Resume toggle failed:", e);
      this.showToast("Failed to toggle pause/resume: " + e.message, "error");
    }
  }

  showProcessing(message = "Processing...") {
    document.getElementById("processingStatus").style.display = "flex";
    document.getElementById("processingMessage").textContent = message;
  }

  hideProcessing() {
    document.getElementById("processingStatus").style.display = "none";
  }

  updateRealtimeTranscript() {
    const transcriptContent = document.getElementById(
      "realtimeTranscriptContent"
    );
    if (!transcriptContent) return;

    const finalHtml = this.finalTranscript
      ? `<span class="transcript-final">${this.highlightAttendanceWords(
        this.finalTranscript
      )}</span>`
      : "";
    const interimHtml = this.interimTranscript
      ? `<span class="transcript-interim">${this.highlightAttendanceWords(
        this.interimTranscript
      )}</span>`
      : "";

    if (finalHtml || interimHtml) {
      transcriptContent.innerHTML = finalHtml + interimHtml;
      // Auto-scroll to bottom
      transcriptContent.scrollTop = transcriptContent.scrollHeight;
    } else {
      transcriptContent.innerHTML =
        '<p class="transcript-placeholder">Start speaking to see live transcript...</p>';
    }
  }

  highlightAttendanceWords(text) {
    const attendanceWords =
      /\b(roll|number|present|absent|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/gi;
    return text.replace(
      attendanceWords,
      '<span class="transcript-word highlight">$1</span>'
    );
  }

  updateTranscriptStatus(type, message) {
    const statusIndicator = document.getElementById("statusIndicator");
    if (!statusIndicator) return;

    statusIndicator.className = `status-indicator ${type}`;

    const icons = {
      listening: "fa-microphone",
      processing: "fa-spinner fa-spin",
      completed: "fa-check",
      error: "fa-exclamation-triangle",
    };

    const icon = icons[type] || "fa-microphone";
    statusIndicator.innerHTML = `<i class="fas ${icon}"></i> ${message}`;
  }

  async processLiveTranscript() {
    console.log("Processing live transcript:", this.finalTranscript);

    if (!this.finalTranscript || this.finalTranscript.trim().length === 0) {
      this.showToast("No speech was detected. Please try again.", "warning");
      return;
    }

    this.showProcessing("Processing live transcript...");

    try {
      // Extract attendance from the live transcript
      const attendance = this.extractAttendanceFromTranscript(
        this.finalTranscript
      );

      this.hideProcessing();

      // Display results using the live transcript
      await this.displayResults(this.finalTranscript, attendance);

      // Auto-save results to the database if a session is active
      if (this.currentSession && attendance && attendance.length) {
        await this.saveAttendance();
      }

      this.showToast("Live transcript processed successfully!", "success");
    } catch (error) {
      console.error("Failed to process live transcript:", error);
      this.hideProcessing();
      this.showToast("Failed to process transcript: " + error.message, "error");
    }
  }

  extractAttendanceFromTranscript(transcript) {
    console.log("Extracting attendance from transcript:", transcript);
    let attendance = [];

    // Normalize common ASR mistakes and number words
    let normalizedTranscript = (transcript || "").toLowerCase();
    normalizedTranscript = normalizedTranscript.replace(/[.,:;!?]/g, " ");
    // Tolerate "rule/role" mishearing of "roll" when followed by number
    normalizedTranscript = normalizedTranscript.replace(
      /\b(?:rule|role|rowl|rawl)\b(?=\s+(?:number\s+)?(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|\d+)\b)/g,
      "roll"
    );
    // Normalize hyphens in number words
    normalizedTranscript = normalizedTranscript.replace(/-/g, " ");

    // Map simple units 0-9
    const units = {
      zero: 0,
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
    };
    // Map teens 10-19
    const teens = {
      ten: 10,
      eleven: 11,
      twelve: 12,
      thirteen: 13,
      fourteen: 14,
      fifteen: 15,
      sixteen: 16,
      seventeen: 17,
      eighteen: 18,
      nineteen: 19,
    };
    // Map tens 20,30,40,50
    const tensMap = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };

    // Replace tens with optional unit (e.g., "twenty one" -> __NUM_21__)
    normalizedTranscript = normalizedTranscript.replace(
      /\b(twenty|thirty|forty|fifty)\s+(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (m, t, u) => `__NUM_${tensMap[t] + units[u]}__`
    );
    // Replace standalone tens (e.g., "twenty" -> __NUM_20__)
    normalizedTranscript = normalizedTranscript.replace(
      /\b(twenty|thirty|forty|fifty)\b/g,
      (m, t) => `__NUM_${tensMap[m]}__`
    );
    // Replace teens 10-19 (e.g., "sixteen" -> __NUM_16__)
    normalizedTranscript = normalizedTranscript.replace(
      /\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g,
      (m) => `__NUM_${teens[m]}__`
    );
    // Replace units 0-9 with digits (e.g., "one" -> "1")
    normalizedTranscript = normalizedTranscript.replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (m) => String(units[m])
    );

    // Split all multi-digit numeric tokens into single digits.
    // Word-number placeholders are restored later and will remain intact.
    normalizedTranscript = normalizedTranscript.replace(/\b(\d{2,})\b/g, (m) =>
      m.split("").join(" ")
    );

    // Do not restore placeholders yet; keep them for token-aware parsing.
    normalizedTranscript = normalizedTranscript.trim();
    console.log("Normalized transcript:", normalizedTranscript);

    // First, try token-based parsing (preferred for sequences like "1 2 3 4 absent")
    let tokenAttendance = [];
    try {
      const tokens = normalizedTranscript.split(/\s+/).filter(Boolean);
      const map = new Map();
      let lastRoll = null;
      console.log("Processing tokens:", tokens);

      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === "not" && tokens[i + 1] === "present") {
          if (lastRoll != null) {
            const existing = map.get(lastRoll) || {
              roll: lastRoll,
              status: "present",
            };
            existing.status = "absent";
            map.set(lastRoll, existing);
          }
          i++; // skip 'present'
          continue;
        }
        if (t === "absent" || t === "missing") {
          if (lastRoll != null) {
            const existing = map.get(lastRoll) || {
              roll: lastRoll,
              status: "present",
            };
            existing.status = "absent";
            map.set(lastRoll, existing);
          }
          continue;
        }
        // Placeholder numbers from words (keep intact)
        const ph = t.match(/^__NUM_(\d{1,2})__$/);
        if (ph) {
          const num = parseInt(ph[1], 10);
          if (!Number.isNaN(num)) {
            if (!map.has(num)) map.set(num, { roll: num, status: "present" });
            lastRoll = num;
            continue;
          }
        }

        if (/^\d+$/.test(t)) {
          // Multi-digit numeric tokens: split unless preceded by 'roll' or 'number'
          if (t.length > 1) {
            const prev = tokens[i - 1];
            if (prev === "roll" || prev === "number") {
              const num = parseInt(t, 10);
              if (!Number.isNaN(num)) {
                if (!map.has(num))
                  map.set(num, { roll: num, status: "present" });
                lastRoll = num;
              }
            } else {
              for (const ch of t) {
                const d = parseInt(ch, 10);
                if (!Number.isNaN(d)) {
                  if (!map.has(d)) map.set(d, { roll: d, status: "present" });
                  lastRoll = d;
                }
              }
            }
          } else {
            const num = parseInt(t, 10);
            if (!Number.isNaN(num)) {
              if (!map.has(num)) map.set(num, { roll: num, status: "present" });
              lastRoll = num;
            }
          }
        }
      }
      tokenAttendance = Array.from(map.values());
      console.log("Token-based parsing result:", tokenAttendance);
    } catch (e) {
      console.warn("Token-based attendance parsing failed:", e);
    }

    // Use token-based result if it found anything, otherwise try regex patterns
    if (tokenAttendance && tokenAttendance.length > 0) {
      attendance = tokenAttendance;
    } else {
      // Fallback to regex patterns for structured formats like "Roll number 1 John Smith"
      const patterns = [
        // "Roll number 1 John Smith", "Roll 2 present", "Roll number 3 absent"
        /(?:roll\s+(?:number\s+)?(\d+))\s*([^\d]*?)(?=(?:roll\s+(?:number\s+)?\d+)|$)/gi,
        // "Number 1 John Smith", "1 present"
        /(?:number\s+(\d+)|^\s*(\d+))\s*([^\d]*?)(?=(?:(?:number\s+|^\s*)\d+)|$)/gi,
      ];

      patterns.forEach((pattern) => {
        pattern.lastIndex = 0; // Reset regex index
        let match;
        while ((match = pattern.exec(normalizedTranscript)) !== null) {
          // Get roll number from either capture group
          const rollNumber = parseInt(match[1] || match[2]);
          if (!rollNumber) continue;

          const content = (match[3] || match[2] || "").trim();

          console.log(`Found roll ${rollNumber} with content: '${content}'`);

          // Check if this roll number already exists
          const existingIndex = attendance.findIndex(
            (a) => a.roll === rollNumber
          );

          let status = "present"; // Default: silence or just name means present
          let studentName = null;

          // Parse content for status and name
          if (content) {
            // Check for explicit absent keywords (various forms)
            if (/\b(absent|not\s+present|missing)\b/i.test(content)) {
              status = "absent";
              // Extract name if present (remove status keywords)
              studentName = content
                .replace(/\b(absent|not\s+present|missing|present)\b/gi, "")
                .trim();
            } else if (/\bpresent\b/i.test(content)) {
              status = "present";
              // Extract name if present (remove 'present' keyword)
              studentName = content.replace(/\bpresent\b/gi, "").trim();
            } else {
              // No explicit status keyword - assume present with name
              studentName = content.trim();
              status = "present";
            }

            // Clean up student name
            if (studentName) {
              studentName = studentName
                .replace(/\s+/g, " ") // Normalize spaces
                .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "") // Remove leading/trailing non-letters
                .trim();

              // If name is too short or contains weird characters, ignore it
              if (studentName.length < 2 || !/[a-zA-Z]/.test(studentName)) {
                studentName = null;
              } else {
                // Capitalize properly (Title Case)
                studentName = studentName
                  .split(" ")
                  .map(
                    (word) =>
                      word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
                  )
                  .join(" ");
              }
            }
          }

          const attendanceEntry = {
            roll: rollNumber,
            status: status,
            extractedName: studentName, // Store extracted name for debugging
          };

          if (existingIndex >= 0) {
            // Update existing entry with more complete information
            const existing = attendance[existingIndex];
            // Keep the most explicit status (absent overrides present)
            if (status === "absent" || existing.status !== "absent") {
              attendance[existingIndex] = attendanceEntry;
            }
            console.log(
              `Updated existing entry for roll ${rollNumber}:`,
              attendance[existingIndex]
            );
          } else {
            // Add new entry
            attendance.push(attendanceEntry);
            console.log(
              `Added new entry for roll ${rollNumber}:`,
              attendanceEntry
            );
          }
        }
      });
    }

    // Sort by roll number for consistent output
    attendance.sort((a, b) => a.roll - b.roll);

    console.log("Final parsed attendance:", attendance);
    return attendance;
  }

  async adminSeedClasses() {
    if (!this.currentTeacher || this.currentTeacher.role !== "admin") {
      return this.showToast("Admin access required", "error");
    }
    if (
      !confirm(
        "Reset classes to Class 1–12? This will delete all students, sessions and attendance."
      )
    )
      return;
    try {
      await this.fetchAPI("/admin/seed-classes", { method: "POST" });
      this.showToast("Classes reset to 1–12", "success");
      // Reload classes
      const classes = await this.fetchAPI("/classes");
      this.populateClassDropdowns(classes);
    } catch (e) {
      this.showToast("Failed to reset classes: " + e.message, "error");
    }
  }

  async adminClearAttendance() {
    if (!this.currentTeacher || this.currentTeacher.role !== "admin") {
      return this.showToast("Admin access required", "error");
    }
    if (!confirm("Delete ALL attendance records? This cannot be undone."))
      return;
    try {
      await this.fetchAPI("/admin/attendance", { method: "DELETE" });
      this.showToast("All attendance records deleted", "success");
    } catch (e) {
      this.showToast("Failed to clear attendance: " + e.message, "error");
    }
  }

  async adminResetDatabase() {
    if (!this.currentTeacher || this.currentTeacher.role !== "admin") {
      return this.showToast("Admin access required", "error");
    }
    if (
      !confirm(
        "RESET ENTIRE DATABASE? This will delete classes, students, sessions and attendance, and recreate Class 1–12."
      )
    )
      return;
    try {
      await this.fetchAPI("/admin/reset-database", { method: "POST" });
      this.showToast("Database reset complete", "success");
      const classes = await this.fetchAPI("/classes");
      this.populateClassDropdowns(classes);
      this.populateAnalyticsClassDropdown(classes);
    } catch (e) {
      this.showToast("Failed to reset database: " + e.message, "error");
    }
  }

  async displayResults(transcript, attendance) {
    console.log("Displaying new results:", { transcript, attendance });

    // Clear previous data
    this.attendanceData = [];

    // Clear previous table
    const tbody = document.getElementById("attendanceTableBody");
    if (tbody) {
      tbody.innerHTML = "";
    }

    // Clear previous stats
    document.getElementById("presentCount").textContent = "0";
    document.getElementById("absentCount").textContent = "0";

    // Set new data
    this.attendanceData = attendance || [];

    // Show new transcript
    document.getElementById("transcriptContent").textContent =
      transcript || "No transcript available";

    // Display new attendance table
    await this.updateAttendanceTable();
    this.updateAttendanceStats();

    // Show results section
    document.getElementById("resultsSection").style.display = "block";

    console.log(
      "Results display completed with",
      this.attendanceData.length,
      "entries"
    );
  }

  async updateAttendanceTable() {
    const tbody = document.getElementById("attendanceTableBody");
    if (!tbody) return;

    tbody.innerHTML = "";

    // Use pre-loaded classStudents map (populated at session start by program+semester)
    // Falls back to server-enriched entry.name if map is empty
    const studentsMap = this.classStudents || new Map();

    this.attendanceData.forEach((entry, index) => {
      const row = document.createElement("tr");

      // Priority: name from server → DB roll lookup → dash
      const studentName =
        entry.name ||
        studentsMap.get(Number(entry.roll)) ||
        "—";

      row.innerHTML = `
                <td>${entry.roll}</td>
                <td>${studentName}</td>
                <td>
                    <span class="status-badge ${entry.status}">${entry.status}</span>
                </td>
                <td class="edit-column">
                    <button class="btn btn-outline btn-sm" onclick="app.editAttendance(${index})" style="display: ${this.editMode ? "inline-flex" : "none"}">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="app.removeAttendance(${index})" style="display: ${this.editMode ? "inline-flex" : "none"}; color: #dc3545; border-color: #dc3545; margin-left: 0.5rem;">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </td>
            `;
      tbody.appendChild(row);
    });
  }

  updateAttendanceStats() {
    const presentCount = this.attendanceData.filter(
      (a) => a.status === "present"
    ).length;
    const absentCount = this.attendanceData.filter(
      (a) => a.status === "absent"
    ).length;

    document.getElementById("presentCount").textContent = presentCount;
    document.getElementById("absentCount").textContent = absentCount;
  }

  toggleEditMode() {
    this.editMode = !this.editMode;
    const editModeBtn = document.getElementById("editModeBtn");
    const editColumns = document.querySelectorAll(".edit-column button");

    if (this.editMode) {
      editModeBtn.innerHTML = '<i class="fas fa-times"></i> Exit Edit';
      editModeBtn.classList.add("btn-secondary");
      editModeBtn.classList.remove("btn-outline");
      editColumns.forEach((btn) => (btn.style.display = "inline-flex"));
    } else {
      editModeBtn.innerHTML = '<i class="fas fa-edit"></i> Edit Mode';
      editModeBtn.classList.add("btn-outline");
      editModeBtn.classList.remove("btn-secondary");
      editColumns.forEach((btn) => (btn.style.display = "none"));
    }
  }

  editAttendance(index) {
    const entry = this.attendanceData[index];
    const newStatus = entry.status === "present" ? "absent" : "present";
    this.attendanceData[index].status = newStatus;
    this.updateAttendanceTable();
    this.updateAttendanceStats();
    this.showToast(`Changed Roll ${entry.roll} to ${newStatus}`, "success");
  }

  removeAttendance(index) {
    const entry = this.attendanceData[index];
    this.attendanceData.splice(index, 1);
    this.updateAttendanceTable();
    this.updateAttendanceStats();
    this.showToast(`Removed Roll ${entry.roll} from attendance`, "success");
  }

  async addManualEntry() {
    const rollNumber = document.getElementById("manualRollNumber").value;
    const status = document.getElementById("manualStatus").value;

    if (!rollNumber) {
      this.showToast("Please enter a roll number", "warning");
      return;
    }

    // Check if already exists
    const existing = this.attendanceData.find((a) => a.roll == rollNumber);
    if (existing) {
      existing.status = status;
      this.showToast(`Updated Roll ${rollNumber} to ${status}`, "success");
    } else {
      this.attendanceData.push({ roll: parseInt(rollNumber), status });
      this.showToast(`Added Roll ${rollNumber} as ${status}`, "success");
    }

    await this.updateAttendanceTable();
    this.updateAttendanceStats();

    // Clear form
    document.getElementById("manualRollNumber").value = "";
    document.getElementById("manualStatus").value = "present";
  }

  async saveAttendance() {
    if (!this.currentSession || !this.attendanceData.length) {
      this.showToast("No attendance data to save", "warning");
      return;
    }

    try {
      await this.fetchAPI("/attendance/save", {
        method: "POST",
        body: JSON.stringify({
          session_id: this.currentSession.id,
          class_id: this.currentClass,
          entries: this.attendanceData,
        }),
      });

      this.showToast("Attendance saved successfully!", "success");

      // Refresh data displays
      this.loadAttendanceHistory();
      this.refreshAnalytics();
    } catch (error) {
      this.showToast("Failed to save attendance: " + error.message, "error");
    }
  }

  // Student management
  openAddStudentModal() {
    const modal = document.getElementById("addStudentModal");
    modal.classList.add("active");
  }

  closeAddStudentModal() {
    const modal = document.getElementById("addStudentModal");
    modal.classList.remove("active");
    document.getElementById("addStudentForm").reset();
  }

  async handleAddStudent(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const rollNumber = formData.get("rollNumber");
    const name = formData.get("name");
    const classId = formData.get("class");

    console.log("Form data:", { rollNumber, name, classId });
    console.log("All form entries:", [...formData.entries()]);

    if (!rollNumber || !name || !classId) {
      this.showToast("Please fill in all fields", "warning");
      console.log("Missing fields:", {
        rollNumber: !!rollNumber,
        name: !!name,
        classId: !!classId,
      });
      return;
    }

    try {
      await this.fetchAPI("/students", {
        method: "POST",
        body: JSON.stringify({
          roll_number: parseInt(rollNumber),
          name: name,
          class_id: parseInt(classId),
        }),
      });

      this.showToast("Student added successfully!", "success");
      this.closeAddStudentModal();

      // Always refresh the student management list based on the current filter
      const classFilter = document.getElementById(
        "studentManagementClassFilter"
      );
      const selectedClassId = classFilter?.value || null;
      await this.loadStudentsForManagement(selectedClassId);

      // Also refresh class-specific students if the current class matches
      if (this.currentClass == classId) {
        this.loadStudents(classId);
      }
    } catch (error) {
      this.showToast("Failed to add student: " + error.message, "error");
    }
  }

  async loadAttendanceHistory() {
    try {
      const history = await this.fetchAPI("/history");
      this.displayAttendanceHistory(history);
    } catch (error) {
      console.error("Failed to load attendance history:", error);
    }
  }

  displayAttendanceHistory(history) {
    const tbody = document.getElementById("historyTableBody");
    if (!tbody) return;

    tbody.innerHTML = "";

    if (history.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="5" style="text-align: center;">No attendance records found</td></tr>';
      return;
    }

    history.forEach((record) => {
      const row = document.createElement("tr");
      const date = new Date(record.created_at).toLocaleDateString();
      const sessionName = record.name || "Unnamed Session";

      row.innerHTML = `
                <td>${date}</td>
                <td>${sessionName} (${record.class_name})</td>
                <td><span class=\"stat present\">${record.present_count || 0
        }</span></td>
                <td><span class=\"stat absent\">${record.absent_count || 0
        }</span></td>
                <td>
                    <button class=\"btn btn-outline btn-sm\" onclick=\"app.viewSessionDetails(${record.id
        })\">
                        <i class=\"fas fa-eye\"></i> View
                    </button>
                    ${this.currentTeacher?.role === "admin"
          ? `
                    <button class=\"btn btn-outline btn-sm\" style=\"margin-left:0.5rem\" onclick=\"app.quickEditAttendance(${record.id})\">
                        <i class=\"fas fa-edit\"></i> Quick Edit
                    </button>
                    <button class=\"btn btn-outline btn-sm btn-danger\" style=\"margin-left:0.5rem\" onclick=\"app.deleteSession(${record.id})\">
                        <i class=\"fas fa-trash\"></i> Delete
                    </button>`
          : ""
        }
                </td>
            `;
      tbody.appendChild(row);
    });
  }

  async viewSessionDetails(sessionId) {
    try {
      const records = await this.fetchAPI(`/records?session_id=${sessionId}`);

      // Create a simple modal or alert showing session details
      let details = `Session Details:\n\n`;
      records.forEach((record) => {
        details += `Roll ${record.roll_number}: ${record.status} (${record.student_name || "Unknown"
          })\n`;
      });

      alert(details);
    } catch (error) {
      this.showToast(
        "Failed to load session details: " + error.message,
        "error"
      );
    }
  }

  async exportAttendance() {
    try {
      const history = await this.fetchAPI("/history");

      // Simple CSV export
      let csv = "Date,Session,Class,Present,Absent\n";
      history.forEach((record) => {
        const date = new Date(record.created_at).toLocaleDateString();
        const sessionName = record.name || "Unnamed Session";
        csv += `"${date}","${sessionName}","${record.class_name}",${record.present_count || 0
          },${record.absent_count || 0}\n`;
      });

      // Download CSV
      const blob = new Blob([csv], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "attendance_history.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      this.showToast("Attendance history exported!", "success");
    } catch (error) {
      this.showToast("Failed to export: " + error.message, "error");
    }
  }

  // Note: fetchAPI and showToast methods are defined later in the class to avoid duplicates

  // Notifications System
  initializeNotifications() {
    this.notifications = [];
    this.unreadCount = 0;
    this.setupNotificationHandlers();
    this.connectWebSocket();
    this.loadNotifications();
  }

  setupNotificationHandlers() {
    // Notifications button click
    document
      .getElementById("notificationsBtn")
      ?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleNotificationsPanel();
      });

    // Mark all read button
    document.getElementById("markAllReadBtn")?.addEventListener("click", () => {
      this.markAllNotificationsRead();
    });

    // Close notifications panel when clicking outside
    document.addEventListener("click", (e) => {
      const panel = document.getElementById("notificationsPanel");
      const btn = document.getElementById("notificationsBtn");
      if (panel && !panel.contains(e.target) && !btn.contains(e.target)) {
        panel.style.display = "none";
      }
    });
  }

  connectWebSocket() {
    // Connect to WebSocket for real-time notifications
    try {
      this.socket = io();

      this.socket.on("connect", () => {
        console.log("Connected to notification server");
        if (this.currentTeacher) {
          this.socket.emit("authenticate", {
            teacherId: this.currentTeacher.id,
            role: this.currentTeacher.role,
          });
        }
      });

      this.socket.on("notification", (notification) => {
        this.addNotification(notification);
        this.showToastNotification(notification);
      });

      this.socket.on("disconnect", () => {
        console.log("Disconnected from notification server");
      });
    } catch (error) {
      console.log("WebSocket connection failed:", error);
    }
  }

  async loadNotifications() {
    if (!this.currentTeacher) return;

    try {
      const notifications = await this.fetchAPI(
        `/notifications/${this.currentTeacher.id}`
      );
      this.notifications = notifications;
      this.updateNotificationsBadge();
      this.renderNotifications();
    } catch (error) {
      console.error("Failed to load notifications:", error);
    }
  }

  addNotification(notification) {
    this.notifications.unshift(notification);
    if (this.notifications.length > 50) {
      this.notifications = this.notifications.slice(0, 50);
    }
    this.updateNotificationsBadge();
    this.renderNotifications();
  }

  toggleNotificationsPanel() {
    const panel = document.getElementById("notificationsPanel");
    if (panel.style.display === "none" || !panel.style.display) {
      panel.style.display = "block";
      this.renderNotifications();
    } else {
      panel.style.display = "none";
    }
  }

  renderNotifications() {
    const content = document.getElementById("notificationsContent");
    if (!content) return;

    if (this.notifications.length === 0) {
      content.innerHTML = `
                <div class="notification-item" style="text-align: center; padding: 2rem; color: #666;">
                    <i class="fas fa-bell-slash" style="font-size: 2rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <p>No notifications yet</p>
                </div>
            `;
      this.ensureFooterPosition();
      return;
    }

    content.innerHTML = this.notifications
      .map(
        (notification) => `
            <div class="notification-item ${!notification.read ? "unread" : ""
          }" 
                 onclick="app.markNotificationRead('${notification.id}')">
                <div class="notification-title">
                    ${this.getNotificationIcon(notification.type)} ${notification.title
          }
                </div>
                <div class="notification-message">${notification.message}</div>
                <div class="notification-time">${this.formatNotificationTime(
            notification.timestamp
          )}</div>
            </div>
        `
      )
      .join("");
    this.ensureFooterPosition();
  }

  getNotificationIcon(type) {
    const icons = {
      success: '<i class="fas fa-check-circle" style="color: #10b981;"></i>',
      info: '<i class="fas fa-info-circle" style="color: #3b82f6;"></i>',
      warning:
        '<i class="fas fa-exclamation-triangle" style="color: #f59e0b;"></i>',
      error: '<i class="fas fa-times-circle" style="color: #ef4444;"></i>',
    };
    return icons[type] || icons.info;
  }

  formatNotificationTime(timestamp) {
    const now = new Date();
    const time = new Date(timestamp);
    const diff = now - time;

    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return time.toLocaleDateString();
  }

  updateNotificationsBadge() {
    const badge = document.getElementById("notificationBadge");
    if (!badge) return;

    this.unreadCount = this.notifications.filter((n) => !n.read).length;

    if (this.unreadCount > 0) {
      badge.textContent = this.unreadCount > 99 ? "99+" : this.unreadCount;
      badge.style.display = "flex";
    } else {
      badge.style.display = "none";
    }
  }

  async markNotificationRead(notificationId) {
    try {
      await this.fetchAPI(`/notifications/${notificationId}/read`, {
        method: "PUT",
      });

      const notification = this.notifications.find(
        (n) => n.id == notificationId
      );
      if (notification) {
        notification.read = true;
        this.updateNotificationsBadge();
        this.renderNotifications();
      }
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    }
  }

  async markAllNotificationsRead() {
    const unreadNotifications = this.notifications.filter((n) => !n.read);

    for (const notification of unreadNotifications) {
      await this.markNotificationRead(notification.id);
    }
  }

  showToastNotification(notification) {
    // Show a toast notification for new real-time notifications
    const toast = document.createElement("div");
    toast.className = `toast toast-${notification.type}`;
    toast.innerHTML = `
            <div class="toast-content">
                ${this.getNotificationIcon(notification.type)}
                <div>
                    <div class="toast-title">${notification.title}</div>
                    <div class="toast-message">${notification.message}</div>
                </div>
            </div>
        `;

    document.body.appendChild(toast);

    // Animate in
    setTimeout(() => toast.classList.add("toast-show"), 100);

    // Remove after 5 seconds
    setTimeout(() => {
      toast.classList.remove("toast-show");
      setTimeout(() => document.body.removeChild(toast), 300);
    }, 5000);
  }

  // Profile Management Methods
  async showProfilePage() {
    // Hide content area and show profile page
    document.getElementById("contentArea").style.display = "none";
    document.getElementById("profilePage").style.display = "block";

    // Update navigation
    document.querySelectorAll(".nav-item").forEach((item) => {
      item.classList.remove("active");
    });
    document.querySelector('[data-section="profile"]')?.classList.add("active");

    // Load profile data
    await this.loadProfileData();
  }

  showMainContent() {
    document.getElementById("profilePage").style.display = "none";
    document.getElementById("contentArea").style.display = "flex";

    // Return to dashboard
    this.switchSection("dashboard");
  }

  async loadProfileData() {
    if (!this.currentTeacher) return;

    try {
      const profile = await this.fetchAPI(`/profile/${this.currentTeacher.id}`);

      // Sync local model for header and elsewhere
      this.currentTeacher = { ...this.currentTeacher, ...profile };
      this.updateHeaderProfileImage();
      document.getElementById("teacherName").textContent =
        profile.name || this.currentTeacher.id;

      // Update display info
      document.getElementById("profileDisplayName").textContent =
        profile.name || "Unknown";
      document.getElementById("profileDisplayRole").textContent =
        (profile.role || "teacher").charAt(0).toUpperCase() +
        (profile.role || "teacher").slice(1);
      document.getElementById("profileDisplayDepartment").textContent =
        profile.department || "No Department";

      // Fill form fields
      document.getElementById("profileName").value = profile.name || "";
      document.getElementById("profileEmail").value = profile.email || "";
      document.getElementById("profilePhone").value = profile.phone || "";
      document.getElementById("profileDepartment").value =
        profile.department || "";
      document.getElementById("profileSubject").value = profile.subject || "";

      // Update statistics
      if (profile.stats) {
        document.getElementById("profileStatSessions").textContent =
          profile.stats.total_sessions || 0;
        document.getElementById("profileStatAttendance").textContent =
          profile.stats.total_attendance_records || 0;
        document.getElementById("profileStatPresent").textContent =
          profile.stats.total_present || 0;
      }

      // Update member since
      if (profile.created_at) {
        const date = new Date(profile.created_at);
        document.getElementById("profileMemberSince").textContent =
          date.toLocaleDateString();
      }

      // Handle profile image (prefer server URL; fallback to legacy base64)
      const profileImageEl = document.getElementById("profileImage");
      let imgUrl = profile.profile_image_url || profile.profile_image || "";
      if (imgUrl) {
        profileImageEl.src = imgUrl;
        profileImageEl.style.display = "block";
        document.getElementById("avatarPlaceholder").style.display = "none";
        document.getElementById("removeImageBtn").style.display = "inline-flex";
      } else {
        profileImageEl.style.display = "none";
        document.getElementById("avatarPlaceholder").style.display = "flex";
        document.getElementById("removeImageBtn").style.display = "none";
      }
    } catch (error) {
      console.error("Failed to load profile:", error);
      this.showToast("Failed to load profile data", "error");
    }
  }

  async handleProfileUpdate(e) {
    e.preventDefault();

    if (!this.currentTeacher) return;

    const formData = new FormData(e.target);
    const profileData = {
      name: formData.get("name"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      department: formData.get("department"),
      subject: formData.get("subject"),
    };

    try {
      const resp = await this.fetchAPI(`/profile/${this.currentTeacher.id}`, {
        method: "PUT",
        body: JSON.stringify(profileData),
      });

      // Server returns updated teacher; sync and refresh UI
      if (resp && resp.teacher) {
        this.currentTeacher = { ...this.currentTeacher, ...resp.teacher };
      } else {
        Object.assign(this.currentTeacher, profileData);
      }

      // Update header + profile panel immediately
      const displayName = this.currentTeacher.name || profileData.name;
      document.getElementById("teacherName").textContent = displayName;
      document.getElementById("profileDisplayName").textContent = displayName;
      this.updateHeaderProfileImage();

      // Keep the form showing the saved values (avoid flicker or stale reload)
      document.getElementById("profileName").value = displayName || "";
      document.getElementById("profileEmail").value =
        this.currentTeacher.email || profileData.email || "";
      document.getElementById("profilePhone").value =
        this.currentTeacher.phone || profileData.phone || "";
      document.getElementById("profileDepartment").value =
        this.currentTeacher.department || profileData.department || "";
      document.getElementById("profileSubject").value =
        this.currentTeacher.subject || profileData.subject || "";

      this.showToast("Profile updated successfully!", "success");
      // Optionally refresh in the background after a short delay
      setTimeout(() => {
        this.loadProfileData().catch(() => { });
      }, 250);
    } catch (error) {
      console.error("Profile update failed:", error);
      this.showToast("Failed to update profile: " + error.message, "error");
    }
  }

  async handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      this.showToast("Please select a valid image file", "warning");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.showToast("Image file too large. Maximum size is 5MB", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target.result;
      // Optimistically update preview
      const profileImage = document.getElementById("profileImage");
      const avatarPlaceholder = document.getElementById("avatarPlaceholder");
      const removeImageBtn = document.getElementById("removeImageBtn");
      profileImage.src = dataUrl;
      profileImage.style.display = "block";
      avatarPlaceholder.style.display = "none";
      removeImageBtn.style.display = "inline-flex";

      try {
        const form = new FormData();
        form.append("image", file);
        const res = await fetch(`/profile/${this.currentTeacher.id}/image`, {
          method: "POST",
          body: form,
          cache: "no-store",
        });
        const resp = await res.json();
        if (!res.ok) throw new Error(resp.error || "Upload failed");
        // Update local model with server URL
        if (resp && resp.teacher) {
          this.currentTeacher = { ...this.currentTeacher, ...resp.teacher };
        } else if (resp && resp.url) {
          this.currentTeacher.profile_image_url = resp.url;
        }
        this.updateHeaderProfileImage();
        this.showToast("Profile image updated!", "success");
      } catch (err) {
        this.showToast("Failed to save profile image: " + err.message, "error");
      }
    };
    reader.readAsDataURL(file);
  }

  async removeProfileImage() {
    const profileImage = document.getElementById("profileImage");
    const avatarPlaceholder = document.getElementById("avatarPlaceholder");
    const removeImageBtn = document.getElementById("removeImageBtn");

    profileImage.style.display = "none";
    avatarPlaceholder.style.display = "flex";
    removeImageBtn.style.display = "none";

    // Remove on server
    if (this.currentTeacher) {
      try {
        await this.fetchAPI(`/profile/${this.currentTeacher.id}/image`, {
          method: "DELETE",
        });
        this.currentTeacher.profile_image_url = null;
        this.currentTeacher.profile_image = null;
      } catch (e) {
        this.showToast(
          "Failed to remove image on server: " + e.message,
          "error"
        );
      }
    }
    this.updateHeaderProfileImage();

    this.showToast("Profile image removed", "success");
  }

  updateHeaderProfileImage() {
    if (!this.currentTeacher) return;
    const headerProfileImage = document.getElementById("headerProfileImage");
    const headerAvatarPlaceholder = document.getElementById(
      "headerAvatarPlaceholder"
    );
    const profileImageUrl =
      this.currentTeacher.profile_image_url ||
      this.currentTeacher.profile_image ||
      "";
    if (profileImageUrl) {
      headerProfileImage.src = profileImageUrl;
      headerProfileImage.style.display = "block";
      headerAvatarPlaceholder.style.display = "none";
    } else {
      headerProfileImage.style.display = "none";
      headerAvatarPlaceholder.style.display = "flex";
    }
  }

  resetProfileForm() {
    this.loadProfileData();
    this.showToast("Form reset to original values", "info");
  }

  // Analytics Methods
  populateAnalyticsClassDropdown(classes) {
    const analyticsClassSelect = document.getElementById("analyticsClass");
    if (!analyticsClassSelect) return;

    // Clear existing options except "All Classes"
    const allOption = analyticsClassSelect.firstElementChild;
    analyticsClassSelect.innerHTML = "";
    if (allOption) analyticsClassSelect.appendChild(allOption);

    classes.forEach((cls) => {
      const option = document.createElement("option");
      option.value = cls.id;
      option.textContent = cls.name;
      analyticsClassSelect.appendChild(option);
    });
  }

  async refreshAnalytics() {
    const classId = document.getElementById("analyticsClass")?.value || "";
    const timeframe =
      document.getElementById("analyticsTimeframe")?.value || 30;

    try {
      await this.loadAnalyticsOverview(classId, timeframe);
      await this.loadDailyChart(classId, timeframe);
      await this.loadStudentPerformance(classId);
      await this.loadProgramBreakdown();
    } catch (error) {
      console.error("Failed to refresh analytics:", error);
      this.showToast("Failed to load analytics data", "error");
    }
  }

  async loadAnalyticsOverview(classId = "", days = 30) {
    try {
      const params = new URLSearchParams({ days });
      if (classId) params.append("class_id", classId);

      const data = await this.fetchAPI(`/analytics/overview?${params}`);

      // Update overview statistics
      document.getElementById("totalStudents").textContent =
        data.totalStudents || 0;
      document.getElementById("totalSessions").textContent =
        data.totalSessions || 0;
      document.getElementById("avgAttendance").textContent = `${data.attendanceRate || 0
        }%`;

      // Update attendance rate progress bar
      const progressFill = document.getElementById("attendanceProgress");
      const progressText = document.getElementById("attendancePercentage");
      if (progressFill && progressText) {
        progressFill.style.width = `${data.attendanceRate || 0}%`;
        progressText.textContent = `${data.attendanceRate || 0}%`;
      }

      // Update attendance breakdown
      document.getElementById("totalPresent").textContent =
        data.totalPresent || 0;
      document.getElementById("totalAbsent").textContent =
        data.totalAbsent || 0;

      // Update trends
      document.getElementById("weekTrend").textContent = `${data.weeklyRate || 0
        }%`;
      document.getElementById("monthTrend").textContent = `${data.monthlyRate || 0
        }%`;

      // Update trend changes
      const weekChange = document.getElementById("weekChange");
      const monthChange = document.getElementById("monthChange");

      if (weekChange) {
        const weekDiff = (data.weeklyRate || 0) - (data.attendanceRate || 0);
        weekChange.textContent =
          weekDiff >= 0
            ? `+${weekDiff.toFixed(1)}%`
            : `${weekDiff.toFixed(1)}%`;
        weekChange.style.color = weekDiff >= 0 ? '#059669' : '#dc2626';
        weekChange.style.backgroundColor = weekDiff >= 0 ? '#ecfdf5' : '#fef2f2';
      }

      if (monthChange) {
        const monthDiff = (data.monthlyRate || 0) - (data.attendanceRate || 0);
        monthChange.textContent =
          monthDiff >= 0
            ? `+${monthDiff.toFixed(1)}%`
            : `${monthDiff.toFixed(1)}%`;
        monthChange.style.color = monthDiff >= 0 ? '#059669' : '#dc2626';
        monthChange.style.backgroundColor = monthDiff >= 0 ? '#ecfdf5' : '#fef2f2';
      }

      // Update best day
      if (data.bestDay) {
        document.getElementById("bestDay").textContent = new Date(
          data.bestDay.date
        ).toLocaleDateString();
        document.getElementById(
          "bestDayRate"
        ).textContent = `${data.bestDay.rate}%`;
      } else {
        document.getElementById("bestDay").textContent = "-";
        document.getElementById("bestDayRate").textContent = "0%";
      }
    } catch (error) {
      console.error("Failed to load analytics overview:", error);
    }
  }

  async loadDailyChart(classId = "", days = 7) {
    try {
      const params = new URLSearchParams({ days });
      if (classId) params.append("class_id", classId);

      const data = await this.fetchAPI(`/analytics/daily-chart?${params}`);

      // Create or update chart
      this.updateAttendanceChart(data);
    } catch (error) {
      console.error("Failed to load daily chart:", error);
    }
  }

  updateAttendanceChart(data) {
    const canvas = document.getElementById("attendanceChart");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
    if (this.attendanceChart) {
      try {
        this.attendanceChart.destroy();
      } catch (_) { }
    }
    const labels = data.map((d) => {
      const date = new Date(d.date);
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    });

    // Create elegant gradients for the filled areas
    const presentGradient = ctx.createLinearGradient(0, 0, 0, 300);
    presentGradient.addColorStop(0, "rgba(16, 185, 129, 0.25)");
    presentGradient.addColorStop(1, "rgba(16, 185, 129, 0.0)");

    const absentGradient = ctx.createLinearGradient(0, 0, 0, 300);
    absentGradient.addColorStop(0, "rgba(239, 68, 68, 0.25)");
    absentGradient.addColorStop(1, "rgba(239, 68, 68, 0.0)");

    this.attendanceChart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Present",
            data: data.map((d) => d.present_count || 0),
            borderColor: "#10b981",
            backgroundColor: presentGradient,
            borderWidth: 3,
            tension: 0.4,
            fill: true,
            pointBackgroundColor: "#fff",
            pointBorderColor: "#10b981",
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
          },
          {
            label: "Absent",
            data: data.map((d) => (d.total_count || 0) - (d.present_count || 0)),
            borderColor: "#ef4444",
            backgroundColor: absentGradient,
            borderWidth: 3,
            tension: 0.4,
            fill: true,
            pointBackgroundColor: "#fff",
            pointBorderColor: "#ef4444",
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: "top",
            labels: {
              usePointStyle: true,
              padding: 20,
              font: { family: "'Inter', sans-serif", weight: '600', size: 12 },
              color: '#475569'
            }
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            titleFont: { size: 13, family: "'Inter', sans-serif" },
            bodyFont: { size: 13, family: "'Inter', sans-serif" },
            padding: 12,
            cornerRadius: 12,
            displayColors: true,
            boxPadding: 4,
          }
        },
        scales: {
          x: {
            grid: { display: false, drawBorder: false },
            ticks: { font: { family: "'Inter', sans-serif" }, color: '#64748b' }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(0,0,0,0.03)', drawBorder: false },
            ticks: {
              font: { family: "'Inter', sans-serif" },
              color: '#64748b',
              stepSize: 1,
              precision: 0
            },
            border: { display: false }
          },
        },
      },
    });
  }

  async loadStudentPerformance(classId = "") {
    try {
      const params = new URLSearchParams();
      if (classId) params.append("class_id", classId);

      const data = await this.fetchAPI(
        `/analytics/student-performance?${params}`
      );

      // Update student performance table
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.students)
          ? data.students
          : [];
      this.updateStudentPerformanceTable(list);
    } catch (error) {
      console.error("Failed to load student performance:", error);
    }
  }

  updateStudentPerformanceTable(students) {
    const tbody = document.getElementById("studentPerformanceBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    if (students.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:2rem;color:#666;">No student data available. Upload students via the Admin section to see analytics here.</td></tr>';
      return;
    }
    students.forEach((student) => {
      const row = document.createElement("tr");
      const attendanceRate = student.attendance_percentage || student.attendance_rate || 0;
      const statusClass = student.performance_category || student.status || "poor";
      // Build program/semester tag
      const progLabel = [student.program_name, student.semester && student.semester !== '-' ? 'Sem ' + student.semester : ''].filter(Boolean).filter(x => x !== 'N/A').join(' • ') || student.department_name || '-';
      row.innerHTML = `
        <td>${student.roll_number}</td>
        <td>${student.name}</td>
        <td style="font-size:0.8rem;color:#6b7280;">${progLabel}</td>
        <td>${student.sessions_attended || 0}</td>
        <td>${student.total_sessions_available || student.total_sessions || 0}</td>
        <td>
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <div style="flex:1;background:#e2e8f0;border-radius:10px;height:8px;overflow:hidden;">
              <div style="width:${attendanceRate}%;height:100%;background:${this.getStatusColor(statusClass)};border-radius:10px;"></div>
            </div>
            <span style="font-weight:600;min-width:45px;">${attendanceRate}%</span>
          </div>
        </td>
        <td><span class="status-badge ${statusClass}">${statusClass}</span></td>
        <td><button class="btn btn-outline btn-sm" onclick="app.openStudentProfile('${student.id}')" title="View Profile"><i class="fas fa-user-circle"></i></button></td>
      `;
      tbody.appendChild(row);
    });
  }

  getStatusColor(status) {
    switch (status) {
      case "excellent": return "#48bb78";
      case "good": return "#38b2ac";
      case "average": return "#ed8936";
      case "poor": return "#e53e3e";
      default: return "#a0aec0";
    }
  }

  async loadProgramBreakdown() {
    const container = document.getElementById("programBreakdownContainer");
    if (!container) return;
    try {
      const data = await this.fetchAPI("/analytics/students-by-program");
      if (!data || data.length === 0) {
        container.innerHTML = '<div style="text-align:center;padding:2rem;color:#888;">No department/program data available yet. Add departments and programs in the Admin section.</div>';
        return;
      }
      let html = '';
      data.forEach(dept => {
        html += `<div style="margin-bottom:1.2rem;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">`;
        html += `<div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;padding:0.85rem 1.2rem;font-weight:700;font-size:1rem;display:flex;justify-content:space-between;align-items:center;">`;
        html += `<span><i class="fas fa-building" style="margin-right:0.5rem;"></i>${dept.name}</span>`;
        const totalStudents = dept.programs.reduce((s, p) => s + p.semesters.reduce((ss, sem) => ss + sem.student_count, 0), 0);
        html += `<span style="font-size:0.8rem;opacity:0.85;">${totalStudents} students</span></div>`;
        dept.programs.forEach(prog => {
          html += `<div style="padding:0.75rem 1.2rem;border-bottom:1px solid #f1f5f9;">`;
          html += `<div style="font-weight:600;color:#374151;margin-bottom:0.5rem;"><i class="fas fa-layer-group" style="color:#7c3aed;margin-right:0.4rem;"></i>${prog.name}</div>`;
          html += `<div style="display:flex;gap:0.6rem;flex-wrap:wrap;">`;
          prog.semesters.forEach(sem => {
            const rate = sem.avg_attendance !== null ? sem.avg_attendance : null;
            const color = rate === null ? '#94a3b8' : rate >= 75 ? '#10b981' : rate >= 60 ? '#f59e0b' : '#ef4444';
            html += `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:0.4rem 0.75rem;font-size:0.82rem;">`;
            html += `<span style="font-weight:600;color:#374151;">Sem ${sem.semester || '?'}</span>`;
            html += ` &bull; <span style="color:#6b7280;">${sem.student_count} students</span>`;
            if (rate !== null) html += ` &bull; <span style="color:${color};font-weight:700;">${rate}% avg</span>`;
            html += `</div>`;
          });
          html += `</div></div>`;
        });
        html += `</div>`;
      });
      container.innerHTML = html;
    } catch (e) {
      console.error('Program breakdown error:', e);
      container.innerHTML = '<div style="color:#ef4444;padding:1rem;">Failed to load program breakdown.</div>';
    }
  }

  async openStudentProfile(studentId) {
    const modal = document.getElementById('studentProfileModal');
    if (!modal) return;
    modal.style.display = 'block';
    document.getElementById('studentProfileName').textContent = 'Loading...';
    document.getElementById('studentProfileMeta').textContent = '';
    document.getElementById('modalAttendanceRate').textContent = '...';
    document.getElementById('modalPresentCount').textContent = '...';
    document.getElementById('modalAbsentCount').textContent = '...';
    document.getElementById('modalPerCourse').innerHTML = '<div style="color:#888;">Loading...</div>';
    document.getElementById('modalMonthlyTrend').innerHTML = '';
    document.getElementById('modalRecentHistory').innerHTML = '';
    try {
      const d = await this.fetchAPI(`/analytics/student/${studentId}`);
      const s = d.student;
      document.getElementById('studentProfileName').textContent = s.name;
      document.getElementById('studentProfileMeta').innerHTML =
        `Roll: <b>${s.roll_number}</b> &nbsp;|&nbsp; ${s.program_name || ''} ${s.semester ? '&nbsp;Sem ' + s.semester : ''}<br>` +
        `Dept: ${s.department_name || 'N/A'} &nbsp;|&nbsp; Enrollment: ${s.enrollment_number || 'N/A'}`;

      const rate = d.overall?.attendance_rate;
      document.getElementById('modalAttendanceRate').textContent = rate !== null && rate !== undefined ? rate + '%' : 'N/A';
      document.getElementById('modalPresentCount').textContent = d.overall?.present_count ?? '-';
      document.getElementById('modalAbsentCount').textContent = d.overall?.absent_count ?? '-';

      // Risk badge
      const riskBadge = document.getElementById('studentRiskBadge');
      if (rate !== null && rate < 75) {
        riskBadge.style.display = 'block';
        document.getElementById('studentRiskText').textContent =
          rate < 60 ? `Critical: ${rate}% attendance — immediate intervention needed!` : `At Risk: ${rate}% attendance — below 75% threshold`;
      } else {
        riskBadge.style.display = 'none';
      }

      // Per-course
      const courseContainer = document.getElementById('modalPerCourse');
      if (d.perCourse && d.perCourse.length > 0) {
        courseContainer.innerHTML = d.perCourse.map(c => {
          const cr = c.attendance_rate || 0;
          const cc = cr >= 75 ? '#10b981' : cr >= 60 ? '#f59e0b' : '#ef4444';
          return `<div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:0.6rem;">
            <span style="min-width:160px;font-size:0.88rem;color:#374151;">${c.course_name}</span>
            <div style="flex:1;background:#e2e8f0;border-radius:8px;height:10px;overflow:hidden;">
              <div style="width:${cr}%;height:100%;background:${cc};border-radius:8px;"></div>
            </div>
            <span style="font-weight:700;color:${cc};min-width:42px;font-size:0.88rem;">${cr}%</span>
            <span style="font-size:0.78rem;color:#9ca3af;">${c.present_count}/${c.total_sessions}</span>
          </div>`;
        }).join('');
      } else {
        courseContainer.innerHTML = '<div style="color:#888;font-size:0.9rem;">No course data — map teachers to courses to see per-subject breakdown.</div>';
      }

      // Monthly trend mini bar chart
      const trendContainer = document.getElementById('modalMonthlyTrend');
      if (d.monthlyTrend && d.monthlyTrend.length > 0) {
        const maxSessions = Math.max(...d.monthlyTrend.map(m => m.total_sessions || 0), 1);
        trendContainer.innerHTML = d.monthlyTrend.map(m => {
          const h = Math.max(8, Math.round(((m.present_count || 0) / maxSessions) * 70));
          const color = (m.rate || 0) >= 75 ? '#10b981' : (m.rate || 0) >= 60 ? '#f59e0b' : '#ef4444';
          return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:36px;">
            <span style="font-size:0.7rem;color:${color};font-weight:700;">${m.rate || 0}%</span>
            <div style="width:100%;background:#e2e8f0;border-radius:6px 6px 0 0;height:70px;display:flex;align-items:flex-end;">
              <div style="width:100%;height:${h}px;background:${color};border-radius:6px 6px 0 0;transition:height 0.3s;"></div>
            </div>
            <span style="font-size:0.68rem;color:#6b7280;white-space:nowrap;">${m.month_label}</span>
          </div>`;
        }).join('');
      } else {
        trendContainer.innerHTML = '<div style="color:#888;font-size:0.85rem;">No trend data available</div>';
      }

      // Recent history
      const histContainer = document.getElementById('modalRecentHistory');
      if (d.recentHistory && d.recentHistory.length > 0) {
        histContainer.innerHTML = '<div style="display:flex;flex-direction:column;gap:0.4rem;">' +
          d.recentHistory.map(r => {
            const isPresent = r.status === 'present';
            const color = isPresent ? '#10b981' : '#ef4444';
            const bg = isPresent ? '#ecfdf5' : '#fef2f2';
            const date = new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            return `<div style="display:flex;align-items:center;gap:0.75rem;background:${bg};border-radius:8px;padding:0.5rem 0.75rem;">
              <i class="fas fa-${isPresent ? 'check-circle' : 'times-circle'}" style="color:${color};"></i>
              <span style="flex:1;font-size:0.88rem;color:#374151;">${r.class_name}</span>
              <span style="font-size:0.82rem;color:#6b7280;">${date}</span>
              <span style="font-weight:700;color:${color};font-size:0.82rem;">${r.status || 'N/A'}</span>
            </div>`;
          }).join('') + '</div>';
      } else {
        histContainer.innerHTML = '<div style="color:#888;">No recent session records.</div>';
      }
    } catch (e) {
      console.error('Student profile error:', e);
      document.getElementById('studentProfileName').textContent = 'Error loading profile';
    }
  }

  initStudentSearch() {
    const input = document.getElementById('studentSearchInput');
    const inlineContainer = document.getElementById('studentSearchResults');
    if (!input) return;

    // Create a body-level dropdown to avoid overflow:hidden clipping
    let dropdown = document.getElementById('studentSearchDropdown');
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.id = 'studentSearchDropdown';
      dropdown.style.cssText = 'display:none;position:fixed;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.15);z-index:99999;max-height:360px;overflow-y:auto;min-width:300px;';
      document.body.appendChild(dropdown);
    }

    const positionDropdown = () => {
      const rect = input.getBoundingClientRect();
      dropdown.style.top = (rect.bottom + 4) + 'px';
      dropdown.style.left = rect.left + 'px';
      dropdown.style.width = rect.width + 'px';
    };

    let debounceTimer;
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const q = input.value.trim();
      if (!q) { dropdown.style.display = 'none'; return; }
      debounceTimer = setTimeout(async () => {
        try {
          const data = await this.fetchAPI(`/analytics/search-students?q=${encodeURIComponent(q)}`);
          if (!data || data.length === 0) {
            dropdown.innerHTML = '<div style="padding:1rem;color:#888;text-align:center;"><i class="fas fa-search" style="margin-right:0.4rem;"></i>No students found for "' + q + '"</div>';
          } else {
            dropdown.innerHTML = data.map(s => {
              const rate = s.attendance_rate;
              const color = rate === null ? '#94a3b8' : rate >= 75 ? '#10b981' : rate >= 60 ? '#f59e0b' : '#ef4444';
              const programInfo = [s.program_name, s.department_name].filter(x => x && x !== 'null').join(' • ') || 'No Program';
              return `<div onclick="app.openStudentProfile('${s.id}');document.getElementById('studentSearchDropdown').style.display='none';" style="padding:0.75rem 1rem;cursor:pointer;border-bottom:1px solid #f1f5f9;display:flex;align-items:center;gap:0.75rem;transition:background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#fff'">
                <div style="width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#4f46e5,#7c3aed);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:1rem;flex-shrink:0;">${s.name.charAt(0).toUpperCase()}</div>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:600;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.name}</div>
                  <div style="font-size:0.78rem;color:#6b7280;">${programInfo} &bull; Roll: ${s.roll_number}</div>
                </div>
                ${rate !== null ? `<span style="font-weight:700;color:${color};font-size:0.9rem;">${rate}%</span>` : '<span style="color:#94a3b8;font-size:0.78rem;">No data</span>'}
              </div>`;
            }).join('');
          }
          positionDropdown();
          dropdown.style.display = 'block';
        } catch (e) {
          dropdown.innerHTML = '<div style="padding:1rem;color:#ef4444;"><i class="fas fa-exclamation-triangle" style="margin-right:0.4rem;"></i>Search failed. Please try again.</div>';
          positionDropdown();
          dropdown.style.display = 'block';
        }
      }, 280);
    });

    input.addEventListener('focus', () => {
      if (input.value.trim() && dropdown.innerHTML) {
        positionDropdown();
        dropdown.style.display = 'block';
      }
    });

    // Re-position on scroll/resize
    window.addEventListener('scroll', () => { if (dropdown.style.display !== 'none') positionDropdown(); }, { passive: true });
    window.addEventListener('resize', () => { if (dropdown.style.display !== 'none') positionDropdown(); }, { passive: true });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!input.contains(e.target) && !dropdown.contains(e.target)) {
        dropdown.style.display = 'none';
      }
    });

    // Close modal on backdrop click
    const modal = document.getElementById('studentProfileModal');
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) modal.style.display = 'none'; });

    // Wire refresh program breakdown button
    const refreshPBBtn = document.getElementById('refreshProgramBreakdownBtn');
    if (refreshPBBtn) refreshPBBtn.addEventListener('click', () => this.loadProgramBreakdown());

    // Hide the old inline container if present
    if (inlineContainer) inlineContainer.style.display = 'none';
  }

  // Admin teacher management
  async loadTeachers() {
    try {
      const teachers = await this.fetchAPI("/teachers");
      const tbody = document.getElementById("teachersTableBody");
      if (!tbody) return;
      tbody.innerHTML = "";
      teachers.forEach((t) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
                    <td>${t.id}</td>
                    <td>${t.name}</td>
                    <td>${t.email || "-"}</td>
                    <td>${t.department || "-"}</td>
                    <td>${t.sessions || "-"}</td>
                    <td>
                        ${t.id !== "admin"
            ? `<button class=\"btn btn-outline btn-sm btn-danger\" onclick=\"app.deleteTeacher('${t.id}')\"><i class=\"fas fa-trash\"></i> Remove</button>`
            : ""
          }
                    </td>
                `;
        tbody.appendChild(tr);
      });
    } catch (error) {
      this.showToast("Failed to load teachers", "error");
    }
  }

  async handleAddTeacher(e) {
    e.preventDefault();
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    try {
      await this.fetchAPI("/teachers", {
        method: "POST",
        body: JSON.stringify({
          id: data.id,
          name: data.name,
          password: data.password,
          email: data.email || null,
          phone: data.phone || null,
          department: data.department || null,
          subject: data.subject || null,
          role: "teacher",
        }),
      });
      this.showToast("Teacher registered", "success");
      document.getElementById("addTeacherModal").classList.remove("active");
      form.reset();
      await this.loadTeachers();
    } catch (error) {
      this.showToast("Failed to register teacher: " + error.message, "error");
    }
  }

  async deleteTeacher(id) {
    if (!confirm("Remove teacher " + id + "?")) return;
    try {
      await this.fetchAPI("/teachers/" + id, { method: "DELETE" });
      this.showToast("Teacher removed", "success");
      await this.loadTeachers();
    } catch (error) {
      this.showToast("Failed to remove teacher: " + error.message, "error");
    }
  }

  // Admin attendance quick edit/delete
  async deleteSession(sessionId) {
    if (!confirm("Delete this session and its attendance?")) return;
    try {
      await this.fetchAPI("/sessions/" + sessionId, { method: "DELETE" });
      this.showToast("Session deleted", "success");
      await this.loadAttendanceHistory();
      await this.refreshAnalytics();
    } catch (error) {
      this.showToast("Failed to delete session: " + error.message, "error");
    }
  }

  async quickEditAttendance(sessionId) {
    try {
      const roll = prompt(
        "Enter roll number to toggle status (present/absent):"
      );
      if (!roll) return;
      const records = await this.fetchAPI(`/records?session_id=${sessionId}`);
      const rec = records.find((r) => r.roll_number == roll);
      if (!rec) {
        this.showToast("No record found for that roll", "warning");
        return;
      }
      const newStatus = rec.status === "present" ? "absent" : "present";
      await this.fetchAPI("/attendance/" + rec.id, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus }),
      });
      this.showToast(`Roll ${roll} set to ${newStatus}`, "success");
    } catch (error) {
      this.showToast("Edit failed: " + error.message, "error");
    }
  }

  // Student management methods
  async editStudent(studentId) {
    // Placeholder for student editing functionality
    this.showToast("Student editing feature coming soon!", "info");
    console.log("Edit student:", studentId);
  }

  async deleteStudent(studentId, studentName) {
    if (!confirm(`Are you sure you want to delete student: ${studentName}?`)) {
      return;
    }

    try {
      await this.fetchAPI(`/students/${studentId}`, {
        method: "DELETE",
      });

      this.showToast(`Student ${studentName} deleted successfully!`, "success");

      // Reload the student list
      const classFilter = document.getElementById(
        "studentManagementClassFilter"
      );
      const selectedClassId = classFilter?.value || null;
      this.loadStudentsForManagement(selectedClassId);
    } catch (error) {
      console.error("Failed to delete student:", error);
      this.showToast(`Failed to delete student: ${error.message}`, "error");
    }
  }

  // Advanced student filters helpers
  async loadStudentFilterCombos() {
    try {
      const depts = await this.fetchAPI("/admin/departments");
      this.populateSelect("filterDept", depts, "Dept");
    } catch (e) {
      console.warn("Failed to load department filters", e);
    }
  }

  async applyAdvancedStudentFilters() {
    const dept = document.getElementById("filterDept")?.value || "";
    const prog = document.getElementById("filterProgram")?.value || "";
    const sem = document.getElementById("filterSemester")?.value || "";
    const course = document.getElementById("filterCourse")?.value || "";
    const att = document.getElementById("filterAttendance")?.value || "";

    const params = new URLSearchParams();
    if (dept) params.append("department_id", dept);
    if (prog) params.append("program_id", prog);
    if (sem) params.append("semester", sem);
    if (course) params.append("course_id", course);
    // Map attendance selector to min/max
    if (att === ">=90") params.append("min_attendance", "90");
    else if (att === ">=75") params.append("min_attendance", "75");
    else if (att === "60-75") {
      params.append("min_attendance", "60");
      params.append("max_attendance", "75");
    } else if (att === "<60") params.append("max_attendance", "60");

    try {
      const students = await this.fetchAPI(
        `/students/advanced?${params.toString()}`
      );
      // Show in management grid irrespective of class filter
      this.displayStudentsForManagement(students, null);
      this.updateStudentFilterInfo(null);
      this.showToast(
        `Loaded ${students.length} students with applied filters`,
        "success"
      );
    } catch (e) {
      this.showToast(
        "Failed to apply filters: " + (e.message || "unknown error"),
        "error"
      );
    }
  }

  clearAdvancedStudentFilters() {
    this.populateSelect("filterProgram", [], "Program");
    this.populateSelect("filterCourse", [], "Course");
    const ids = ["filterDept", "filterSemester", "filterAttendance"];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    // Reload default students view
    this.loadStudentsForManagement(null);
  }

  // Fuzzy name matching for attendance
  findBestNameMatch(extractedName, students) {
    if (!extractedName || !students || students.length === 0) {
      return null;
    }

    const normalizedExtracted = extractedName.toLowerCase().trim();
    console.log(`Searching for best match for: '${normalizedExtracted}'`);

    // Try exact matches first
    for (const student of students) {
      const normalizedStudent = student.name.toLowerCase().trim();
      if (normalizedStudent === normalizedExtracted) {
        console.log(`Exact match found: ${student.name}`);
        return student;
      }
    }

    // Try partial matches (first name, last name)
    const extractedParts = normalizedExtracted
      .split(" ")
      .filter((p) => p.length > 0);

    for (const student of students) {
      const studentParts = student.name
        .toLowerCase()
        .split(" ")
        .filter((p) => p.length > 0);

      // Check if any part of extracted name matches any part of student name
      for (const extractedPart of extractedParts) {
        for (const studentPart of studentParts) {
          // Match if at least 3 characters and either:
          // 1. Extracted part starts with student part
          // 2. Student part starts with extracted part
          // 3. They are very similar (allowing for speech recognition errors)
          if (extractedPart.length >= 3 && studentPart.length >= 3) {
            if (
              extractedPart.startsWith(studentPart) ||
              studentPart.startsWith(extractedPart) ||
              this.calculateSimilarity(extractedPart, studentPart) > 0.7
            ) {
              console.log(
                `Partial match found: ${student.name} (matched '${extractedPart}' with '${studentPart}')`
              );
              return student;
            }
          }
        }
      }
    }

    // Try initials matching
    for (const student of students) {
      const studentInitials = student.name
        .split(" ")
        .map((p) => p.charAt(0))
        .join("")
        .toLowerCase();
      const extractedInitials = extractedName
        .split(" ")
        .map((p) => p.charAt(0))
        .join("")
        .toLowerCase();

      if (
        studentInitials === extractedInitials &&
        studentInitials.length >= 2
      ) {
        console.log(`Initials match found: ${student.name}`);
        return student;
      }
    }

    console.log(`No match found for: '${extractedName}'`);
    return null;
  }

  // Simple similarity calculation (Levenshtein-inspired)
  calculateSimilarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1.0;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  // Levenshtein distance calculation
  levenshteinDistance(str1, str2) {
    const matrix = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1, // insertion
            matrix[i - 1][j] + 1 // deletion
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  // Teacher course combos (Class Management redesign)
  async loadTeacherCourseCombos() {
    if (!this.currentTeacher) return;
    try {
      const courses = await this.fetchAPI(
        `/teacher/courses?teacher_id=${encodeURIComponent(
          this.currentTeacher.id
        )}`
      );
      this.__teacherCourses = Array.isArray(courses) ? courses : [];
      this.updateCmDepartments();
    } catch (e) {
      console.warn("Failed to load teacher courses", e);
    }
  }

  updateCmDepartments() {
    const deptSel = document.getElementById("cmDept");
    if (!deptSel || !this.__teacherCourses) return;
    const depts = Array.from(
      new Map(
        this.__teacherCourses.map((c) => [
          c.department_id,
          { id: c.department_id, name: c.department_name },
        ])
      ).values()
    );
    deptSel.innerHTML =
      '<option value="">Select department...</option>' +
      depts.map((d) => `<option value="${d.id}">${d.name}</option>`).join("");
    // reset downstream
    this.updateCmPrograms();
  }

  updateCmPrograms() {
    const deptId = document.getElementById("cmDept")?.value;
    const progSel = document.getElementById("cmProgram");
    if (!progSel) return;
    const progs = (this.__teacherCourses || []).filter(
      (c) => !deptId || String(c.department_id) === String(deptId)
    );
    const uniqProgs = Array.from(
      new Map(
        progs.map((c) => [
          c.program_id,
          { id: c.program_id, name: c.program_name },
        ])
      ).values()
    );
    progSel.innerHTML =
      '<option value="">Select program...</option>' +
      uniqProgs
        .map((p) => `<option value="${p.id}">${p.name}</option>`)
        .join("");
    this.updateCmSemesters();
  }

  updateCmSemesters() {
    const deptId = document.getElementById("cmDept")?.value;
    const progId = document.getElementById("cmProgram")?.value;
    const semSel = document.getElementById("cmSemester");
    if (!semSel) return;
    const rows = (this.__teacherCourses || []).filter(
      (c) =>
        (!deptId || String(c.department_id) === String(deptId)) &&
        (!progId || String(c.program_id) === String(progId))
    );
    const uniqSems = Array.from(new Set(rows.map((c) => String(c.semester))))
      .filter(Boolean)
      .sort((a, b) => parseInt(a) - parseInt(b));
    semSel.innerHTML =
      '<option value="">Select semester...</option>' +
      uniqSems.map((s) => `<option value="${s}">${s}</option>`).join("");
    this.updateCmCourses();
  }

  updateCmCourses() {
    const deptId = document.getElementById("cmDept")?.value;
    const progId = document.getElementById("cmProgram")?.value;
    const sem = document.getElementById("cmSemester")?.value;
    const courseSel = document.getElementById("cmCourse");
    if (!courseSel) return;
    const rows = (this.__teacherCourses || []).filter(
      (c) =>
        (!deptId || String(c.department_id) === String(deptId)) &&
        (!progId || String(c.program_id) === String(progId)) &&
        (!sem || String(c.semester) === String(sem))
    );
    const uniqCourses = Array.from(
      new Map(
        rows.map((c) => [c.id, { id: c.id, name: c.course_name }])
      ).values()
    );
    courseSel.innerHTML =
      '<option value="">Select course...</option>' +
      uniqCourses
        .map((c) => `<option value="${c.id}">${c.name}</option>`)
        .join("");
  }

  // Utility method for API calls
  async fetchAPI(endpoint, options = {}) {
    const config = {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      cache: "no-store",
      ...options,
    };

    try {
      const response = await fetch(endpoint, config);

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        throw new Error(
          errorData.error || `HTTP ${response.status}: ${response.statusText}`
        );
      }

      return await response.json();
    } catch (error) {
      console.error("API request failed:", error);
      throw error;
    }
  }

  // Debug display method
  addDebugInfo(info) {
    const debugContent = document.getElementById("debugContent");
    if (!debugContent) return;

    const timestamp = new Date().toLocaleTimeString();
    const debugInfo = `[${timestamp}] ${info}`;

    if (debugContent.textContent.includes("No login attempts yet")) {
      debugContent.textContent = debugInfo;
    } else {
      debugContent.textContent = debugInfo + "\n" + debugContent.textContent;
    }

    // Auto-show debug panel on first message
    const debugPanel = document.getElementById("debugPanel");
    if (debugPanel && debugPanel.style.display === "none") {
      debugPanel.style.display = "block";
    }
  }

  // Utility method to show toast notifications
  showToast(message, type = "info") {
    // Create toast element if it doesn't exist
    let toastContainer = document.getElementById("toastContainer");
    if (!toastContainer) {
      toastContainer = document.createElement("div");
      toastContainer.id = "toastContainer";
      toastContainer.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 200000;
                display: flex;
                flex-direction: column;
                gap: 10px;
            `;
      document.body.appendChild(toastContainer);
    }

    const toast = document.createElement("div");
    toast.style.cssText = `
            padding: 12px 16px;
            border-radius: 8px;
            color: white;
            font-weight: 500;
            min-width: 250px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            animation: slideInRight 0.3s ease-out;
            display: flex;
            align-items: center;
            gap: 8px;
        `;

    // Set colors based on type
    switch (type) {
      case "success":
        toast.style.background = "#48bb78";
        toast.innerHTML = '<i class="fas fa-check-circle"></i>' + message;
        break;
      case "error":
        toast.style.background = "#e53e3e";
        toast.innerHTML = '<i class="fas fa-exclamation-circle"></i>' + message;
        break;
      case "warning":
        toast.style.background = "#ed8936";
        toast.innerHTML =
          '<i class="fas fa-exclamation-triangle"></i>' + message;
        break;
      default:
        toast.style.background = "#4299e1";
        toast.innerHTML = '<i class="fas fa-info-circle"></i>' + message;
    }

    toastContainer.appendChild(toast);

    // Remove toast after 4 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.animation = "slideOutRight 0.3s ease-in";
        setTimeout(() => {
          if (toast.parentNode) {
            toastContainer.removeChild(toast);
          }
        }, 300);
      }
    }, 4000);
  }
}

// Initialize app when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  console.log("DOM loaded, initializing app...");
  try {
    window.app = new VoiceAttendanceApp();
    console.log("App initialized successfully");

    // Show debug info immediately for testing
    setTimeout(() => {
      const debugPanel = document.getElementById("debugPanel");
      if (debugPanel) {
        debugPanel.style.display = "block";
        console.log("Debug panel auto-shown on load");
      }
    }, 1000);
  } catch (error) {
    console.error("Failed to initialize app:", error);
    // Try to show error in debug panel if it exists
    const debugContent = document.getElementById("debugContent");
    if (debugContent) {
      debugContent.textContent = `❌ App initialization failed: ${error.message}`;
      const debugPanel = document.getElementById("debugPanel");
      if (debugPanel) debugPanel.style.display = "block";
    }
  }
});

// Add some CSS for btn-sm and btn-danger classes that might be missing
const additionalStyles = `
.btn-sm {
    padding: 0.5rem 0.75rem;
    font-size: 0.8rem;
}
.btn-danger {
    background: #dc3545;
    color: white;
    border: 2px solid #dc3545;
}
.btn-danger:hover {
    background: #c82333;
    border-color: #bd2130;
}

@keyframes slideInRight {
    from {
        transform: translateX(100%);
        opacity: 0;
    }
    to {
        transform: translateX(0);
        opacity: 1;
    }
}

@keyframes slideOutRight {
    from {
        transform: translateX(0);
        opacity: 1;
    }
    to {
        transform: translateX(100%);
        opacity: 0;
    }
}
`;

// Inject additional styles
const styleSheet = document.createElement("style");
styleSheet.textContent = additionalStyles;
document.head.appendChild(styleSheet);

// Global error monitoring to capture JS issues during login or UI updates
window.addEventListener("error", (event) => {
  try {
    const payload = {
      type: "error",
      message: event?.error?.message || event?.message || "Unknown error",
      source: event?.filename || null,
      lineno: event?.lineno || null,
      colno: event?.colno || null,
      stack: event?.error?.stack || null,
      userAgent: navigator.userAgent,
      ts: Date.now(),
    };
    // Show in login debug panel if present
    if (window.app && typeof window.app.addDebugInfo === "function") {
      window.app.addDebugInfo(`💥 JS Error: ${payload.message}`);
    }
    // Send to server for logging (non-blocking)
    fetch("/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => { });
  } catch (_) { }
});

window.addEventListener("unhandledrejection", (event) => {
  try {
    const reason = event?.reason || {};
    const payload = {
      type: "unhandledrejection",
      message:
        typeof reason === "string"
          ? reason
          : reason?.message || "Unhandled promise rejection",
      stack: reason?.stack || null,
      userAgent: navigator.userAgent,
      ts: Date.now(),
    };
    if (window.app && typeof window.app.addDebugInfo === "function") {
      window.app.addDebugInfo(`⚠️ Unhandled Rejection: ${payload.message}`);
    }
    fetch("/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => { });
  } catch (_) { }
});
