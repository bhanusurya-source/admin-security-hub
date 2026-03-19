#!/usr/bin/env python3
"""
CommunIDy Face Recognition API Test Suite
Testing with NEW Azure credentials as requested
"""

import requests
import json
import base64
import time
from datetime import datetime

# Configuration
BASE_URL = "https://admin-security-hub-2.preview.emergentagent.com/api"
FACE_IMAGE_PATH = "/app/face_test_image.jpg"

def load_and_encode_face_image():
    """Load face image and convert to base64"""
    try:
        with open(FACE_IMAGE_PATH, 'rb') as image_file:
            image_data = image_file.read()
            base64_image = base64.b64encode(image_data).decode('utf-8')
            print(f"✅ Face image loaded and encoded (size: {len(image_data)} bytes)")
            return base64_image
    except Exception as e:
        print(f"❌ Failed to load face image: {e}")
        return None

def test_health_check():
    """Test 1: Health Check - GET /api/"""
    print("\n" + "="*60)
    print("TEST 1: Health Check - GET /api/")
    print("="*60)
    
    try:
        response = requests.get(f"{BASE_URL}/")
        print(f"Status Code: {response.status_code}")
        
        if response.status_code == 200:
            print("✅ PASSED: Health check successful")
            print(f"Response: {response.json()}")
            return True
        else:
            print(f"❌ FAILED: Health check failed with status {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ FAILED: Health check request failed: {e}")
        return False

def test_face_enrollment(face_image_base64):
    """Test 2: Face Enrollment - POST /api/auth/enroll"""
    print("\n" + "="*60)
    print("TEST 2: Face Enrollment - POST /api/auth/enroll")
    print("="*60)
    
    # Use realistic test data as instructed (not dummy data)
    enrollment_data = {
        "name": "Alex Johnson",
        "phone": "+919876543210",
        "role": "Resident",
        "face_image_base64": face_image_base64,
        "device_hash": "prod-device-alex-2026",
        "device_platform": "android",
        "device_name": "Samsung Galaxy S24",
        "consent_accepted": True,
        "liveness_check_passed": True
    }
    
    try:
        headers = {'Content-Type': 'application/json'}
        response = requests.post(f"{BASE_URL}/auth/enroll", 
                               json=enrollment_data, 
                               headers=headers)
        
        print(f"Status Code: {response.status_code}")
        response_json = response.json() if response.headers.get('content-type', '').startswith('application/json') else None
        
        if response.status_code == 200 or response.status_code == 201:
            print("✅ PASSED: Face enrollment successful")
            if response_json:
                print(f"Response: {json.dumps(response_json, indent=2)}")
                # Store face_id if available for verification test
                face_id = response_json.get('face_id')
                if face_id:
                    print(f"Face ID: {face_id}")
                return True, response_json
            else:
                print(f"Response: {response.text}")
                return True, None
        else:
            print(f"❌ FAILED: Face enrollment failed with status {response.status_code}")
            if response_json:
                print(f"Error Response: {json.dumps(response_json, indent=2)}")
            else:
                print(f"Error Response: {response.text}")
            return False, response_json
    except Exception as e:
        print(f"❌ FAILED: Face enrollment request failed: {e}")
        return False, None

def test_face_verification(face_image_base64):
    """Test 3: Face Verification - POST /api/auth/verify"""
    print("\n" + "="*60)
    print("TEST 3: Face Verification - POST /api/auth/verify") 
    print("="*60)
    
    verification_data = {
        "face_image_base64": face_image_base64,
        "device_hash": "prod-device-alex-2026",
        "device_platform": "android"
    }
    
    try:
        headers = {'Content-Type': 'application/json'}
        response = requests.post(f"{BASE_URL}/auth/verify", 
                               json=verification_data, 
                               headers=headers)
        
        print(f"Status Code: {response.status_code}")
        response_json = response.json() if response.headers.get('content-type', '').startswith('application/json') else None
        
        if response.status_code == 200:
            print("✅ PASSED: Face verification successful")
            if response_json:
                print(f"Response: {json.dumps(response_json, indent=2)}")
                # Check if we got a valid token
                if 'access_token' in response_json:
                    print(f"✅ Access token received: {response_json['access_token'][:50]}...")
                return True, response_json
            else:
                print(f"Response: {response.text}")
                return True, None
        elif response.status_code == 404:
            print("⚠️  EXPECTED: Face not recognized (this might be expected if enrollment didn't complete)")
            if response_json:
                print(f"Response: {json.dumps(response_json, indent=2)}")
            else:
                print(f"Response: {response.text}")
            return False, response_json
        elif response.status_code == 403:
            print("⚠️  EXPECTED: User might need admin approval first")
            if response_json:
                print(f"Response: {json.dumps(response_json, indent=2)}")
            else:
                print(f"Response: {response.text}")
            return False, response_json
        else:
            print(f"❌ FAILED: Face verification failed with status {response.status_code}")
            if response_json:
                print(f"Error Response: {json.dumps(response_json, indent=2)}")
            else:
                print(f"Error Response: {response.text}")
            return False, response_json
    except Exception as e:
        print(f"❌ FAILED: Face verification request failed: {e}")
        return False, None

def main():
    """Run all tests for CommunIDy Face Recognition API"""
    print("🚀 STARTING CommunIDy Face Recognition API Tests")
    print(f"Backend URL: {BASE_URL}")
    print(f"Test Image: {FACE_IMAGE_PATH}")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Load face image
    face_image_base64 = load_and_encode_face_image()
    if not face_image_base64:
        print("❌ CRITICAL ERROR: Cannot load face image. Aborting tests.")
        return
    
    # Test results tracking
    test_results = []
    
    # Test 1: Health Check
    health_check_passed = test_health_check()
    test_results.append(("Health Check", health_check_passed))
    
    # Test 2: Face Enrollment
    enrollment_passed, enrollment_response = test_face_enrollment(face_image_base64)
    test_results.append(("Face Enrollment", enrollment_passed))
    
    # Test 3: Face Verification (only if enrollment passed or if we want to test anyway)
    verification_passed, verification_response = test_face_verification(face_image_base64)
    test_results.append(("Face Verification", verification_passed))
    
    # Summary Report
    print("\n" + "="*80)
    print("FINAL RESULTS SUMMARY")
    print("="*80)
    
    passed_tests = sum(1 for _, passed in test_results if passed)
    total_tests = len(test_results)
    
    for test_name, passed in test_results:
        status = "✅ PASSED" if passed else "❌ FAILED"
        print(f"{status}: {test_name}")
    
    print(f"\nOverall: {passed_tests}/{total_tests} tests passed ({(passed_tests/total_tests)*100:.1f}%)")
    
    # Detailed Analysis
    print("\n" + "="*80)
    print("DETAILED ANALYSIS")
    print("="*80)
    
    if health_check_passed:
        print("✅ API is accessible and responding")
    else:
        print("❌ API health check failed - check server status")
    
    if enrollment_passed:
        print("✅ Face enrollment working with Azure Face API")
        if enrollment_response and 'face_id' in enrollment_response:
            print("✅ Azure Face API successfully processed face image")
    else:
        print("❌ Face enrollment failed - check Azure Face API status")
    
    if verification_passed:
        print("✅ Face verification working correctly")
    else:
        print("⚠️  Face verification failed - this might be expected if:")
        print("   - User needs admin approval after enrollment") 
        print("   - Face was not properly enrolled")
        print("   - Azure Face API limitations")
    
    print("\n" + "="*80)
    print("AZURE FACE API STATUS")
    print("="*80)
    print("Previous testing showed 'UnsupportedFeature' errors due to Microsoft approval requirements.")
    print("This test will verify if the NEW Azure credentials have proper approvals.")
    
    if enrollment_passed and verification_passed:
        print("🎉 SUCCESS: Azure Face API is fully functional with new credentials!")
    elif enrollment_passed:
        print("⚠️  PARTIAL: Enrollment works but verification needs investigation")
    else:
        print("❌ ISSUE: Azure Face API still has limitations - check Microsoft approval status")

if __name__ == "__main__":
    main()