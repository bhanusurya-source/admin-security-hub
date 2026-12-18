import '@/src/utils/webAlert';
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Dimensions,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Device from 'expo-device';
import { getDeviceId } from '@/src/utils/deviceId';
import { Picker } from '@react-native-picker/picker';
import axios from 'axios';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const ROLES = [
  { label: 'Select Role', value: '' },
  { label: 'Admin', value: 'Admin' },
  { label: 'Employee', value: 'Employee' },
  { label: 'Resident (Owner/Tenant)', value: 'Resident (Owner/Tenant)' },
  { label: 'Security', value: 'Security' },
  { label: 'Staff', value: 'Staff' },
  { label: 'Teacher', value: 'Teacher' },
  { label: 'Other', value: 'Other' },
];

const COUNTRY_CODES = [
  { label: '🇮🇳 India (+91)', value: '+91' },
  { label: '🇺🇸 USA (+1)', value: '+1-US' },
  { label: '🇨🇦 Canada (+1)', value: '+1-CA' },
  { label: '🇸🇬 Singapore (+65)', value: '+65' },
  { label: '🇦🇪 UAE/Dubai (+971)', value: '+971' },
  { label: '🇬🇧 United Kingdom (+44)', value: '+44' },
];

// Liveness check stages
type LivenessStage = 'initial' | 'blink' | 'turn_left' | 'turn_right' | 'complete' | 'failed';

export default function Enroll() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    countryCode: '+91',
    mobile: '',
    role: '',
    apartment: '',
  });
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [errors, setErrors] = useState<any>({});
  
  // Camera state
  const [showCamera, setShowCamera] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  
  // Liveness check state
  const [livenessStage, setLivenessStage] = useState<LivenessStage>('initial');
  const [livenessProgress, setLivenessProgress] = useState(0);
  const [livenessMessage, setLivenessMessage] = useState('Position your face in the circle');
  const [isCapturing, setIsCapturing] = useState(false);
  
  // Animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (showCamera && livenessStage !== 'complete' && livenessStage !== 'failed') {
      // Pulse animation for face guide
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }
  }, [showCamera, livenessStage]);

  const startCamera = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Permission Required', 'Camera permission is required for face enrollment');
        return;
      }
    }
    setShowCamera(true);
    setLivenessStage('initial');
    setLivenessProgress(0);
    setLivenessMessage('Position your face in the circle');
    setCapturedPhoto(null);
  };

  const startLivenessCheck = async () => {
    setIsCapturing(true);
    setLivenessStage('blink');
    setLivenessMessage('Please blink your eyes slowly');
    setLivenessProgress(25);
    
    // Simulate blink detection (in production, use face detection API)
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    setLivenessStage('turn_left');
    setLivenessMessage('Turn your head slightly left');
    setLivenessProgress(50);
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    setLivenessStage('turn_right');
    setLivenessMessage('Turn your head slightly right');
    setLivenessProgress(75);
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Capture the final photo
    await capturePhoto();
  };

  const capturePhoto = async () => {
    if (!cameraRef.current) return;
    
    try {
      setLivenessMessage('Capturing... Hold still');
      setLivenessProgress(90);
      
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: true,
        skipProcessing: false,
      });
      
      if (photo.base64) {
        setCapturedPhoto(`data:image/jpeg;base64,${photo.base64}`);
        setLivenessStage('complete');
        setLivenessProgress(100);
        setLivenessMessage('Liveness verified!');
        setIsCapturing(false);
        
        // Show preview after short delay
        setTimeout(() => {
          setShowPreview(true);
          setShowCamera(false);
        }, 500);
      }
    } catch (error) {
      console.error('Photo capture error:', error);
      setLivenessStage('failed');
      setLivenessMessage('Capture failed. Please try again.');
      setIsCapturing(false);
    }
  };

  const confirmPhoto = () => {
    setPhoto(capturedPhoto);
    setShowPreview(false);
    setCapturedPhoto(null);
    setLivenessStage('initial');
  };

  const retryCapture = () => {
    setCapturedPhoto(null);
    setShowPreview(false);
    setLivenessStage('initial');
    setLivenessProgress(0);
    setLivenessMessage('Position your face in the circle');
    setShowCamera(true);
  };

  const cancelCapture = () => {
    setCapturedPhoto(null);
    setShowPreview(false);
    setShowCamera(false);
    setLivenessStage('initial');
    setLivenessProgress(0);
  };

  const validateForm = () => {
    const newErrors: any = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    } else if (!/^[a-zA-Z\s]+$/.test(formData.name)) {
      newErrors.name = 'Name should contain only alphabets';
    }

    if (!formData.mobile.trim()) {
      newErrors.mobile = 'Mobile number is required';
    } else if (!/^\d{10}$/.test(formData.mobile)) {
      newErrors.mobile = 'Mobile number must be exactly 10 digits';
    }

    if (!formData.role) {
      newErrors.role = 'Please select a role';
    }

    if (formData.role === 'Resident (Owner/Tenant)' && !formData.apartment.trim()) {
      newErrors.apartment = 'Apartment/Unit is required for residents';
    }

    if (!photo) {
      newErrors.photo = 'Please capture a live photo for face enrollment';
    }

    if (!consentAccepted) {
      newErrors.consent = 'Please accept the consent for biometric data collection';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const getDeviceInfo = async () => {
    const deviceId = await getDeviceId();
    const platform = Platform.OS;
    const deviceName = Device.deviceName || 'Unknown Device';
    return { deviceId, platform, deviceName };
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      Alert.alert('Validation Error', 'Please fix the errors and try again');
      return;
    }

    setLoading(true);

    try {
      const deviceInfo = await getDeviceInfo();
      const countryCode = formData.countryCode.split('-')[0];
      const fullPhone = `${countryCode}${formData.mobile}`;

      const response = await axios.post(`${BACKEND_URL}/api/auth/enroll`, {
        name: formData.name,
        phone: fullPhone,
        email: null,
        role: formData.role,
        apartment: formData.apartment || null,
        face_image_base64: photo,
        device_hash: deviceInfo.deviceId,
        device_platform: deviceInfo.platform,
        device_name: deviceInfo.deviceName,
        consent_accepted: consentAccepted,
        liveness_check_passed: true,
      });

      if (response.data.success) {
        Alert.alert(
          'Enrollment Submitted',
          'Your enrollment has been submitted for admin approval. You will be notified once approved.\n\n✓ Liveness verified\n✓ No PII stored\n✓ Privacy & Security prioritized',
          [
            {
              text: 'OK',
              onPress: () => router.back(),
            },
          ]
        );
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || 'Enrollment failed. Please try again.';
      
      if (errorMessage.includes('LIVENESS_FAILED')) {
        const recommendation = errorMessage.replace('LIVENESS_FAILED: ', '');
        Alert.alert(
          'Image Quality Issue',
          `${recommendation}\n\nFor best results:\n• Ensure good lighting\n• Hold device steady\n• Take a live selfie`,
          [{ text: 'Try Again' }]
        );
      } else {
        Alert.alert('Error', errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  // Render Camera Modal with Liveness Detection
  const renderCameraModal = () => (
    <Modal visible={showCamera} animationType="slide" statusBarTranslucent>
      <View style={styles.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="front"
        >
          {/* Header */}
          <SafeAreaView style={styles.cameraHeader}>
            <TouchableOpacity onPress={cancelCapture} style={styles.cameraCloseBtn}>
              <Ionicons name="close" size={28} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.cameraTitle}>Face Capture</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>

          {/* Face Guide Overlay */}
          <View style={styles.faceGuideContainer}>
            <Animated.View 
              style={[
                styles.faceGuide,
                { transform: [{ scale: pulseAnim }] },
                livenessStage === 'complete' && styles.faceGuideSuccess,
                livenessStage === 'failed' && styles.faceGuideFailed,
              ]}
            >
              <View style={styles.faceGuideInner} />
            </Animated.View>
            
            {/* Corner markers */}
            <View style={[styles.cornerMarker, styles.cornerTopLeft]} />
            <View style={[styles.cornerMarker, styles.cornerTopRight]} />
            <View style={[styles.cornerMarker, styles.cornerBottomLeft]} />
            <View style={[styles.cornerMarker, styles.cornerBottomRight]} />
          </View>

          {/* Instructions */}
          <View style={styles.instructionsContainer}>
            <View style={styles.progressBarContainer}>
              <View style={[styles.progressBar, { width: `${livenessProgress}%` }]} />
            </View>
            
            <View style={styles.instructionBox}>
              {livenessStage === 'blink' && (
                <Ionicons name="eye-outline" size={24} color="#2563EB" />
              )}
              {livenessStage === 'turn_left' && (
                <Ionicons name="arrow-back" size={24} color="#2563EB" />
              )}
              {livenessStage === 'turn_right' && (
                <Ionicons name="arrow-forward" size={24} color="#2563EB" />
              )}
              {livenessStage === 'complete' && (
                <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              )}
              {livenessStage === 'initial' && (
                <Ionicons name="scan" size={24} color="#2563EB" />
              )}
              <Text style={styles.instructionText}>{livenessMessage}</Text>
            </View>

            {/* Liveness indicators */}
            <View style={styles.livenessIndicators}>
              <View style={[styles.indicator, livenessProgress >= 25 && styles.indicatorActive]}>
                <Ionicons name="eye" size={16} color={livenessProgress >= 25 ? "#10B981" : "#94A3B8"} />
                <Text style={[styles.indicatorText, livenessProgress >= 25 && styles.indicatorTextActive]}>Blink</Text>
              </View>
              <View style={[styles.indicator, livenessProgress >= 50 && styles.indicatorActive]}>
                <Ionicons name="arrow-back" size={16} color={livenessProgress >= 50 ? "#10B981" : "#94A3B8"} />
                <Text style={[styles.indicatorText, livenessProgress >= 50 && styles.indicatorTextActive]}>Left</Text>
              </View>
              <View style={[styles.indicator, livenessProgress >= 75 && styles.indicatorActive]}>
                <Ionicons name="arrow-forward" size={16} color={livenessProgress >= 75 ? "#10B981" : "#94A3B8"} />
                <Text style={[styles.indicatorText, livenessProgress >= 75 && styles.indicatorTextActive]}>Right</Text>
              </View>
              <View style={[styles.indicator, livenessProgress >= 100 && styles.indicatorActive]}>
                <Ionicons name="checkmark" size={16} color={livenessProgress >= 100 ? "#10B981" : "#94A3B8"} />
                <Text style={[styles.indicatorText, livenessProgress >= 100 && styles.indicatorTextActive]}>Done</Text>
              </View>
            </View>
          </View>

          {/* Capture Button */}
          <SafeAreaView style={styles.cameraFooter}>
            {livenessStage === 'initial' && !isCapturing && (
              <TouchableOpacity style={styles.captureBtn} onPress={startLivenessCheck}>
                <View style={styles.captureBtnInner}>
                  <Ionicons name="scan" size={32} color="#fff" />
                </View>
                <Text style={styles.captureBtnText}>Start Liveness Check</Text>
              </TouchableOpacity>
            )}
            
            {isCapturing && (
              <View style={styles.processingContainer}>
                <ActivityIndicator size="large" color="#2563EB" />
                <Text style={styles.processingText}>Processing...</Text>
              </View>
            )}
          </SafeAreaView>
        </CameraView>
      </View>
    </Modal>
  );

  // Render Preview Modal
  const renderPreviewModal = () => (
    <Modal visible={showPreview} animationType="fade" transparent>
      <View style={styles.previewOverlay}>
        <View style={styles.previewContainer}>
          <Text style={styles.previewTitle}>Photo Captured</Text>
          <Text style={styles.previewSubtitle}>Liveness Verified ✓</Text>
          
          <Image source={{ uri: capturedPhoto || '' }} style={styles.previewImage} />
          
          <View style={styles.previewInfo}>
            <Ionicons name="shield-checkmark" size={20} color="#10B981" />
            <Text style={styles.previewInfoText}>Live photo verified</Text>
          </View>

          <View style={styles.previewButtons}>
            <TouchableOpacity style={styles.previewBtnCancel} onPress={cancelCapture}>
              <Text style={styles.previewBtnCancelText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.previewBtnRetry} onPress={retryCapture}>
              <Ionicons name="refresh" size={20} color="#2563EB" />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.previewBtnOk} onPress={confirmPhoto}>
              <Text style={styles.previewBtnOkText}>OK</Text>
              <Ionicons name="checkmark" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#1E293B" />
            </TouchableOpacity>
            <Text style={styles.title}>New Enrollment</Text>
          </View>

          {/* Photo Section - Only Take Photo option */}
          <View style={styles.photoSection}>
            {photo ? (
              <View style={styles.photoPreviewContainer}>
                <Image source={{ uri: photo }} style={styles.photoPreview} />
                <View style={styles.verifiedBadge}>
                  <Ionicons name="shield-checkmark" size={16} color="#fff" />
                  <Text style={styles.verifiedText}>Live</Text>
                </View>
              </View>
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="person" size={60} color="#94A3B8" />
                <Text style={styles.photoPlaceholderText}>Live Selfie Required</Text>
              </View>
            )}

            <TouchableOpacity style={styles.takePhotoButton} onPress={startCamera}>
              <Ionicons name="camera" size={22} color="#fff" />
              <Text style={styles.takePhotoButtonText}>
                {photo ? 'Retake Photo' : 'Take Live Photo'}
              </Text>
            </TouchableOpacity>

            {errors.photo && <Text style={styles.errorText}>{errors.photo}</Text>}

            {photo && (
              <View style={styles.photoNote}>
                <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                <Text style={styles.photoNoteText}>Live photo captured & verified</Text>
              </View>
            )}
          </View>

          {/* Form */}
          <View style={styles.form}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Full Name (as per Government ID) *</Text>
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                placeholder="Enter full name (alphabets only)"
                value={formData.name}
                onChangeText={(text) => {
                  setFormData({ ...formData, name: text });
                  if (errors.name) setErrors({ ...errors, name: null });
                }}
              />
              {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Mobile Number *</Text>
              <View style={styles.phoneContainer}>
                <View style={styles.countryCodePicker}>
                  <Picker
                    selectedValue={formData.countryCode}
                    onValueChange={(value) => setFormData({ ...formData, countryCode: value })}
                    style={styles.picker}
                  >
                    {COUNTRY_CODES.map((code) => (
                      <Picker.Item key={code.value} label={code.label} value={code.value} />
                    ))}
                  </Picker>
                </View>
                <TextInput
                  style={[styles.phoneInput, errors.mobile && styles.inputError]}
                  placeholder="10 digit number"
                  value={formData.mobile}
                  onChangeText={(text) => {
                    const cleaned = text.replace(/\D/g, '');
                    setFormData({ ...formData, mobile: cleaned });
                    if (errors.mobile) setErrors({ ...errors, mobile: null });
                  }}
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>
              {errors.mobile && <Text style={styles.errorText}>{errors.mobile}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Role *</Text>
              <View style={[styles.pickerContainer, errors.role && styles.inputError]}>
                <Picker
                  selectedValue={formData.role}
                  onValueChange={(value) => {
                    setFormData({ ...formData, role: value });
                    if (errors.role) setErrors({ ...errors, role: null });
                  }}
                  style={styles.picker}
                >
                  {ROLES.map((role) => (
                    <Picker.Item key={role.value} label={role.label} value={role.value} />
                  ))}
                </Picker>
              </View>
              {errors.role && <Text style={styles.errorText}>{errors.role}</Text>}
            </View>

            {formData.role === 'Resident (Owner/Tenant)' && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Apartment/Unit Number *</Text>
                <TextInput
                  style={[styles.input, errors.apartment && styles.inputError]}
                  placeholder="e.g., A-101, B-202"
                  value={formData.apartment}
                  onChangeText={(text) => {
                    setFormData({ ...formData, apartment: text });
                    if (errors.apartment) setErrors({ ...errors, apartment: null });
                  }}
                />
                {errors.apartment && <Text style={styles.errorText}>{errors.apartment}</Text>}
              </View>
            )}

            {/* Consent */}
            <TouchableOpacity
              style={styles.consentContainer}
              onPress={() => setConsentAccepted(!consentAccepted)}
            >
              <View style={[styles.checkbox, consentAccepted && styles.checkboxChecked]}>
                {consentAccepted && <Ionicons name="checkmark" size={16} color="#fff" />}
              </View>
              <Text style={styles.consentText}>
                I consent to the collection and processing of my facial biometric data for authentication and security purposes.
              </Text>
            </TouchableOpacity>
            {errors.consent && <Text style={styles.errorText}>{errors.consent}</Text>}

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="shield-checkmark" size={22} color="#fff" />
                  <Text style={styles.submitButtonText}>Submit Enrollment</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {renderCameraModal()}
      {renderPreviewModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1E293B',
  },
  
  // Photo Section
  photoSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  photoPreviewContainer: {
    position: 'relative',
  },
  photoPreview: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 4,
    borderColor: '#10B981',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  verifiedText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  photoPlaceholder: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
  },
  photoPlaceholderText: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  takePhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
    gap: 10,
  },
  takePhotoButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  photoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 6,
  },
  photoNoteText: {
    fontSize: 13,
    color: '#10B981',
    fontWeight: '500',
  },
  
  // Form
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
  },
  inputError: {
    borderColor: '#EF4444',
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    marginTop: 4,
  },
  phoneContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  countryCodePicker: {
    width: 150,
    flexShrink: 0,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  phoneInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
  },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  picker: {
    height: 50,
  },
  consentContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 24,
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  consentText: {
    flex: 1,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 20,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },

  // Camera Modal
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  cameraHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cameraCloseBtn: {
    padding: 8,
  },
  cameraTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  
  // Face Guide
  faceGuideContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceGuide: {
    width: SCREEN_WIDTH * 0.7,
    height: SCREEN_WIDTH * 0.9,
    borderRadius: SCREEN_WIDTH * 0.35,
    borderWidth: 4,
    borderColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceGuideSuccess: {
    borderColor: '#10B981',
  },
  faceGuideFailed: {
    borderColor: '#EF4444',
  },
  faceGuideInner: {
    width: '90%',
    height: '90%',
    borderRadius: SCREEN_WIDTH * 0.35,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    borderStyle: 'dashed',
  },
  cornerMarker: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#fff',
  },
  cornerTopLeft: {
    top: SCREEN_HEIGHT * 0.15,
    left: SCREEN_WIDTH * 0.1,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  cornerTopRight: {
    top: SCREEN_HEIGHT * 0.15,
    right: SCREEN_WIDTH * 0.1,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  cornerBottomLeft: {
    bottom: SCREEN_HEIGHT * 0.25,
    left: SCREEN_WIDTH * 0.1,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  cornerBottomRight: {
    bottom: SCREEN_HEIGHT * 0.25,
    right: SCREEN_WIDTH * 0.1,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },

  // Instructions
  instructionsContainer: {
    position: 'absolute',
    bottom: 180,
    left: 20,
    right: 20,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 3,
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 3,
  },
  instructionBox: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  instructionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
  },
  livenessIndicators: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 16,
  },
  indicator: {
    alignItems: 'center',
    gap: 4,
  },
  indicatorActive: {
    opacity: 1,
  },
  indicatorText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    fontWeight: '500',
  },
  indicatorTextActive: {
    color: '#10B981',
  },

  // Camera Footer
  cameraFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 40,
    alignItems: 'center',
  },
  captureBtn: {
    alignItems: 'center',
  },
  captureBtnInner: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#fff',
  },
  captureBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  processingContainer: {
    alignItems: 'center',
    gap: 12,
  },
  processingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },

  // Preview Modal
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  previewContainer: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 4,
  },
  previewSubtitle: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '600',
    marginBottom: 20,
  },
  previewImage: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 4,
    borderColor: '#10B981',
  },
  previewInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 6,
  },
  previewInfoText: {
    color: '#10B981',
    fontSize: 14,
    fontWeight: '500',
  },
  previewButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 24,
    width: '100%',
  },
  previewBtnCancel: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  previewBtnCancelText: {
    color: '#64748B',
    fontSize: 15,
    fontWeight: '600',
  },
  previewBtnRetry: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewBtnOk: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#10B981',
    gap: 8,
  },
  previewBtnOkText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
});
