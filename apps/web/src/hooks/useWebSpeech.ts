'use client';

import { type ParsedVoiceDraft, parseVoiceTranscript } from '@kirafin/core';
import { useCallback, useRef, useState } from 'react';

interface BrowserSpeechResultEvent {
  readonly results: {
    readonly [index: number]: {
      readonly [altIndex: number]: { readonly transcript: string } | undefined;
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => BrowserSpeechRecognition;

export function useWebSpeech(localeTag: 'id-ID' | 'en-US' = 'id-ID') {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsedDraft, setParsedDraft] = useState<ParsedVoiceDraft | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const updateTranscript = useCallback((nextValue: string) => {
    setTranscript(nextValue);
    setParsedDraft(parseVoiceTranscript(nextValue));
  }, []);

  const startListening = useCallback(() => {
    setErrorMessage(null);
    const win = window as unknown as {
      SpeechRecognition?: SpeechCtor;
      webkitSpeechRecognition?: SpeechCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) {
      setErrorMessage('Web Speech API is unavailable in this browser. Type your expense below.');
      return;
    }

    const instance = new Ctor();
    instance.lang = localeTag;
    instance.interimResults = true;
    instance.continuous = false;

    instance.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? '';
      updateTranscript(text);
    };
    instance.onerror = (event) => {
      setIsListening(false);
      setErrorMessage(event.error ? `Speech error: ${event.error}` : 'Voice input stopped.');
    };
    instance.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = instance;
    setIsListening(true);
    instance.start();
  }, [localeTag, updateTranscript]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  return {
    isListening,
    transcript,
    parsedDraft,
    errorMessage,
    startListening,
    stopListening,
    updateTranscript,
  };
}
