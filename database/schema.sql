-- Voice Attendance System - MySQL Database Schema

-- Create database
CREATE DATABASE IF NOT EXISTS voice_attendance;
USE voice_attendance;

-- Teachers table
CREATE TABLE IF NOT EXISTS teachers (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    department VARCHAR(255),
    subject VARCHAR(255),
    role ENUM('teacher', 'admin') DEFAULT 'teacher',
    password VARCHAR(255) NOT NULL,
    profile_image TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_role (role),
    INDEX idx_department (department)
);

-- Classes table
CREATE TABLE IF NOT EXISTS classes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    teacher_id VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL,
    INDEX idx_teacher (teacher_id)
);

-- Students table
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    roll_number INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    class_id INT NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
    UNIQUE KEY unique_roll_class (roll_number, class_id),
    INDEX idx_class (class_id),
    INDEX idx_roll (roll_number)
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL,
    teacher_id VARCHAR(50),
    name VARCHAR(255),
    room_number VARCHAR(50),
    session_date DATE DEFAULT (CURDATE()),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL,
    INDEX idx_class_date (class_id, session_date),
    INDEX idx_teacher (teacher_id),
    INDEX idx_date (session_date)
);

-- Attendance table
CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    student_id INT,
    roll_number INT NOT NULL,
    status ENUM('present', 'absent') NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
    UNIQUE KEY unique_session_roll (session_id, roll_number),
    INDEX idx_session (session_id),
    INDEX idx_student (student_id),
    INDEX idx_status (status),
    INDEX idx_recorded (recorded_at)
);

-- Audio files table for storing transcription data
CREATE TABLE IF NOT EXISTS audio_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    filename VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size INT,
    duration INT,
    transcript TEXT,
    processing_status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    INDEX idx_session (session_id),
    INDEX idx_status (processing_status),
    INDEX idx_uploaded (uploaded_at)
);

-- Insert initial data

-- Teachers
INSERT IGNORE INTO teachers (id, name, email, phone, department, subject, role, password) VALUES
('admin', 'System Administrator', 'admin@school.edu', '+1-555-0001', 'Administration', 'System Management', 'admin', 'admin123'),
('teacher1', 'Demo Teacher', 'demo.teacher@school.edu', '+1-555-0100', 'Mathematics', 'Algebra & Calculus', 'teacher', 'demo123'),
('teacher2', 'Sarah Johnson', 'sarah.johnson@school.edu', '+1-555-0200', 'Computer Science', 'Programming & Algorithms', 'teacher', 'sarah123'),
('teacher3', 'Michael Davis', 'michael.davis@school.edu', '+1-555-0300', 'Physics', 'Mechanics & Thermodynamics', 'teacher', 'michael123'),
('teacher4', 'Emily Wilson', 'emily.wilson@school.edu', '+1-555-0400', 'Chemistry', 'Organic Chemistry', 'teacher', 'emily123');

-- Classes
INSERT IGNORE INTO classes (id, name, description, teacher_id) VALUES
(1, 'Math 101', 'Introduction to Algebra', 'teacher1'),
(2, 'CS 201', 'Data Structures and Algorithms', 'teacher2'),
(3, 'Physics 101', 'Classical Mechanics', 'teacher3'),
(4, 'Chemistry 101', 'General Chemistry', 'teacher4'),
(5, 'Math 201', 'Advanced Calculus', 'teacher1');

-- Students
INSERT IGNORE INTO students (roll_number, name, class_id, email) VALUES
-- Math 101 students
(1, 'John Smith', 1, 'john.smith@student.edu'),
(2, 'Emma Johnson', 1, 'emma.johnson@student.edu'),
(3, 'Michael Brown', 1, 'michael.brown@student.edu'),
(4, 'Sarah Davis', 1, 'sarah.davis@student.edu'),
(5, 'James Wilson', 1, 'james.wilson@student.edu'),
(6, 'Lisa Anderson', 1, 'lisa.anderson@student.edu'),
(7, 'David Garcia', 1, 'david.garcia@student.edu'),
(8, 'Maria Rodriguez', 1, 'maria.rodriguez@student.edu'),
(9, 'Robert Martinez', 1, 'robert.martinez@student.edu'),
(10, 'Jennifer Taylor', 1, 'jennifer.taylor@student.edu'),

-- CS 201 students
(1, 'Alex Thompson', 2, 'alex.thompson@student.edu'),
(2, 'Jessica Lee', 2, 'jessica.lee@student.edu'),
(3, 'Daniel Kim', 2, 'daniel.kim@student.edu'),
(4, 'Ashley White', 2, 'ashley.white@student.edu'),
(5, 'Christopher Hall', 2, 'christopher.hall@student.edu'),
(6, 'Amanda Clark', 2, 'amanda.clark@student.edu'),
(7, 'Matthew Lewis', 2, 'matthew.lewis@student.edu'),
(8, 'Samantha Walker', 2, 'samantha.walker@student.edu'),
(9, 'Andrew Young', 2, 'andrew.young@student.edu'),
(10, 'Nicole Allen', 2, 'nicole.allen@student.edu'),

-- Physics 101 students
(1, 'Kevin Wright', 3, 'kevin.wright@student.edu'),
(2, 'Rachel Green', 3, 'rachel.green@student.edu'),
(3, 'Brandon Scott', 3, 'brandon.scott@student.edu'),
(4, 'Megan Adams', 3, 'megan.adams@student.edu'),
(5, 'Tyler Baker', 3, 'tyler.baker@student.edu'),
(6, 'Hannah Nelson', 3, 'hannah.nelson@student.edu'),
(7, 'Justin Carter', 3, 'justin.carter@student.edu'),
(8, 'Brittany Mitchell', 3, 'brittany.mitchell@student.edu'),
(9, 'Ryan Perez', 3, 'ryan.perez@student.edu'),
(10, 'Stephanie Roberts', 3, 'stephanie.roberts@student.edu'),

-- Chemistry 101 students
(1, 'Nathan Turner', 4, 'nathan.turner@student.edu'),
(2, 'Lauren Phillips', 4, 'lauren.phillips@student.edu'),
(3, 'Jacob Campbell', 4, 'jacob.campbell@student.edu'),
(4, 'Kayla Parker', 4, 'kayla.parker@student.edu'),
(5, 'Ethan Evans', 4, 'ethan.evans@student.edu'),
(6, 'Olivia Edwards', 4, 'olivia.edwards@student.edu'),
(7, 'Mason Collins', 4, 'mason.collins@student.edu'),
(8, 'Chloe Stewart', 4, 'chloe.stewart@student.edu'),
(9, 'Logan Sanchez', 4, 'logan.sanchez@student.edu'),
(10, 'Grace Morris', 4, 'grace.morris@student.edu'),

-- Math 201 students
(1, 'Connor Rogers', 5, 'connor.rogers@student.edu'),
(2, 'Abigail Reed', 5, 'abigail.reed@student.edu'),
(3, 'Lucas Cook', 5, 'lucas.cook@student.edu'),
(4, 'Madison Bell', 5, 'madison.bell@student.edu'),
(5, 'Hunter Murphy', 5, 'hunter.murphy@student.edu');

-- Create indexes for better performance
CREATE INDEX idx_teachers_email ON teachers(email);
CREATE INDEX idx_students_email ON students(email);
CREATE INDEX idx_sessions_date_class ON sessions(session_date, class_id);
CREATE INDEX idx_attendance_date ON attendance(recorded_at);

-- Create a view for easy attendance reporting
CREATE OR REPLACE VIEW attendance_report AS
SELECT 
    s.id as session_id,
    s.name as session_name,
    s.session_date,
    s.room_number,
    c.name as class_name,
    t.name as teacher_name,
    st.roll_number,
    st.name as student_name,
    a.status,
    a.recorded_at
FROM sessions s
JOIN classes c ON s.class_id = c.id
LEFT JOIN teachers t ON s.teacher_id = t.id
LEFT JOIN attendance a ON s.id = a.session_id
LEFT JOIN students st ON a.student_id = st.id
ORDER BY s.session_date DESC, s.id, st.roll_number;

-- Create a view for student performance analytics
CREATE OR REPLACE VIEW student_performance AS
SELECT 
    st.id as student_id,
    st.roll_number,
    st.name as student_name,
    st.email as student_email,
    c.id as class_id,
    c.name as class_name,
    COUNT(DISTINCT s.id) as total_sessions,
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
    END as performance_status
FROM students st
JOIN classes c ON st.class_id = c.id
LEFT JOIN sessions s ON c.id = s.class_id
LEFT JOIN attendance a ON s.id = a.session_id AND st.id = a.student_id
GROUP BY st.id, st.roll_number, st.name, st.email, c.id, c.name;

COMMIT;
