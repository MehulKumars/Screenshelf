import { getLocales } from "expo-localization";
import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useState } from "react";

/**
 * Voice search. Speech is turned into text on the phone. When the phone cannot do that, it says so rather than quietly
 * sending audio to a server.
 */
export function useVoice({ onText, onProblem }: { onText: (text: string, final: boolean) => void; onProblem: (message: string) => void }) {
  const [listening, setListening] = useState(false);

  useSpeechRecognitionEvent("result", (e) => {
    const text = e.results[0]?.transcript;
    if (text) onText(text, e.isFinal);
  });
  useSpeechRecognitionEvent("end", () => setListening(false));
  useSpeechRecognitionEvent("error", (e) => {
    setListening(false);
    if (e.error === "aborted") return;
    if (e.error === "no-speech") onProblem("Did not hear anything. Tap the microphone to try again");
    else if (e.error === "language-not-supported") onProblem("Offline speech for your language is not installed. Add it in your phone’s voice input settings");
    else onProblem("Voice search is not available right now. You can type instead");
  });

  const start = async () => {
    try {
      if (!Speech.isRecognitionAvailable() || !Speech.supportsOnDeviceRecognition()) return onProblem("This phone cannot recognise speech offline. You can type instead");
      const allowed = await Speech.requestPermissionsAsync();
      if (!allowed.granted) return onProblem("Allow the microphone in Settings to search by voice");
      setListening(true);
      Speech.start({ lang: getLocales()[0]?.languageTag ?? "en-US", interimResults: true, requiresOnDeviceRecognition: true, addsPunctuation: false, continuous: false });
    } catch {
      setListening(false);
      onProblem("Voice search is not available right now. You can type instead");
    }
  };
  return { listening, start: () => void start(), stop: () => Speech.stop() };
}
