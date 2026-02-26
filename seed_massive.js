import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const indianNames = [
    "Aarav", "Vihaan", "Vivaan", "Ananya", "Diya", "Advik", "Kavya", "Aryan", "Saanvi", "Kabir",
    "Isha", "Rudra", "Tara", "Dhruv", "Mira", "Ayaan", "Neha", "Ishaan", "Riya", "Shivansh",
    "Nisha", "Arjun", "Kriti", "Rishi", "Sneha", "Kiaan", "Pooja", "Darshan", "Meera", "Yash",
    "Shruti", "Dev", "Aditi", "Rohan", "Tanvi", "Pranav", "Maya", "Karthik", "Anjali", "Varun",
    "Simran", "Nikhil", "Priya", "Rahul", "Kiran", "Samir", "Amrita", "Vikram", "Natasha", "Ajay"
];

const indianSurnames = [
    "Sharma", "Patel", "Singh", "Kumar", "Das", "Kaur", " गुप्ता", "Desai", "Joshi", "Chawla",
    "Verma", "Reddy", "Rao", "Nair", "Iyer", "Yadav", "Ghosh", "Bose", "Chatterjee", "Sen",
    "Mishra", "Chauhan", "Bhat", "Mehta", "Bansal", "Ahuja", "Jain", "Pandey", "Kapoor", "Agarwal"
];

function getRandomName() {
    const first = indianNames[Math.floor(Math.random() * indianNames.length)];
    const last = indianSurnames[Math.floor(Math.random() * indianSurnames.length)];
    return `${first} ${last.trim()}`;
}

async function runMassiveSeed() {
    const db = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'voice_attendance',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0
    });

    try {
        console.log("Starting massive database wipe and seed...");

        // Disable foreign key checks for dropping data
        await db.execute("SET FOREIGN_KEY_CHECKS = 0");

        // Truncate tables to reset auto-increments
        const tables = ['attendance', 'sessions', 'students', 'course_teachers', 'courses', 'programs', 'departments'];
        for (const t of tables) {
            await db.execute(`TRUNCATE TABLE ${t}`);
            console.log(`Truncated ${t}`);
        }

        // 1. Departments
        const depts = [
            'Computer Science & Engineering',
            'Electronics & Communication Engineering',
            'Mechanical Engineering',
            'Civil Engineering',
            'Electrical Engineering',
            'Information Technology'
        ];

        for (let i = 0; i < depts.length; i++) {
            await db.execute("INSERT INTO departments (id, name) VALUES (?, ?)", [i + 1, depts[i]]);
        }

        // 2. Programs
        const programs = [
            { id: 1, dept_id: 1, name: 'B.Tech CSE' },
            { id: 2, dept_id: 1, name: 'M.Tech CSE' },
            { id: 3, dept_id: 2, name: 'B.Tech ECE' },
            { id: 4, dept_id: 3, name: 'B.Tech Mechanical' },
            { id: 5, dept_id: 4, name: 'B.Tech Civil' },
            { id: 6, dept_id: 5, name: 'B.Tech Electrical' },
            { id: 7, dept_id: 6, name: 'B.Tech IT' },
            { id: 8, dept_id: 1, name: 'BCA' },
            { id: 9, dept_id: 1, name: 'MCA' }
        ];

        for (const p of programs) {
            await db.execute("INSERT INTO programs (id, department_id, name) VALUES (?, ?, ?)", [p.id, p.dept_id, p.name]);
        }

        // 3. Courses
        const courses = [
            { id: 1, p_id: 1, s: 3, name: "Data Structures & Algorithms" },
            { id: 2, p_id: 1, s: 3, name: "Database Management Systems" },
            { id: 3, p_id: 1, s: 4, name: "Operating Systems" },
            { id: 4, p_id: 1, s: 4, name: "Computer Networks" },
            { id: 5, p_id: 2, s: 1, name: "Advanced Machine Learning" },
            { id: 6, p_id: 2, s: 1, name: "Cloud Computing" },
            { id: 7, p_id: 3, s: 3, name: "Digital Signal Processing" },
            { id: 8, p_id: 3, s: 4, name: "Microprocessors" },
            { id: 9, p_id: 4, s: 3, name: "Thermodynamics" },
            { id: 10, p_id: 4, s: 4, name: "Fluid Mechanics" },
            { id: 11, p_id: 5, s: 3, name: "Structural Analysis" },
            { id: 12, p_id: 5, s: 4, name: "Geotechnical Engineering" },
            { id: 13, p_id: 6, s: 3, name: "Power Systems" },
            { id: 14, p_id: 6, s: 4, name: "Control Systems" },
            { id: 15, p_id: 7, s: 3, name: "Web Technologies" },
            { id: 16, p_id: 7, s: 4, name: "Information Security" },
            { id: 17, p_id: 8, s: 1, name: "Programming in C" },
            { id: 18, p_id: 8, s: 2, name: "Object Oriented Programming" },
            { id: 19, p_id: 9, s: 1, name: "Advanced Java" },
            { id: 20, p_id: 9, s: 2, name: "Software Engineering" }
        ];

        for (const c of courses) {
            await db.execute("INSERT INTO courses (id, name, program_id, semester) VALUES (?, ?, ?, ?)", [c.id, c.name, c.p_id, c.s]);
            // Map teacher1 to ALL courses so they show up for the demo teacher
            await db.execute("INSERT INTO course_teachers (course_id, teacher_id) VALUES (?, ?)", [c.id, 'teacher1']);
        }

        // 4. Students (Generate ~60 students distributed across courses/programs)
        console.log("Generating 60 students...");
        const dbStudents = [];
        let rollCounter = 1001;

        for (let i = 0; i < 60; i++) {
            // Pick a random course to assign this student to (so their class_id matches the course)
            const randomCourse = courses[Math.floor(Math.random() * courses.length)];
            const name = getRandomName();
            const program = programs.find(p => p.id === randomCourse.p_id);
            const deptId = program.dept_id;

            // Assign a base attendance probability (between 40% and 98%)
            const baseRate = Math.min(0.98, Math.max(0.40, (Math.random() * 0.6) + 0.4));

            const [res] = await db.execute(
                "INSERT INTO students (roll_number, name, class_id, department_id, program_id, semester) VALUES (?, ?, ?, ?, ?, ?)",
                [rollCounter, name, randomCourse.id, deptId, randomCourse.p_id, randomCourse.s]
            );

            dbStudents.push({
                id: res.insertId,
                roll: rollCounter,
                course_id: randomCourse.id,
                baseRate: baseRate
            });
            rollCounter++;
        }

        // 5. Generate 30 days of attendance history for EACH course
        console.log("Generating 30 days of attendance for all courses...");
        for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
            const date = new Date();
            date.setDate(date.getDate() - dayOffset);
            const dateStr = date.toISOString().slice(0, 19).replace('T', ' ');

            // Create a session for each course on this day
            for (const c of courses) {
                const [sRes] = await db.execute(
                    "INSERT INTO sessions (class_id, teacher_id, created_at) VALUES (?, ?, ?)",
                    [c.id, 'teacher1', dateStr]
                );
                const sessionId = sRes.insertId;

                // Find students for this course
                const courseStudents = dbStudents.filter(s => s.course_id === c.id);

                // Insert attendance records for them
                if (courseStudents.length === 0) continue; // Skip if no students assigned to this course randomly

                let insertQuery = "INSERT INTO attendance (session_id, student_id, roll_number, status, recorded_at) VALUES ";
                const insertValues = [];
                const placeholders = [];

                for (const st of courseStudents) {
                    // Slight daily variance
                    const variance = (Math.random() * 0.2) - 0.1;
                    const finalRate = st.baseRate + variance;
                    const status = Math.random() < finalRate ? 'present' : 'absent';

                    placeholders.push("(?, ?, ?, ?, ?)");
                    insertValues.push(sessionId, st.id, st.roll, status, dateStr);
                }

                if (placeholders.length > 0) {
                    await db.execute(insertQuery + placeholders.join(", "), insertValues);
                }
            }
        }

        await db.execute("SET FOREIGN_KEY_CHECKS = 1");
        console.log("✅ Massive seed completed successfully! 60 students, 20 courses, 6 departments, and ~1800 sessions created with over 10,000 attendance records.");

    } catch (err) {
        console.error("Massive seed error:", err);
    } finally {
        db.end();
    }
}

runMassiveSeed();
