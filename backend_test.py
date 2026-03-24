#!/usr/bin/env python3
"""
CommunIDy Face Recognition API Test Suite
Testing FRT flow after model fix as requested
"""

import requests
import json
import base64
import time
from datetime import datetime

# Configuration
BASE_URL = "https://admin-security-hub-2.preview.emergentagent.com/api"
FACE_IMAGE_URL = "https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg"

def download_and_encode_face_image():
    """Download face image from Pexels and convert to base64"""
    try:
        print("\n🔄 Downloading test face image from Pexels...")
        response = requests.get(FACE_IMAGE_URL)
        response.raise_for_status()
        
        # Convert to base64
        face_image_base64 = base64.b64encode(response.content).decode('utf-8')
        print(f"✅ Face image downloaded and encoded (size: {len(face_image_base64)} chars)")
        return face_image_base64
    except Exception as e:
        print(f"❌ Failed to download face image: {str(e)}")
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

def test_face_enrollment():
    """Test 2: Face Enrollment - POST /api/auth/enroll with real face image"""
    print("\n" + "="*60)
    print("TEST 2: Face Enrollment - POST /api/auth/enroll")
    print("="*60)
    
    # Download face image
    face_image_base64 = download_and_encode_face_image()
    if not face_image_base64:
        print("❌ FAILED: Cannot proceed without face image")
        return False
    
    # Use exact payload as requested in review
    enrollment_data = {
        "name": "Jayamma Test",
        "phone": "+919481453508",
        "role": "Resident",
        "face_image_base64": face_image_base64,
        "device_hash": "test-device-jayamma",
        "device_platform": "android",
        "consent_accepted": True
    }
    
    try:
        response = requests.post(f"{BASE_URL}/auth/enroll", json=enrollment_data)
        print(f"Status Code: {response.status_code}")
        
        # Parse response
        try:
            response_json = response.json()
            print(f"Response: {json.dumps(response_json, indent=2)}")
        except:
            print(f"Raw Response: {response.text}")
            response_json = None
        
        if response.status_code == 200:
            print("✅ PASSED: User enrolled successfully")
            if response_json and response_json.get("success"):
                print(f"✅ User ID: {response_json.get('user_id')}")
                print(f"✅ Status: {response_json.get('status')}")
            return True
        elif response.status_code in [400, 422, 500]:
            print(f"❌ FAILED: Enrollment failed with status {response.status_code}")
            # Check if it's the Pydantic validation issue
            if "face_encoding" in response.text and "float_parsing" in response.text:
                print("🔍 ROOT CAUSE: Pydantic validation error - face_encoding expects List[float] but receiving face_id string")
            return False
        else:
            print(f"❌ FAILED: Unexpected status code {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ FAILED: Enrollment request failed: {e}")
        return False

def test_face_verification():
    """Test 3: Face Verification - POST /api/auth/verify with same face image"""
    print("\n" + "="*60)
    print("TEST 3: Face Verification - POST /api/auth/verify")
    print("="*60)
    
    # Use same face image
    face_image_base64 = download_and_encode_face_image()
    if not face_image_base64:
        print("❌ FAILED: Cannot proceed without face image")
        return False
    
    verification_data = {
        "face_image_base64": face_image_base64,
        "device_hash": "frt-test-device-001",
        "device_platform": "android"
    }
    
    try:
        response = requests.post(f"{BASE_URL}/auth/verify", json=verification_data)
        print(f"Status Code: {response.status_code}")
        
        # Parse response
        try:
            response_json = response.json()
            print(f"Response: {json.dumps(response_json, indent=2)}")
        except:
            print(f"Raw Response: {response.text}")
            response_json = None
        
        if response.status_code == 200:
            print("✅ PASSED: Face verification successful")
            return True
        elif response.status_code == 403:
            if "PENDING_APPROVAL" in response.text:
                print("✅ PASSED: User pending approval (expected behavior)")
                return True
            else:
                print(f"❌ FAILED: Access denied - {response.text}")
                return False
        elif response.status_code == 404:
            print("❌ FAILED: Face not recognized (user may not be enrolled)")
            return False
        else:
            print(f"❌ FAILED: Unexpected status code {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ FAILED: Verification request failed: {e}")
        return False

# Removed duplicate functions - using the first versions above

def main():
    """Run the complete FRT test suite as requested"""
    print("🚀 STARTING CommunIDy Face Recognition API Tests")
    print(f"Backend URL: {BASE_URL}")
    print(f"Test Image URL: {FACE_IMAGE_URL}")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("="*80)
    
    # Test results tracking
    test_results = []
    
    # Test 1: Health Check
    print("\n🔍 Running Health Check...")
    health_check_passed = test_health_check()
    test_results.append(("Health Check", health_check_passed))
    
    # Test 2: Face Enrollment  
    print("\n🔍 Running Face Enrollment...")
    enrollment_passed = test_face_enrollment()
    test_results.append(("Face Enrollment", enrollment_passed))
    
    # Test 3: Face Verification
    print("\n🔍 Running Face Verification...")
    verification_passed = test_face_verification()
    test_results.append(("Face Verification", verification_passed))
    
    # Summary Report
    print("\n" + "="*80)
    print("📊 FINAL RESULTS SUMMARY")
    print("="*80)
    
    passed_tests = sum(1 for _, passed in test_results if passed)
    total_tests = len(test_results)
    
    for test_name, passed in test_results:
        status = "✅ PASSED" if passed else "❌ FAILED"
        print(f"{status}: {test_name}")
    
    print(f"\nOverall: {passed_tests}/{total_tests} tests passed ({(passed_tests/total_tests)*100:.1f}%)")
    
    # Key findings
    print("\n" + "="*80)
    print("🔍 KEY FINDINGS")
    print("="*80)
    
    if enrollment_passed:
        print("✅ Face enrollment working - model fix successful")
    else:
        print("❌ Face enrollment still failing - model issue persists")
        
    if verification_passed:
        print("✅ Face verification working correctly")
    else:
        print("⚠️  Face verification issue - may need admin approval")

if __name__ == "__main__":
    main()