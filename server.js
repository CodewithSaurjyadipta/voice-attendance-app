// server.js - MySQL Version
import express from "express";
import multer from "multer";
import mysql from "mysql2/promise";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
import * as XLSX from "xlsx";
import { Server as SocketIOServer } from "socket.io";
import { createServer } from "http";

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});
const upload = multer({ dest: "uploads/" });

// Database configuration
let dbConfig;
if (process.env.DATABASE_URL) {
  // Parse DATABASE_URL for managed hosting (e.g., Render/Fly) or generic MySQL
  const dbUrl = new URL(process.env.DATABASE_URL);
  dbConfig = {
    host: dbUrl.hostname,
    port: dbUrl.port || 3306,
    user: dbUrl.username,
    password: dbUrl.password,
    database: dbUrl.pathname.slice(1), // Remove leading slash
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 60000,
    ssl:
      process.env.NODE_ENV === "production"
        ? { rejectUnauthorized: false }
        : false,
  };
} else {
  // Individual environment variables (for local development)
  dbConfig = {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || "voiceuser",
    password: process.env.DB_PASSWORD || "voicepass123",
    database: process.env.DB_NAME || "voice_attendance",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 60000,
  };
}

// Create MySQL connection pool
const db = mysql.createPool(dbConfig);

// Add cache-busting headers for static files in development
app.use(
  express.static("public", {
    setHeaders: (res, path) => {
      if (path.endsWith(".js") || path.endsWith(".css")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      }
    },
  })
);
app.use(express.json({ limit: "10mb" }));

// Static file serving for uploaded images
try {
  fs.mkdirSync(path.join(__dirname, "uploads"), { recursive: true });
} catch (_) { }
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res, p) => {
      // Cache uploaded images aggressively; filenames are timestamped to bust cache on updates
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    },
  })
);

// Initialize database
async function initializeDatabase() {
  try {
    console.log("Connecting to MySQL database...");

    // Test connection
    const connection = await db.getConnection();
    console.log("MySQL connection successful!");
    connection.release();

    // Check if schema needs to be initialized
    const [tables] = await db.execute("SHOW TABLES LIKE 'teachers'");
    if (tables.length === 0) {
      console.log("Initializing database schema...");
      await createBasicTables();
      console.log("Database schema initialized successfully!");
    } else {
      console.log("Database schema already exists.");
    }

    // Ensure academic schema (departments/programs/courses) and student columns exist
    await ensureAcademicSchema();
    await ensureUniversityProfileTable();
    await ensureStudentPortalTables();
    await ensureTeacherImageColumn();
  } catch (error) {
    console.error("Database initialization failed:", error);
    if (error.code === "ER_ACCESS_DENIED_ERROR") {
      console.error("Please check your MySQL credentials in .env file");
    } else if (error.code === "ECONNREFUSED") {
      console.error("MySQL server is not running or not accessible");
    }
    process.exit(1);
  }
}

async function createBasicTables() {
  try {
    // Create teachers table
    await db.execute(`CREATE TABLE IF NOT EXISTS teachers (
            id VARCHAR(50) PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255),
            phone VARCHAR(20),
            department VARCHAR(255),
            subject VARCHAR(255),
            role ENUM('teacher', 'admin') DEFAULT 'teacher',
            password VARCHAR(255) NOT NULL,
            profile_image LONGTEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )`);
    console.log("✓ Teachers table created");

    // Create classes table
    await db.execute(`CREATE TABLE IF NOT EXISTS classes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            description TEXT,
            teacher_id VARCHAR(50),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
        )`);
    console.log("✓ Classes table created");

    // Create students table
    await db.execute(`CREATE TABLE IF NOT EXISTS students (
            id INT AUTO_INCREMENT PRIMARY KEY,
            roll_number INT NOT NULL,
            name VARCHAR(255) NOT NULL,
            class_id INT NOT NULL,
            email VARCHAR(255),
            phone VARCHAR(20),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
            UNIQUE KEY unique_roll_class (roll_number, class_id)
        )`);
    console.log("✓ Students table created");

    // Create sessions table
    await db.execute(`CREATE TABLE IF NOT EXISTS sessions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            class_id INT NOT NULL,
            teacher_id VARCHAR(50),
            name VARCHAR(255),
            room_number VARCHAR(50),
            session_date DATE DEFAULT (CURDATE()),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
            FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
        )`);
    console.log("✓ Sessions table created");

    // Create attendance table
    await db.execute(`CREATE TABLE IF NOT EXISTS attendance (
            id INT AUTO_INCREMENT PRIMARY KEY,
            session_id INT NOT NULL,
            student_id INT,
            roll_number INT NOT NULL,
            status ENUM('present', 'absent') NOT NULL,
            recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            notes TEXT,
            FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
            FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
            UNIQUE KEY unique_session_roll (session_id, roll_number)
        )`);
    console.log("✓ Attendance table created");

    // Seed initial data
    await seedInitialData();
  } catch (error) {
    console.error("Error creating tables:", error);
    throw error;
  }
}

async function seedInitialData() {
  try {
    // Insert demo teachers
    await db.execute(
      `INSERT IGNORE INTO teachers 
            (id, name, email, phone, department, subject, role, password) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "admin",
        "System Administrator",
        "admin@school.edu",
        "+1-555-0001",
        "Administration",
        "System Management",
        "admin",
        "admin123",
      ]
    );

    await db.execute(
      `INSERT IGNORE INTO teachers 
            (id, name, email, phone, department, subject, role, password) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "teacher1",
        "Demo Teacher",
        "demo.teacher@school.edu",
        "+1-555-0100",
        "Mathematics",
        "Algebra & Calculus",
        "teacher",
        "demo123",
      ]
    );

    console.log("✓ Demo teachers seeded");

    // Insert/rename demo classes to Class 1..12
    await db.execute(
      `INSERT IGNORE INTO classes (id, name, description, teacher_id) VALUES (?, ?, ?, ?)`,
      [1, "Class 1", "General Class", "teacher1"]
    );
    await db.execute(
      `INSERT IGNORE INTO classes (id, name, description, teacher_id) VALUES (?, ?, ?, ?)`,
      [2, "Class 2", "General Class", "teacher1"]
    );
    // Ensure any old seed names are updated
    await db.execute(
      `UPDATE classes SET name = 'Class 1', description = 'General Class' WHERE id = 1`
    );
    await db.execute(
      `UPDATE classes SET name = 'Class 2', description = 'General Class' WHERE id = 2`
    );

    for (let i = 3; i <= 12; i++) {
      await db.execute(
        `INSERT IGNORE INTO classes (id, name, description, teacher_id) VALUES (?, ?, ?, ?)`,
        [i, `Class ${i}`, "General Class", "teacher1"]
      );
    }

    console.log("✓ Classes 1-12 ensured");

    // Insert demo students
    const students = [
      [1, "John Smith", 1, "john.smith@student.edu"],
      [2, "Emma Johnson", 1, "emma.johnson@student.edu"],
      [3, "Michael Brown", 1, "michael.brown@student.edu"],
      [4, "Sarah Davis", 1, "sarah.davis@student.edu"],
      [5, "James Wilson", 1, "james.wilson@student.edu"],
    ];

    for (const student of students) {
      await db.execute(
        `INSERT IGNORE INTO students (roll_number, name, class_id, email) VALUES (?, ?, ?, ?)`,
        student
      );
    }

    console.log("✓ Demo students seeded");
  } catch (error) {
    console.error("Error seeding initial data:", error);
    throw error;
  }
}

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Ensure academic schema (departments/programs/courses and student extra columns)
async function ensureAcademicSchema() {
  try {
    // Create departments table
    await db.execute(`CREATE TABLE IF NOT EXISTS departments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`);
    console.log("✓ Departments table ensured");

    // Create programs table
    await db.execute(`CREATE TABLE IF NOT EXISTS programs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            department_id INT NOT NULL,
            name VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_program_dept (department_id, name),
            FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
        )`);
    console.log("✓ Programs table ensured");

    // Create courses table
    await db.execute(`CREATE TABLE IF NOT EXISTS courses (
            id INT AUTO_INCREMENT PRIMARY KEY,
            program_id INT NOT NULL,
            semester TINYINT NOT NULL,
            name VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_course (program_id, semester, name),
            FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE CASCADE
        )`);
    console.log("✓ Courses table ensured");

    // Create course_teachers mapping table
    await db.execute(`CREATE TABLE IF NOT EXISTS course_teachers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            course_id INT NOT NULL,
            teacher_id VARCHAR(50) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_course_teacher (course_id, teacher_id),
            FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
        )`);
    console.log("✓ Course-Teachers mapping table ensured");

    // Helper to check and add student columns if missing
    async function ensureStudentColumn(columnDef) {
      const [rows] = await db.execute(
        `SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'students' AND COLUMN_NAME = ?`,
        [dbConfig.database, columnDef.name]
      );
      if (!rows[0] || rows[0].cnt === 0) {
        await db.execute(`ALTER TABLE students ADD COLUMN ${columnDef.sql}`);
        console.log(`✓ Added students.${columnDef.name}`);
      }
    }

    await ensureStudentColumn({
      name: "department_id",
      sql: "department_id INT NULL",
    });
    await ensureStudentColumn({
      name: "program_id",
      sql: "program_id INT NULL",
    });
    await ensureStudentColumn({
      name: "semester",
      sql: "semester TINYINT NULL",
    });
    await ensureStudentColumn({
      name: "enrollment_number",
      sql: "enrollment_number VARCHAR(255) NULL",
    });
    await ensureStudentColumn({
      name: "registration_number",
      sql: "registration_number VARCHAR(255) NULL",
    });

    // Helpful index for program-semester querying (MySQL: no IF NOT EXISTS for CREATE INDEX)
    const [idxRows] = await db.execute(
      `SELECT COUNT(1) as cnt FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'students' AND INDEX_NAME = 'idx_students_program_sem'`,
      [dbConfig.database]
    );
    if (!idxRows[0] || idxRows[0].cnt === 0) {
      await db.execute(
        `CREATE INDEX idx_students_program_sem ON students (program_id, semester)`
      );
      console.log("✓ Index idx_students_program_sem created");
    }
  } catch (e) {
    console.error("ensureAcademicSchema error:", e);
  }
}

// Ensure university_profile table
async function ensureUniversityProfileTable() {
  try {
    await db.execute(`CREATE TABLE IF NOT EXISTS university_profile (
            id INT PRIMARY KEY,
            name VARCHAR(255),
            tagline VARCHAR(255),
            email VARCHAR(255),
            phone VARCHAR(100),
            website VARCHAR(255),
            address TEXT,
            image LONGTEXT
        )`);
    // Ensure a default row exists with id=1
    await db.execute(
      `INSERT IGNORE INTO university_profile (id, name, tagline) VALUES (1, 'Yes Sir University', 'Learning For Life')`
    );
    console.log("✓ University profile table ensured");
  } catch (e) {
    console.error("ensureUniversityProfileTable error:", e);
  }
}

// Student portal tables
async function ensureStudentPortalTables() {
  try {
    await db.execute(`CREATE TABLE IF NOT EXISTS correction_requests (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            attendance_id INT NULL,
            session_id INT NULL,
            roll_number INT NULL,
            requested_status ENUM('present','absent') NOT NULL,
            reason TEXT,
            status ENUM('pending','approved','rejected') DEFAULT 'pending',
            reviewer_id VARCHAR(50) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            reviewed_at TIMESTAMP NULL,
            FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
            FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE SET NULL,
            FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL,
            INDEX idx_status (status),
            INDEX idx_student (student_id)
        )`);
    console.log("✓ Student portal tables ensured");
  } catch (e) {
    console.error("ensureStudentPortalTables error:", e);
  }
}

// Ensure teacher profile_image column can store large images
async function ensureTeacherImageColumn() {
  try {
    // Ensure legacy base64 column can store large images
    const [rows] = await db.execute(
      `SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'teachers' AND COLUMN_NAME = 'profile_image'`,
      [dbConfig.database]
    );
    const type =
      rows && rows[0]
        ? String(rows[0].DATA_TYPE || rows[0].data_type || "").toLowerCase()
        : "";
    if (type && type !== "longtext") {
      console.log("Altering teachers.profile_image to LONGTEXT...");
      await db.execute(
        "ALTER TABLE teachers MODIFY COLUMN profile_image LONGTEXT"
      );
      console.log("✓ teachers.profile_image is now LONGTEXT");
    }
    // Ensure URL-based column for server-stored images
    const [urlCol] = await db.execute(
      `SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'teachers' AND COLUMN_NAME = 'profile_image_url'`,
      [dbConfig.database]
    );
    const exists = urlCol && urlCol[0] && Number(urlCol[0].cnt) > 0;
    if (!exists) {
      console.log("Adding teachers.profile_image_url column...");
      await db.execute(
        "ALTER TABLE teachers ADD COLUMN profile_image_url VARCHAR(512) NULL"
      );
      console.log("✓ teachers.profile_image_url column added");
    }
  } catch (e) {
    console.warn("ensureTeacherImageColumn warning:", e.message);
  }
}

// Authentication endpoint
// Client-side error logging endpoint
app.post("/client-error", (req, res) => {
  try {
    const { type, message, source, lineno, colno, stack, userAgent, ts } =
      req.body || {};
    console.error("Client JS error:", {
      type,
      message,
      source,
      lineno,
      colno,
      stack,
      userAgent,
      ts,
    });
  } catch (e) {
    console.error("Failed to log client error:", e);
  }
  res.json({ ok: true });
});

app.post("/auth/login", async (req, res) => {
  console.log("=== LOGIN ATTEMPT ===");
  console.log("Headers:", req.headers);
  console.log("Body:", req.body);

  try {
    const { teacherId, password } = req.body || {};
    console.log("Parsed credentials:", {
      teacherId,
      password: password ? "[PROVIDED]" : "[MISSING]",
    });

    if (!teacherId || !password) {
      console.log("Missing credentials detected");
      return res.status(400).json({ error: "Missing credentials" });
    }

    console.log("Executing database query...");
    const [rows] = await db.execute(
      `SELECT id, name, email, phone, department, subject, role, profile_image, profile_image_url 
             FROM teachers WHERE id = ? AND password = ?`,
      [teacherId, password]
    );

    console.log("Database query result:", {
      rowCount: rows.length,
      firstRow: rows[0] ? { ...rows[0], password: "[HIDDEN]" } : null,
    });

    if (rows.length === 0) {
      console.log("No matching user found");
      return res.status(401).json({ error: "Invalid credentials" });
    }

    console.log("Login successful for user:", rows[0].id);
    res.json({ teacher: rows[0] });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Login failed: " + error.message });
  }
});

// First-time password setup (teacher sets their password after admin shares ID)
app.put("/auth/set-password", async (req, res) => {
  try {
    const { teacherId, newPassword } = req.body || {};
    if (!teacherId || !newPassword || String(newPassword).length < 3) {
      return res
        .status(400)
        .json({ error: "teacherId and newPassword (min 3 chars) required" });
    }
    // Only allow update if current password is placeholder 'CHANGE_ME'
    const [rows] = await db.execute(
      `SELECT id, password FROM teachers WHERE id = ?`,
      [teacherId]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: "Teacher not found" });
    if (rows[0].password !== "CHANGE_ME") {
      return res
        .status(400)
        .json({ error: "Password already set. Use normal login." });
    }
    await db.execute("UPDATE teachers SET password = ? WHERE id = ?", [
      newPassword,
      teacherId,
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error("Set password error:", error);
    res.status(500).json({ error: "Failed to set password" });
  }
});

// Classes endpoints
app.get("/classes", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT * FROM classes ORDER BY name");
    res.json(rows);
  } catch (error) {
    console.error("Classes fetch error:", error);
    res.status(500).json({ error: "Failed to fetch classes" });
  }
});

app.post("/classes", async (req, res) => {
  try {
    const { name } = req.body || {};
    if (!name) {
      return res.status(400).json({ error: "Class name required" });
    }

    const [result] = await db.execute("INSERT INTO classes (name) VALUES (?)", [
      name,
    ]);
    res.json({ id: result.insertId, name });
  } catch (error) {
    console.error("Class creation error:", error);
    res.status(500).json({ error: "Failed to create class" });
  }
});

// ── University hierarchy endpoints (for recording page course selector) ───────

// GET /api/departments — all departments
app.get("/api/departments", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT id, name FROM departments ORDER BY name");
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/programs?department_id=X — programs for a department
app.get("/api/programs", async (req, res) => {
  try {
    const deptId = parseInt(req.query.department_id) || 0;
    const [rows] = await db.execute(
      "SELECT id, name, department_id FROM programs WHERE department_id = ? ORDER BY name",
      [deptId]
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/semesters?program_id=X — distinct semesters that have courses for program
app.get("/api/semesters", async (req, res) => {
  try {
    const progId = parseInt(req.query.program_id) || 0;
    const [rows] = await db.execute(
      "SELECT DISTINCT semester FROM courses WHERE program_id = ? ORDER BY semester",
      [progId]
    );
    res.json(rows.map(r => r.semester));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/courses?program_id=X&semester=Y&teacher_id=Z — courses for teacher in program+semester
app.get("/api/courses", async (req, res) => {
  try {
    const progId = parseInt(req.query.program_id) || 0;
    const sem = parseInt(req.query.semester) || 0;
    const teacherId = req.query.teacher_id || null;
    let query, params;
    if (teacherId) {
      query = `SELECT c.id, c.name, c.semester, c.program_id
               FROM courses c
               JOIN course_teachers ct ON ct.course_id = c.id
               WHERE c.program_id = ? AND c.semester = ? AND ct.teacher_id = ?
               ORDER BY c.name`;
      params = [progId, sem, teacherId];
    } else {
      query = "SELECT id, name, semester, program_id FROM courses WHERE program_id = ? AND semester = ? ORDER BY name";
      params = [progId, sem];
    }
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/class-students/:classId — roll_number + name for attendance name lookup
app.get("/api/class-students/:classId", async (req, res) => {
  try {
    const classId = parseInt(req.params.classId);
    const [rows] = await db.execute(
      "SELECT roll_number, name FROM students WHERE class_id = ? ORDER BY roll_number",
      [classId]
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Students endpoints
app.get("/students", async (req, res) => {
  try {
    const classId = parseInt(req.query.class_id) || 0;
    const programId = parseInt(req.query.program_id) || 0;
    const semester = parseInt(req.query.semester) || 0;

    let query, params;
    if (programId && semester) {
      // Used by recording page to pre-load student names by course context
      query = "SELECT * FROM students WHERE program_id = ? AND semester = ? ORDER BY roll_number";
      params = [programId, semester];
    } else if (classId) {
      query = "SELECT * FROM students WHERE class_id = ? ORDER BY roll_number";
      params = [classId];
    } else {
      query = `SELECT s.*, c.name as class_name
               FROM students s
               LEFT JOIN classes c ON c.id = s.class_id
               ORDER BY s.class_id, s.roll_number`;
      params = [];
    }

    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (error) {
    console.error("Students fetch error:", error);
    res.status(500).json({ error: "Failed to fetch students" });
  }
});

app.post("/students", async (req, res) => {
  try {
    const { roll_number, name, class_id } = req.body || {};
    if (!roll_number || !name || !class_id) {
      return res
        .status(400)
        .json({ error: "roll_number, name, class_id required" });
    }

    const [result] = await db.execute(
      "INSERT INTO students (roll_number, name, class_id) VALUES (?, ?, ?)",
      [roll_number, name, class_id]
    );

    res.json({ id: result.insertId, roll_number, name, class_id });
  } catch (error) {
    console.error("Student creation error:", error);
    // Handle duplicate roll number within class gracefully
    if (error && error.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({
          error:
            "A student with this roll number already exists in the selected class.",
        });
    }
    res.status(400).json({ error: "Failed to add student: " + error.message });
  }
});

app.delete("/students/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid student id" });

    const [result] = await db.execute("DELETE FROM students WHERE id = ?", [
      id,
    ]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (error) {
    console.error("Student deletion error:", error);
    res.status(500).json({ error: "Failed to delete student" });
  }
});

// Sessions endpoints
app.post("/sessions", async (req, res) => {
  try {
    const { class_id, name, room_number, teacher_id } = req.body || {};
    if (!class_id) {
      return res.status(400).json({ error: "class_id required" });
    }

    const [result] = await db.execute(
      "INSERT INTO sessions (class_id, teacher_id, name, room_number) VALUES (?, ?, ?, ?)",
      [class_id, teacher_id || null, name || null, room_number || null]
    );

    // Send notification about new session
    const [classRows] = await db.execute(
      "SELECT name FROM classes WHERE id = ?",
      [class_id]
    );
    const className = classRows[0]?.name || "Unknown Class";

    sendNotification(
      "info",
      "New Attendance Session Created",
      `A new attendance session has been created for ${className}`,
      "role",
      "admin"
    );

    res.json({ id: result.insertId });
  } catch (error) {
    console.error("Session creation error:", error);
    res.status(500).json({ error: "Failed to create session" });
  }
});

// POST /sessions/bycourse — start a session using course_id (recording page)
// Finds the class for this program+semester, creates session → returns { id, class_id }
app.post("/sessions/bycourse", async (req, res) => {
  try {
    const { course_id, program_id, semester, room_number, teacher_id } = req.body || {};
    if (!course_id) return res.status(400).json({ error: "course_id required" });

    // Resolve course name
    const [[course]] = await db.execute("SELECT name FROM courses WHERE id = ?", [course_id]);
    if (!course) return res.status(404).json({ error: "Course not found" });

    // Find class for this program+semester (prefer the one that already has students)
    // Classes are named "Dept • Program • Sem X" by the seeder, or just look up via students
    let classId = null;
    const [classRows] = await db.execute(`
      SELECT DISTINCT s.class_id FROM students s
      WHERE s.program_id = ? AND s.semester = ?
      ORDER BY s.class_id LIMIT 1`, [program_id, semester]);
    if (classRows.length) classId = classRows[0].class_id;

    if (!classId) {
      // Create a generic class as fallback
      const [ins] = await db.execute("INSERT INTO classes (name) VALUES (?)", [`Course ${course_id} Sem ${semester}`]);
      classId = ins.insertId;
    }

    const [result] = await db.execute(
      "INSERT INTO sessions (class_id, teacher_id, name, room_number) VALUES (?, ?, ?, ?)",
      [classId, teacher_id || null, course.name, room_number || null]
    );
    res.json({ id: result.insertId, class_id: classId });
  } catch (error) {
    console.error("Session bycourse error:", error);
    res.status(500).json({ error: "Failed to create session" });
  }
});



// Delete a session and its attendance (ON DELETE CASCADE handles attendance)
app.delete("/sessions/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid session id" });
    const [result] = await db.execute("DELETE FROM sessions WHERE id = ?", [
      id,
    ]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (error) {
    console.error("Session delete error:", error);
    res.status(500).json({ error: "Failed to delete session" });
  }
});

app.get("/history", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT s.id, s.name, s.created_at, c.name as class_name,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_count,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_count
            FROM sessions s
            JOIN classes c ON c.id = s.class_id
            LEFT JOIN attendance a ON a.session_id = s.id
            GROUP BY s.id, s.name, s.created_at, c.name
            ORDER BY s.created_at DESC
        `);
    res.json(rows);
  } catch (error) {
    console.error("History fetch error:", error);
    res.status(500).json({ error: "Failed to fetch history" });
  }
});

// Attendance endpoints
app.post("/attendance/save", async (req, res) => {
  try {
    const { session_id, class_id, entries } = req.body || {};
    if (!session_id || !Array.isArray(entries)) {
      return res.status(400).json({ error: "session_id and entries required" });
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
      for (const entry of entries) {
        // Get student ID if exists
        const [studentRows] = await connection.execute(
          "SELECT id FROM students WHERE class_id = ? AND roll_number = ?",
          [class_id, entry.roll]
        );

        const studentId = studentRows.length > 0 ? studentRows[0].id : null;

        // Upsert attendance: if roll already recorded for this session, update status
        await connection.execute(
          `INSERT INTO attendance (session_id, student_id, roll_number, status)
                     VALUES (?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE status = VALUES(status), student_id = VALUES(student_id)`,
          [session_id, studentId, entry.roll, entry.status]
        );
      }

      await connection.commit();

      // Send notification about attendance recorded
      const [sessionRows] = await db.execute(
        "SELECT s.name as session_name, c.name as class_name FROM sessions s JOIN classes c ON c.id = s.class_id WHERE s.id = ?",
        [session_id]
      );
      const sessionInfo = sessionRows[0];
      const attendanceCount = entries.length;

      sendNotification(
        "success",
        "Attendance Recorded",
        `Attendance for ${attendanceCount} students recorded in ${sessionInfo?.session_name || "session"
        } (${sessionInfo?.class_name || "Unknown Class"})`,
        "role",
        "admin"
      );

      res.json({ success: true });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Attendance save error:", error);
    res
      .status(500)
      .json({ error: "Failed to save attendance: " + error.message });
  }
});

// Update a single attendance record (admin)
app.put("/attendance/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { status } = req.body || {};
    if (!id || !["present", "absent"].includes(status)) {
      return res.status(400).json({ error: "Invalid id or status" });
    }
    await db.execute("UPDATE attendance SET status = ? WHERE id = ?", [
      status,
      id,
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error("Attendance update error:", error);
    res.status(500).json({ error: "Failed to update attendance" });
  }
});

// Delete an attendance record (admin)
app.delete("/attendance/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });
    const [result] = await db.execute("DELETE FROM attendance WHERE id = ?", [
      id,
    ]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (error) {
    console.error("Attendance delete error:", error);
    res.status(500).json({ error: "Failed to delete attendance" });
  }
});

// Profile endpoints
app.get("/profile/:id", async (req, res) => {
  try {
    const id = req.params.id;
    // Get teacher info
    const [rows] = await db.execute(
      `SELECT id, name, email, phone, department, subject, role, profile_image, profile_image_url, created_at 
             FROM teachers WHERE id = ?`,
      [id]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: "Teacher not found" });

    // Stats (may be 0 if sessions don't record teacher_id)
    const [[sessionsRow]] = await db.execute(
      "SELECT COUNT(*) AS count FROM sessions WHERE teacher_id = ?",
      [id]
    );
    const [[attendanceRow]] = await db.execute(
      `SELECT COUNT(*) AS count 
             FROM attendance a 
             JOIN sessions s ON s.id = a.session_id 
             WHERE s.teacher_id = ?`,
      [id]
    );
    const [[presentRow]] = await db.execute(
      `SELECT COUNT(*) AS count 
             FROM attendance a 
             JOIN sessions s ON s.id = a.session_id 
             WHERE a.status = 'present' AND s.teacher_id = ?`,
      [id]
    );

    const teacher = rows[0];
    teacher.stats = {
      total_sessions: sessionsRow?.count || 0,
      total_attendance_records: attendanceRow?.count || 0,
      total_present: presentRow?.count || 0,
    };

    res.json(teacher);
  } catch (error) {
    console.error("Profile fetch error:", error);
    res.status(500).json({ error: "Failed to load profile" });
  }
});

app.put("/profile/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { name, email, phone, department, subject, profile_image } =
      req.body || {};

    // Build dynamic update based on provided fields (text fields only; images handled by /profile/:id/image)
    const fields = [];
    const values = [];
    if (name !== undefined) {
      fields.push("name = ?");
      values.push(name);
    }
    if (email !== undefined) {
      fields.push("email = ?");
      values.push(email);
    }
    if (phone !== undefined) {
      fields.push("phone = ?");
      values.push(phone);
    }
    if (department !== undefined) {
      fields.push("department = ?");
      values.push(department);
    }
    if (subject !== undefined) {
      fields.push("subject = ?");
      values.push(subject);
    }
    // Backward-compatibility: if client still sends base64 profile_image, store it in legacy column
    if (profile_image !== undefined) {
      fields.push("profile_image = ?");
      values.push(profile_image);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    const sql = `UPDATE teachers SET ${fields.join(", ")} WHERE id = ?`;
    values.push(id);
    await db.execute(sql, values);

    // Return updated teacher
    const [rows] = await db.execute(
      `SELECT id, name, email, phone, department, subject, role, profile_image, profile_image_url, created_at 
             FROM teachers WHERE id = ?`,
      [id]
    );
    res.json({ teacher: rows[0] });
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// Profile image upload (multipart) — stores file on disk and saves URL
app.post("/profile/:id/image", upload.single("image"), async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid teacher id" });
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });

    // Validate mimetype and extension
    const allowed = new Map([
      ["image/jpeg", ".jpg"],
      ["image/png", ".png"],
      ["image/webp", ".webp"],
    ]);
    const ext = allowed.get(req.file.mimetype);
    if (!ext) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (_) { }
      return res
        .status(400)
        .json({ error: "Unsupported image type. Allowed: JPG, PNG, WEBP" });
    }

    // Ensure destination directory exists
    const destDir = path.join(__dirname, "uploads", "teachers", id);
    await fs.promises.mkdir(destDir, { recursive: true });

    // Build a unique, safe filename
    const baseName =
      (req.file.originalname || "profile")
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "profile";
    const filename = `${Date.now()}-${baseName}${ext}`;
    const destPath = path.join(destDir, filename);

    // Move uploaded file into place
    await fs.promises.rename(req.file.path, destPath);

    // Optionally remove previous file (best-effort)
    const [[prev]] = await db.execute(
      "SELECT profile_image_url FROM teachers WHERE id = ?",
      [id]
    );
    if (
      prev &&
      prev.profile_image_url &&
      typeof prev.profile_image_url === "string"
    ) {
      const prevPath = path.join(
        __dirname,
        prev.profile_image_url.replace(/^\/+/, "")
      );
      if (prevPath.startsWith(path.join(__dirname, "uploads"))) {
        fs.promises.unlink(prevPath).catch(() => { });
      }
    }

    // Save URL (served via /uploads) and clear legacy base64 to avoid confusion
    const url = `/uploads/teachers/${id}/${filename}`;
    await db.execute(
      "UPDATE teachers SET profile_image_url = ?, profile_image = NULL WHERE id = ?",
      [url, id]
    );

    // Return updated teacher subset
    const [rows] = await db.execute(
      `SELECT id, name, email, phone, department, subject, role, profile_image_url 
             FROM teachers WHERE id = ?`,
      [id]
    );
    res.json({
      success: true,
      url,
      teacher: rows[0] || { id, profile_image_url: url },
    });
  } catch (e) {
    console.error("Profile image upload error:", e);
    res.status(500).json({ error: "Failed to upload image" });
  }
});

// Remove profile image (deletes file and clears URL)
app.delete("/profile/:id/image", async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid teacher id" });
    const [[row]] = await db.execute(
      "SELECT profile_image_url FROM teachers WHERE id = ?",
      [id]
    );
    if (row && row.profile_image_url) {
      const p = path.join(__dirname, row.profile_image_url.replace(/^\/+/, ""));
      if (p.startsWith(path.join(__dirname, "uploads"))) {
        await fs.promises.unlink(p).catch(() => { });
      }
    }
    await db.execute(
      "UPDATE teachers SET profile_image_url = NULL, profile_image = NULL WHERE id = ?",
      [id]
    );
    res.json({ success: true });
  } catch (e) {
    console.error("Profile image delete error:", e);
    res.status(500).json({ error: "Failed to remove image" });
  }
});

// Advanced Analytics endpoints
// Student search endpoint
app.get("/analytics/search-students", async (req, res) => {
  try {
    const { q = "" } = req.query;
    if (!q.trim()) return res.json([]);
    const like = `%${q.trim()}%`;
    const [rows] = await db.execute(
      `SELECT st.id, st.roll_number, st.name, st.enrollment_number, st.registration_number,
              st.semester, c.name as class_name,
              d.name as department_name, p.name as program_name,
              ROUND(
                (COUNT(CASE WHEN a.status='present' THEN 1 END)*100.0 / NULLIF(COUNT(DISTINCT s.id),0))
              ,1) as attendance_rate
       FROM students st
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN departments d ON d.id = st.department_id
       LEFT JOIN programs p ON p.id = st.program_id
       LEFT JOIN sessions s ON s.class_id = st.class_id
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = st.id
       WHERE st.name LIKE ? OR st.roll_number LIKE ? OR st.enrollment_number LIKE ? OR st.registration_number LIKE ?
       GROUP BY st.id
       ORDER BY st.name LIMIT 20`,
      [like, like, like, like]
    );
    res.json(rows);
  } catch (e) {
    console.error("Student search error:", e);
    res.status(500).json({ error: "Search failed" });
  }
});

// Individual student analytics profile
app.get("/analytics/student/:id", async (req, res) => {
  try {
    const studentId = req.params.id;
    // Basic info
    const [[student]] = await db.execute(
      `SELECT st.*, c.name as class_name, d.name as department_name, p.name as program_name
       FROM students st
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN departments d ON d.id = st.department_id
       LEFT JOIN programs p ON p.id = st.program_id
       WHERE st.id = ?`,
      [studentId]
    );
    if (!student) return res.status(404).json({ error: "Student not found" });

    // Overall attendance
    const [[overall]] = await db.execute(
      `SELECT
         COUNT(DISTINCT s.id) as total_sessions,
         COUNT(CASE WHEN a.status='present' THEN 1 END) as present_count,
         COUNT(CASE WHEN a.status='absent' THEN 1 END) as absent_count,
         ROUND(COUNT(CASE WHEN a.status='present' THEN 1 END)*100.0/NULLIF(COUNT(DISTINCT s.id),0),1) as attendance_rate
       FROM sessions s
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
       WHERE s.class_id = (SELECT class_id FROM students WHERE id = ?)`,
      [studentId, studentId]
    );

    // Per-class / course attendance breakdown
    const [perCourse] = await db.execute(
      `SELECT
         co.name as course_name, co.id as course_id,
         COUNT(DISTINCT s.id) as total_sessions,
         COUNT(CASE WHEN a.status='present' THEN 1 END) as present_count,
         ROUND(COUNT(CASE WHEN a.status='present' THEN 1 END)*100.0/NULLIF(COUNT(DISTINCT s.id),0),1) as attendance_rate
       FROM courses co
       JOIN course_teachers ct ON ct.course_id = co.id
       JOIN classes cl ON cl.teacher_id = ct.teacher_id
       JOIN sessions s ON s.class_id = cl.id
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
       WHERE cl.id = (SELECT class_id FROM students WHERE id = ?)
       GROUP BY co.id, co.name
       ORDER BY co.name`,
      [studentId, studentId]
    );

    // Month-by-month attendance trend (last 6 months)
    const [monthlyTrend] = await db.execute(
      `SELECT
         DATE_FORMAT(s.created_at, '%Y-%m') as month,
         DATE_FORMAT(s.created_at, '%b %Y') as month_label,
         COUNT(DISTINCT s.id) as total_sessions,
         COUNT(CASE WHEN a.status='present' THEN 1 END) as present_count,
         ROUND(COUNT(CASE WHEN a.status='present' THEN 1 END)*100.0/NULLIF(COUNT(DISTINCT s.id),0),1) as rate
       FROM sessions s
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
       WHERE s.class_id = (SELECT class_id FROM students WHERE id = ?)
         AND s.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
       GROUP BY DATE_FORMAT(s.created_at, '%Y-%m'), DATE_FORMAT(s.created_at, '%b %Y')
       ORDER BY month`,
      [studentId, studentId]
    );

    // Recent 10 attendance records
    const [recentHistory] = await db.execute(
      `SELECT s.created_at, a.status, c.name as class_name
       FROM sessions s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
       WHERE s.class_id = (SELECT class_id FROM students WHERE id = ?)
       ORDER BY s.created_at DESC LIMIT 10`,
      [studentId, studentId]
    );

    res.json({ student, overall, perCourse, monthlyTrend, recentHistory });
  } catch (e) {
    console.error("Student profile analytics error:", e);
    res.status(500).json({ error: "Failed to fetch student profile" });
  }
});

// Students grouped by department → program → semester
app.get("/analytics/students-by-program", async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
         d.id as dept_id, d.name as dept_name,
         p.id as program_id, p.name as program_name,
         st.semester,
         COUNT(DISTINCT st.id) as student_count,
         ROUND(AVG(
           (SELECT COUNT(*) FROM attendance a2
            JOIN sessions s2 ON s2.id=a2.session_id
            WHERE a2.student_id=st.id AND a2.status='present')*100.0/
           NULLIF((SELECT COUNT(*) FROM sessions s3 WHERE s3.class_id=st.class_id),0)
         ),1) as avg_attendance
       FROM students st
       LEFT JOIN departments d ON d.id = st.department_id
       LEFT JOIN programs p ON p.id = st.program_id
       GROUP BY d.id, d.name, p.id, p.name, st.semester
       ORDER BY d.name, p.name, st.semester`
    );

    // Build nested structure
    const tree = {};
    rows.forEach(r => {
      const dk = r.dept_id || 0;
      const dname = r.dept_name || "Unassigned";
      if (!tree[dk]) tree[dk] = { id: dk, name: dname, programs: {} };
      const pk = r.program_id || 0;
      const pname = r.program_name || "Unassigned";
      if (!tree[dk].programs[pk]) tree[dk].programs[pk] = { id: pk, name: pname, semesters: [] };
      tree[dk].programs[pk].semesters.push({
        semester: r.semester,
        student_count: r.student_count,
        avg_attendance: r.avg_attendance
      });
    });

    // Convert to arrays
    const result = Object.values(tree).map(d => ({
      ...d,
      programs: Object.values(d.programs)
    }));
    res.json(result);
  } catch (e) {
    console.error("Students by program error:", e);
    res.status(500).json({ error: "Failed to fetch program breakdown" });
  }
});

app.get("/analytics/trends", async (req, res) => {
  try {
    const { period = "30", class_id } = req.query;
    const days = parseInt(period);

    let classFilter = "";
    let params = [days];

    if (class_id) {
      classFilter = "AND s.class_id = ?";
      params.push(class_id);
    }

    // Daily attendance trends
    const [trendsData] = await db.execute(
      `
            SELECT 
                DATE(s.created_at) as date,
                COUNT(DISTINCT s.id) as sessions_count,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_count,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_count,
                COUNT(*) as total_records,
                ROUND(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(*), 0)), 2
                ) as attendance_rate
            FROM sessions s
            LEFT JOIN attendance a ON s.id = a.session_id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
            GROUP BY DATE(s.created_at)
            ORDER BY DATE(s.created_at)
        `,
      params
    );

    // Weekly comparison
    const [weeklyData] = await db.execute(
      `
            SELECT 
                WEEK(s.created_at) as week_num,
                YEAR(s.created_at) as year_num,
                COUNT(DISTINCT s.id) as sessions_count,
                ROUND(AVG(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(*), 0))
                ), 2) as avg_attendance_rate
            FROM sessions s
            LEFT JOIN attendance a ON s.id = a.session_id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
            GROUP BY WEEK(s.created_at), YEAR(s.created_at)
            ORDER BY year_num, week_num
        `,
      params
    );

    res.json({
      daily: trendsData,
      weekly: weeklyData,
    });
  } catch (error) {
    console.error("Analytics trends error:", error);
    res.status(500).json({ error: "Failed to fetch analytics trends" });
  }
});

app.get("/analytics/student-performance", async (req, res) => {
  try {
    const { class_id, period = "30" } = req.query;
    const days = parseInt(period);

    let classFilter = "";
    let params = [days];

    if (class_id) {
      classFilter = "AND st.class_id = ?";
      params.push(class_id);
    }

    const [performanceData] = await db.execute(
      `
            SELECT 
                st.id,
                st.roll_number,
                st.name,
                COALESCE(d.name, 'N/A') as department_name,
                COALESCE(p.name, 'N/A') as program_name,
                COALESCE(st.semester, '-') as semester,
                COUNT(DISTINCT s.id) as total_sessions_available,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as sessions_attended,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as sessions_missed,
                ROUND(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(DISTINCT s.id), 0)), 2
                ) as attendance_percentage,
                CASE 
                    WHEN COUNT(DISTINCT s.id) = 0 THEN 'no_data'
                    WHEN (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / COUNT(DISTINCT s.id)) >= 90 THEN 'excellent'
                    WHEN (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / COUNT(DISTINCT s.id)) >= 75 THEN 'good'
                    WHEN (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / COUNT(DISTINCT s.id)) >= 60 THEN 'average'
                    ELSE 'poor'
                END as performance_category
            FROM students st
            LEFT JOIN classes c ON c.id = st.class_id
            LEFT JOIN departments d ON d.id = st.department_id
            LEFT JOIN programs p ON p.id = st.program_id
            LEFT JOIN sessions s ON s.class_id = st.class_id AND s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = st.id
            WHERE 1=1 ${classFilter}
            GROUP BY st.id, st.roll_number, st.name, d.name, p.name, st.semester
            ORDER BY attendance_percentage DESC, st.roll_number
        `,
      params
    );

    // Performance distribution
    const distribution = performanceData.reduce((acc, student) => {
      acc[student.performance_category] =
        (acc[student.performance_category] || 0) + 1;
      return acc;
    }, {});

    res.json({
      students: performanceData,
      distribution,
      summary: {
        total_students: performanceData.length,
        average_attendance:
          performanceData.reduce(
            (sum, s) => sum + (s.attendance_percentage || 0),
            0
          ) / performanceData.length,
      },
    });
  } catch (error) {
    console.error("Student performance analytics error:", error);
    res.status(500).json({ error: "Failed to fetch student performance data" });
  }
});

app.get("/analytics/class-comparison", async (req, res) => {
  try {
    const { period = "30" } = req.query;
    const days = parseInt(period);

    const [classData] = await db.execute(
      `
            SELECT 
                c.id,
                c.name as class_name,
                COUNT(DISTINCT st.id) as total_students,
                COUNT(DISTINCT s.id) as total_sessions,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as total_present,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as total_absent,
                ROUND(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(CASE WHEN a.status IN ('present', 'absent') THEN 1 END), 0)), 2
                ) as attendance_rate,
                ROUND(COUNT(DISTINCT s.id) / NULLIF(COUNT(DISTINCT st.id), 0), 2) as sessions_per_student
            FROM classes c
            LEFT JOIN students st ON st.class_id = c.id
            LEFT JOIN sessions s ON s.class_id = c.id AND s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            LEFT JOIN attendance a ON a.session_id = s.id
            GROUP BY c.id, c.name
            HAVING total_students > 0
            ORDER BY attendance_rate DESC
        `,
      [days]
    );

    res.json(classData);
  } catch (error) {
    console.error("Class comparison analytics error:", error);
    res.status(500).json({ error: "Failed to fetch class comparison data" });
  }
});

app.get("/analytics/daily-chart", async (req, res) => {
  try {
    const { class_id, days = "7" } = req.query;
    const nDays = parseInt(days) || 7;
    let params = [nDays];
    let classFilter = "";
    if (class_id) {
      classFilter = "AND s.class_id = ?";
      params.push(class_id);
    }
    const [rows] = await db.execute(
      `
            SELECT DATE(s.created_at) AS date,
                   COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present_count,
                   COUNT(CASE WHEN a.status IN ('present','absent') THEN 1 END) AS total_count
            FROM sessions s
            LEFT JOIN attendance a ON a.session_id = s.id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
            GROUP BY DATE(s.created_at)
            ORDER BY DATE(s.created_at)
        `,
      params
    );
    res.json(rows);
  } catch (e) {
    console.error("daily-chart error:", e);
    res.status(500).json({ error: "Failed to load daily chart data" });
  }
});

app.get("/analytics/predictive", async (req, res) => {
  try {
    const { class_id } = req.query;

    // Simple predictive analytics based on recent trends
    let classFilter = "";
    let params = [];

    if (class_id) {
      classFilter = "WHERE st.class_id = ?";
      params.push(class_id);
    }

    // Students at risk (attendance < 75% in last 2 weeks)
    const [atRiskStudents] = await db.execute(
      `
            SELECT 
                st.id,
                st.roll_number,
                st.name,
                c.name as class_name,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as recent_present,
                COUNT(CASE WHEN a.status IN ('present', 'absent') THEN 1 END) as recent_total,
                ROUND(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(CASE WHEN a.status IN ('present', 'absent') THEN 1 END), 0)), 2
                ) as recent_attendance_rate
            FROM students st
            JOIN classes c ON c.id = st.class_id
            LEFT JOIN sessions s ON s.class_id = st.class_id AND s.created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)
            LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = st.id
            ${classFilter}
            GROUP BY st.id, st.roll_number, st.name, c.name
            HAVING recent_total > 0 AND recent_attendance_rate < 75
            ORDER BY recent_attendance_rate ASC
        `,
      params
    );

    // Trend analysis for next week prediction
    const [trendData] = await db.execute(
      `
            SELECT 
                DATE(s.created_at) as session_date,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_count,
                COUNT(CASE WHEN a.status IN ('present', 'absent') THEN 1 END) as total_count
            FROM sessions s
            LEFT JOIN attendance a ON s.id = a.session_id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL 21 DAY)
            ${class_id ? "AND s.class_id = ?" : ""}
            GROUP BY DATE(s.created_at)
            ORDER BY session_date
        `,
      class_id ? [class_id] : []
    );

    // Simple prediction based on recent trend
    const recentRates = trendData
      .slice(-7)
      .map((d) =>
        d.total_count > 0 ? (d.present_count / d.total_count) * 100 : 0
      );
    const avgRecentRate =
      recentRates.reduce((a, b) => a + b, 0) / recentRates.length;

    res.json({
      atRiskStudents,
      predictions: {
        nextWeekAttendanceRate: Math.round(avgRecentRate * 100) / 100,
        trend:
          recentRates.length >= 2
            ? recentRates[recentRates.length - 1] > recentRates[0]
              ? "improving"
              : "declining"
            : "stable",
        confidence: recentRates.length >= 5 ? "high" : "medium",
      },
      recommendations:
        atRiskStudents.length > 0
          ? [
            "Consider individual meetings with at-risk students",
            "Review attendance patterns for early intervention",
            "Send alerts to parents/guardians of frequently absent students",
          ]
          : [
            "Attendance patterns are healthy",
            "Continue current engagement strategies",
            "Monitor for any emerging patterns",
          ],
    });
  } catch (error) {
    console.error("Predictive analytics error:", error);
    res.status(500).json({ error: "Failed to generate predictive analytics" });
  }
});

// Analytics endpoints
app.get("/analytics/overview", async (req, res) => {
  try {
    const { class_id, days = 30 } = req.query;

    let classFilter = "";
    let params = [];

    if (class_id) {
      classFilter = "AND s.class_id = ?";
      params.push(class_id);
    }

    // Total students
    const [totalStudentsRows] = await db.execute(
      class_id
        ? "SELECT COUNT(*) as count FROM students WHERE class_id = ?"
        : "SELECT COUNT(*) as count FROM students",
      class_id ? [class_id] : []
    );
    const totalStudents = totalStudentsRows[0].count;

    // Total sessions
    const [totalSessionsRows] = await db.execute(
      `
            SELECT COUNT(*) as count FROM sessions s 
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
        `,
      [days, ...params]
    );
    const totalSessions = totalSessionsRows[0].count;

    // Attendance statistics
    const [attendanceStatsRows] = await db.execute(
      `
            SELECT 
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as total_present,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as total_absent,
                COUNT(*) as total_records
            FROM attendance a
            JOIN sessions s ON s.id = a.session_id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
        `,
      [days, ...params]
    );

    const stats = attendanceStatsRows[0];
    const totalRecords = stats.total_records || 0;
    const totalPresent = stats.total_present || 0;
    const attendanceRate =
      totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;

    // Weekly Rate
    const [weekStats] = await db.execute(
      `SELECT COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present, COUNT(*) as total
       FROM attendance a JOIN sessions s ON s.id = a.session_id
       WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) ${classFilter}`,
      class_id ? [class_id] : []
    );
    const weeklyRate = weekStats[0].total > 0 ? Math.round((weekStats[0].present / weekStats[0].total) * 100) : 0;

    // Monthly Rate
    const [monthStats] = await db.execute(
      `SELECT COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present, COUNT(*) as total
       FROM attendance a JOIN sessions s ON s.id = a.session_id
       WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) ${classFilter}`,
      class_id ? [class_id] : []
    );
    const monthlyRate = monthStats[0].total > 0 ? Math.round((monthStats[0].present / monthStats[0].total) * 100) : 0;

    // Best Day
    const [bestDayRows] = await db.execute(
      `SELECT DATE(s.created_at) as date,
              COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present,
              COUNT(*) as total,
              ROUND(COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / COUNT(*), 0) as rate
       FROM attendance a JOIN sessions s ON s.id = a.session_id
       WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ${classFilter}
       GROUP BY DATE(s.created_at)
       HAVING total > 0
       ORDER BY rate DESC, total DESC
       LIMIT 1`,
      [days, ...params]
    );

    let bestDay = null;
    if (bestDayRows.length > 0) {
      bestDay = {
        date: bestDayRows[0].date,
        rate: Math.round(bestDayRows[0].rate)
      };
    }

    res.json({
      totalStudents,
      totalSessions,
      attendanceRate,
      totalPresent,
      totalAbsent: stats.total_absent || 0,
      weeklyRate,
      monthlyRate,
      bestDay,
    });
  } catch (error) {
    console.error("Analytics overview error:", error);
    res.status(500).json({ error: "Failed to fetch analytics data" });
  }
});

// University profile endpoints
app.get("/university/profile", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT * FROM university_profile WHERE id = 1"
    );
    if (!rows || rows.length === 0) {
      return res.json({
        name: "Yes Sir University",
        tagline: "Learning For Life",
      });
    }
    res.json(rows[0]);
  } catch (e) {
    console.error("University profile fetch error:", e);
    res.status(500).json({ error: "Failed to fetch university profile" });
  }
});

app.put("/university/profile", async (req, res) => {
  try {
    const { name, tagline, email, phone, website, address, image } =
      req.body || {};
    const fields = [];
    const values = [];
    if (name !== undefined) {
      fields.push("name = ?");
      values.push(name);
    }
    if (tagline !== undefined) {
      fields.push("tagline = ?");
      values.push(tagline);
    }
    if (email !== undefined) {
      fields.push("email = ?");
      values.push(email);
    }
    if (phone !== undefined) {
      fields.push("phone = ?");
      values.push(phone);
    }
    if (website !== undefined) {
      fields.push("website = ?");
      values.push(website);
    }
    if (address !== undefined) {
      fields.push("address = ?");
      values.push(address);
    }
    if (image !== undefined) {
      fields.push("image = ?");
      values.push(image);
    }
    if (fields.length === 0)
      return res.status(400).json({ error: "No fields to update" });
    const sql = `UPDATE university_profile SET ${fields.join(
      ", "
    )} WHERE id = 1`;
    await db.execute(sql, values);
    const [rows] = await db.execute(
      "SELECT * FROM university_profile WHERE id = 1"
    );
    res.json({ success: true, profile: rows[0] });
  } catch (e) {
    console.error("University profile update error:", e);
    res.status(500).json({ error: "Failed to update university profile" });
  }
});

// Teachers admin endpoints
app.get("/teachers", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT id, name, email, phone, department, subject, role, created_at FROM teachers ORDER BY role DESC, name"
    );
    res.json(rows);
  } catch (error) {
    console.error("Teachers fetch error:", error);
    res.status(500).json({ error: "Failed to fetch teachers" });
  }
});

app.post("/teachers", async (req, res) => {
  try {
    const { id, name, password, email, phone, department, subject, role } =
      req.body || {};
    if (!id || !name || !password)
      return res.status(400).json({ error: "id, name, password required" });
    await db.execute(
      `INSERT INTO teachers (id, name, password, email, phone, department, subject, role) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        name,
        password,
        email || null,
        phone || null,
        department || null,
        subject || null,
        role || "teacher",
      ]
    );
    res.json({ success: true });
  } catch (error) {
    console.error("Teacher creation error:", error);
    if (error && error.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ error: "A teacher with this ID already exists" });
    }
    res.status(500).json({ error: "Failed to register teacher" });
  }
});

app.delete("/teachers/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const [result] = await db.execute("DELETE FROM teachers WHERE id = ?", [
      id,
    ]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (error) {
    console.error("Teacher delete error:", error);
    res.status(500).json({ error: "Failed to delete teacher" });
  }
});

// Dashboard stats endpoint
app.get("/analytics/dashboard", async (req, res) => {
  try {
    // Get today's sessions
    const [todaySessionsRows] = await db.execute(`
            SELECT COUNT(*) as count FROM sessions 
            WHERE DATE(created_at) = CURDATE()
        `);

    // Get total students
    const [totalStudentsRows] = await db.execute(
      "SELECT COUNT(*) as count FROM students"
    );

    // Get overall attendance rate (last 30 days)
    const [attendanceRateRows] = await db.execute(`
            SELECT 
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present,
                COUNT(*) as total
            FROM attendance a
            JOIN sessions s ON s.id = a.session_id
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
        `);

    // Get active classes (classes with sessions in last 7 days)
    const [activeClassesRows] = await db.execute(`
            SELECT COUNT(DISTINCT s.class_id) as count 
            FROM sessions s 
            WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        `);

    const attendanceStats = attendanceRateRows[0];
    const attendanceRate =
      attendanceStats.total > 0
        ? Math.round((attendanceStats.present / attendanceStats.total) * 100)
        : 0;

    res.json({
      totalStudents: totalStudentsRows[0].count,
      sessionsToday: todaySessionsRows[0].count,
      attendanceRate: attendanceRate,
      activeClasses: activeClassesRows[0].count,
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);
    res.status(500).json({ error: "Failed to fetch dashboard stats" });
  }
});

// Helper functions for audio processing
async function processAudioWithGemini(filePath) {
  try {
    // Try real transcription with Gemini if API key exists; fallback to demo
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY missing");
    const ext = path.extname(filePath).toLowerCase();
    const mimeByExt = {
      ".wav": "audio/wav",
      ".mp3": "audio/mpeg",
      ".m4a": "audio/mp4",
      ".mp4": "audio/mp4",
      ".webm": "audio/webm",
      ".ogg": "audio/ogg",
      ".flac": "audio/flac",
    };
    const mimeType = mimeByExt[ext] || "audio/mpeg";
    const buf = await fs.promises.readFile(filePath);
    const base64 = buf.toString("base64");

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const prompt = `You are a speech-to-text transcriber for classroom roll call.
- Output EXACT words only, lower-case, separated by single spaces. No punctuation.
- Keep the words "present" and "absent" exactly as said (and the phrase "not present").
- Prefer number words when spoken (e.g., "twelve" not "12").
- When the teacher reads a sequence of single-digit numbers as words (zero..nine), treat EACH word as a separate roll number. Do NOT concatenate them into a multi-digit number.
  Example: "one two three absent" must be transcribed exactly as: "one two three absent" (later logic interprets as 1 present, 2 present, 3 absent).
- If the teacher needs a multi-digit number, they will say the full number as words (e.g., "twenty three", "forty", "one hundred one"). Keep the words as spoken; do NOT convert to digits.
- If someone literally spells digits one-by-one to mean digits (e.g., "one zero" for 10), transcribe as separate words: "one zero".
- Do not normalize or collapse sequences like "one two" into "twelve".`;
    const result = await model.generateContent([
      { text: prompt },
      { inlineData: { data: base64, mimeType } },
    ]);
    const resp = result.response;
    const text =
      resp?.text?.() ||
      resp?.candidates?.[0]?.content?.parts?.map((p) => p.text).join(" ") ||
      "";
    if (text && text.trim().length > 0) return text.trim();
    throw new Error("Empty Gemini response");
  } catch (e) {
    console.warn("Gemini STT fallback:", e.message);
    const demoTranscripts = [
      "roll 1 present roll 2 present roll 3 roll 4 absent",
      "number one present number two present number three number four absent number five present",
      "one present two present three four absent",
    ];
    return demoTranscripts[Math.floor(Math.random() * demoTranscripts.length)];
  }
}

// AI JSON attendance extraction using Gemini; falls back to [] on error
async function aiExtractAttendanceWithGemini(filePath, { validRolls = [] } = {}) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY missing");
    const ext = path.extname(filePath).toLowerCase();
    const mimeByExt = {
      ".wav": "audio/wav",
      ".mp3": "audio/mpeg",
      ".m4a": "audio/mp4",
      ".mp4": "audio/mp4",
      ".webm": "audio/webm",
      ".ogg": "audio/ogg",
      ".flac": "audio/flac",
    };
    const mimeType = mimeByExt[ext] || "audio/mpeg";
    const base64 = (await fs.promises.readFile(filePath)).toString("base64");

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const prompt = [
      'You are an expert attendance parsing system for classroom roll-call audio recordings.',
      'Listen carefully to the ENTIRE audio and extract attendance data.',
      '',
      'Return ONLY valid JSON with this exact structure (no markdown, no prose, no code fences):',
      '{"attendance":[{"roll":<int>,"status":"present|absent"}],"transcript":"<verbatim speech>"}',
      '',
      'STRICT RULES:',
      '1. Roll numbers: A teacher reads roll numbers sequentially. Each number = one student.',
      '2. DEFAULT STATUS IS ABSENT. A student is only marked "present" if the word "present" is explicitly said right after their roll number.',
      '3. Example: "roll 1 present roll 2 roll 3 present roll 4" => 1 present, 2 ABSENT, 3 present, 4 ABSENT.',
      '4. Words meaning present: "present", "here", "yes", "attending".',
      '5. Words meaning absent: "absent", "not present", "missing", "na", "no" — but silence/no word also means ABSENT.',
      '6. Two-digit numbers said as full words ("twenty three", "forty two") = single roll number.',
      '7. Do NOT merge consecutive single digits ("one two" stays as roll 1 and roll 2, NOT roll 12).',
      '8. Ignore filler words: "roll number", "roll no", "student", "number", "sir", "ma am", etc.',
      '9. If a number is repeated, keep only the first occurrence.',
      '10. The transcript field must contain the verbatim speech from the audio.',
      '11. Output ONLY the JSON object. No explanation, no markdown code blocks.'
    ].join('\n');

    const result = await model.generateContent([
      { text: prompt },
      { inlineData: { data: base64, mimeType } },
    ]);

    const resp = result?.response;
    let text = resp?.text?.() || resp?.candidates?.[0]?.content?.parts?.map(p => p.text).join(' ') || '';

    // Attempt to isolate JSON
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      text = text.slice(firstBrace, lastBrace + 1);
    }

    const parsed = JSON.parse(text);
    const raw = Array.isArray(parsed?.attendance) ? parsed.attendance : [];
    const normalized = raw
      .filter(e => e && Number.isInteger(parseInt(e.roll)))
      .map(e => ({ roll: parseInt(e.roll), status: (String(e.status).toLowerCase() === 'absent') ? 'absent' : 'present' }));

    // Optional: filter to valid rolls if provided
    const valid = validRolls && validRolls.length
      ? normalized.filter(e => validRolls.includes(e.roll))
      : normalized;

    // Return both attendance and transcript in a common shape
    return { attendance: valid, transcript: String(parsed?.transcript || '').trim() };
  } catch (e) {
    console.warn('AI JSON parse fallback:', e.message);
    return { attendance: [], transcript: '' };
  }
}

// Re-export from utility to keep single source of truth
import { extractAttendanceFromTranscript } from "./utils/attendanceParser.js";

function extractAttendanceFromTranscript_local(transcript, options = {}) {
  // New parsing rules:
  // - Speaker will read roll numbers only; saying "absent" marks the most recent roll number as absent.
  // - All other numbers default to present.
  // - Be robust to number words (one, two, ... twenty, thirty, ... ninety) and numeric digits.
  // - Heuristic to split ambiguous two-digit tokens like "23" into [2,3] if class roll list (if provided) suggests so.
  try {
    const validRolls = new Set(
      Array.isArray(options.validRolls)
        ? options.validRolls.map((n) => parseInt(n))
        : []
    );
    const text = String(transcript || "").toLowerCase();

    // Normalize punctuation and hyphens -> spaces
    let normalized = text
      .replace(/[.,:;!?_/\\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // Build number word maps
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
    const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };

    // Preserve 10..50 number words as placeholders
    normalized = normalized.replace(
      /\b(twenty|thirty|forty|fifty)\s+(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (m, t, u) => {
        const val = tens[t] + units[u];
        // Preserve only 10..50 as placeholders; let >50 become digits so they can be split
        return val >= 10 && val <= 50 ? `__NUM_${val}__` : String(val);
      }
    );
    normalized = normalized.replace(
      /\b(twenty|thirty|forty|fifty)\b/g,
      (m) => `__NUM_${tens[m]}__`
    );
    normalized = normalized.replace(
      /\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g,
      (m) => `__NUM_${teens[m]}__`
    );

    // Replace single unit words with digits 0..9
    normalized = normalized.replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (m) => String(units[m])
    );

    // Split multi-digit numerics except 10..50
    normalized = normalized.replace(/\b(\d{2,})\b/g, (m) => {
      const n = parseInt(m, 10);
      if (!Number.isNaN(n) && n >= 10 && n <= 50) return m; // keep 10..50
      return m.split("").join(" ");
    });

    // Restore placeholders
    normalized = normalized.replace(/\b__NUM_(\d{1,2})__\b/g, (m, d) => d);

    // Tokenize by space for word-level processing
    let rawTokens = normalized.split(" ");

    // Build a stream of tokens: numbers, "present" markers, and "absent" markers
    const tokens = [];
    for (let i = 0; i < rawTokens.length; i++) {
      let w = rawTokens[i];
      if (!w) continue;

      // Absent markers
      if (
        w === "absent" ||
        w === "missing" ||
        (w === "not" && rawTokens[i + 1] === "present")
      ) {
        tokens.push({ type: "absent" });
        if (w === "not") i++; // skip 'present'
        continue;
      }

      // Present markers — explicit "present", "here", "yes", "attending"
      if (w === "present" || w === "here" || w === "yes" || w === "attending") {
        tokens.push({ type: "present" });
        continue;
      }

      // Numeric digits
      if (/^\d+$/.test(w)) {
        const n = parseInt(w, 10);
        if (!Number.isNaN(n) && n >= 10 && n <= 50) {
          tokens.push({ type: "number", value: n });
        } else if (w.length > 1) {
          for (const ch of w) {
            const d = parseInt(ch, 10);
            if (!Number.isNaN(d)) tokens.push({ type: "number", value: d });
          }
        } else {
          tokens.push({ type: "number", value: n });
        }
        continue;
      }

      // Ignore other words
    }

    const attendanceMap = new Map(); // roll -> { roll, status }
    let lastRoll = null;

    // Process tokens forward: a number is present ONLY if immediately followed by a "present" token
    // Default is ABSENT — explicit "present" keyword required
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === "number") {
        const n = tok.value;
        if (n === null || typeof n === "undefined") continue;
        const next = tokens[i + 1];
        const status = (next && next.type === "present") ? "present" : "absent";
        if (!attendanceMap.has(n)) {
          attendanceMap.set(n, { roll: n, status });
        }
        // Skip the status token so it doesn't get re-processed
        if (next && (next.type === "present" || next.type === "absent")) i++;
      }
    }

    const attendance = Array.from(attendanceMap.values()).sort(
      (a, b) => a.roll - b.roll
    );
    console.log("Final attendance map:", attendanceMap);
    return attendance;
  } catch (e) {
    console.error("extractAttendanceFromTranscript error:", e);
    return [];
  }
}

// Audio transcription endpoint
app.get('/admin/mapping-template.xlsx', async (req, res) => {
  try {
    const wb = XLSX.utils.book_new();

    // Students sheet ONLY (strict columns as requested)
    // Admin selects Dept/Program/Sem in UI; the file contains student details only.
    const studentsHeaders = [
      ['roll_number', 'name', 'enrollment_number', 'registration_number']
    ];
    const wsStudents = XLSX.utils.aoa_to_sheet(studentsHeaders);
    XLSX.utils.book_append_sheet(wb, wsStudents, 'Students');

    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="student-mapping-template.xlsx"');
    return res.send(buf);
  } catch (e) {
    console.error('Template generation error:', e);
    return res.status(500).json({ error: 'Failed to generate template' });
  }
});

app.post("/upload", upload.single("audio"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No audio file uploaded" });
    }

    const classId = req.body?.class_id ? parseInt(req.body.class_id) : null;
    const programId = req.body?.program_id ? parseInt(req.body.program_id) : null;
    const semesterNo = req.body?.semester ? parseInt(req.body.semester) : null;
    console.log("Processing audio file:", req.file.originalname,
      "class_id:", classId, "program_id:", programId, "semester:", semesterNo);

    // ── Load students for name enrichment ─────────────────────────────────────
    // Priority: class_id (from session → points to exact seeder class) > program+semester fallback
    let classStudents = [];
    let validRolls = [];
    try {
      let rows;
      if (classId) {
        // Use the session's class_id — this is the canonical seeder class with unique rolls
        [rows] = await db.execute(
          "SELECT id, roll_number, name FROM students WHERE class_id = ? ORDER BY roll_number",
          [classId]
        );
      } else if (programId && semesterNo) {
        // Fallback: pick the first class for this program+semester to avoid duplicate rolls
        const [[firstClass]] = await db.execute(
          `SELECT DISTINCT class_id FROM students WHERE program_id = ? AND semester = ? LIMIT 1`,
          [programId, semesterNo]
        );
        if (firstClass) {
          [rows] = await db.execute(
            "SELECT id, roll_number, name FROM students WHERE class_id = ? ORDER BY roll_number",
            [firstClass.class_id]
          );
        } else { rows = []; }
      } else {
        rows = [];
      }
      classStudents = rows;
      validRolls = rows.map(r => r.roll_number);
    } catch (e) {
      console.warn("Failed to load students for enrichment:", e.message);
    }

    // AI-first extraction; fallback to rule-based + browser transcript on failure
    let transcript = '';
    let attendance = [];
    const browserTranscript = (req.body?.browser_transcript || '').trim();

    try {
      const ai = await aiExtractAttendanceWithGemini(req.file.path, { validRolls });
      if (ai && Array.isArray(ai.attendance) && ai.attendance.length > 0) {
        attendance = ai.attendance;
        transcript = ai.transcript || browserTranscript;
        console.log('AI extraction successful:', attendance.length, 'records');
      } else {
        throw new Error('AI returned empty attendance list');
      }
    } catch (aiErr) {
      console.warn('AI extraction failed, using fallback:', aiErr.message);
      // Use browser transcript first (free, already captured); only call Gemini STT if missing
      if (browserTranscript) {
        transcript = browserTranscript;
        console.log('Using browser transcript for parsing:', transcript);
      } else {
        transcript = await processAudioWithGemini(req.file.path);
      }
      attendance = extractAttendanceFromTranscript(transcript, {});
    }

    // ── Enrich attendance with student names from DB ──────────────────────────
    // Build an exact lookup: roll_number → student
    const rollToStudent = new Map();
    classStudents.forEach(s => rollToStudent.set(Number(s.roll_number), s));

    // Check if spoken rolls match any DB rolls exactly
    const anyExactMatch = attendance.some(e => rollToStudent.has(Number(e.roll)));

    attendance = attendance.map((entry, idx) => {
      let student = rollToStudent.get(Number(entry.roll));

      if (!student && !anyExactMatch && classStudents.length > 0) {
        // Positional mapping: spoken roll 1 → 1st student, 2 → 2nd, etc.
        const pos = Number(entry.roll) - 1;
        if (pos >= 0 && pos < classStudents.length) {
          student = classStudents[pos];
        }
      }

      return {
        ...entry,
        name: student ? student.name : null,
        // If positional match, also rewrite roll to the actual DB roll number
        roll: student && !anyExactMatch ? student.roll_number : entry.roll,
      };
    });

    console.log("Audio processing completed");
    if (transcript) console.log("Transcript:", transcript);
    console.log("Attendance:", attendance);

    res.json({ transcript, attendance, source: 'ai' });
  } catch (error) {
    console.error("Audio processing error:", error);
    res.status(500).json({ error: "Failed to process audio" });
  }
});
// Admin maintenance endpoints
app.post("/admin/seed-classes", async (req, res) => {
  try {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      // Remove dependent data and reset classes
      await connection.execute("DELETE FROM attendance");
      await connection.execute("DELETE FROM sessions");
      await connection.execute("DELETE FROM students");
      await connection.execute("DELETE FROM classes");

      for (let i = 1; i <= 12; i++) {
        await connection.execute(
          "INSERT INTO classes (id, name, description, teacher_id) VALUES (?, ?, ?, ?)",
          [i, `Class ${i}`, "General Class", "teacher1"]
        );
      }
      await connection.commit();
      res.json({ success: true, message: "Classes reset to Class 1..12" });
    } catch (e) {
      await connection.rollback();
      throw e;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Seed classes error:", error);
    res.status(500).json({ error: "Failed to seed classes" });
  }
});

// ───────────────────────────────────────────────────────────────────────────────
// Comprehensive college seed: departments → programs → courses → students linked
// ───────────────────────────────────────────────────────────────────────────────
app.post("/admin/seed-college-data", async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.execute("SET FOREIGN_KEY_CHECKS = 0");
    await conn.beginTransaction();

    // ── 1. Departments ──────────────────────────────────────────────────────────
    const depts = [
      { id: 1, name: "Computer Science & Engineering" },
      { id: 2, name: "Electronics & Communication Engineering" },
      { id: 3, name: "Mechanical Engineering" },
    ];
    for (const d of depts) {
      await conn.execute(
        `INSERT INTO departments (id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name)`,
        [d.id, d.name]
      );
    }

    // ── 2. Programs ─────────────────────────────────────────────────────────────
    const programs = [
      { id: 1, name: "B.Tech CSE", dept_id: 1 },
      { id: 2, name: "M.Tech CSE", dept_id: 1 },
      { id: 3, name: "B.Tech ECE", dept_id: 2 },
      { id: 4, name: "B.Tech ME", dept_id: 3 },
    ];
    for (const p of programs) {
      await conn.execute(
        `INSERT INTO programs (id, name, department_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name), department_id=VALUES(department_id)`,
        [p.id, p.name, p.dept_id]
      );
    }

    // ── 3. Courses ──────────────────────────────────────────────────────────────
    const courses = [
      { id: 1, name: "Data Structures & Algorithms", program_id: 1, semester: 3 },
      { id: 2, name: "Database Management Systems", program_id: 1, semester: 3 },
      { id: 3, name: "Operating Systems", program_id: 1, semester: 4 },
      { id: 4, name: "Machine Learning", program_id: 2, semester: 1 },
      { id: 5, name: "Digital Circuits", program_id: 3, semester: 2 },
      { id: 6, name: "Signals & Systems", program_id: 3, semester: 3 },
      { id: 7, name: "Thermodynamics", program_id: 4, semester: 3 },
      { id: 8, name: "Fluid Mechanics", program_id: 4, semester: 4 },
    ];
    for (const c of courses) {
      await conn.execute(
        `INSERT INTO courses (id, name, program_id, semester) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), program_id=VALUES(program_id), semester=VALUES(semester)`,
        [c.id, c.name, c.program_id, c.semester]
      );
    }

    // ── 4. Map teacher1 to all courses ──────────────────────────────────────────
    await conn.execute(`DELETE FROM course_teachers WHERE teacher_id = 'teacher1'`);
    for (const c of courses) {
      await conn.execute(
        `INSERT IGNORE INTO course_teachers (course_id, teacher_id) VALUES (?, 'teacher1')`,
        [c.id]
      );
    }

    // ── 5. Sample student names (college-style) ─────────────────────────────────
    const collegeNames = [
      "Arjun Sharma", "Priya Mehta", "Rohit Kumar", "Sneha Patel",
      "Vikram Singh", "Ananya Nair", "Karan Joshi", "Divya Reddy",
      "Amit Verma", "Kavita Rao", "Suresh Gupta", "Pooja Iyer",
      "Nikhil Tiwari", "Shreya Bose", "Rahul Desai", "Meera Krishnan",
      "Aditya Pandey", "Nisha Chaudhary", "Sanjay Mishra", "Ritu Agarwal",
    ];

    // Get existing students and update them with dept/program/semester
    const [existingStudents] = await conn.execute(`SELECT id, roll_number FROM students ORDER BY roll_number`);

    // Assignment map: roll→{dept,program,semester}
    const assignments = [
      { dept_id: 1, program_id: 1, semester: 3 },  // roll 1
      { dept_id: 1, program_id: 1, semester: 3 },  // roll 2
      { dept_id: 1, program_id: 1, semester: 4 },  // roll 3
      { dept_id: 1, program_id: 2, semester: 1 },  // roll 4
      { dept_id: 2, program_id: 3, semester: 2 },  // roll 5
    ];

    for (let i = 0; i < existingStudents.length; i++) {
      const st = existingStudents[i];
      const asgn = assignments[i % assignments.length];
      const newName = collegeNames[i % collegeNames.length];
      await conn.execute(
        `UPDATE students SET
           name = ?,
           department_id = ?,
           program_id = ?,
           semester = ?
         WHERE id = ?`,
        [newName, asgn.dept_id, asgn.program_id, asgn.semester, st.id]
      );
    }

    // ── 6. Create sample sessions + attendance if none exist ────────────────────
    const [sessionCount] = await conn.execute(`SELECT COUNT(*) as cnt FROM sessions`);
    if (sessionCount[0].cnt === 0) {
      // Get class id for teacher1
      const [classes] = await conn.execute(`SELECT id FROM classes WHERE teacher_id='teacher1' LIMIT 1`);
      if (classes.length > 0) {
        const classId = classes[0].id;
        const [students] = await conn.execute(`SELECT id FROM students WHERE class_id = ?`, [classId]);

        // Create 8 past sessions over the last 30 days
        for (let d = 7; d >= 0; d--) {
          const [sesResult] = await conn.execute(
            `INSERT INTO sessions (class_id, teacher_id, status, created_at)
             VALUES (?, 'teacher1', 'completed', DATE_SUB(NOW(), INTERVAL ? DAY))`,
            [classId, d + 1]
          );
          const sessionId = sesResult.insertId;
          // Mark attendance: 80% present randomly
          for (const st of students) {
            const status = Math.random() > 0.2 ? "present" : "absent";
            await conn.execute(
              `INSERT IGNORE INTO attendance (session_id, student_id, status) VALUES (?, ?, ?)`,
              [sessionId, st.id, status]
            );
          }
        }
      }
    }

    await conn.commit();
    await conn.execute("SET FOREIGN_KEY_CHECKS = 1");
    res.json({
      success: true,
      message: "College data seeded: 3 departments, 4 programs, 8 courses, students updated with Indian names + dept/program/semester, teacher1 mapped to all courses."
    });
  } catch (e) {
    await conn.rollback();
    await conn.execute("SET FOREIGN_KEY_CHECKS = 1");
    console.error("Seed college data error:", e);
    res.status(500).json({ error: "Seed failed: " + e.message });
  } finally {
    conn.release();
  }
});

app.delete("/admin/attendance", async (req, res) => {
  try {
    const [result] = await db.execute("DELETE FROM attendance");
    res.json({ success: true, deleted: result.affectedRows });
  } catch (error) {
    console.error("Clear attendance error:", error);
    res.status(500).json({ error: "Failed to clear attendance" });
  }
});

app.post("/admin/reset-database", async (req, res) => {
  try {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute("DELETE FROM attendance");
      await connection.execute("DELETE FROM sessions");
      await connection.execute("DELETE FROM students");
      await connection.execute("DELETE FROM classes");

      for (let i = 1; i <= 12; i++) {
        await connection.execute(
          "INSERT INTO classes (id, name, description, teacher_id) VALUES (?, ?, ?, ?)",
          [i, `Class ${i}`, "General Class", "teacher1"]
        );
      }
      await connection.commit();
      res.json({
        success: true,
        message: "Database reset complete. Classes 1..12 recreated.",
      });
    } catch (e) {
      await connection.rollback();
      throw e;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Reset database error:", error);
    res.status(500).json({ error: "Failed to reset database" });
  }
});

// Clear academic data (departments, programs, courses)
app.post("/admin/clear-academic-data", async (req, res) => {
  try {
    const connection = await db.getConnection();
    try {
      // Disable foreign key checks temporarily to avoid deadlocks
      await connection.execute("SET FOREIGN_KEY_CHECKS = 0");
      await connection.beginTransaction();

      // Clear in reverse dependency order
      await connection.execute("DELETE FROM course_teachers");
      await connection.execute("DELETE FROM courses");
      await connection.execute("DELETE FROM programs");
      await connection.execute("DELETE FROM departments");

      // Reset auto-increment IDs one by one with delays to prevent deadlock
      await connection.execute("ALTER TABLE departments AUTO_INCREMENT = 1");
      await new Promise((resolve) => setTimeout(resolve, 10)); // Small delay

      await connection.execute("ALTER TABLE programs AUTO_INCREMENT = 1");
      await new Promise((resolve) => setTimeout(resolve, 10)); // Small delay

      await connection.execute("ALTER TABLE courses AUTO_INCREMENT = 1");
      await new Promise((resolve) => setTimeout(resolve, 10)); // Small delay

      await connection.execute(
        "ALTER TABLE course_teachers AUTO_INCREMENT = 1"
      );

      await connection.commit();
      // Re-enable foreign key checks
      await connection.execute("SET FOREIGN_KEY_CHECKS = 1");

      res.json({
        success: true,
        message: "All academic data cleared successfully",
      });
    } catch (e) {
      await connection.rollback();
      // Ensure foreign key checks are re-enabled even on error
      try {
        await connection.execute("SET FOREIGN_KEY_CHECKS = 1");
      } catch (fkError) {
        console.error("Failed to re-enable foreign key checks:", fkError);
      }
      throw e;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Clear academic data error:", error);
    res.status(500).json({ error: "Failed to clear academic data" });
  }
});

// Academic admin endpoints (departments, programs, courses)
app.get("/admin/departments", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT id, name FROM departments ORDER BY name"
    );
    res.json(rows);
  } catch (e) {
    console.error("Departments fetch error:", e);
    res.status(500).json({ error: "Failed to fetch departments" });
  }
});

app.post("/admin/departments", async (req, res) => {
  try {
    const { name } = req.body || {};
    if (!name) return res.status(400).json({ error: "name required" });
    await db.execute("INSERT INTO departments (name) VALUES (?)", [name]);
    res.json({ success: true });
  } catch (e) {
    if (e && e.code === "ER_DUP_ENTRY")
      return res.status(409).json({ error: "Department already exists" });
    console.error("Department create error:", e);
    res.status(500).json({ error: "Failed to create department" });
  }
});

app.get("/admin/programs", async (req, res) => {
  try {
    const deptId = parseInt(req.query.department_id);
    if (!deptId)
      return res.status(400).json({ error: "department_id required" });
    const [rows] = await db.execute(
      "SELECT id, department_id, name FROM programs WHERE department_id = ? ORDER BY name",
      [deptId]
    );
    res.json(rows);
  } catch (e) {
    console.error("Programs fetch error:", e);
    res.status(500).json({ error: "Failed to fetch programs" });
  }
});

app.post("/admin/programs", async (req, res) => {
  try {
    const { department_id, name } = req.body || {};
    if (!department_id || !name)
      return res.status(400).json({ error: "department_id and name required" });
    await db.execute(
      "INSERT INTO programs (department_id, name) VALUES (?, ?)",
      [department_id, name]
    );
    res.json({ success: true });
  } catch (e) {
    if (e && e.code === "ER_DUP_ENTRY")
      return res
        .status(409)
        .json({ error: "Program already exists for department" });
    console.error("Program create error:", e);
    res.status(500).json({ error: "Failed to create program" });
  }
});

app.get("/admin/courses", async (req, res) => {
  try {
    const programId = parseInt(req.query.program_id);
    const semester = req.query.semester ? parseInt(req.query.semester) : null;
    if (!programId)
      return res.status(400).json({ error: "program_id required" });
    let query =
      "SELECT id, program_id, semester, name FROM courses WHERE program_id = ?";
    const params = [programId];
    if (semester) {
      query += " AND semester = ?";
      params.push(semester);
    }
    query += " ORDER BY semester, name";
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (e) {
    console.error("Courses fetch error:", e);
    res.status(500).json({ error: "Failed to fetch courses" });
  }
});

// Programs overview (all programs with department name and counts)
app.get("/admin/programs/all", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT p.id, p.name as program_name, d.name as department_name,
                   (SELECT COUNT(*) FROM courses c WHERE c.program_id = p.id) AS courses_count,
                   (SELECT COUNT(*) FROM students s WHERE s.program_id = p.id) AS students_count
            FROM programs p
            JOIN departments d ON d.id = p.department_id
            ORDER BY d.name, p.name
        `);
    res.json(rows);
  } catch (e) {
    console.error("Programs overview fetch error:", e);
    res.status(500).json({ error: "Failed to fetch all programs overview" });
  }
});

// Courses overview (all courses with department/program names and teachers count)
app.get("/admin/courses/all", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT c.id,
                   c.name AS course_name,
                   c.semester,
                   p.name AS program_name,
                   d.name AS department_name,
                   (SELECT COUNT(*) FROM course_teachers ct WHERE ct.course_id = c.id) AS teachers_count
            FROM courses c
            JOIN programs p ON p.id = c.program_id
            JOIN departments d ON d.id = p.department_id
            ORDER BY d.name, p.name, c.semester, c.name
        `);
    res.json(rows);
  } catch (e) {
    console.error("Courses overview fetch error:", e);
    res.status(500).json({ error: "Failed to fetch courses overview" });
  }
});

// Admin quick stats
app.get("/admin/stats", async (req, res) => {
  try {
    const [[{ count: dept_count }]] = await db.execute(
      "SELECT COUNT(*) AS count FROM departments"
    );
    const [[{ count: prog_count }]] = await db.execute(
      "SELECT COUNT(*) AS count FROM programs"
    );
    const [[{ count: course_count }]] = await db.execute(
      "SELECT COUNT(*) AS count FROM courses"
    );
    const [[{ count: teacher_count }]] = await db.execute(
      "SELECT COUNT(*) AS count FROM teachers"
    );
    const [[{ count: student_count }]] = await db.execute(
      "SELECT COUNT(*) AS count FROM students"
    );
    res.json({
      departments: dept_count,
      programs: prog_count,
      courses: course_count,
      teachers: teacher_count,
      students: student_count,
    });
  } catch (e) {
    console.error("Admin stats error:", e);
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

// Admin: delete a program (cascades to courses via FK)
app.delete("/admin/programs/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid program id" });
    const [result] = await db.execute("DELETE FROM programs WHERE id = ?", [
      id,
    ]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (e) {
    console.error("Program delete error:", e);
    res.status(500).json({ error: "Failed to delete program" });
  }
});

// Admin: delete a course
app.delete("/admin/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid course id" });
    const [result] = await db.execute("DELETE FROM courses WHERE id = ?", [id]);
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (e) {
    console.error("Course delete error:", e);
    res.status(500).json({ error: "Failed to delete course" });
  }
});

// Admin: update a course (name and/or semester)
app.put("/admin/courses/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid course id" });
    const { name, semester } = req.body || {};
    const fields = [];
    const values = [];
    if (name !== undefined) {
      fields.push("name = ?");
      values.push(name);
    }
    if (semester !== undefined) {
      fields.push("semester = ?");
      values.push(parseInt(semester));
    }
    if (fields.length === 0)
      return res.status(400).json({ error: "No fields to update" });
    values.push(id);
    await db.execute(
      `UPDATE courses SET ${fields.join(", ")} WHERE id = ?`,
      values
    );
    res.json({ success: true });
  } catch (e) {
    console.error("Course update error:", e);
    res.status(500).json({ error: "Failed to update course" });
  }
});

// Admin: remove teacher mapping from a course
app.delete("/admin/course-teachers", async (req, res) => {
  try {
    const courseId = parseInt(req.query.course_id);
    const teacherId = req.query.teacher_id;
    if (!courseId || !teacherId)
      return res
        .status(400)
        .json({ error: "course_id and teacher_id required" });
    const [result] = await db.execute(
      "DELETE FROM course_teachers WHERE course_id = ? AND teacher_id = ?",
      [courseId, teacherId]
    );
    res.json({ success: true, affectedRows: result.affectedRows });
  } catch (e) {
    console.error("Course-teacher unlink error:", e);
    res.status(500).json({ error: "Failed to remove teacher from course" });
  }
});

// Teachers overview with statistics
app.get("/admin/teachers/overview", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT 
                t.id, t.name, t.email, t.phone, t.department, t.subject, t.role, t.created_at,
                COALESCE((SELECT COUNT(*) FROM sessions s WHERE s.teacher_id = t.id), 0) AS sessions_count,
                COALESCE((SELECT COUNT(*) FROM attendance a 
                          JOIN sessions s2 ON s2.id = a.session_id 
                          WHERE s2.teacher_id = t.id), 0) AS attendance_records
            FROM teachers t
            ORDER BY t.role DESC, t.name
        `);
    res.json(rows);
  } catch (e) {
    console.error("Teachers overview fetch error:", e);
    res.status(500).json({ error: "Failed to fetch teachers overview" });
  }
});

// Teacher mapped courses for Class Management UI
app.get("/teacher/courses", async (req, res) => {
  try {
    const teacherId = req.query.teacher_id;
    if (!teacherId)
      return res.status(400).json({ error: "teacher_id required" });
    const [rows] = await db.execute(
      `
            SELECT c.id, c.name AS course_name, c.semester, 
                   p.id AS program_id, p.name AS program_name,
                   d.id AS department_id, d.name AS department_name
            FROM course_teachers ct
            JOIN courses c ON c.id = ct.course_id
            JOIN programs p ON p.id = c.program_id
            JOIN departments d ON d.id = p.department_id
            WHERE ct.teacher_id = ?
            ORDER BY d.name, p.name, c.semester, c.name
        `,
      [teacherId]
    );
    res.json(rows);
  } catch (e) {
    console.error("Teacher courses fetch error:", e);
    res.status(500).json({ error: "Failed to fetch teacher courses" });
  }
});

// Start session from teacher Course selection
app.post("/teacher/start-session", async (req, res) => {
  try {
    const { teacher_id, program_id, semester, course_id, room_number } =
      req.body || {};
    if (!teacher_id || !program_id || !semester || !course_id) {
      return res
        .status(400)
        .json({
          error: "teacher_id, program_id, semester, course_id required",
        });
    }
    // Build a class label based on program+semester
    const [[progRow]] = await db.execute(
      "SELECT p.name AS program_name, d.name AS department_name FROM programs p JOIN departments d ON d.id = p.department_id WHERE p.id = ?",
      [program_id]
    );
    const className = progRow
      ? `${progRow.department_name} • ${progRow.program_name} • Sem ${semester}`
      : `Program ${program_id} • Sem ${semester}`;

    // Ensure there is a class row to satisfy FK on sessions.class_id
    let classId;
    {
      const [existing] = await db.execute(
        "SELECT id FROM classes WHERE name = ?",
        [className]
      );
      if (existing && existing.length > 0) {
        classId = existing[0].id;
      } else {
        const [ins] = await db.execute(
          "INSERT INTO classes (name, description, teacher_id) VALUES (?, ?, ?)",
          [className, "Auto-created by Start Session", null]
        );
        classId = ins.insertId;
      }
    }

    const [result] = await db.execute(
      "INSERT INTO sessions (class_id, teacher_id, name, room_number) VALUES (?, ?, ?, ?)",
      [classId, teacher_id, className, room_number || null]
    );
    res.json({ id: result.insertId, class_id: classId, name: className });
  } catch (e) {
    console.error("Teacher start session error:", e);
    res.status(500).json({ error: "Failed to start session" });
  }
});

// Advanced student filtering with attendance stats
app.get("/students/advanced", async (req, res) => {
  try {
    const {
      department_id,
      program_id,
      semester,
      course_id,
      min_attendance,
      max_attendance,
    } = req.query;

    const filters = [];
    const params = [];

    if (department_id) {
      filters.push("s.department_id = ?");
      params.push(department_id);
    }
    if (program_id) {
      filters.push("s.program_id = ?");
      params.push(program_id);
    }
    if (semester) {
      filters.push("s.semester = ?");
      params.push(semester);
    }
    if (course_id) {
      // Match students whose program+semester align with the selected course
      filters.push(
        "EXISTS (SELECT 1 FROM courses c2 WHERE c2.id = ? AND c2.program_id = s.program_id AND c2.semester = s.semester)"
      );
      params.push(course_id);
    }

    const whereClause = filters.length ? "WHERE " + filters.join(" AND ") : "";

    // Build query computing attendance counts and rate
    const query = `
            SELECT 
                s.id, s.roll_number, s.name, s.class_id, s.email, s.department_id, s.program_id, s.semester,
                c.name AS class_name,
                COALESCE(present.present_count, 0) AS present_count,
                COALESCE(total.total_count, 0) AS total_count,
                CASE 
                    WHEN COALESCE(total.total_count,0) = 0 THEN 0
                    ELSE ROUND((COALESCE(present.present_count,0) * 100.0 / COALESCE(total.total_count,0)))
                END AS attendance_rate
            FROM students s
            LEFT JOIN classes c ON c.id = s.class_id
            LEFT JOIN (
                SELECT a.student_id, COUNT(*) AS present_count
                FROM attendance a
                WHERE a.status = 'present'
                GROUP BY a.student_id
            ) present ON present.student_id = s.id
            LEFT JOIN (
                SELECT a.student_id, COUNT(*) AS total_count
                FROM attendance a
                GROUP BY a.student_id
            ) total ON total.student_id = s.id
            ${whereClause}
            ORDER BY s.class_id, s.roll_number
        `;

    const [rows] = await db.execute(query, params);

    // Optional attendance filtering applied post-query
    const minAtt = min_attendance ? parseInt(min_attendance) : null;
    const maxAtt = max_attendance ? parseInt(max_attendance) : null;
    const filtered = rows.filter((r) => {
      if (minAtt !== null && r.attendance_rate < minAtt) return false;
      if (maxAtt !== null && r.attendance_rate > maxAtt) return false;
      return true;
    });

    res.json(filtered);
  } catch (e) {
    console.error("Advanced students fetch error:", e);
    res.status(500).json({ error: "Failed to fetch filtered students" });
  }
});

app.post("/admin/courses", async (req, res) => {
  try {
    const { program_id, semester, name } = req.body || {};
    if (!program_id || !semester || !name)
      return res
        .status(400)
        .json({ error: "program_id, semester, name required" });
    await db.execute(
      "INSERT INTO courses (program_id, semester, name) VALUES (?, ?, ?)",
      [program_id, semester, name]
    );
    res.json({ success: true });
  } catch (e) {
    if (e && e.code === "ER_DUP_ENTRY")
      return res
        .status(409)
        .json({ error: "Course already exists for program/semester" });
    console.error("Course create error:", e);
    res.status(500).json({ error: "Failed to create course" });
  }
});

// Enhanced Bulk Operations
app.get("/admin/export/students", async (req, res) => {
  try {
    const { format = "csv", class_id } = req.query;

    let query = `
            SELECT s.id, s.roll_number, s.name, s.email, s.phone, 
                   s.enrollment_number, s.registration_number,
                   c.name as class_name, s.created_at
            FROM students s JOIN classes c ON c.id = s.class_id
        `;
    let params = [];

    if (class_id) {
      query += " WHERE s.class_id = ?";
      params.push(class_id);
    }

    query += " ORDER BY c.name, s.roll_number";

    const [students] = await db.execute(query, params);

    if (format === "json") {
      res.json(students);
    } else {
      // CSV format
      const csv = [
        "ID,Roll Number,Name,Email,Phone,Class,Enrollment Number,Registration Number,Created Date",
        ...students.map((s) =>
          [
            s.id,
            s.roll_number,
            `"${s.name}"`,
            s.email || "",
            s.phone || "",
            `"${s.class_name}"`,
            s.enrollment_number || "",
            s.registration_number || "",
            new Date(s.created_at).toLocaleDateString(),
          ].join(",")
        ),
      ].join("\n");

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="students_export.csv"'
      );
      res.send(csv);
    }
  } catch (error) {
    console.error("Students export error:", error);
    res.status(500).json({ error: "Failed to export students" });
  }
});

app.get("/admin/export/attendance", async (req, res) => {
  try {
    const {
      format = "csv",
      class_id,
      date_from,
      date_to,
      session_id,
    } = req.query;

    let query = `
            SELECT a.id, a.roll_number, st.name as student_name, a.status,
                   s.name as session_name, c.name as class_name, s.room_number,
                   DATE(s.created_at) as session_date, a.recorded_at
            FROM attendance a
            JOIN sessions s ON s.id = a.session_id
            JOIN classes c ON c.id = s.class_id
            LEFT JOIN students st ON st.id = a.student_id
            WHERE 1=1
        `;
    let params = [];

    if (class_id) {
      query += " AND s.class_id = ?";
      params.push(class_id);
    }
    if (session_id) {
      query += " AND s.id = ?";
      params.push(session_id);
    }
    if (date_from) {
      query += " AND DATE(s.created_at) >= ?";
      params.push(date_from);
    }
    if (date_to) {
      query += " AND DATE(s.created_at) <= ?";
      params.push(date_to);
    }

    query += " ORDER BY s.created_at DESC, a.roll_number";

    const [records] = await db.execute(query, params);

    if (format === "json") {
      res.json(records);
    } else {
      // CSV format
      const csv = [
        "ID,Roll Number,Student Name,Status,Session,Class,Room,Date,Recorded At",
        ...records.map((r) =>
          [
            r.id,
            r.roll_number,
            `"${r.student_name || "Unknown"}"`,
            r.status,
            `"${r.session_name || "Unnamed Session"}"`,
            `"${r.class_name}"`,
            r.room_number || "",
            r.session_date,
            new Date(r.recorded_at).toLocaleString(),
          ].join(",")
        ),
      ].join("\n");

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="attendance_export.csv"'
      );
      res.send(csv);
    }
  } catch (error) {
    console.error("Attendance export error:", error);
    res.status(500).json({ error: "Failed to export attendance" });
  }
});

app.get("/admin/export/analytics", async (req, res) => {
  try {
    const { class_id, period = "30" } = req.query;
    const days = parseInt(period);

    let classFilter = "";
    let params = [days];
    if (class_id) {
      classFilter = "AND st.class_id = ?";
      params.push(class_id);
    }

    const [analytics] = await db.execute(
      `
            SELECT 
                st.roll_number, st.name as student_name, c.name as class_name,
                COUNT(DISTINCT s.id) as total_sessions_available,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as sessions_attended,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as sessions_missed,
                ROUND(
                    (COUNT(CASE WHEN a.status = 'present' THEN 1 END) * 100.0 / 
                     NULLIF(COUNT(DISTINCT s.id), 0)), 2
                ) as attendance_percentage
            FROM students st
            JOIN classes c ON c.id = st.class_id
            LEFT JOIN sessions s ON s.class_id = st.class_id AND s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = st.id
            WHERE 1=1 ${classFilter}
            GROUP BY st.id, st.roll_number, st.name, c.name
            ORDER BY c.name, st.roll_number
        `,
      params
    );

    const csv = [
      "Roll Number,Student Name,Class,Total Sessions,Attended,Missed,Attendance %",
      ...analytics.map((a) =>
        [
          a.roll_number,
          `"${a.student_name}"`,
          `"${a.class_name}"`,
          a.total_sessions_available || 0,
          a.sessions_attended || 0,
          a.sessions_missed || 0,
          a.attendance_percentage || 0,
        ].join(",")
      ),
    ].join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="attendance_analytics.csv"'
    );
    res.send(csv);
  } catch (error) {
    console.error("Analytics export error:", error);
    res.status(500).json({ error: "Failed to export analytics" });
  }
});

app.post("/admin/bulk/delete-students", async (req, res) => {
  try {
    const { student_ids } = req.body || {};
    if (!Array.isArray(student_ids) || student_ids.length === 0) {
      return res.status(400).json({ error: "student_ids array required" });
    }

    const placeholders = student_ids.map(() => "?").join(",");
    const [result] = await db.execute(
      `DELETE FROM students WHERE id IN (${placeholders})`,
      student_ids
    );

    sendNotification(
      "info",
      "Bulk Delete Completed",
      `${result.affectedRows} students were deleted`,
      "role",
      "admin"
    );

    res.json({ success: true, deleted: result.affectedRows });
  } catch (error) {
    console.error("Bulk delete students error:", error);
    res.status(500).json({ error: "Failed to bulk delete students" });
  }
});

app.post("/admin/bulk/update-class", async (req, res) => {
  try {
    const { student_ids, new_class_id } = req.body || {};
    if (
      !Array.isArray(student_ids) ||
      student_ids.length === 0 ||
      !new_class_id
    ) {
      return res
        .status(400)
        .json({ error: "student_ids array and new_class_id required" });
    }

    const placeholders = student_ids.map(() => "?").join(",");
    const [result] = await db.execute(
      `UPDATE students SET class_id = ? WHERE id IN (${placeholders})`,
      [new_class_id, ...student_ids]
    );

    const [className] = await db.execute(
      "SELECT name FROM classes WHERE id = ?",
      [new_class_id]
    );
    sendNotification(
      "info",
      "Bulk Update Completed",
      `${result.affectedRows} students moved to ${className[0]?.name || "Unknown Class"
      }`,
      "role",
      "admin"
    );

    res.json({ success: true, updated: result.affectedRows });
  } catch (error) {
    console.error("Bulk update class error:", error);
    res.status(500).json({ error: "Failed to bulk update student classes" });
  }
});

// Enhanced students upload with more validation
app.post("/admin/students/upload", upload.single("file"), async (req, res) => {
  try {
    const { department_id, program_id, semester } = req.body || {};
    if (!department_id || !program_id || !semester) {
      return res
        .status(400)
        .json({ error: "department_id, program_id, semester required" });
    }
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    // Find or create a class for compatibility with existing app
    const [progRows] = await db.execute(
      "SELECT name FROM programs WHERE id = ?",
      [program_id]
    );
    const programName = progRows[0]?.name || "Program";
    const className = `${programName} - Sem ${semester}`;
    let classId;
    {
      const [cls] = await db.execute("SELECT id FROM classes WHERE name = ?", [
        className,
      ]);
      if (cls.length > 0) {
        classId = cls[0].id;
      } else {
        const [ins] = await db.execute(
          "INSERT INTO classes (name, description, teacher_id) VALUES (?, ?, ?)",
          [className, "Auto-created by Admin upload", null]
        );
        classId = ins.insertId;
      }
    }

    // Parse XLSX - read file as buffer first for ES module compatibility
    const buffer = fs.readFileSync(req.file.path);
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    // Helper to normalize keys and fetch by multiple aliases
    const normKey = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const getFirst = (obj, keys) => {
      for (const k of keys) {
        if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== "") return obj[k];
      }
      return "";
    };

    let inserted = 0,
      updated = 0,
      skipped = 0;

    for (const row of json) {
      // Build a normalized map of header -> value
      const m = {};
      for (const [k, v] of Object.entries(row)) m[normKey(k)] = v;

      const normalize = (s) => String(s || "").trim();

      // Extract values with robust alias support
      const name = normalize(
        getFirst(m, [
          "name",
          "studentname",
          "fullname",
          "student",
          "studentfullname",
          "studentnames",
          "student_name",
        ])
      );

      const rollRaw = getFirst(m, [
        "roll",
        "rollnumber",
        "rollno",
        "rollno",
        "rollnum",
        "roll_",
        "rn",
        "rno",
        "r_n",
        "rollnumber",
        "rollno.",
      ]);
      const roll = parseInt(String(rollRaw).replace(/[^0-9]/g, ""), 10);

      const enrollment = normalize(
        getFirst(m, [
          "enrollmentnumber",
          "enrolmentnumber",
          "enrollmentno",
          "enrolmentno",
          "enrollment",
          "enrolment",
          "enrollment_",
        ])
      );

      const registration = normalize(
        getFirst(m, [
          "registrationnumber",
          "registrationno",
          "regno",
          "registration",
          "registerno",
          "regnumber",
        ])
      );

      const email = normalize(getFirst(m, ["email", "e-mail"])) || null;

      if (!name || !roll || Number.isNaN(roll)) {
        skipped++;
        continue; // roll and name are required
      }

      try {
        // Try insert; if duplicate roll per class exists (unique_roll_class), update
        await db.execute(
          `INSERT INTO students (roll_number, name, class_id, email, department_id, program_id, semester, enrollment_number, registration_number)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), department_id = VALUES(department_id), program_id = VALUES(program_id), semester = VALUES(semester), enrollment_number = VALUES(enrollment_number), registration_number = VALUES(registration_number)`,
          [
            roll,
            name,
            classId,
            email || null,
            department_id,
            program_id,
            semester,
            enrollment || null,
            registration || null,
          ]
        );
        inserted++;
      } catch (e) {
        console.error("Student insert/update failed for roll", roll, e);
        updated++;
      }
    }

    res.json({ success: true, inserted, updated, skipped, class_id: classId });
  } catch (e) {
    console.error("Students upload error:", e);
    res.status(500).json({ error: "Failed to process Excel file" });
  }
});

// Add teacher to course (creates teacher if missing with password CHANGE_ME)
app.post("/admin/add-teacher-to-course", async (req, res) => {
  try {
    const { teacher_id, teacher_name, course_id } = req.body || {};
    if (!teacher_id || !teacher_name || !course_id) {
      return res
        .status(400)
        .json({ error: "teacher_id, teacher_name, course_id required" });
    }
    // Ensure teacher exists
    const [tRows] = await db.execute("SELECT id FROM teachers WHERE id = ?", [
      teacher_id,
    ]);
    if (tRows.length === 0) {
      await db.execute(
        `INSERT INTO teachers (id, name, password, role) VALUES (?, ?, ?, 'teacher')`,
        [teacher_id, teacher_name, "CHANGE_ME"]
      );
    }
    // Map teacher to course
    await db.execute(
      `INSERT INTO course_teachers (course_id, teacher_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE teacher_id = teacher_id`,
      [course_id, teacher_id]
    );
    res.json({ success: true });
  } catch (e) {
    console.error("Add teacher to course error:", e);
    res.status(500).json({ error: "Failed to add teacher to course" });
  }
});

app.get("/admin/course-teachers", async (req, res) => {
  try {
    const courseId = parseInt(req.query.course_id);
    if (!courseId) return res.status(400).json({ error: "course_id required" });
    const [rows] = await db.execute(
      `SELECT ct.course_id, t.id as teacher_id, t.name as teacher_name
             FROM course_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.course_id = ?`,
      [courseId]
    );
    res.json(rows);
  } catch (e) {
    console.error("Course teachers fetch error:", e);
    res.status(500).json({ error: "Failed to fetch course teachers" });
  }
});

// Admin endpoint to get all students with detailed info
app.get("/admin/students/all", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT s.id, s.roll_number, s.name, s.email, s.phone,
                   s.enrollment_number, s.registration_number, s.semester,
                   c.name as class_name, d.name as department_name, p.name as program_name
            FROM students s 
            LEFT JOIN classes c ON c.id = s.class_id
            LEFT JOIN departments d ON d.id = s.department_id  
            LEFT JOIN programs p ON p.id = s.program_id
            ORDER BY c.name, s.roll_number
        `);
    res.json(rows);
  } catch (error) {
    console.error("Admin students fetch error:", error);
    res.status(500).json({ error: "Failed to fetch students" });
  }
});

// Student self-service endpoints
app.get("/students/self/:id/summary", async (req, res) => {
  try {
    const studentId = parseInt(req.params.id);
    if (!studentId)
      return res.status(400).json({ error: "invalid student id" });

    const [[student]] = await db.execute(
      `
            SELECT s.id, s.roll_number, s.name, s.email, s.class_id, c.name as class_name
            FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?
        `,
      [studentId]
    );
    if (!student) return res.status(404).json({ error: "Student not found" });

    const [[totals]] = await db.execute(
      `
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN a.status='present' THEN 1 END) as present,
                COUNT(CASE WHEN a.status='absent' THEN 1 END) as absent
            FROM attendance a WHERE a.student_id = ?
        `,
      [studentId]
    );

    const [recent] = await db.execute(
      `
            SELECT a.id as attendance_id, a.status, a.recorded_at, s.name as session_name, c.name as class_name
            FROM attendance a
            JOIN sessions s ON s.id = a.session_id
            JOIN classes c ON c.id = s.class_id
            WHERE a.student_id = ?
            ORDER BY a.recorded_at DESC
            LIMIT 10
        `,
      [studentId]
    );

    const rate =
      totals.total > 0 ? Math.round((totals.present / totals.total) * 100) : 0;

    res.json({ student, totals, attendance_rate: rate, recent });
  } catch (e) {
    console.error("Student summary error:", e);
    res.status(500).json({ error: "Failed to load student summary" });
  }
});

app.get("/students/self/:id/records", async (req, res) => {
  try {
    const studentId = parseInt(req.params.id);
    const days = req.query.days ? parseInt(req.query.days) : 60;
    if (!studentId)
      return res.status(400).json({ error: "invalid student id" });
    const [rows] = await db.execute(
      `
            SELECT a.id as attendance_id, a.status, a.recorded_at, s.name as session_name, c.name as class_name
            FROM attendance a
            JOIN sessions s ON s.id = a.session_id
            JOIN classes c ON c.id = s.class_id
            WHERE a.student_id = ? AND s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            ORDER BY a.recorded_at DESC
        `,
      [studentId, days]
    );
    res.json(rows);
  } catch (e) {
    console.error("Student records error:", e);
    res.status(500).json({ error: "Failed to load student records" });
  }
});

app.post("/students/correction-requests", async (req, res) => {
  try {
    const {
      student_id,
      attendance_id,
      session_id,
      roll_number,
      requested_status,
      reason,
    } = req.body || {};
    if (!student_id || !requested_status)
      return res
        .status(400)
        .json({ error: "student_id and requested_status required" });
    const [result] = await db.execute(
      `
            INSERT INTO correction_requests (student_id, attendance_id, session_id, roll_number, requested_status, reason)
            VALUES (?, ?, ?, ?, ?, ?)
        `,
      [
        student_id,
        attendance_id || null,
        session_id || null,
        roll_number || null,
        requested_status,
        reason || null,
      ]
    );

    // Notify admins
    sendNotification(
      "warning",
      "New Correction Request",
      "A new attendance correction request has been submitted",
      "role",
      "admin"
    );

    res.json({ success: true, id: result.insertId });
  } catch (e) {
    console.error("Correction request create error:", e);
    res.status(500).json({ error: "Failed to submit correction request" });
  }
});

app.get("/admin/correction-requests", async (req, res) => {
  try {
    const [rows] = await db.execute(`
            SELECT cr.*, s.name as student_name, s.roll_number, c.name as class_name
            FROM correction_requests cr
            JOIN students s ON s.id = cr.student_id
            JOIN classes c ON c.id = s.class_id
            WHERE cr.status = 'pending'
            ORDER BY cr.created_at DESC
        `);
    res.json(rows);
  } catch (e) {
    console.error("Correction request list error:", e);
    res.status(500).json({ error: "Failed to load correction requests" });
  }
});

app.put("/admin/correction-requests/:id", async (req, res) => {
  const connection = await db.getConnection();
  try {
    const id = parseInt(req.params.id);
    const { action, reviewer_id } = req.body || {};
    if (!id || !["approve", "reject"].includes(action))
      return res.status(400).json({ error: "invalid input" });

    await connection.beginTransaction();
    const [[cr]] = await connection.execute(
      "SELECT * FROM correction_requests WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!cr) {
      await connection.rollback();
      return res.status(404).json({ error: "Request not found" });
    }

    const newStatus = action === "approve" ? "approved" : "rejected";
    await connection.execute(
      "UPDATE correction_requests SET status = ?, reviewer_id = ?, reviewed_at = NOW() WHERE id = ?",
      [newStatus, reviewer_id || null, id]
    );

    if (action === "approve") {
      // If attendance_id specified, update that record
      if (cr.attendance_id) {
        await connection.execute(
          "UPDATE attendance SET status = ? WHERE id = ?",
          [cr.requested_status, cr.attendance_id]
        );
      } else if (cr.session_id && cr.roll_number) {
        // Try to find student_id if missing
        let studentId = cr.student_id;
        if (!studentId) {
          const [st] = await connection.execute(
            "SELECT id FROM students WHERE class_id = (SELECT class_id FROM sessions WHERE id = ?) AND roll_number = ?",
            [cr.session_id, cr.roll_number]
          );
          studentId = st[0]?.id || null;
        }
        await connection.execute(
          `INSERT INTO attendance (session_id, student_id, roll_number, status)
                     VALUES (?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE status = VALUES(status), student_id = VALUES(student_id)`,
          [cr.session_id, studentId, cr.roll_number, cr.requested_status]
        );
      }
    }

    await connection.commit();
    sendNotification(
      action === "approve" ? "success" : "info",
      "Correction Request Updated",
      `A correction request was ${newStatus}.`,
      "role",
      "admin"
    );
    res.json({ success: true });
  } catch (e) {
    await connection.rollback();
    console.error("Correction request update error:", e);
    res.status(500).json({ error: "Failed to update correction request" });
  } finally {
    connection.release();
  }
});

// Records endpoint
app.get("/records", async (req, res) => {
  try {
    const sessionId = parseInt(req.query.session_id);

    let query, params;
    if (sessionId) {
      query = `
                SELECT a.*, st.name as student_name, s.name as session_name, c.name as class_name
                FROM attendance a
                LEFT JOIN students st ON st.id = a.student_id
                LEFT JOIN sessions s ON s.id = a.session_id
                LEFT JOIN classes c ON c.id = s.class_id
                WHERE a.session_id = ?
                ORDER BY a.roll_number
            `;
      params = [sessionId];
    } else {
      query = `
                SELECT a.*, st.name as student_name, s.name as session_name, c.name as class_name
                FROM attendance a
                LEFT JOIN students st ON st.id = a.student_id
                LEFT JOIN sessions s ON s.id = a.session_id
                LEFT JOIN classes c ON c.id = s.class_id
                ORDER BY a.recorded_at DESC
            `;
      params = [];
    }

    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (error) {
    console.error("Records fetch error:", error);
    res.status(500).json({ error: "Failed to fetch records" });
  }
});

// Notification system
class NotificationSystem {
  constructor(io) {
    this.io = io;
    this.connectedUsers = new Map();
    this.setupSocketHandlers();
  }

  setupSocketHandlers() {
    this.io.on("connection", (socket) => {
      console.log("User connected:", socket.id);

      socket.on("authenticate", (data) => {
        this.connectedUsers.set(socket.id, {
          teacherId: data.teacherId,
          role: data.role,
          socket: socket,
        });
        console.log(`Teacher ${data.teacherId} authenticated`);
      });

      socket.on("disconnect", () => {
        this.connectedUsers.delete(socket.id);
        console.log("User disconnected:", socket.id);
      });
    });
  }

  broadcastNotification(notification) {
    this.io.emit("notification", notification);
  }

  sendToUser(teacherId, notification) {
    for (let [socketId, userData] of this.connectedUsers) {
      if (userData.teacherId === teacherId) {
        userData.socket.emit("notification", notification);
        break;
      }
    }
  }

  sendToRole(role, notification) {
    for (let [socketId, userData] of this.connectedUsers) {
      if (userData.role === role) {
        userData.socket.emit("notification", notification);
      }
    }
  }
}

let notificationSystem;

// Notifications API endpoints
app.get("/notifications/:teacherId", async (req, res) => {
  try {
    const teacherId = req.params.teacherId;
    // For now, return dummy notifications. In a full implementation, these would be stored in DB
    const notifications = [
      {
        id: 1,
        type: "info",
        title: "Welcome to Yes Sir!",
        message: "Your attendance management system is ready to use.",
        timestamp: new Date().toISOString(),
        read: false,
      },
    ];
    res.json(notifications);
  } catch (error) {
    console.error("Notifications fetch error:", error);
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

app.put("/notifications/:id/read", async (req, res) => {
  try {
    const notificationId = req.params.id;
    // Mark notification as read (would be stored in DB in full implementation)
    res.json({ success: true });
  } catch (error) {
    console.error("Notification update error:", error);
    res.status(500).json({ error: "Failed to update notification" });
  }
});

app.get("/system/status", async (req, res) => {
  try {
    const [students] = await db.execute(
      "SELECT COUNT(*) as count FROM students"
    );
    const [sessions] = await db.execute(
      "SELECT COUNT(*) as count FROM sessions WHERE DATE(created_at) = CURDATE()"
    );
    const [teachers] = await db.execute(
      "SELECT COUNT(*) as count FROM teachers"
    );

    res.json({
      status: "online",
      uptime: process.uptime(),
      totalStudents: students[0].count,
      todaySessions: sessions[0].count,
      totalTeachers: teachers[0].count,
      lastChecked: new Date().toISOString(),
    });
  } catch (error) {
    console.error("System status error:", error);
    res.status(500).json({ error: "Failed to get system status" });
  }
});

// Helper function to send notifications
function sendNotification(
  type,
  title,
  message,
  targetType = "all",
  target = null
) {
  const notification = {
    id: Date.now() + Math.random(),
    type, // success, info, warning, error
    title,
    message,
    timestamp: new Date().toISOString(),
    read: false,
  };

  if (notificationSystem) {
    switch (targetType) {
      case "user":
        notificationSystem.sendToUser(target, notification);
        break;
      case "role":
        notificationSystem.sendToRole(target, notification);
        break;
      default:
        notificationSystem.broadcastNotification(notification);
    }
  }

  return notification;
}

// Initialize database and start server
initializeDatabase()
  .then(() => {
    const PORT = process.env.PORT || 3000;

    // Initialize notification system
    notificationSystem = new NotificationSystem(io);

    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(
        `Database: MySQL (${dbConfig.host}:${dbConfig.port}/${dbConfig.database})`
      );
      console.log("🔔 Real-time notifications enabled");
    });
  })
  .catch((error) => {
    console.error("Failed to initialize application:", error);
    process.exit(1);
  });
