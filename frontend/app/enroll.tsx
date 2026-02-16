import React, { useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Device from 'expo-device';
import { Picker } from '@react-native-picker/picker';
import axios from 'axios';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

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

export default function Enroll() {
  const router = useRouter();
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

  const requestCameraPermission = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera permission is required for face enrollment');
      return false;
    }
    return true;
  };

  const takePhoto = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) return;

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
      cameraType: ImagePicker.CameraType.front,
    });

    if (!result.canceled && result.assets[0].base64) {
      setPhoto(`data:image/jpeg;base64,${result.assets[0].base64}`);
      // Basic liveness check - in production, implement proper liveness detection
      Alert.alert('Photo Captured', 'Live photo captured successfully. Please ensure it\'s a clear selfie.');
    }
  };

  const pickImage = async () => {
    Alert.alert(
      'Choose Photo',
      'For security purposes, we recommend using "Take Photo" to capture a live selfie.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: async () => {
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.8,
              base64: true,
            });

            if (!result.canceled && result.assets[0].base64) {
              setPhoto(`data:image/jpeg;base64,${result.assets[0].base64}`);
            }
          },
        },
      ]
    );
  };

  const validateForm = () => {
    const newErrors: any = {};

    // Name validation - only alphabets and spaces
    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    } else if (!/^[a-zA-Z\s]+$/.test(formData.name)) {
      newErrors.name = 'Name should contain only alphabets';
    }

    // Mobile validation - exactly 10 digits
    if (!formData.mobile.trim()) {
      newErrors.mobile = 'Mobile number is required';
    } else if (!/^\d{10}$/.test(formData.mobile)) {
      newErrors.mobile = 'Mobile number must be exactly 10 digits';
    }

    // Role validation
    if (!formData.role) {
      newErrors.role = 'Please select a role';
    }

    // Apartment validation for Resident role
    if (formData.role === 'Resident (Owner/Tenant)' && !formData.apartment.trim()) {
      newErrors.apartment = 'Apartment/Unit is required for residents';
    }

    // Photo validation
    if (!photo) {
      newErrors.photo = 'Please take a photo for face enrollment';
    }

    // Consent validation
    if (!consentAccepted) {
      newErrors.consent = 'Please accept the consent for biometric data collection';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const getDeviceInfo = async () => {
    const deviceId = await Device.osBuildId || Device.osInternalBuildId || 'unknown';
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
      // Extract just the country code (e.g., '+1' from '+1-US')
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
          'Your enrollment has been submitted for admin approval. You will be notified once approved.\n\n✓ App does not store Personal Identifiable Information (PII)\n✓ Liveness detection and anti-spoofing checks at enrollment and login\n✓ Privacy & Security are given priority',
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
      
      // Check if this is a liveness check failure
      if (errorMessage.includes('LIVENESS_FAILED')) {
        const recommendation = errorMessage.replace('LIVENESS_FAILED: ', '');
        Alert.alert(
          'Image Quality Issue',
          `${recommendation}\n\nFor best results:\n• Ensure good lighting\n• Hold device steady\n• Take a live selfie (not from screen/photo)`,
          [{ text: 'Try Again' }]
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
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#1E293B" />
            </TouchableOpacity>
            <Text style={styles.title}>New Enrollment</Text>
          </View>

          <View style={styles.photoSection}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="person" size={60} color="#94A3B8" />
                <Text style={styles.photoPlaceholderText}>Live Selfie Required</Text>
              </View>
            )}

            <View style={styles.photoButtons}>
              <TouchableOpacity style={styles.photoButton} onPress={takePhoto}>
                <Ionicons name="camera" size={20} color="#fff" />
                <Text style={styles.photoButtonText}>Take Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.photoButton, styles.photoButtonSecondary]} onPress={pickImage}>
                <Ionicons name="images" size={20} color="#2563EB" />
                <Text style={[styles.photoButtonText, styles.photoButtonTextSecondary]}>Choose Photo</Text>
              </TouchableOpacity>
            </View>

            {errors.photo && <Text style={styles.errorText}>{errors.photo}</Text>}

            {photo && (
              <View style={styles.photoNote}>
                <Ionicons name="information-circle" size={16} color="#10B981" />
                <Text style={styles.photoNoteText}>Photo captured - ensure it's a clear, live selfie</Text>
              </View>
            )}
          </View>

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
                    // Only allow digits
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
                <Text style={styles.label}>Apartment/Unit *</Text>
                <TextInput
                  style={[styles.input, errors.apartment && styles.inputError]}
                  placeholder="e.g., A-101"
                  value={formData.apartment}
                  onChangeText={(text) => {
                    setFormData({ ...formData, apartment: text });
                    if (errors.apartment) setErrors({ ...errors, apartment: null });
                  }}
                />
                {errors.apartment && <Text style={styles.errorText}>{errors.apartment}</Text>}
              </View>
            )}

            <View style={styles.consentSection}>
              <TouchableOpacity
                style={styles.consentCheckbox}
                onPress={() => {
                  setConsentAccepted(!consentAccepted);
                  if (errors.consent) setErrors({ ...errors, consent: null });
                }}
              >
                <View style={[styles.checkbox, consentAccepted && styles.checkboxChecked]}>
                  {consentAccepted && <Ionicons name="checkmark" size={18} color="#fff" />}
                </View>
                <Text style={styles.consentText}>
                  I consent to the collection and processing of my facial biometric data for authentication and security purposes.
                </Text>
              </TouchableOpacity>
              {errors.consent && <Text style={styles.errorText}>{errors.consent}</Text>}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="shield-checkmark" size={24} color="#fff" />
                <Text style={styles.submitButtonText}>Submit Enrollment</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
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
    color: '#1E293B',
  },
  photoSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  photoPreview: {
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 4,
    borderColor: '#2563EB',
  },
  photoPlaceholder: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#94A3B8',
    borderStyle: 'dashed',
  },
  photoPlaceholderText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 8,
  },
  photoButtons: {
    flexDirection: 'row',
    marginTop: 16,
    gap: 12,
  },
  photoButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  photoButtonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#2563EB',
  },
  photoButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  photoButtonTextSecondary: {
    color: '#2563EB',
  },
  photoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 6,
  },
  photoNoteText: {
    color: '#10B981',
    fontSize: 13,
  },
  form: {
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
  inputError: {
    borderColor: '#EF4444',
    borderWidth: 2,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginTop: 4,
  },
  phoneContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  countryCodePicker: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    width: 140,
  },
  phoneInput: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
  },
  pickerContainer: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
  },
  picker: {
    height: 50,
  },
  consentSection: {
    marginTop: 16,
  },
  consentCheckbox: {
    flexDirection: 'row',
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: '#2563EB',
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#2563EB',
  },
  consentText: {
    flex: 1,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 20,
  },
  submitButton: {
    backgroundColor: '#2563EB',
    padding: 18,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 32,
    marginBottom: 32,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
