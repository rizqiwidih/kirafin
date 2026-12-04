import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

const memoryFallbackStore = new Map<string, string>();

export const safeMobileAsyncStorage: StateStorage = {
  getItem: async (name) => {
    try {
      return await AsyncStorage.getItem(name);
    } catch {
      return memoryFallbackStore.get(name) ?? null;
    }
  },
  setItem: async (name, value) => {
    memoryFallbackStore.set(name, value);
    try {
      await AsyncStorage.setItem(name, value);
    } catch {
      // Node Vitest fallback already updated above.
    }
  },
  removeItem: async (name) => {
    memoryFallbackStore.delete(name);
    try {
      await AsyncStorage.removeItem(name);
    } catch {
      // Node Vitest fallback already updated above.
    }
  },
};
