# Setting up Gemini API for Voice Attendance App

## Getting Your Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account (the one with Gemini Pro subscription)
3. Click "Create API Key" or "Get API Key"
4. Copy the generated API key

## Setting up the Environment

1. Open the `.env` file in this directory
2. Replace `your_gemini_api_key_here` with your actual Gemini API key:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
3. Save the file

## Running the Application

```bash
npm start
```

The app will now use Gemini 2.5 Pro instead of OpenAI Whisper for speech-to-text transcription.

## Supported Audio Formats

The app automatically detects and supports:
- WAV files
- MP3/MPEG files  
- MP4 audio files
- OGG files
- FLAC files

## Benefits of Using Gemini

- ✅ You already have a Pro subscription
- ✅ No quota issues like with OpenAI
- ✅ High-quality speech recognition
- ✅ Better understanding of context and instructions
- ✅ Supports multiple audio formats
