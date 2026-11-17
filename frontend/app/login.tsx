import '@/src/utils/webAlert';
import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Device from 'expo-device';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function Login() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [authMethod, setAuthMethod] = useState<'face' | 'otp' | null>(mode === 'otp' ? 'otp' : null);
  const [cameraActive, setCameraActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const cameraRef = useRef<any>(null);

  const startFaceAuth = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Permission Required', 'Camera permission is required for face login');
        return;
      }
    }
    setAuthMethod('face');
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
        await verifyFace(base64Image);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to capture photo');
    } finally {
      setLoading(false);
    }
  };

  const getDeviceInfo = async () => {
    const deviceId = await Device.osBuildId || Device.osInternalBuildId || 'unknown';
    const platform = Platform.OS;
    return { deviceId, platform };
  };

  const verifyFace = async (photoBase64: string) => {
    try {
      const deviceInfo = await getDeviceInfo();

      const response = await axios.post(`${BACKEND_URL}/api/auth/verify`, {
        face_image_base64: photoBase64,
        device_hash: deviceInfo.deviceId,
        device_platform: deviceInfo.platform,
      });

      if (response.data.success) {
        // Save token
        await AsyncStorage.setItem('access_token', response.data.access_token);
        await AsyncStorage.setItem('user_id', response.data.user_id);
        await AsyncStorage.setItem('user_role', response.data.role);
        await AsyncStorage.setItem('user_status', 'approved');

        setCameraActive(false);
        Alert.alert(
          'Login Successful',
          `Welcome ${response.data.name}! (Confidence: ${Math.round(response.data.confidence)}%)`,
          [
            {
              text: 'OK',
              onPress: () => router.replace('/dashboard'),
            },
          ]
        );
      } else if (response.data.requires_approval) {
        setCameraActive(false);
        Alert.alert(
          'Device Approval Required',
          'This device needs admin approval. Please use OTP login to verify.',
          [
            {
              text: 'Use OTP',
              onPress: () => setAuthMethod('otp'),
            },
          ]
        );
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || 'Face verification failed';
      
      // Check if this is a pending approval error
      if (errorMessage.includes('PENDING_APPROVAL')) {
        setCameraActive(false);
        Alert.alert(
          'Account Pending Approval',
          'Your enrollment is currently awaiting admin approval. You will be notified once your account has been approved.',
          [
            {
              text: 'OK',
              onPress: () => router.replace('/home'),
            },
          ]
        );
      } else if (errorMessage.includes('LIVENESS_FAILED')) {
        // Handle liveness check failure
        const recommendation = errorMessage.replace('LIVENESS_FAILED: ', '');
        setCameraActive(false);
        Alert.alert(
          'Image Quality Issue',
          `${recommendation}\n\nFor best results:\n• Ensure good lighting\n• Hold device steady\n• Take a live selfie`,
          [
            {
              text: 'Try Again',
              onPress: () => setCameraActive(true),
            },
          ]
        );
      } else if (errorMessage.includes('pending activation') || errorMessage.includes('use OTP')) {
        // Handle face recognition service pending activation
        setCameraActive(false);
        Alert.alert(
          'Face Login Temporarily Unavailable',
          'Face recognition service is being activated. Please use OTP login for now.',
          [
            {
              text: 'Use OTP Login',
              onPress: () => setAuthMethod('otp'),
            },
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => router.replace('/home'),
            },
          ]
        );
      } else {
        Alert.alert('Error', errorMessage);
        setCameraActive(false);
      }
    }
  };

  const requestOTP = async () => {
    if (!phone || phone.length < 10) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(`${BACKEND_URL}/api/auth/otp/request`, {
        phone: phone,
      });

      if (response.data.success) {
        setOtpSent(true);
        Alert.alert(
          'OTP Sent',
          `OTP: ${response.data.otp_for_testing}\n\n(In production, this will be sent via SMS)`,
          [{ text: 'OK' }]
        );
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || 'Failed to send OTP';
      Alert.alert('Error', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async () => {
    if (!otp || otp.length !== 6) {
      Alert.alert('Error', 'Please enter the 6-digit OTP');
      return;
    }

    setLoading(true);

    try {
      const deviceInfo = await getDeviceInfo();

      const response = await axios.post(`${BACKEND_URL}/api/auth/otp/verify`, {
        phone: phone,
        otp_code: otp,
        device_hash: deviceInfo.deviceId,
      });

      if (response.data.success) {
        // Save token
        await AsyncStorage.setItem('access_token', response.data.access_token);
        await AsyncStorage.setItem('user_id', response.data.user_id);
        await AsyncStorage.setItem('user_role', response.data.role);
        await AsyncStorage.setItem('user_status', 'approved');

        Alert.alert(
          'Login Successful',
          `Welcome ${response.data.name}!`,
          [
            {
              text: 'OK',
              onPress: () => router.replace('/dashboard'),
            },
          ]
        );
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || 'OTP verification failed';
      
      // Check if this is a pending approval error
      if (errorMessage.includes('PENDING_APPROVAL')) {
        Alert.alert(
          'Account Pending Approval',
          'Your enrollment is currently awaiting admin approval. You will be notified once your account has been approved.',
          [
            {
              text: 'OK',
              onPress: () => router.replace('/home'),
            },
          ]
        );
      } else {
        Alert.alert('Error', errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.title}>Login</Text>
        </View>

        {!authMethod && (
          <View style={styles.methodSelection}>
            <Text style={styles.methodTitle}>Choose Authentication Method</Text>

            <TouchableOpacity style={styles.methodButton} onPress={startFaceAuth}>
              <Ionicons name="scan" size={40} color="#2563EB" />
              <Text style={styles.methodButtonText}>Face Recognition</Text>
              <Text style={styles.methodButtonDesc}>Primary authentication method</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.methodButton, styles.methodButtonSecondary]}
              onPress={() => setAuthMethod('otp')}
            >
              <Ionicons name="phone-portrait" size={40} color="#10B981" />
              <Text style={styles.methodButtonText}>OTP Login</Text>
              <Text style={styles.methodButtonDesc}>Fallback authentication</Text>
            </TouchableOpacity>
          </View>
        )}

        {authMethod === 'otp' && (
          <View style={styles.otpContainer}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Phone Number</Text>
              <TextInput
                style={styles.input}
                placeholder="+1234567890"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                editable={!otpSent}
              />
            </View>

            {!otpSent ? (
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={requestOTP}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>Send OTP</Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Enter OTP</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="123456"
                    value={otp}
                    onChangeText={setOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>

                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={verifyOTP}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Verify OTP</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => setOtpSent(false)}
                >
                  <Text style={styles.secondaryButtonText}>Resend OTP</Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.backToMethodButton}
              onPress={() => setAuthMethod(null)}
            >
              <Text style={styles.backToMethodText}>Choose Different Method</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={cameraActive} animationType="slide">
        <View style={styles.cameraContainer}>
          {permission?.granted ? (
            <>
              <CameraView ref={cameraRef} style={styles.camera} facing="front">
                <View style={styles.cameraOverlay}>
                  <View style={styles.cameraHeader}>
                    <TouchableOpacity
                      onPress={() => setCameraActive(false)}
                      style={styles.closeButton}
                    >
                      <Ionicons name="close" size={32} color="#fff" />
                    </TouchableOpacity>
                    <Text style={styles.cameraTitle}>Face Login</Text>
                    <View style={{ width: 32 }} />
                  </View>

                  <View style={styles.faceGuide}>
                    <View style={styles.faceGuideCircle} />
                    <Text style={styles.faceGuideText}>Position your face in the circle</Text>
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
              <Ionicons name="videocam-off" size={80} color="#94A3B8" />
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
    backgroundColor: '#F8FAFC',
  },
  content: {
    flexGrow: 1,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 32,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  methodSelection: {
    gap: 16,
  },
  methodTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 16,
  },
  methodButton: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#2563EB',
    gap: 8,
  },
  methodButtonSecondary: {
    borderColor: '#10B981',
  },
  methodButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  methodButtonDesc: {
    fontSize: 14,
    color: '#64748B',
  },
  otpContainer: {
    gap: 20,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
  },
  primaryButton: {
    backgroundColor: '#2563EB',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  secondaryButton: {
    padding: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#2563EB',
    fontSize: 16,
    fontWeight: '600',
  },
  backToMethodButton: {
    marginTop: 16,
    padding: 12,
    alignItems: 'center',
  },
  backToMethodText: {
    color: '#64748B',
    fontSize: 14,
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
    gap: 16,
  },
  faceGuideCircle: {
    width: 250,
    height: 250,
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 125,
    opacity: 0.6,
  },
  faceGuideText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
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
    borderColor: '#2563EB',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2563EB',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionText: {
    fontSize: 18,
    color: '#94A3B8',
    marginTop: 16,
  },
});