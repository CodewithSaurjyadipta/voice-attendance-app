import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

async function seedHistorical() {
    const db = mysql.createPool({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "voice_attendance",
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
    });

    try {
        console.log("Starting historical seed...");
        // Clear old data for class 13
        await db.execute("DELETE FROM attendance WHERE session_id IN (SELECT id FROM sessions WHERE class_id = 13)");
        await db.execute("DELETE FROM sessions WHERE class_id = 13");
        console.log("Old sessions cleared.");

        // The 5 students in class 13
        const students = [
            { id: 1, baseRate: 0.95 },   // Arjun
            { id: 2, baseRate: 0.85 },   // Priya
            { id: 3, baseRate: 0.70 },   // Rohit
            { id: 4, baseRate: 0.45 },   // Sneha
            { id: 5, baseRate: 0.80 },   // Vikram
        ];

        // Generate 30 days of sessions backwards from today
        for (let i = 29; i >= 0; i--) {
            // 1 session per day
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().slice(0, 19).replace("T", " ");

            const [sRes] = await db.execute(
                "INSERT INTO sessions (class_id, teacher_id, created_at) VALUES (?, ?, ?)",
                [13, 'teacher1', dateStr]
            );
            const sessionId = sRes.insertId;

            // Seed attendance for this session based on each student's baseRate
            for (const st of students) {
                // slight randomness (+/- 10%)
                const randomFactor = (Math.random() * 0.2) - 0.1;
                const actualRate = st.baseRate + randomFactor;
                const status = Math.random() < actualRate ? 'present' : 'absent';

                // Wait, schema requires roll_number
                const [studentInfo] = await db.execute("SELECT roll_number FROM students WHERE id = ?", [st.id]);
                const roll = studentInfo[0].roll_number;

                await db.execute(
                    "INSERT INTO attendance (session_id, student_id, roll_number, status, recorded_at) VALUES (?, ?, ?, ?, ?)",
                    [sessionId, st.id, roll, status, dateStr]
                );
            }
        }

        console.log("Successfully inserted 30 days of historical attendance data!");
    } catch (err) {
        console.error("Seed error:", err);
    } finally {
        db.end();
    }
}

seedHistorical();
