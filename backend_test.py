#!/usr/bin/env python3
"""
CommunIDy Face Recognition with LargePersonGroup Testing
Tests the complete flow: Enrollment → Admin Approval → Training → Verification
"""

import requests
import base64
import json
import time
from datetime import datetime
from PIL import Image
import io

# Backend URL from review request
BACKEND_URL = "https://admin-security-hub-2.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

# Test credentials
ADMIN_PHONE = "+919739010712"  # SuperAdmin Bhanu from review request
TEST_USER_PHONE = "+919123456789"  # From review request
TEST_USER_NAME = "PersonGroup Test User"

# Real face image URL from review request
FACE_IMAGE_URL = "https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg"

def download_and_encode_image(url):
    """Download image from URL and convert to base64"""
    try:
        response = requests.get(url, timeout=30)
        response.raise_for_status()
        
        # Convert to base64
        image_base64 = base64.b64encode(response.content).decode('utf-8')
        print(f"✅ Downloaded and encoded image from {url}")
        return image_base64
    except Exception as e:
        print(f"❌ Failed to download image: {str(e)}")
        return None

def test_health_check():
    """Test basic API health"""
    try:
        response = requests.get(f"{API_BASE}/", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Health Check: {data.get('message', 'OK')}")
            return True
        else:
            print(f"❌ Health Check Failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Health Check Error: {str(e)}")
        return False

def get_admin_token():
    """Get admin token for approvals"""
    try:
        # Try to get existing admin token
        response = requests.post(f"{API_BASE}/setup/admin", json={
            "name": "SuperAdmin Bhanu",
            "phone": ADMIN_PHONE
        }, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                token = data.get("access_token")
                print(f"✅ Admin Token Obtained: {data.get('message')}")
                return token
            else:
                print(f"❌ Admin Token Failed: {data}")
                return None
        else:
            print(f"❌ Admin Token Request Failed: {response.status_code} - {response.text}")
            return None
    except Exception as e:
        print(f"❌ Admin Token Error: {str(e)}")
        return None

def check_existing_user():
    """Check if test user already exists"""
    try:
        admin_token = get_admin_token()
        if not admin_token:
            return False
        
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = requests.get(f"{API_BASE}/admin/users", headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            users = data.get("users", [])
            
            for user in users:
                if user.get("phone") == TEST_USER_PHONE or user.get("name") == TEST_USER_NAME:
                    print(f"⚠️  Existing User Found: {user.get('name')} ({user.get('phone')}) - Status: {user.get('status')}")
                    return user
            
            print("✅ No existing test user found")
            return None
        else:
            print(f"❌ Check Users Failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Check Users Error: {str(e)}")
        return False

def test_face_enrollment():
    """Test face enrollment with real face image"""
    try:
        # Download and encode the real face image
        face_image_base64 = download_and_encode_image(FACE_IMAGE_URL)
        if not face_image_base64:
            return False
        
        enrollment_data = {
            "name": TEST_USER_NAME,
            "phone": TEST_USER_PHONE,
            "role": "Resident",
            "face_image_base64": face_image_base64,
            "device_hash": "pg-test-device-001",
            "device_platform": "android",
            "consent_accepted": True
        }
        
        response = requests.post(f"{API_BASE}/auth/enroll", json=enrollment_data, timeout=30)
        
        print(f"📤 Enrollment Response Status: {response.status_code}")
        print(f"📤 Enrollment Response: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                user_id = data.get("user_id")
                print(f"✅ Face Enrollment Success: User ID {user_id}")
                return user_id
            else:
                print(f"❌ Enrollment Failed: {data}")
                return False
        elif response.status_code == 400 and "already enrolled" in response.text:
            print("⚠️  User already enrolled - this is expected for repeat tests")
            return "already_enrolled"
        else:
            print(f"❌ Enrollment Failed: {response.status_code} - {response.text}")
            return False
    except Exception as e:
        print(f"❌ Enrollment Error: {str(e)}")
        return False

def test_admin_approval():
    """Test admin approval of enrollment"""
    try:
        admin_token = get_admin_token()
        if not admin_token:
            return False
        
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Get pending enrollments
        response = requests.get(f"{API_BASE}/admin/enrollments", headers=headers, timeout=10)
        
        if response.status_code != 200:
            print(f"❌ Get Enrollments Failed: {response.status_code}")
            return False
        
        data = response.json()
        enrollments = data.get("enrollments", [])
        
        # Find our test user
        test_user_enrollment = None
        for enrollment in enrollments:
            if enrollment.get("phone") == TEST_USER_PHONE or enrollment.get("name") == TEST_USER_NAME:
                test_user_enrollment = enrollment
                break
        
        if not test_user_enrollment:
            print("⚠️  Test user not found in pending enrollments - may already be approved")
            return "already_approved"
        
        if test_user_enrollment.get("status") == "approved":
            print("✅ Test user already approved")
            return True
        
        # Approve the enrollment
        approval_data = {
            "target_id": test_user_enrollment["id"],
            "target_type": "enrollment",
            "action": "approve",
            "notes": "Test approval for PersonGroup testing"
        }
        
        response = requests.post(f"{API_BASE}/admin/approve", json=approval_data, headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                print(f"✅ Admin Approval Success: {data.get('message')}")
                return True
            else:
                print(f"❌ Approval Failed: {data}")
                return False
        else:
            print(f"❌ Approval Request Failed: {response.status_code} - {response.text}")
            return False
    except Exception as e:
        print(f"❌ Admin Approval Error: {str(e)}")
        return False

def test_face_verification():
    """Test face verification with same face image"""
    try:
        # Use the same face image for verification
        face_image_base64 = download_and_encode_image(FACE_IMAGE_URL)
        if not face_image_base64:
            return False
        
        verification_data = {
            "face_image_base64": face_image_base64,
            "device_hash": "pg-test-device-001",
            "device_platform": "android"
        }
        
        response = requests.post(f"{API_BASE}/auth/verify", json=verification_data, timeout=30)
        
        print(f"📤 Verification Response Status: {response.status_code}")
        print(f"📤 Verification Response: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                confidence = data.get("confidence", 0)
                user_name = data.get("name")
                access_token = data.get("access_token")
                print(f"✅ Face Verification Success: {user_name} with {confidence:.2f}% confidence")
                print(f"✅ Access Token Generated: {access_token[:50]}...")
                return True
            else:
                print(f"❌ Verification Failed: {data}")
                return False
        else:
            print(f"❌ Verification Request Failed: {response.status_code} - {response.text}")
            return False
    except Exception as e:
        print(f"❌ Verification Error: {str(e)}")
        return False

def test_otp_fallback():
    """Test OTP fallback authentication"""
    try:
        # Request OTP
        otp_request = {"phone": TEST_USER_PHONE}
        response = requests.post(f"{API_BASE}/auth/otp/request", json=otp_request, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                otp_code = data.get("otp_for_testing")  # Mock OTP for testing
                print(f"✅ OTP Request Success: {otp_code}")
                
                # Verify OTP
                otp_verify = {
                    "phone": TEST_USER_PHONE,
                    "otp_code": otp_code,
                    "device_hash": "pg-test-device-001"
                }
                
                response = requests.post(f"{API_BASE}/auth/otp/verify", json=otp_verify, timeout=10)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        print(f"✅ OTP Verification Success: {data.get('message')}")
                        return True
                    else:
                        print(f"❌ OTP Verification Failed: {data}")
                        return False
                else:
                    print(f"❌ OTP Verification Request Failed: {response.status_code}")
                    return False
            else:
                print(f"❌ OTP Request Failed: {data}")
                return False
        else:
            print(f"❌ OTP Request Failed: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ OTP Test Error: {str(e)}")
        return False

def main():
    """Run complete CommunIDy Face Recognition test suite"""
    print("=" * 80)
    print("🧪 CommunIDy Face Recognition with LargePersonGroup Testing")
    print("=" * 80)
    print(f"Backend URL: {BACKEND_URL}")
    print(f"Test User: {TEST_USER_NAME} ({TEST_USER_PHONE})")
    print(f"Admin Phone: {ADMIN_PHONE}")
    print(f"Face Image: {FACE_IMAGE_URL}")
    print("=" * 80)
    
    results = {}
    
    # Test 1: Health Check
    print("\n🔍 Test 1: Health Check")
    results["health_check"] = test_health_check()
    
    # Test 2: Check for existing test data
    print("\n🔍 Test 2: Check Existing Test Data")
    existing_user = check_existing_user()
    results["existing_user_check"] = existing_user is not False
    
    # Test 3: Face Enrollment
    print("\n🔍 Test 3: Face Enrollment with Real Face Image")
    enrollment_result = test_face_enrollment()
    results["face_enrollment"] = enrollment_result not in [False, None]
    
    # Test 4: Admin Approval
    print("\n🔍 Test 4: Admin Approval")
    approval_result = test_admin_approval()
    results["admin_approval"] = approval_result not in [False, None]
    
    # Wait a moment for PersonGroup training
    if results["admin_approval"]:
        print("\n⏳ Waiting 5 seconds for PersonGroup training...")
        time.sleep(5)
    
    # Test 5: Face Verification
    print("\n🔍 Test 5: Face Verification with Same Face Image")
    results["face_verification"] = test_face_verification()
    
    # Test 6: OTP Fallback
    print("\n🔍 Test 6: OTP Fallback Authentication")
    results["otp_fallback"] = test_otp_fallback()
    
    # Summary
    print("\n" + "=" * 80)
    print("📊 TEST RESULTS SUMMARY")
    print("=" * 80)
    
    passed = sum(1 for result in results.values() if result)
    total = len(results)
    
    for test_name, result in results.items():
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"{test_name.replace('_', ' ').title()}: {status}")
    
    print(f"\nOverall: {passed}/{total} tests passed ({passed/total*100:.1f}%)")
    
    if results.get("face_enrollment") and results.get("admin_approval") and results.get("face_verification"):
        print("\n🎉 SUCCESS: Complete LargePersonGroup flow working!")
        print("   ✅ Face enrollment with Azure LargePersonGroup")
        print("   ✅ Admin approval workflow")
        print("   ✅ Face verification via LargePersonGroup identification")
    else:
        print("\n⚠️  ISSUES DETECTED:")
        if not results.get("face_enrollment"):
            print("   ❌ Face enrollment failed")
        if not results.get("admin_approval"):
            print("   ❌ Admin approval failed")
        if not results.get("face_verification"):
            print("   ❌ Face verification failed")
    
    print("=" * 80)
    return results

if __name__ == "__main__":
    main()