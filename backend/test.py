import requests
import json
import time

def test_transcription_stream():
    """
    Test the transcription streaming endpoint
    """
    print("Testing transcription streaming...")
    
    # Start the recording
    try:
        print("Starting recording...")
        response = requests.get("http://localhost:5000/start", stream=True)
        
        if response.status_code != 200:
            print(f"Error starting recording: {response.status_code} - {response.text}")
            return

        print("Recording started successfully. Listening for transcriptions...")
        print("Press Ctrl+C to stop the test.")
        
        # Read the stream
        for line in response.iter_lines(decode_unicode=True):
            if line:
                # Remove 'data: ' prefix if present
                if line.startswith("data: "):
                    line = line[6:]  # Remove "data: " prefix
                
                try:
                    # Parse the JSON data
                    data = json.loads(line)
                    print(f"Received: {data}")
                    
                    # Check if this is the initial status message
                    if data.get("status") == "started":
                        print(f"Session started with WebSocket URL: {data.get('websocket_url')}")
                    # Check if this is a transcription
                    elif data.get("type") == "transcript":
                        print(f"Transcription: {data.get('text')}")
                    # Check if this is a translation
                    elif data.get("type") == "translation":
                        print(f"Translation: {data.get('text')}")
                    # Check if this is an error
                    elif data.get("type") == "error":
                        print(f"Error: {data.get('text')}")
                        
                except json.JSONDecodeError:
                    print(f"Non-JSON data received: {line}")
                    
    except KeyboardInterrupt:
        print("\nStopping test...")
        # Stop the recording
        try:
            stop_response = requests.get("http://localhost:5000/stop")
            print(f"Stop response: {stop_response.json()}")
        except Exception as e:
            print(f"Error stopping recording: {e}")
    except requests.exceptions.RequestException as e:
        print(f"Request error: {e}")

if __name__ == "__main__":
    test_transcription_stream()
