import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import axios from 'axios';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

// Platform-specific shadow styles
const cardShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  android: {
    elevation: 4,
  },
  web: {
    boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)',
  },
  default: {},
});

export default function Attendance() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attendanceType, setAttendanceType] = useState<'clock-in' | 'clock-out' | null>(null);
  const cameraRef = useRef<any>(null);

  const startCamera = async (type: 'clock-in' | 'clock-out') => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Permission Required', 'Camera permission is required to mark attendance');
        return;
      }
    }
    setAttendanceType(type);
    setCameraActive(true);
  };

  const takePicture = async () => {
    if (!cameraRef.current) return;

    setLoading(true);

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: true,
      });

      if (photo.base64) {
        const base64Image = `data:image/jpeg;base64,${photo.base64}`;
        await markAttendance(base64Image);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to capture photo');
    } finally {
      setLoading(false);
    }
  };

  const markAttendance = async (photoBase64: string) => {
    try {
      const endpoint = attendanceType === 'clock-in' ? 'clock-in' : 'clock-out';
      const response = await axios.post(
        `${BACKEND_URL}/api/attendance/${endpoint}`,
        { photo_base64: photoBase64 }
      );

      if (response.data.success) {
        setCameraActive(false);
        Alert.alert(
          'Success',
          response.data.message,
          [
            {
              text: 'OK',
              onPress: () => {
                // Optional: Navigate to history or stay
              },
            },
          ]
        );
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || 'Attendance marking failed';
      Alert.alert('Error', errorMessage);
      setCameraActive(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#2C3E50" />
          </TouchableOpacity>
          <Text style={styles.title}>Mark Attendance</Text>
        </View>

        <View style={styles.infoBox}>
          <Ionicons name="information-circle" size={24} color="#3498DB" />
          <Text style={styles.infoText}>
            Position your face in the camera and tap the capture button to mark attendance
          </Text>
        </View>

        <View style={styles.buttonsContainer}>
          <TouchableOpacity
            style={[styles.attendanceButton, styles.clockInButton]}
            onPress={() => startCamera('clock-in')}
          >
            <Ionicons name="log-in" size={40} color="#fff" />
            <Text style={styles.attendanceButtonText}>Clock In</Text>
            <Text style={styles.attendanceButtonDesc}>Start your day</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.attendanceButton, styles.clockOutButton]}
            onPress={() => startCamera('clock-out')}
          >
            <Ionicons name="log-out" size={40} color="#fff" />
            <Text style={styles.attendanceButtonText}>Clock Out</Text>
            <Text style={styles.attendanceButtonDesc}>End your day</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.noteBox}>
          <Text style={styles.noteTitle}>Note:</Text>
          <Text style={styles.noteText}>
            • Only Teaching Staff, Students, and Non-Teaching Staff can mark attendance
          </Text>
          <Text style={styles.noteText}>
            • Make sure your face is clearly visible and well-lit
          </Text>
          <Text style={styles.noteText}>
            • You must clock in before you can clock out
          </Text>
        </View>
      </View>

      <Modal visible={cameraActive} animationType="slide">
        <View style={styles.cameraContainer}>
          {permission?.granted ? (
            <>
              <CameraView
                ref={cameraRef}
                style={styles.camera}
                facing="front"
              >
                <View style={styles.cameraOverlay}>
                  <View style={styles.cameraHeader}>
                    <TouchableOpacity
                      onPress={() => setCameraActive(false)}
                      style={styles.closeButton}
                    >
                      <Ionicons name="close" size={32} color="#fff" />
                    </TouchableOpacity>
                    <Text style={styles.cameraTitle}>
                      {attendanceType === 'clock-in' ? 'Clock In' : 'Clock Out'}
                    </Text>
                    <View style={{ width: 32 }} />
                  </View>

                  <View style={styles.faceGuide}>
                    <View style={styles.faceGuideCorner} />
                  </View>

                  <View style={styles.cameraControls}>
                    <TouchableOpacity
                      style={styles.captureButton}
                      onPress={takePicture}
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator color="#fff" size="large" />
                      ) : (
                        <View style={styles.captureButtonInner} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </CameraView>
            </>
          ) : (
            <View style={styles.permissionContainer}>
              <Ionicons name="camera-off" size={80} color="#BDC3C7" />
              <Text style={styles.permissionText}>Camera permission required</Text>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    flex: 1,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#1976D2',
    lineHeight: 20,
  },
  buttonsContainer: {
    gap: 16,
    marginBottom: 32,
  },
  attendanceButton: {
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  clockInButton: {
    backgroundColor: '#2ECC71',
  },
  clockOutButton: {
    backgroundColor: '#E74C3C',
  },
  attendanceButtonText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 12,
  },
  attendanceButtonDesc: {
    color: '#fff',
    fontSize: 14,
    marginTop: 4,
    opacity: 0.9,
  },
  noteBox: {
    backgroundColor: '#FFF3E0',
    padding: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#FF9800',
  },
  noteTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#E65100',
    marginBottom: 8,
  },
  noteText: {
    fontSize: 14,
    color: '#E65100',
    marginBottom: 4,
    lineHeight: 20,
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  closeButton: {
    padding: 8,
  },
  cameraTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  faceGuide: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceGuideCorner: {
    width: 250,
    height: 320,
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 125,
    opacity: 0.6,
  },
  cameraControls: {
    paddingBottom: 40,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#4A90E2',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4A90E2',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionText: {
    fontSize: 18,
    color: '#BDC3C7',
    marginTop: 16,
  },
});