# Voice Attendance App - Web Deployment Guide

Your Voice Attendance App is ready for web deployment. This guide covers reliable MySQL-only deployment paths.

## 🚀 Quick Deployment Options

### Option 1: Render

1. Push to GitHub
   ```bash
   git add .
   git commit -m "Deploy: Voice Attendance App"
   git remote add origin https://github.com/yourname/voice-attendance-app.git
   git push -u origin main
   ```

2. Deploy on Render:
   - Visit https://render.com
   - Sign up with GitHub and click “New +” → “Web Service”
   - Connect your GitHub repo
   - Configure:
     - Runtime: Docker
     - Port: 3000
     - Environment Variables:
       - `GEMINI_API_KEY`: your_key_here
       - `NODE_ENV`: production
     - Create a Managed MySQL instance or point to your own MySQL host
   - Update the service’s environment with your MySQL connection variables:
     - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

3. Your app will be live at: `https://your-app-name.onrender.com`

### Option 2: Fly.io (with MySQL)

1. Install Fly CLI and initialize:
   ```bash
   flyctl auth signup
   flyctl launch --now
   # Follow prompts, select region
   ```

2. Set secrets:
   ```bash
   flyctl secrets set GEMINI_API_KEY={{GEMINI_API_KEY}}
   flyctl secrets set DB_HOST={{DB_HOST}}
   flyctl secrets set DB_PORT=3306
   flyctl secrets set DB_NAME=voice_attendance
   flyctl secrets set DB_USER=voiceuser
   flyctl secrets set DB_PASSWORD={{DB_PASSWORD}}
   ```

3. Deploy:
   ```bash
   flyctl deploy
   ```

### Option 3: Local with Docker + ngrok (Instant share)

1. Start the app with Docker:
   ```bash
   ./deploy.sh
   # Choose "N" for HTTP (local deployment)
   ```

2. Share via ngrok:
   ```bash
   brew install ngrok/ngrok/ngrok
   ngrok http 3000
   ```
3. Access via the ngrok URL (e.g., `https://abc123.ngrok-free.app`)

## 🔧 Environment Setup

The app needs these environment variables:

```env
GEMINI_API_KEY={{GEMINI_API_KEY}}
NODE_ENV=production
PORT=3000

# MySQL
DB_HOST=your_mysql_host
DB_PORT=3306
DB_NAME=voice_attendance
DB_USER=voiceuser
DB_PASSWORD=voicepass123
```

## 📱 Default Login Credentials

- Admin: `admin` / `admin123`
- Demo Teacher: `teacher1` / `demo123`

## ✅ What Works on Web

- Voice attendance recording
- Student/class management
- Attendance reports
- Admin dashboard
- Teacher profiles
- Session history
- Database management via phpMyAdmin (if enabled)

Additional:
- HTTPS (platform dependent)
- Mobile responsive UI
- Production-ready Docker setup

## 🔍 Monitoring

1. Visit your web URL
2. Login with `admin`/`admin123`
3. Create a test session
4. Upload a voice file for attendance

Troubleshooting:
- Check platform logs
- Verify environment variables
- Confirm MySQL connectivity and credentials
