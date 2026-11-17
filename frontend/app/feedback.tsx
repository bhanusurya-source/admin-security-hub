import '@/src/utils/webAlert';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

// Platform-specific shadow styles
const cardShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  android: {
    elevation: 2,
  },
  web: {
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)',
  },
  default: {},
});

type OverallExperience = 'very_good' | 'good' | 'average' | 'poor' | null;
type FRTExperience = 'smooth' | 'slow' | 'failed_otp' | 'failed_completely' | null;
type OTPReason = 'face_not_detected' | 'poor_lighting' | 'camera_issue' | 'app_error' | 'not_comfortable' | 'other';
type TrustLevel = 'very_comfortable' | 'somewhat_comfortable' | 'not_comfortable' | 'prefer_otp' | null;
type IssueType = 'frt_failed' | 'otp_issue' | 'app_crash' | 'app_slow' | 'other' | null;

export default function Feedback() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  
  // Form state
  const [overallExperience, setOverallExperience] = useState<OverallExperience>(null);
  const [frtExperience, setFrtExperience] = useState<FRTExperience>(null);
  const [otpReasons, setOtpReasons] = useState<OTPReason[]>([]);
  const [easeOfUse, setEaseOfUse] = useState<number>(0);
  const [trustLevel, setTrustLevel] = useState<TrustLevel>(null);
  const [openFeedback, setOpenFeedback] = useState('');
  const [hasTechnicalIssue, setHasTechnicalIssue] = useState(false);
  const [issueType, setIssueType] = useState<IssueType>(null);

  const showOTPSection = frtExperience === 'failed_otp' || frtExperience === 'failed_completely';

  const toggleOTPReason = (reason: OTPReason) => {
    if (otpReasons.includes(reason)) {
      setOtpReasons(otpReasons.filter(r => r !== reason));
    } else {
      setOtpReasons([...otpReasons, reason]);
    }
  };

  const handleSubmit = async () => {
    // Validation
    if (!overallExperience) {
      Alert.alert('Required', 'Please rate your overall experience');
      return;
    }
    if (!frtExperience) {
      Alert.alert('Required', 'Please answer the Face Recognition question');
      return;
    }

    setLoading(true);
    try {
      const userId = await AsyncStorage.getItem('user_id');
      
      const feedbackData = {
        user_id: userId,
        overall_experience: overallExperience,
        frt_experience: frtExperience,
        otp_reasons: showOTPSection ? otpReasons : [],
        ease_of_use: easeOfUse,
        trust_level: trustLevel,
        open_feedback: openFeedback,
        has_technical_issue: hasTechnicalIssue,
        issue_type: hasTechnicalIssue ? issueType : null,
        submitted_at: new Date().toISOString(),
      };

      // Try to submit to backend, but don't fail if it doesn't exist
      try {
        await axios.post(`${BACKEND_URL}/api/feedback`, feedbackData);
      } catch (error) {
        // Store locally if API fails
        const existingFeedback = await AsyncStorage.getItem('pending_feedback');
        const feedbackArray = existingFeedback ? JSON.parse(existingFeedback) : [];
        feedbackArray.push(feedbackData);
        await AsyncStorage.setItem('pending_feedback', JSON.stringify(feedbackArray));
      }

      Alert.alert(
        'Thank You! 🙏',
        'Your feedback helps us improve CommunIDy. We appreciate your time!',
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to submit feedback. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderOverallExperience = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Overall Experience *</Text>
      <Text style={styles.sectionQuestion}>How was your overall experience?</Text>
      <View style={styles.optionsRow}>
        {[
          { value: 'very_good', label: 'Very Good', icon: '⭐' },
          { value: 'good', label: 'Good', icon: '🙂' },
          { value: 'average', label: 'Average', icon: '😐' },
          { value: 'poor', label: 'Poor', icon: '⚠️' },
        ].map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.experienceOption,
              overallExperience === option.value && styles.experienceOptionSelected,
            ]}
            onPress={() => setOverallExperience(option.value as OverallExperience)}
          >
            <Text style={styles.experienceEmoji}>{option.icon}</Text>
            <Text style={[
              styles.experienceLabel,
              overallExperience === option.value && styles.experienceLabelSelected,
            ]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderFRTExperience = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Face Recognition Experience *</Text>
      <Text style={styles.sectionQuestion}>Did Face Recognition work as expected?</Text>
      {[
        { value: 'smooth', label: 'Yes, it worked smoothly' },
        { value: 'slow', label: 'It worked but took time' },
        { value: 'failed_otp', label: 'It failed and I used OTP' },
        { value: 'failed_completely', label: 'It failed completely' },
      ].map((option) => (
        <TouchableOpacity
          key={option.value}
          style={[
            styles.radioOption,
            frtExperience === option.value && styles.radioOptionSelected,
          ]}
          onPress={() => setFrtExperience(option.value as FRTExperience)}
        >
          <View style={[
            styles.radioCircle,
            frtExperience === option.value && styles.radioCircleSelected,
          ]}>
            {frtExperience === option.value && <View style={styles.radioInner} />}
          </View>
          <Text style={styles.radioLabel}>{option.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderOTPSection = () => {
    if (!showOTPSection) return null;

    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>OTP Fallback</Text>
        <Text style={styles.sectionQuestion}>Why did you use OTP instead of Face Recognition?</Text>
        <Text style={styles.sectionHint}>(Select all that apply)</Text>
        {[
          { value: 'face_not_detected', label: 'Face not detected' },
          { value: 'poor_lighting', label: 'Poor lighting' },
          { value: 'camera_issue', label: 'Camera issue' },
          { value: 'app_error', label: 'App error' },
          { value: 'not_comfortable', label: 'Not comfortable using face login' },
          { value: 'other', label: 'Other' },
        ].map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.checkboxOption,
              otpReasons.includes(option.value as OTPReason) && styles.checkboxOptionSelected,
            ]}
            onPress={() => toggleOTPReason(option.value as OTPReason)}
          >
            <View style={[
              styles.checkbox,
              otpReasons.includes(option.value as OTPReason) && styles.checkboxSelected,
            ]}>
              {otpReasons.includes(option.value as OTPReason) && (
                <Ionicons name="checkmark" size={14} color="#fff" />
              )}
            </View>
            <Text style={styles.checkboxLabel}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderEaseOfUse = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Ease of Use</Text>
      <Text style={styles.sectionQuestion}>How easy was the app to use?</Text>
      <View style={styles.scaleContainer}>
        <View style={styles.scaleLabelsRow}>
          <Text style={styles.scaleLabelLeft}>Very Difficult</Text>
          <Text style={styles.scaleLabelRight}>Very Easy</Text>
        </View>
        <View style={styles.scaleButtons}>
          {[1, 2, 3, 4, 5].map((num) => (
            <TouchableOpacity
              key={num}
              style={[
                styles.scaleButton,
                easeOfUse === num && styles.scaleButtonSelected,
              ]}
              onPress={() => setEaseOfUse(num)}
            >
              <Text style={[
                styles.scaleNumber,
                easeOfUse === num && styles.scaleNumberSelected,
              ]}>{num}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );

  const renderTrustLevel = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Trust & Comfort</Text>
      <Text style={styles.sectionQuestion}>How comfortable are you using Face Recognition for security?</Text>
      <Text style={styles.sectionHint}>(Critical for go-to-market decisions)</Text>
      {[
        { value: 'very_comfortable', label: 'Very comfortable' },
        { value: 'somewhat_comfortable', label: 'Somewhat comfortable' },
        { value: 'not_comfortable', label: 'Not comfortable' },
        { value: 'prefer_otp', label: 'Prefer OTP only' },
      ].map((option) => (
        <TouchableOpacity
          key={option.value}
          style={[
            styles.radioOption,
            trustLevel === option.value && styles.radioOptionSelected,
          ]}
          onPress={() => setTrustLevel(option.value as TrustLevel)}
        >
          <View style={[
            styles.radioCircle,
            trustLevel === option.value && styles.radioCircleSelected,
          ]}>
            {trustLevel === option.value && <View style={styles.radioInner} />}
          </View>
          <Text style={styles.radioLabel}>{option.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderOpenFeedback = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Open Feedback</Text>
      <Text style={styles.sectionQuestion}>Tell us what worked well or what did not.</Text>
      <Text style={styles.sectionHint}>(Optional, max 500 characters)</Text>
      <TextInput
        style={styles.textArea}
        multiline
        numberOfLines={4}
        maxLength={500}
        placeholder="Share your thoughts..."
        value={openFeedback}
        onChangeText={setOpenFeedback}
        textAlignVertical="top"
      />
      <Text style={styles.charCount}>{openFeedback.length}/500</Text>
    </View>
  );

  const renderBugReporting = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Bug Reporting</Text>
      <TouchableOpacity
        style={styles.checkboxOption}
        onPress={() => setHasTechnicalIssue(!hasTechnicalIssue)}
      >
        <View style={[
          styles.checkbox,
          hasTechnicalIssue && styles.checkboxSelected,
        ]}>
          {hasTechnicalIssue && (
            <Ionicons name="checkmark" size={14} color="#fff" />
          )}
        </View>
        <Text style={styles.checkboxLabel}>I faced a technical issue</Text>
      </TouchableOpacity>

      {hasTechnicalIssue && (
        <View style={styles.issueTypeContainer}>
          <Text style={styles.issueTypeLabel}>Issue Type:</Text>
          {[
            { value: 'frt_failed', label: 'Face recognition failed' },
            { value: 'otp_issue', label: 'OTP issue' },
            { value: 'app_crash', label: 'App crash' },
            { value: 'app_slow', label: 'App slow' },
            { value: 'other', label: 'Other' },
          ].map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.issueOption,
                issueType === option.value && styles.issueOptionSelected,
              ]}
              onPress={() => setIssueType(option.value as IssueType)}
            >
              <Text style={[
                styles.issueOptionText,
                issueType === option.value && styles.issueOptionTextSelected,
              ]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={styles.title}>CommunIDy Prototype Feedback</Text>
          <Text style={styles.subtitle}>Your feedback helps us improve</Text>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderOverallExperience()}
        {renderFRTExperience()}
        {renderOTPSection()}
        {renderEaseOfUse()}
        {renderTrustLevel()}
        {renderOpenFeedback()}
        {renderBugReporting()}

        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="send" size={20} color="#fff" />
              <Text style={styles.submitButtonText}>Submit Feedback</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    padding: 8,
  },
  headerTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  subtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  sectionQuestion: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
  },
  sectionHint: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginBottom: 12,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  experienceOption: {
    flex: 1,
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    marginHorizontal: 4,
  },
  experienceOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  experienceEmoji: {
    fontSize: 24,
    marginBottom: 4,
  },
  experienceLabel: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
  experienceLabelSelected: {
    color: '#2563EB',
    fontWeight: '600',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  radioOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  radioCircleSelected: {
    borderColor: '#2563EB',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2563EB',
  },
  radioLabel: {
    fontSize: 14,
    color: '#1E293B',
    flex: 1,
  },
  checkboxOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  checkboxOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxSelected: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  checkboxLabel: {
    fontSize: 14,
    color: '#1E293B',
    flex: 1,
  },
  scaleContainer: {
    alignItems: 'center',
  },
  scaleLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  scaleLabelLeft: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  scaleLabelRight: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  scaleButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  scaleButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scaleButtonSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#2563EB',
  },
  scaleNumber: {
    fontSize: 18,
    fontWeight: '600',
    color: '#64748B',
  },
  scaleNumberSelected: {
    color: '#fff',
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#1E293B',
    minHeight: 100,
    backgroundColor: '#F8FAFC',
  },
  charCount: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'right',
    marginTop: 4,
  },
  issueTypeContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  issueTypeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 8,
  },
  issueOption: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  issueOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  issueOptionText: {
    fontSize: 13,
    color: '#475569',
  },
  issueOptionTextSelected: {
    color: '#2563EB',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
    gap: 8,
  },
  submitButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
