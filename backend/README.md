# Tradcat Backend

A real-time audio transcription service using the Gladia API.

## Overview

This Flask application provides real-time audio transcription capabilities by connecting to the Gladia API. It streams audio from the user's microphone to the API and returns transcriptions and translations in real-time.

## Prerequisites

- Python 3.8 or higher
- Pip package manager

## Setup Instructions

1. **Clone the repository:**
   ```bash
   git clone https://github.com/devvazquez/tradcat-backend.git
   cd tradcat-backend
   ```

2. **Create a virtual environment (recommended):**
   ```bash
   python -m venv venv
   ```

3. **Activate the virtual environment:**
   
   On Windows:
   ```bash
   venv\Scripts\activate
   ```
   
   On macOS/Linux:
   ```bash
   source venv/bin/activate
   ```

4. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

5. **Set up environment variables:**
   
   Create a `.env` file in the root directory with your Gladia API key:
   ```
   GLADIA_API_KEY=your_gladia_api_key_here
   ```

6. **Run the application:**
   ```bash
   python main.py
   ```

   The server will start on `http://localhost:5000`.

## Usage

### Start Recording
Send a GET request to `/start` to begin audio recording and streaming:
```
http://localhost:5000/start
```

This endpoint returns a Server-Sent Events stream with real-time transcriptions and translations.

### Stop Recording
Send a GET request to `/stop` to end audio recording:
```
http://localhost:5000/stop
```

## Testing

A test script is provided to verify the functionality:
```bash
python test.py
```

## Dependencies

All project dependencies are listed in `requirements.txt`. The main dependencies include:
- Flask: Web framework
- requests: HTTP library
- python-dotenv: Environment variable management
- websockets: WebSocket client functionality
- pyaudio: Audio I/O library
- asyncio: Asynchronous programming library

## Project Structure

- `main.py`: Main Flask application with audio streaming functionality
- `test.py`: Test script for verifying the transcription stream
- `requirements.txt`: Python dependencies
- `.env`: Environment variables (not included in the repository)
- `README.md`: This file
