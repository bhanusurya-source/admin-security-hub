#!/usr/bin/env python3
"""
Focused Face Verification Test for CommunIDy LargePersonGroup
"""

import requests
import base64
import time

# Backend URL from review request
BACKEND_URL = "https://admin-security-hub-2.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

# Test credentials
ADMIN_PHONE = "+919739010712"
TEST_USER_PHONE = "+919123456789"

# Real face image URL from review request
FACE_IMAGE_URL = "https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg"

def download_and_encode_image(url):
    """Download image from URL and convert to base64"""
    try:
        response = requests.get(url, timeout=30)
        response.raise_for_status()
        image_base64 = base64.b64encode(response.content).decode('utf-8')
        print(f"✅ Downloaded and encoded image from {url}")
        return image_base64
    except Exception as e:
        print(f"❌ Failed to download image: {str(e)}")
        return None

def get_admin_token():
    """Get admin token"""
    try:
        response = requests.post(f"{API_BASE}/setup/admin", json={
            "name": "SuperAdmin Bhanu",
            "phone": ADMIN_PHONE
        }, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                return data.get("access_token")
        return None
    except Exception as e:
        print(f"❌ Admin Token Error: {str(e)}")
        return None

def test_face_verification_detailed():
    """Test face verification with detailed logging"""
    try:
        print("🔍 Testing Face Verification with LargePersonGroup")
        
        # Download face image
        face_image_base64 = download_and_encode_image(FACE_IMAGE_URL)
        if not face_image_base64:
            return False
        
        verification_data = {
            "face_image_base64": face_image_base64,
            "device_hash": "pg-test-device-001",
            "device_platform": "android"
        }
        
        print("📤 Sending face verification request...")
        print(f"📤 Image size: {len(face_image_base64)} characters")
        print(f"📤 Device hash: pg-test-device-001")
        
        # Increase timeout for face verification
        response = requests.post(f"{API_BASE}/auth/verify", json=verification_data, timeout=60)
        
        print(f"📤 Response Status: {response.status_code}")
        print(f"📤 Response Headers: {dict(response.headers)}")
        print(f"📤 Response Body: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            if data.get("success"):
                confidence = data.get("confidence", 0)
                user_name = data.get("name")
                access_token = data.get("access_token")
                print(f"✅ Face Verification Success!")
                print(f"   👤 User: {user_name}")
                print(f"   🎯 Confidence: {confidence:.2f}%")
                print(f"   🔑 Token: {access_token[:50]}...")
                return True
            else:
                print(f"❌ Verification Failed: {data}")
                return False
        elif response.status_code == 404:
            print("❌ Face not recognized - this could mean:")
            print("   1. PersonGroup training not complete")
            print("   2. Face quality issues")
            print("   3. User not properly enrolled in PersonGroup")
            return False
        elif response.status_code == 403:
            print("❌ Access forbidden - user may be pending approval")
            return False
        else:
            print(f"❌ Verification Request Failed: {response.status_code}")
            print(f"   Error: {response.text}")
            return False
            
    except requests.exceptions.Timeout:
        print("❌ Face verification timed out after 60 seconds")
        print("   This suggests Azure Face API is processing but taking longer than expected")
        return False
    except Exception as e:
        print(f"❌ Verification Error: {str(e)}")
        return False

def check_user_status():
    """Check the status of our test user"""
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
                if user.get("phone") == TEST_USER_PHONE:
                    print(f"📋 Test User Status:")
                    print(f"   👤 Name: {user.get('name')}")
                    print(f"   📞 Phone: {user.get('phone')}")
                    print(f"   🏷️  Role: {user.get('role')}")
                    print(f"   ✅ Status: {user.get('status')}")
                    print(f"   📅 Created: {user.get('created_at')}")
                    return user
            
            print("❌ Test user not found in system")
            return None
        else:
            print(f"❌ Failed to get users: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Check User Status Error: {str(e)}")
        return False

def main():
    """Run focused face verification test"""
    print("=" * 80)
    print("🧪 CommunIDy LargePersonGroup Face Verification Test")
    print("=" * 80)
    print(f"Backend URL: {BACKEND_URL}")
    print(f"Test User Phone: {TEST_USER_PHONE}")
    print(f"Face Image: {FACE_IMAGE_URL}")
    print("=" * 80)
    
    # Check user status first
    print("\n🔍 Step 1: Check Test User Status")
    user_status = check_user_status()
    
    if not user_status:
        print("❌ Cannot proceed without valid test user")
        return
    
    if user_status.get("status") != "approved":
        print(f"⚠️  User status is '{user_status.get('status')}' - should be 'approved' for face verification")
        return
    
    # Test face verification
    print("\n🔍 Step 2: Face Verification Test")
    verification_result = test_face_verification_detailed()
    
    # Summary
    print("\n" + "=" * 80)
    print("📊 TEST SUMMARY")
    print("=" * 80)
    
    if verification_result:
        print("🎉 SUCCESS: Face verification with LargePersonGroup working!")
        print("   ✅ Azure Face API processing face images")
        print("   ✅ LargePersonGroup identification functional")
        print("   ✅ JWT token generation working")
    else:
        print("⚠️  FACE VERIFICATION ISSUES:")
        print("   ❌ Face verification failed or timed out")
        print("   🔍 Check Azure Face API logs for more details")
        print("   🔍 Verify PersonGroup training is complete")
    
    print("=" * 80)

if __name__ == "__main__":
    main()