'use client';

import { type ParsedReceiptOrTransferDraft, parseLocalReceiptOrTransferText } from '@kirafin/core';
import { useCallback, useState } from 'react';

export function useTesseractOcr() {
  const [isScanning, setIsScanning] = useState(false);
  const [rawText, setRawText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const scanFile = useCallback(async (file: File): Promise<ParsedReceiptOrTransferDraft | null> => {
    setIsScanning(true);
    setErrorMessage(null);
    try {
      const { recognize } = await import('tesseract.js');
      const result = await recognize(file, 'ind+eng');
      const extracted = result.data.text.trim();
      setRawText(extracted);
      if (!extracted) {
        setErrorMessage('No readable text detected. Edit or paste receipt text below.');
        return null;
      }
      return parseLocalReceiptOrTransferText(extracted);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to run browser OCR. Paste text manually.',
      );
      return null;
    } finally {
      setIsScanning(false);
    }
  }, []);

  return {
    isScanning,
    rawText,
    setRawText,
    errorMessage,
    scanFile,
  };
}
