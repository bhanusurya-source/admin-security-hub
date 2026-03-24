#!/usr/bin/env python3
"""
CommunIDy Enrollment Test - As requested in review
Testing POST /api/auth/enroll with real face image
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
        print("🔄 Downloading test face image from Pexels...")
        response = requests.get(FACE_IMAGE_URL)
        response.raise_for_status()
        
        # Convert to base64
        face_image_base64 = base64.b64encode(response.content).decode('utf-8')
        print(f"✅ Face image downloaded and encoded (size: {len(face_image_base64)} chars)")
        return face_image_base64
    except Exception as e:
        print(f"❌ Failed to download face image: {str(e)}")
        return None

def test_enrollment():
    """Test enrollment with exact payload as requested"""
    print("\n" + "="*80)
    print("COMMUNIDY ENROLLMENT TEST - POST /api/auth/enroll")
    print("="*80)
    print(f"Backend URL: {BASE_URL}")
    print(f"Face Image URL: {FACE_IMAGE_URL}")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Download face image
    face_image_base64 = download_and_encode_face_image()
    if not face_image_base64:
        print("❌ FAILED: Cannot proceed without face image")
        return
    
    # Exact payload as requested in review
    enrollment_data = {
        "name": "Jayamma Test",
        "phone": "+919481453508",
        "role": "Resident",
        "face_image_base64": face_image_base64,
        "device_hash": "test-device-jayamma",
        "device_platform": "android",
        "consent_accepted": True
    }
    
    print("\n📤 SENDING ENROLLMENT REQUEST:")
    print(f"Name: {enrollment_data['name']}")
    print(f"Phone: {enrollment_data['phone']}")
    print(f"Role: {enrollment_data['role']}")
    print(f"Device Hash: {enrollment_data['device_hash']}")
    print(f"Device Platform: {enrollment_data['device_platform']}")
    print(f"Consent Accepted: {enrollment_data['consent_accepted']}")
    print(f"Face Image Base64 Length: {len(enrollment_data['face_image_base64'])} chars")
    
    try:
        print("\n🚀 Making POST request to /api/auth/enroll...")
        response = requests.post(f"{BASE_URL}/auth/enroll", json=enrollment_data)
        
        print(f"\n📥 RESPONSE RECEIVED:")
        print(f"Status Code: {response.status_code}")
        print(f"Headers: {dict(response.headers)}")
        
        # Parse response
        try:
            response_json = response.json()
            print(f"\nResponse Body (JSON):")
            print(json.dumps(response_json, indent=2))
        except:
            print(f"\nResponse Body (Raw Text):")
            print(response.text)
        
        print("\n" + "="*80)
        print("EXACT RESPONSE SUMMARY:")
        print("="*80)
        
        if response.status_code == 200:
            print("✅ SUCCESS: Enrollment completed successfully")
            if 'response_json' in locals() and response_json:
                if response_json.get("success"):
                    print(f"✅ User ID: {response_json.get('user_id')}")
                    print(f"✅ Status: {response_json.get('status')}")
                    print(f"✅ Message: {response_json.get('message')}")
        elif response.status_code == 400:
            print("⚠️  CLIENT ERROR: Bad request (likely user already exists)")
            if 'response_json' in locals() and response_json:
                print(f"Error Detail: {response_json.get('detail', 'No detail provided')}")
        elif response.status_code == 500:
            print("❌ SERVER ERROR: Internal server error")
        else:
            print(f"ℹ️  OTHER RESPONSE: Status {response.status_code}")
            
    except Exception as e:
        print(f"❌ REQUEST FAILED: {str(e)}")

if __name__ == "__main__":
    test_enrollment()