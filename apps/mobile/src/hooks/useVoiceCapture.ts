import { type ParsedVoiceDraft, parseVoiceTranscript } from '@kirafin/core';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useState } from 'react';

export function useVoiceCapture(localeTag: 'id-ID' | 'en-US' = 'id-ID') {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsedDraft, setParsedDraft] = useState<ParsedVoiceDraft | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useSpeechRecognitionEvent('start', () => {
    setIsListening(true);
    setErrorMessage(null);
  });

  useSpeechRecognitionEvent('end', () => {
    setIsListening(false);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const topResult = event.results[0]?.transcript ?? '';
    setTranscript(topResult);
    setParsedDraft(parseVoiceTranscript(topResult));
  });

  useSpeechRecognitionEvent('error', (event) => {
    setIsListening(false);
    setErrorMessage(event.message || 'Voice recognition stopped. Type or speak again.');
  });

  const updateManualTranscript = useCallback((nextText: string) => {
    setTranscript(nextText);
    setParsedDraft(parseVoiceTranscript(nextText));
  }, []);

  const startListening = useCallback(async () => {
    setErrorMessage(null);
    try {
      const perms = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perms.granted) {
        setErrorMessage('Microphone or speech recognition permission denied.');
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: localeTag,
        interimResults: true,
        continuous: false,
      });
    } catch (err) {
      setIsListening(false);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'OS speech recognizer unavailable on this runtime. Type your expense above.',
      );
    }
  }, [localeTag]);

  const stopListening = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setIsListening(false);
    }
  }, []);

  return {
    isListening,
    transcript,
    parsedDraft,
    errorMessage,
    startListening,
    stopListening,
    updateManualTranscript,
  };
}
