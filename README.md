# 🎓 Voice Attendance App

A comprehensive voice-based attendance management system powered by Google Gemini AI for accurate speech recognition and transcription.

![Voice Attendance App](https://img.shields.io/badge/AI-Gemini%202.5%20Pro-blue) ![Database](https://img.shields.io/badge/Database-MySQL-orange) ![License](https://img.shields.io/badge/License-MIT-green)

## ✨ Features

### 🎤 Voice-Powered Attendance
- **Gemini AI Integration**: Uses Google Gemini 2.5 Pro for superior speech-to-text transcription
- **Smart Roll Number Detection**: Automatically extracts student roll numbers from audio
- **Multiple Audio Formats**: Supports WAV, MP3, MP4, OGG, and FLAC files
- **Intelligent Parsing**: Recognizes attendance status (present/absent) from natural speech

### 🗄️ Database Support
- **MySQL**: Primary database with connection pooling
- **SQLite**: Lightweight option for development
- **Docker Ready**: Complete containerization with database services

### 👥 User Management
- **Teacher Portal**: Comprehensive class and student management
- **Admin Dashboard**: System administration and analytics
- **Role-Based Access**: Secure authentication with different permission levels
- **Profile Management**: User settings and preferences

### 📊 Analytics & Reporting
- **Real-time Dashboard**: Live attendance statistics
- **Visual Charts**: Daily, weekly, and monthly attendance trends
- **Export Options**: CSV and PDF report generation
- **Performance Tracking**: Student attendance patterns and insights

## 🚀 Quick Start

### Prerequisites
- Node.js 16 or higher
- MySQL 8.0+
- Google Gemini API key

### 1. Clone and Install
```bash
git clone https://github.com/CodewithSaurjyadipta/voice-attendance-app.git
cd voice-attendance-app
npm install
```

### 2. Get Gemini API Key
1. Visit https://aistudio.google.com/app/apikey  
2. Sign in with your Google account  
3. Create a new API key  
4. Copy the generated key

### 3. Environment Setup
```bash
cp .env.example .env
```

Edit `.env` file:
```env
GEMINI_API_KEY=your_gemini_api_key_here
DB_HOST=localhost
DB_PORT=3306
DB_NAME=voice_attendance
DB_USER=your_db_user
DB_PASSWORD=your_db_password
```

### 4. Database Setup

**Option A: MySQL (Recommended)**
```bash
# Create database and user
mysql -u root -p
CREATE DATABASE voice_attendance;
CREATE USER 'voiceuser'@'localhost' IDENTIFIED BY 'voicepass123';
GRANT ALL PRIVILEGES ON voice_attendance.* TO 'voiceuser'@'localhost';

# Start application
npm start
```

**Option B: Docker Compose**
```bash
docker-compose up -d
```

### 5. Access Application
- **Main App**: http://localhost:3000
- **Admin Login**: admin / admin123
- **Teacher Login**: teacher1 / demo123

## 🔧 Configuration

### Audio Processing Settings
The app uses Google Gemini AI for speech processing with these capabilities:
- Automatic language detection
- Context-aware transcription
- Roll number extraction with intelligent parsing
- Support for natural speech patterns

### Database Configuration
```env
# MySQL (Default)
DB_TYPE=mysql
DB_HOST=localhost
DB_PORT=3306
```

## 📱 Usage

### Recording Attendance
1. **Login** as teacher or admin  
2. **Select Class** from your assigned classes  
3. **Create Session** with session name and date  
4. **Record Audio** or upload audio file  
5. **Review Results** - Gemini AI will parse attendance automatically  
6. **Save Attendance** to database

### Managing Students
- Add students manually or import from Excel
- Assign students to classes
- Track individual attendance history
- Generate performance reports

### Analytics Dashboard
- View real-time attendance statistics
- Monitor class performance trends
- Export attendance reports
- Track teacher and class efficiency

## 🏗️ Architecture

### Technology Stack
- **Backend**: Node.js + Express.js
- **Database**: MySQL
- **AI Engine**: Google Gemini 2.5 Pro API
- **Frontend**: Vanilla JavaScript + CSS3
- **Containerization**: Docker + Docker Compose

### API Integration
```javascript
// Gemini AI Configuration
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });
```

## 🔄 Migration from Other Systems

### From OpenAI-based Systems
This app is designed to use Google Gemini AI instead of OpenAI services:
- **Better Performance**: Gemini 2.5 Pro offers superior speech recognition
- **Cost Effective**: No token-based pricing concerns
- **Higher Accuracy**: Better understanding of educational contexts
- **Multi-format Support**: Native support for various audio formats

## 🚀 Deployment

### Production Deployment
```bash
# Build and deploy
npm run build
NODE_ENV=production npm start
```

### Docker Production
```bash
docker-compose up -d
```

### Cloud Platforms
- **Fly.io**: Global edge deployment
- **Digital Ocean**: Droplet deployment with managed database

## 🤝 Contributing

1. Fork the repository  
2. Create feature branch (`git checkout -b feature/amazing-feature`)  
3. Commit changes (`git commit -m 'Add amazing feature'`)  
4. Push to branch (`git push origin feature/amazing-feature`)  
5. Open Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Documentation**: Check `/docs` folder for detailed guides
- **Issues**: Report bugs via GitHub Issues
- **Setup Help**: See `GEMINI_SETUP.md` for API configuration
- **Deployment**: Check `DEPLOY.md` for hosting instructions

## 🌟 Acknowledgments

- Google Gemini AI for advanced speech recognition
- Express.js community for robust web framework
- MySQL team for reliable database solutions

---

**Made with ❤️ for educational institutions worldwide**
