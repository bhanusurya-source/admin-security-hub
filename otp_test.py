#!/usr/bin/env python3
"""
CommunIDy API - OTP Authentication Test 
Since Face Recognition has validation issues, test OTP fallback
"""

import requests
import json
from datetime import datetime

# Configuration
BASE_URL = "https://admin-security-hub-2.preview.emergentagent.com/api"

def test_otp_flow():
    """Test OTP Request and Verification"""
    print("\n" + "="*60)
    print("OTP FALLBACK AUTHENTICATION TEST")
    print("="*60)
    
    phone = "+919876543210"
    device_hash = "prod-device-otp-test-2026"
    
    # Step 1: Request OTP
    print("\n--- Step 1: Request OTP ---")
    try:
        otp_request = {"phone": phone}
        response = requests.post(f"{BASE_URL}/auth/otp/request", json=otp_request)
        print(f"Status Code: {response.status_code}")
        
        if response.status_code == 200:
            otp_response = response.json()
            print("✅ OTP Request successful")
            print(f"Response: {json.dumps(otp_response, indent=2)}")
            
            # Extract OTP from response (since it's mocked)
            otp_code = otp_response.get("otp_for_testing") or otp_response.get("otp_code")
            if otp_code:
                print(f"OTP Code: {otp_code}")
                
                # Step 2: Verify OTP
                print("\n--- Step 2: Verify OTP ---")
                otp_verify = {
                    "phone": phone,
                    "otp_code": otp_code,
                    "device_hash": device_hash
                }
                verify_response = requests.post(f"{BASE_URL}/auth/otp/verify", json=otp_verify)
                print(f"Status Code: {verify_response.status_code}")
                
                if verify_response.status_code == 200:
                    verify_result = verify_response.json()
                    print("✅ OTP Verification successful")
                    print(f"Response: {json.dumps(verify_result, indent=2)}")
                    return True
                else:
                    print(f"❌ OTP Verification failed: {verify_response.text}")
                    return False
            else:
                print("❌ No OTP code in response")
                return False
        else:
            print(f"❌ OTP Request failed: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ OTP test failed: {e}")
        return False

if __name__ == "__main__":
    print("🚀 TESTING OTP FALLBACK AUTHENTICATION")
    print(f"Backend URL: {BASE_URL}")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    success = test_otp_flow()
    print("\n" + "="*60)
    print("OTP TEST RESULT")
    print("="*60)
    if success:
        print("✅ OTP authentication is working correctly")
        print("✅ Users can authenticate even when face recognition fails")
    else:
        print("❌ OTP authentication is also failing")