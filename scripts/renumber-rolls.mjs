// scripts/renumber-rolls.mjs
// One-time migration: renumber all students to roll 1,2,3... per class (ordered by id)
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

const conn = await db.getConnection();
try {
    await conn.beginTransaction();

    // Disable the unique constraint temporarily by using a large offset
    const [allStudents] = await conn.execute(
        'SELECT id, class_id, name, roll_number FROM students ORDER BY class_id, id'
    );

    // Group by class
    const byClass = {};
    for (const s of allStudents) {
        (byClass[s.class_id] = byClass[s.class_id] || []).push(s);
    }

    // Step 1: set all roll_numbers to a large unique value (id + 100000) to avoid conflicts
    for (const s of allStudents) {
        await conn.execute('UPDATE students SET roll_number = ? WHERE id = ?', [s.id + 100000, s.id]);
    }

    // Step 2: assign sequential 1,2,3... per class
    for (const [classId, students] of Object.entries(byClass)) {
        let roll = 1;
        for (const s of students) {
            await conn.execute('UPDATE students SET roll_number = ? WHERE id = ?', [roll, s.id]);
            console.log(`Class ${classId}: student "${s.name}" (id=${s.id}) → roll ${roll}`);
            roll++;
        }
    }

    await conn.commit();
    console.log('\n✅ Roll numbers renumbered successfully!');
} catch (e) {
    await conn.rollback();
    console.error('❌ Migration failed:', e.message);
} finally {
    conn.release();
    await db.end();
}
