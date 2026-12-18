import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const KEY = 'communidy_device_id';

// Random per-install device ID, kept in secure storage (AsyncStorage on web).
export async function getDeviceId(): Promise<string> {
  const read = Platform.OS === 'web' ? AsyncStorage.getItem(KEY) : SecureStore.getItemAsync(KEY);
  const existing = await read;
  if (existing) return existing;
  const id = Crypto.randomUUID();
  if (Platform.OS === 'web') await AsyncStorage.setItem(KEY, id);
  else await SecureStore.setItemAsync(KEY, id);
  return id;
}
