// scripts/seed-students.mjs
// Seeds 6 sample students per unique program+semester combo if fewer than 3 exist.
// Also creates a "class" record per combo (if none exists) and links students to it.
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const db = await mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'voiceuser',
    password: process.env.DB_PASSWORD || 'voicepass123',
    database: process.env.DB_NAME || 'voice_attendance',
});

// ── Sample names pool ─────────────────────────────────────────────────────────
const FIRST = ['Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Bhavya', 'Chirag', 'Deepika',
    'Dev', 'Diya', 'Gaurav', 'Ishaan', 'Kavya', 'Kriti', 'Lakshmi', 'Meera', 'Mihir', 'Neel',
    'Neha', 'Parth', 'Pooja', 'Priya', 'Rahul', 'Riya', 'Rohan', 'Sahil', 'Sanya', 'Shivansh',
    'Sneha', 'Sonal', 'Tanvi', 'Varun', 'Vihaan', 'Yash', 'Zara'];
const LAST = ['Agarwal', 'Bansal', 'Bose', 'Chauhan', 'Chawla', 'Chatterjee', 'Das', 'Desai',
    'Ghosh', 'Gupta', 'Iyer', 'Jain', 'Joshi', 'Kaur', 'Kapoor', 'Kumar', 'Mehta', 'Mishra',
    'Nair', 'Pandey', 'Patel', 'Rao', 'Reddy', 'Sharma', 'Singh', 'Srivastava', 'Verma', 'Yadav'];

function randomName(seed) {
    const fi = seed % FIRST.length;
    const li = Math.floor(seed / FIRST.length) % LAST.length;
    return `${FIRST[fi]} ${LAST[li]}`;
}

const conn = await db.getConnection();
try {
    await conn.beginTransaction();

    // Get all unique program+semester combos that have courses
    const [combos] = await conn.execute(`
    SELECT DISTINCT co.program_id, co.semester, p.name as program_name,
                    d.id as dept_id, d.name as dept_name
    FROM courses co
    JOIN programs p ON p.id = co.program_id
    JOIN departments d ON d.id = p.department_id
    ORDER BY co.program_id, co.semester
  `);

    let totalAdded = 0;

    for (const combo of combos) {
        const { program_id, semester, program_name, dept_id, dept_name } = combo;

        // Check existing student count for this program+semester
        const [[{ cnt }]] = await conn.execute(
            'SELECT COUNT(*) as cnt FROM students WHERE program_id = ? AND semester = ?',
            [program_id, semester]
        );

        if (cnt >= 3) {
            console.log(`  ✓ ${dept_name} / ${program_name} / Sem ${semester}: already has ${cnt} students`);
            continue;
        }

        // Find or create a class for this program+semester
        const className = `${dept_name} • ${program_name} • Sem ${semester}`;
        let [[existingClass]] = await conn.execute(
            'SELECT id FROM classes WHERE name = ?', [className]
        );
        let classId;
        if (existingClass) {
            classId = existingClass.id;
        } else {
            const [ins] = await conn.execute('INSERT INTO classes (name) VALUES (?)', [className]);
            classId = ins.insertId;
            console.log(`  + Created class "${className}" (id=${classId})`);
        }

        // Determine next roll number (by class to avoid unique constraint violation)
        const [[{ maxRoll }]] = await conn.execute(
            'SELECT COALESCE(MAX(roll_number), 0) as maxRoll FROM students WHERE class_id = ?',
            [classId]
        );
        // Use a temporary high offset to avoid conflicts, then renumber at end
        let roll = maxRoll + 1;

        // Add 6 students
        const needed = 6;
        let seed = program_id * 100 + semester * 10 + roll;
        for (let i = 0; i < needed; i++) {
            const name = randomName(seed++);
            await conn.execute(
                `INSERT INTO students (roll_number, name, class_id, department_id, program_id, semester)
         VALUES (?, ?, ?, ?, ?, ?)`,
                [roll, name, classId, dept_id, program_id, semester]
            );
            console.log(`    Roll ${roll}: ${name}`);
            roll++;
            totalAdded++;
        }
        console.log(`  ✓ Seeded ${needed} students for ${dept_name} / ${program_name} / Sem ${semester}`);
    }

    await conn.commit();
    console.log(`\n✅ Done! Added ${totalAdded} students total.`);
} catch (e) {
    await conn.rollback();
    console.error('❌ Seeding failed:', e.message);
} finally {
    conn.release();
    await db.end();
}
