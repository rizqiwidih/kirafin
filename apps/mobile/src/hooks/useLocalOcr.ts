import { type ParsedReceiptOrTransferDraft, parseLocalReceiptOrTransferText } from '@kirafin/core';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';

export interface LocalOcrOutcome {
  readonly imageUri: string | null;
  readonly rawText: string;
  readonly draft: ParsedReceiptOrTransferDraft | null;
}

export function useLocalOcr() {
  const [isScanning, setIsScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognizeUri = useCallback(async (uri: string): Promise<LocalOcrOutcome> => {
    setIsScanning(true);
    setErrorMessage(null);
    try {
      const result = await TextRecognition.recognize(uri);
      const rawText = result.text?.trim() ?? '';
      if (!rawText) {
        setErrorMessage('No readable text detected on image. Edit or paste receipt text below.');
      }
      return {
        imageUri: uri,
        rawText,
        draft: rawText ? parseLocalReceiptOrTransferText(rawText) : null,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'On-device ML Kit OCR unavailable in this runtime. Paste text below instead.';
      setErrorMessage(msg);
      return { imageUri: uri, rawText: '', draft: null };
    } finally {
      setIsScanning(false);
    }
  }, []);

  const pickFromGallery = useCallback(async (): Promise<LocalOcrOutcome | null> => {
    setErrorMessage(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrorMessage('Gallery permission is needed to scan receipt images.');
      return null;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset?.uri) {
      return null;
    }
    return recognizeUri(asset.uri);
  }, [recognizeUri]);

  const captureFromCamera = useCallback(async (): Promise<LocalOcrOutcome | null> => {
    setErrorMessage(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrorMessage('Camera permission is required to capture receipts.');
      return null;
    }
    const captured = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    const asset = captured.assets?.[0];
    if (captured.canceled || !asset?.uri) {
      return null;
    }
    return recognizeUri(asset.uri);
  }, [recognizeUri]);

  return {
    isScanning,
    errorMessage,
    recognizeUri,
    pickFromGallery,
    captureFromCamera,
  };
}
