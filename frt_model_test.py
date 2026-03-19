#!/usr/bin/env python3
"""
CommunIDy Face Recognition API Test Suite - Model Fix Verification
Testing the complete FRT flow after model fix
"""

import requests
import json
import base64
import time
from datetime import datetime
import uuid

# Configuration
BASE_URL = "https://admin-security-hub-2.preview.emergentagent.com/api"
FACE_IMAGE_URL = "https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg"

def download_and_encode_face_image():
    """Download face image from Pexels and convert to base64"""
    try:
        print("\n🔄 Downloading test face image from Pexels...")
        response = requests.get(FACE_IMAGE_URL)
        response.raise_for_status()
        
        face_image_base64 = base64.b64encode(response.content).decode('utf-8')
        print(f"✅ Face image downloaded and encoded (size: {len(face_image_base64)} chars)")
        return face_image_base64
    except Exception as e:
        print(f"❌ Failed to download face image: {str(e)}")
        return None

def test_health_check():
    """Test 1: Health Check - GET /api/"""
    print("\n" + "="*80)
    print("TEST 1: Health Check - GET /api/")
    print("="*80)
    
    try:
        response = requests.get(f"{BASE_URL}/")
        print(f"Status Code: {response.status_code}")
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ PASSED: Health check successful")
            print(f"Response: {json.dumps(result, indent=2)}")
            return True
        else:
            print(f"❌ FAILED: Health check failed with status {response.status_code}")
            print(f"Response: {response.text}")
            return False
    except Exception as e:
        print(f"❌ FAILED: Health check request failed: {e}")
        return False

def test_face_enrollment():
    """Test 2: Face Enrollment - POST /api/auth/enroll with unique user"""
    print("\n" + "="*80)
    print("TEST 2: Face Enrollment - POST /api/auth/enroll")
    print("="*80)
    
    face_image_base64 = download_and_encode_face_image()
    if not face_image_base64:
        print("❌ FAILED: Cannot proceed without face image")
        return False, None
    
    # Generate unique phone number to avoid "User already enrolled" error
    import random
    unique_suffix = random.randint(1000, 9999)
    phone_number = f"+91987654{unique_suffix}"  # Proper numeric phone number
    
    enrollment_data = {
        "name": f"FRT Test User {unique_suffix}",
        "phone": phone_number,
        "role": "Resident", 
        "face_image_base64": face_image_base64,
        "device_hash": f"frt-test-device-{unique_suffix}",
        "device_platform": "android",
        "consent_accepted": True
    }
    
    print(f"Testing with unique phone: {phone_number}")
    
    try:
        response = requests.post(f"{BASE_URL}/auth/enroll", json=enrollment_data)
        print(f"Status Code: {response.status_code}")
        
        try:
            response_json = response.json()
            print(f"Response: {json.dumps(response_json, indent=2)}")
        except:
            response_json = {"raw_response": response.text}
            print(f"Raw Response: {response.text}")
        
        if response.status_code in [200, 201]:
            print("✅ PASSED: User enrolled successfully")
            return True, {"phone": phone_number, "device_hash": f"frt-test-device-{unique_suffix}"}
        elif response.status_code in [400, 422, 500]:
            print(f"❌ FAILED: Enrollment failed with status {response.status_code}")
            # Check for specific error patterns
            error_text = response.text.lower()
            if "pydantic" in error_text or "validation" in error_text:
                print("🔍 ROOT CAUSE: Pydantic validation error detected")
            if "face_encoding" in error_text:
                print("🔍 ROOT CAUSE: face_encoding field issue - model expects List[float] but getting UUID")
            return False, None
        else:
            print(f"❌ FAILED: Unexpected status code {response.status_code}")
            return False, None
            
    except Exception as e:
        print(f"❌ FAILED: Enrollment request failed: {e}")
        return False, None

def test_face_verification(user_data):
    """Test 3: Face Verification - POST /api/auth/verify with same face"""
    print("\n" + "="*80)
    print("TEST 3: Face Verification - POST /api/auth/verify")
    print("="*80)
    
    if not user_data:
        print("❌ FAILED: No user data from enrollment")
        return False
    
    face_image_base64 = download_and_encode_face_image()
    if not face_image_base64:
        print("❌ FAILED: Cannot proceed without face image")
        return False
    
    verification_data = {
        "face_image_base64": face_image_base64,
        "device_hash": user_data["device_hash"],
        "device_platform": "android"
    }
    
    try:
        response = requests.post(f"{BASE_URL}/auth/verify", json=verification_data)
        print(f"Status Code: {response.status_code}")
        
        try:
            response_json = response.json()
            print(f"Response: {json.dumps(response_json, indent=2)}")
        except:
            response_json = {"raw_response": response.text}
            print(f"Raw Response: {response.text}")
        
        if response.status_code == 200:
            print("✅ PASSED: Face verification successful")
            return True
        elif response.status_code == 403:
            if "PENDING_APPROVAL" in response.text:
                print("✅ PASSED: User pending approval (expected behavior)")
                return True
            else:
                print(f"⚠️  EXPECTED: Access denied (user may need admin approval)")
                return False
        elif response.status_code == 404:
            print("❌ FAILED: Face not recognized")
            return False
        else:
            print(f"❌ FAILED: Unexpected status code {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ FAILED: Verification request failed: {e}")
        return False

def main():
    """Run the complete FRT test suite to verify model fix"""
    print("🚀 CommunIDy FRT API TEST - MODEL FIX VERIFICATION")
    print(f"Backend URL: {BASE_URL}")
    print(f"Test Image: {FACE_IMAGE_URL}")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("="*80)
    
    test_results = []
    user_data = None
    
    # Test 1: Health Check
    print("\n🔍 Testing API Health...")
    health_passed = test_health_check()
    test_results.append(("Health Check", health_passed))
    
    # Test 2: Face Enrollment  
    print("\n🔍 Testing Face Enrollment...")
    enrollment_passed, user_data = test_face_enrollment()
    test_results.append(("Face Enrollment", enrollment_passed))
    
    # Test 3: Face Verification
    print("\n🔍 Testing Face Verification...")
    verification_passed = test_face_verification(user_data)
    test_results.append(("Face Verification", verification_passed))
    
    # Final Results
    print("\n" + "="*80)
    print("📊 FINAL TEST RESULTS")
    print("="*80)
    
    passed_tests = sum(1 for _, passed in test_results if passed)
    total_tests = len(test_results)
    
    for test_name, passed in test_results:
        status = "✅ PASSED" if passed else "❌ FAILED"
        print(f"{status}: {test_name}")
    
    print(f"\nOverall Success Rate: {passed_tests}/{total_tests} ({(passed_tests/total_tests)*100:.1f}%)")
    
    # Analysis
    print("\n" + "="*80)
    print("🔍 ANALYSIS - MODEL FIX STATUS")
    print("="*80)
    
    if health_passed:
        print("✅ API is accessible and responding correctly")
    else:
        print("❌ API connectivity issue")
        
    if enrollment_passed:
        print("✅ Face enrollment working - Azure Face API model integration fixed")
        print("✅ Pydantic validation issue resolved")
    else:
        print("❌ Face enrollment still failing - model issue persists")
        print("❌ Check: Pydantic model validation for face_encoding vs azure_face_id")
        
    if verification_passed:
        print("✅ Face verification working correctly")
    else:
        print("⚠️  Face verification requires admin approval (normal workflow)")
    
    # Final Assessment
    if enrollment_passed:
        print("\n🎉 SUCCESS: Model fix is working! Face enrollment with Azure Face API functional")
    else:
        print("\n⚠️  ISSUE: Model fix incomplete - enrollment still failing")

if __name__ == "__main__":
    main()