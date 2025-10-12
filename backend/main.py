from flask import Flask, jsonify, Response
import requests
import os
import dotenv
import threading
import asyncio
import websockets
import pyaudio
import json
import queue
from flask_cors import CORS

# Load environment variables
dotenv.load_dotenv(".env")

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

# API configuration
BASE_API_URL = "https://api.gladia.io/v2/"
GLADIA_API_KEY = os.getenv("GLADIA_API_KEY")

if not GLADIA_API_KEY:
    raise ValueError("Missing GLADIA_API_KEY in .env file")

HEADERS = {
    "x-gladia-key": GLADIA_API_KEY,
    "Content-Type": "application/json"
}

import threading

# Global variables for controlling recording state
recording = False
recording_active = False
ws_connection = None
transcription_queue = queue.Queue()
recording_lock = threading.Lock()  # Lock to prevent race conditions

# Audio configuration (must match the payload)
FORMAT = pyaudio.paInt16  # 16-bit PCM
CHANNELS = 1              # Mono
RATE = 16000              # 16 kHz
CHUNK = 1024              # Buffer size

# Global PyAudio instance
audio = pyaudio.PyAudio()


def create_gladia_session() -> str:
    """
    Creates a new Gladia API session for live audio transcription.
    
    Returns:
        str: WebSocket URL for the created session, or None if creation failed
    """
    endpoint = BASE_API_URL + "live?region=eu-west"

    payload = {
        "encoding": "wav/pcm",
        "bit_depth": 16,
        "sample_rate": 16000,
        "channels": 1,
        "endpointing": 0.5,
        "maximum_duration_without_endpointing": 10,
        "language_config": {
            "code_switching": True
        },
        "pre_processing": {
            "audio_enhancer": True
        },
        "realtime_processing": {
            "translation": True,
            "translation_config": {
                "target_languages": ["es"]
            },
        }
    }

    try:
        response = requests.post(endpoint, json=payload, headers=HEADERS)
        print("Status Code:", response.status_code)
        print("Response Body:", response.text)

        if response.status_code != 201:
            print("Error creating Gladia session")
            return None

        data = response.json()
        websocket_url = data.get("url")
        print("WebSocket URL:", websocket_url)
        return websocket_url

    except Exception as e:
        print("Exception:", e)
        return None


async def audio_streaming_loop(websocket_url):
    """
    Asynchronous loop that records audio and sends it to Gladia API,
    while receiving and processing transcriptions.
    
    Args:
        websocket_url (str): The WebSocket URL to connect to for audio streaming
    """
    global recording, ws_connection

    try:
        async with websockets.connect(websocket_url) as ws:
            ws_connection = ws
            print("Connected to Gladia WebSocket")

            # Open microphone stream
            stream = audio.open(
                format=FORMAT,
                channels=CHANNELS,
                rate=RATE,
                input=True,
                frames_per_buffer=CHUNK
            )

            print("Recording and sending audio...")

            async def send_audio():
                """Send audio data to the WebSocket connection."""
                while recording:
                    try:
                        data = stream.read(CHUNK, exception_on_overflow=False)
                        await ws.send(data)
                    except Exception as e:
                        print(f"Error reading/sending audio: {e}")
                        break
                    await asyncio.sleep(0.001)  # Small pause to yield control

            async def receive_transcripts():
                """Receive and process transcriptions from the WebSocket."""
                while recording:
                    try:
                        message = await ws.recv()
                        # Messages can be str (JSON) or bytes (audio, but Gladia doesn't send audio)
                        if isinstance(message, str):
                            try:
                                msg_data = json.loads(message)
                                # Check if it's a transcription
                                if msg_data.get("type") == "transcript":
                                    text = msg_data["data"]["utterance"]["text"]
                                    print(f"Transcription: {text}")
                                    # Put transcription in queue for streaming to client
                                    transcription_queue.put({
                                        "type": "transcript",
                                        "text": text
                                    })
                                elif msg_data.get("type") == "translation":
                                    translation = msg_data["data"]["translated_utterance"]["text"]
                                    print(translation)
                                    # Put translation in queue for streaming to client
                                    transcription_queue.put({
                                        "type": "translation",
                                        "text": translation
                                    })
                                elif msg_data.get("type") == "error":
                                    print(f"Gladia Error: {msg_data}")
                                    # Put error in queue for streaming to client
                                    transcription_queue.put({
                                        "type": "error",
                                        "text": str(msg_data)
                                    })
                            except (KeyError, json.JSONDecodeError):
                                pass  # Ignore unexpected messages
                    except websockets.exceptions.ConnectionClosed:
                        break
                    except Exception as e:
                        print(f"Error receiving message: {e}")

            # Run sending and receiving in parallel
            await asyncio.gather(send_audio(), receive_transcripts())

    except Exception as e:
        print(f"WebSocket error: {e}")
    finally:
        if 'stream' in locals():
            stream.stop_stream()
            stream.close()
        ws_connection = None
        print("Streaming finished.")


def start_websocket_and_recording(websocket_url):
    """
    Executes the async loop in a separate thread.
    
    Args:
        websocket_url (str): The WebSocket URL to connect to for audio streaming
    """
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    loop.run_until_complete(audio_streaming_loop(websocket_url))


# Track if a recording session is already active
recording_active = False

@app.route("/start")
def start_recording():
    """
    Starts audio recording and streaming to Gladia API. 
    It also starts streaming
    
    Returns:
        JSON response with status information
    """
    global recording, recording_active

    def generate():
        global recording, recording_active

        # Use lock to prevent race conditions when multiple clients connect
        session_created = False
        with recording_lock:
            # Check if recording is already active to prevent multiple sessions
            if not recording_active:
                # Only create a new session if no recording is active
                ws_url = create_gladia_session()
                if not ws_url:
                    yield f"data: {json.dumps({'error': 'Could not create session'})}\n\n"
                    return

                # Mark as recording and start the audio streaming
                recording = True
                recording_active = True
                thread = threading.Thread(target=start_websocket_and_recording, args=(ws_url,))
                thread.start()

                # Send initial status
                yield f"data: {json.dumps({'status': 'started', 'websocket_url': ws_url})}\n\n"
                session_created = True
            else:
                # If another client connects while recording is active, 
                # they can still listen to the existing stream
                yield f"data: {json.dumps({'status': 'already_recording', 'message': 'Recording in progress, connecting to stream'})}\n\n"

        # Stream transcriptions as they come in
        # This part runs outside the lock so multiple clients can receive data simultaneously
        while recording:
            try:
                # Get transcription from queue with timeout
                transcription_data = transcription_queue.get(timeout=1)
                # Send transcription to client using Server-Sent Events format
                yield f"data: {json.dumps(transcription_data)}\n\n"
            except queue.Empty:
                # If queue is empty, continue waiting
                continue

    return Response(generate(), mimetype='text/event-stream')

@app.route("/stop")
def stop_recording():
    """
    Stops audio recording and streaming.
    
    Returns:
        JSON response with status information
    """
    global recording, recording_active

    if not recording:
        return jsonify({"error": "No recording is active"}), 400

    print("Requesting to stop recording...")
    recording = False
    recording_active = False  # Reset the active flag
    
    # Clear the transcription queue to prevent old data from being sent
    while not transcription_queue.empty():
        try:
            transcription_queue.get_nowait()
        except queue.Empty:
            break

    return jsonify({"status": "stopped"})


if __name__ == "__main__":
    print("Starting Tradcat backend...")
    try:
        app.run(debug=False, port=5000, use_reloader=False)
    finally:
        audio.terminate()
