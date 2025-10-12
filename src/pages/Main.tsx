import './Main.css'
import { useState, useEffect, useRef } from 'react'
import { Button } from "@/components/base/buttons/button";
import useTypewriter from "react-typewriter-hook"
import { motion } from "framer-motion";

function Main() {
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationWords, setTranslationWords] = useState<{id: number, text: string}[]>([]);
  const wordCounter = useRef(0);
  const [shouldAnimateButton, setShouldAnimateButton] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  const phrases = ["Començar a traduir", "Start translating", "Commencez à traduire", "Empezar a traducir"];
  const [currentPhraseIndex, setCurrentPhraseIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPhraseIndex((prevIndex) => (prevIndex + 1) % phrases.length);
    }, 5000); // Change phrase every 5 seconds

    return () => clearInterval(interval);
  }, [phrases.length]);

  const text = phrases[currentPhraseIndex];
  const typing = useTypewriter(text);

  // Start the transcription when translating state is enabled
  useEffect(() => {
    if (!isTranslating) return;

    let isCancelled = false; // Flag to track if component has been unmounted
    let reconnectTimeout: NodeJS.Timeout | null = null;
    let initialSetupComplete = false;
    
    const startTranslationStream = async () => {
      // Only initialize the backend once, not on every connection
      if (!initialSetupComplete) {
        try {
          if (window.ipcRenderer) {
            // Call the start endpoint via IPC to initialize the transcription
            await window.ipcRenderer.invoke("start-translating");
          }
        } catch (error) {
          if (isCancelled) return;
          console.error("Error al iniciar la traducción:", error);
        }
        initialSetupComplete = true;
      }
      
      // Connect to the transcription stream using EventSource
      // Only create the EventSource if it doesn't already exist
      if (!eventSourceRef.current) {
        eventSourceRef.current = new EventSource('http://localhost:5000/start');

        eventSourceRef.current.onmessage = (event) => {
          if (isCancelled) return; // Don't update state if component has unmounted
          
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'error') {
              console.error("Error received from backend:", data.text);
              eventSourceRef.current?.close();
              eventSourceRef.current = null;
            } else if (data.type === 'transcript') {
              // Only process transcripts, ignore translations for now
              // Split the sentence into individual words and add them to the list
              const words = data.text.split(/\s+/).filter(word => word.trim() !== '');
              setTranslationWords((prev) => {
                const newWords = words.map(word => ({
                  id: wordCounter.current++,
                  text: word
                }));
                return [...prev, ...newWords];
              });
            } else if (data.status === 'started' || data.status === 'already_recording') {
              // Backend successfully started or already recording, continue listening for transcriptions
              console.log("Backend transcription started successfully", data);
            }
          } catch (parseError) {
            console.error("Error parsing SSE data:", event.data, parseError);
          }
        };

        eventSourceRef.current.onerror = () => {
          if (isCancelled) return;
          console.error("Error en la conexión SSE");
          // Try to reconnect after a delay
          if (reconnectTimeout) {
            clearTimeout(reconnectTimeout);
          }
          reconnectTimeout = setTimeout(() => {
            if (!isCancelled && !eventSourceRef.current) {
              startTranslationStream();
            }
          }, 2000); // Reconnect after 2 seconds
        };
      }
    };

    startTranslationStream();

    // Cleanup function that runs when translating stops
    return () => {
      isCancelled = true; // Mark as cancelled to prevent state updates

      // Close the event source when component unmounts
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      
      // Clear any pending reconnection
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }

      // Handle StrictMode: wait a small delay before stopping to see if component remounts
      const stopTimer = setTimeout(() => {
        if (window.ipcRenderer) {
          window.ipcRenderer.invoke("stop-translating");
        }
      }, 100); // Small delay to allow for StrictMode remount

      // If component remounts quickly (as in StrictMode), clear the timeout
      return () => {
        clearTimeout(stopTimer);
      };
    };
  }, [isTranslating]);

  const handleStartTranslating = () => {
    setShouldAnimateButton(true);
    // Wait for animation to complete before starting translation
    setTimeout(() => {
      setIsTranslating(true);
    }, 500); // Match the duration of the exit animation
  };

  const handleStopTranslating = () => {
    setIsTranslating(false);
    setTranslationWords([]); // Clear the translation words
    wordCounter.current = 0; // Reset the word counter
    setShouldAnimateButton(false);
  };

  console.log('Main.tsx')
  
  if (!isTranslating) {
    return (
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="flex h-full w-full items-center justify-center"
      >
        <motion.div
          key="main-button"
          initial={{ scale: 1, opacity: 1, y: 0 }}
          animate={shouldAnimateButton ? { y: "100vh", scale: 0, opacity: 0, transition: { duration: 0.5, ease: "easeIn" } } : { scale: 1, opacity: 1, y: 0 }}
        >
          <Button
            color="secondary"
            size="md"
            onClick={handleStartTranslating}
            className="min-w-20 min-h-[2.5rem] transition-all duration-50 ease-in-out transform"
            id='customButton'
          >
            {typing}
          </Button>
        </motion.div>
      </motion.div>
    );
  } else {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.3 }}
        className="w-full h-full flex flex-col"
      >
        <div className="header pt-4 pl-4 flex justify-between">
          <Button
            color="tertiary"
            size="sm"
            onClick={handleStopTranslating}
          >
            Parar y volver
          </Button>
        </div>
        <div className="translation-container p-6 flex-grow flex items-center justify-center">
          <p className="text-justify max-w-4xl text-lg leading-relaxed">
            {translationWords.length > 0 ? (
              translationWords.map((wordObj, index) => {
                // Apply delayed animation only to the last 3 words
                const isRecentWord = index >= translationWords.length - 3;
                const className = `inline ${isRecentWord ? 'animate-fade-in-delayed' : 'animate-fade-in'}`;
                
                return (
                  <span 
                    key={wordObj.id}
                    className={className}
                  >
                    {wordObj.text}{" "}
                  </span>
                );
              })
            ) : (
              <span className="text-gray-500 italic">
                Esperando traducción...
              </span>
            )}
          </p>
        </div>
      </motion.div>
    );
  }
}

export default Main
