#!/usr/bin/env python3
"""
SmartGate Security MVP Backend API Testing Suite
Tests all backend APIs according to the priority order specified in test_result.md
"""

import requests
import json
import base64
import time
from datetime import datetime
import hashlib
import os

# Configuration
BASE_URL = "https://eduface-attend.preview.emergentagent.com/api"
TIMEOUT = 30

# Test data storage
test_data = {
    "admin_token": None,
    "admin_user_id": None,
    "test_users": [],
    "test_devices": [],
    "otp_codes": {},
    "auth_tokens": {}
}

def log_test(test_name, status, details=""):
    """Log test results"""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    status_symbol = "✅" if status == "PASS" else "❌" if status == "FAIL" else "⚠️"
    print(f"[{timestamp}] {status_symbol} {test_name}: {details}")

def create_test_image_base64():
    """Create a more realistic test image for face recognition testing"""
    from PIL import Image, ImageDraw
    import io
    
    # Create a larger, more realistic face image
    img = Image.new('RGB', (300, 400), color=(240, 220, 200))  # Skin tone background
    draw = ImageDraw.Draw(img)
    
    # Face outline (oval)
    draw.ellipse([75, 50, 225, 300], fill=(255, 220, 177), outline=(200, 180, 140), width=2)
    
    # Hair
    draw.ellipse([60, 30, 240, 150], fill=(101, 67, 33), outline=(80, 50, 20), width=2)
    
    # Eyes (more realistic)
    # Left eye
    draw.ellipse([100, 130, 130, 150], fill='white', outline='black', width=1)
    draw.ellipse([110, 135, 120, 145], fill='brown')
    draw.ellipse([113, 137, 117, 142], fill='black')  # pupil
    
    # Right eye
    draw.ellipse([170, 130, 200, 150], fill='white', outline='black', width=1)
    draw.ellipse([180, 135, 190, 145], fill='brown')
    draw.ellipse([183, 137, 187, 142], fill='black')  # pupil
    
    # Eyebrows
    draw.ellipse([95, 115, 135, 125], fill=(101, 67, 33))
    draw.ellipse([165, 115, 205, 125], fill=(101, 67, 33))
    
    # Nose (more detailed)
    draw.polygon([(150, 160), (145, 180), (155, 180)], fill=(240, 200, 160))
    draw.ellipse([142, 175, 148, 185], fill=(220, 180, 140))  # nostril
    draw.ellipse([152, 175, 158, 185], fill=(220, 180, 140))  # nostril
    
    # Mouth (more realistic)
    draw.ellipse([125, 210, 175, 230], fill=(200, 100, 100), outline=(150, 50, 50), width=1)
    
    # Add some facial features for better detection
    # Cheeks
    draw.ellipse([85, 170, 110, 195], fill=(255, 200, 177), outline=(240, 180, 160))
    draw.ellipse([190, 170, 215, 195], fill=(255, 200, 177), outline=(240, 180, 160))
    
    # Chin
    draw.ellipse([130, 270, 170, 295], fill=(250, 210, 167))
    
    # Convert to base64
    buffer = io.BytesIO()
    img.save(buffer, format='JPEG', quality=95)
    img_str = base64.b64encode(buffer.getvalue()).decode()
    return img_str  # Return without data URL prefix

def hash_device_id(device_id):
    """Hash device ID using SHA256"""
    return hashlib.sha256(device_id.encode()).hexdigest()

class SmartGateSecurityTester:
    def __init__(self):
        self.test_results = {}
        
    def test_api_health(self):
        """Test if API is accessible"""
        try:
            response = requests.get(f"{BASE_URL}/", timeout=TIMEOUT)
            if response.status_code == 200:
                data = response.json()
                log_test("API Health Check", "PASS", f"API is running: {data.get('message', 'OK')}")
                return True
            else:
                log_test("API Health Check", "FAIL", f"Status: {response.status_code}")
                return False
        except Exception as e:
            log_test("API Health Check", "FAIL", f"Connection error: {str(e)}")
            return False

    def test_admin_setup(self):
        """Test admin user creation (Priority 1)"""
        try:
            import random
            # Use a random phone number to avoid conflicts
            random_suffix = random.randint(1000, 9999)
            admin_data = {
                "name": "SmartGate Admin",
                "phone": f"+123456{random_suffix}",
                "email": f"admin{random_suffix}@smartgate.com",
                "face_image_base64": create_test_image_base64()
            }
            
            response = requests.post(f"{BASE_URL}/setup/admin", json=admin_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    test_data["admin_token"] = data.get("access_token")
                    test_data["admin_user_id"] = data.get("admin_id")
                    log_test("Admin Setup", "PASS", f"Admin created with ID: {data.get('admin_id')}")
                    return True
                else:
                    log_test("Admin Setup", "FAIL", f"Response: {data}")
                    return False
            elif response.status_code == 400 and "Admin already exists" in response.text:
                # Try with different phone numbers
                for i in range(3):
                    random_suffix = random.randint(1000, 9999)
                    admin_data["phone"] = f"+123456{random_suffix}"
                    admin_data["email"] = f"admin{random_suffix}@smartgate.com"
                    response = requests.post(f"{BASE_URL}/setup/admin", json=admin_data, timeout=TIMEOUT)
                    if response.status_code == 200:
                        data = response.json()
                        test_data["admin_token"] = data.get("access_token")
                        test_data["admin_user_id"] = data.get("admin_id")
                        log_test("Admin Setup", "PASS", f"Created admin with phone: {admin_data['phone']}")
                        return True
                
                log_test("Admin Setup", "FAIL", "Could not create admin after multiple attempts")
                return False
            else:
                log_test("Admin Setup", "FAIL", f"Status: {response.status_code}, Response: {response.text}")
                return False
        except Exception as e:
            log_test("Admin Setup", "FAIL", f"Error: {str(e)}")
            return False

    def test_user_enrollment(self):
        """Test user enrollment with face template (Priority 2)"""
        try:
            # Test multiple user roles
            test_users = [
                {
                    "name": "John Resident",
                    "phone": "+1555000001",
                    "email": "john@example.com",
                    "role": "Resident-Owner",
                    "apartment": "A101",
                    "device_id": "device_001_john"
                },
                {
                    "name": "Jane Security",
                    "phone": "+1555000002", 
                    "email": "jane@security.com",
                    "role": "Security",
                    "apartment": None,
                    "device_id": "device_002_jane"
                },
                {
                    "name": "Bob Staff",
                    "phone": "+1555000003",
                    "email": "bob@staff.com", 
                    "role": "Staff",
                    "apartment": None,
                    "device_id": "device_003_bob"
                }
            ]
            
            success_count = 0
            for user in test_users:
                enrollment_data = {
                    "name": user["name"],
                    "phone": user["phone"],
                    "email": user["email"],
                    "role": user["role"],
                    "apartment": user["apartment"],
                    "face_image_base64": create_test_image_base64(),
                    "device_hash": user["device_id"],
                    "device_platform": "iOS",
                    "device_name": f"iPhone - {user['name']}",
                    "consent_accepted": True,
                    "liveness_check_passed": True
                }
                
                response = requests.post(f"{BASE_URL}/auth/enroll", json=enrollment_data, timeout=TIMEOUT)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        test_data["test_users"].append({
                            "user_id": data.get("user_id"),
                            "phone": user["phone"],
                            "name": user["name"],
                            "role": user["role"],
                            "device_id": user["device_id"]
                        })
                        success_count += 1
                        log_test(f"User Enrollment - {user['name']}", "PASS", f"User ID: {data.get('user_id')}")
                    else:
                        log_test(f"User Enrollment - {user['name']}", "FAIL", f"Response: {data}")
                else:
                    log_test(f"User Enrollment - {user['name']}", "FAIL", f"Status: {response.status_code}")
            
            if success_count == len(test_users):
                log_test("User Enrollment Overall", "PASS", f"All {success_count} users enrolled successfully")
                return True
            else:
                log_test("User Enrollment Overall", "FAIL", f"Only {success_count}/{len(test_users)} users enrolled")
                return False
                
        except Exception as e:
            log_test("User Enrollment", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_pending_enrollments(self):
        """Test admin view of pending enrollments"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin Pending Enrollments", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            response = requests.get(f"{BASE_URL}/admin/enrollments", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    enrollments = data.get("enrollments", [])
                    log_test("Admin Pending Enrollments", "PASS", f"Found {len(enrollments)} pending enrollments")
                    return True
                else:
                    log_test("Admin Pending Enrollments", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Admin Pending Enrollments", "FAIL", f"Status: {response.status_code}")
                return False
        except Exception as e:
            log_test("Admin Pending Enrollments", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_approve_enrollments(self):
        """Test admin approval of enrollments (Priority 4)"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin Approve Enrollments", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            success_count = 0
            
            # Approve all test users
            for user in test_data["test_users"]:
                approval_data = {
                    "target_id": user["user_id"],
                    "target_type": "enrollment",
                    "action": "approve",
                    "notes": f"Approved {user['name']} for testing"
                }
                
                response = requests.post(f"{BASE_URL}/admin/approve", json=approval_data, headers=headers, timeout=TIMEOUT)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        success_count += 1
                        log_test(f"Approve Enrollment - {user['name']}", "PASS", "Enrollment approved")
                    else:
                        log_test(f"Approve Enrollment - {user['name']}", "FAIL", f"Response: {data}")
                else:
                    log_test(f"Approve Enrollment - {user['name']}", "FAIL", f"Status: {response.status_code}")
            
            if success_count == len(test_data["test_users"]):
                log_test("Admin Approve Enrollments Overall", "PASS", f"All {success_count} enrollments approved")
                return True
            else:
                log_test("Admin Approve Enrollments Overall", "FAIL", f"Only {success_count}/{len(test_data['test_users'])} approved")
                return False
                
        except Exception as e:
            log_test("Admin Approve Enrollments", "FAIL", f"Error: {str(e)}")
            return False

    def test_face_verification(self):
        """Test face recognition authentication (Priority 3)"""
        try:
            success_count = 0
            
            for user in test_data["test_users"]:
                login_data = {
                    "face_image_base64": create_test_image_base64(),
                    "device_hash": user["device_id"],
                    "device_platform": "iOS"
                }
                
                response = requests.post(f"{BASE_URL}/auth/verify", json=login_data, timeout=TIMEOUT)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        test_data["auth_tokens"][user["user_id"]] = data.get("access_token")
                        success_count += 1
                        log_test(f"Face Verification - {user['name']}", "PASS", 
                               f"Confidence: {data.get('confidence', 0):.2f}%")
                    else:
                        log_test(f"Face Verification - {user['name']}", "FAIL", f"Response: {data}")
                else:
                    log_test(f"Face Verification - {user['name']}", "FAIL", f"Status: {response.status_code}")
            
            if success_count > 0:
                log_test("Face Verification Overall", "PASS", f"{success_count}/{len(test_data['test_users'])} users verified")
                return True
            else:
                log_test("Face Verification Overall", "FAIL", "No users could be verified")
                return False
                
        except Exception as e:
            log_test("Face Verification", "FAIL", f"Error: {str(e)}")
            return False

    def test_otp_request(self):
        """Test OTP request functionality (Priority 4)"""
        try:
            success_count = 0
            
            for user in test_data["test_users"]:
                otp_request = {"phone": user["phone"]}
                
                response = requests.post(f"{BASE_URL}/auth/otp/request", json=otp_request, timeout=TIMEOUT)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        # Store OTP for verification test
                        test_data["otp_codes"][user["phone"]] = data.get("otp_for_testing")
                        success_count += 1
                        log_test(f"OTP Request - {user['name']}", "PASS", 
                               f"OTP: {data.get('otp_for_testing')} (expires in {data.get('expires_in')}s)")
                    else:
                        log_test(f"OTP Request - {user['name']}", "FAIL", f"Response: {data}")
                else:
                    log_test(f"OTP Request - {user['name']}", "FAIL", f"Status: {response.status_code}")
            
            if success_count == len(test_data["test_users"]):
                log_test("OTP Request Overall", "PASS", f"All {success_count} OTP requests successful")
                return True
            else:
                log_test("OTP Request Overall", "FAIL", f"Only {success_count}/{len(test_data['test_users'])} successful")
                return False
                
        except Exception as e:
            log_test("OTP Request", "FAIL", f"Error: {str(e)}")
            return False

    def test_otp_verification(self):
        """Test OTP verification and login (Priority 4)"""
        try:
            success_count = 0
            
            for user in test_data["test_users"]:
                if user["phone"] not in test_data["otp_codes"]:
                    log_test(f"OTP Verify - {user['name']}", "FAIL", "No OTP available")
                    continue
                    
                verify_data = {
                    "phone": user["phone"],
                    "otp_code": test_data["otp_codes"][user["phone"]],
                    "device_hash": user["device_id"]
                }
                
                response = requests.post(f"{BASE_URL}/auth/otp/verify", json=verify_data, timeout=TIMEOUT)
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        test_data["auth_tokens"][user["user_id"]] = data.get("access_token")
                        success_count += 1
                        log_test(f"OTP Verify - {user['name']}", "PASS", 
                               f"Device status: {data.get('device_status')}")
                    else:
                        log_test(f"OTP Verify - {user['name']}", "FAIL", f"Response: {data}")
                else:
                    log_test(f"OTP Verify - {user['name']}", "FAIL", f"Status: {response.status_code}")
            
            if success_count > 0:
                log_test("OTP Verification Overall", "PASS", f"{success_count} OTP verifications successful")
                return True
            else:
                log_test("OTP Verification Overall", "FAIL", "No OTP verifications successful")
                return False
                
        except Exception as e:
            log_test("OTP Verification", "FAIL", f"Error: {str(e)}")
            return False

    def test_device_binding(self):
        """Test device binding and new device detection (Priority 5)"""
        try:
            # Test with a new device for an existing user
            if not test_data["test_users"]:
                log_test("Device Binding", "FAIL", "No test users available")
                return False
                
            user = test_data["test_users"][0]  # Use first user
            new_device_id = "new_device_android_001"
            
            # Try face verification with new device
            login_data = {
                "face_image_base64": create_test_image_base64(),
                "device_hash": new_device_id,
                "device_platform": "Android"
            }
            
            response = requests.post(f"{BASE_URL}/auth/verify", json=login_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("requires_approval"):
                    log_test("Device Binding - New Device Detection", "PASS", 
                           "New device detected, requires approval")
                    return True
                else:
                    log_test("Device Binding - New Device Detection", "FAIL", 
                           "New device not properly detected")
                    return False
            else:
                log_test("Device Binding", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Device Binding", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_user_management(self):
        """Test admin user management endpoints"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin User Management", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            
            # Test get all users
            response = requests.get(f"{BASE_URL}/admin/users", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    users = data.get("users", [])
                    log_test("Admin User Management", "PASS", f"Retrieved {len(users)} users")
                    return True
                else:
                    log_test("Admin User Management", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Admin User Management", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Admin User Management", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_device_management(self):
        """Test admin device management"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin Device Management", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            
            response = requests.get(f"{BASE_URL}/admin/devices/pending", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    devices = data.get("devices", [])
                    log_test("Admin Device Management", "PASS", f"Found {len(devices)} pending devices")
                    return True
                else:
                    log_test("Admin Device Management", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Admin Device Management", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Admin Device Management", "FAIL", f"Error: {str(e)}")
            return False

    def test_security_gate_access_requests(self):
        """Test security gate access request viewing (Priority 6)"""
        try:
            # Use security user token if available
            security_user = next((u for u in test_data["test_users"] if u["role"] == "Security"), None)
            if not security_user or security_user["user_id"] not in test_data["auth_tokens"]:
                log_test("Security Gate Access Requests", "FAIL", "No security user token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['auth_tokens'][security_user['user_id']]}"}
            
            response = requests.get(f"{BASE_URL}/security/access-requests", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    requests_list = data.get("requests", [])
                    log_test("Security Gate Access Requests", "PASS", f"Retrieved {len(requests_list)} access requests")
                    return True
                else:
                    log_test("Security Gate Access Requests", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Security Gate Access Requests", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Security Gate Access Requests", "FAIL", f"Error: {str(e)}")
            return False

    def test_security_gate_access_decision(self):
        """Test security gate access decision making (Priority 6)"""
        try:
            # Use security user token
            security_user = next((u for u in test_data["test_users"] if u["role"] == "Security"), None)
            if not security_user or security_user["user_id"] not in test_data["auth_tokens"]:
                log_test("Security Gate Access Decision", "FAIL", "No security user token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['auth_tokens'][security_user['user_id']]}"}
            
            # Make a decision for a test user
            test_user = test_data["test_users"][0]
            decision_data = {
                "user_id": test_user["user_id"],
                "decision": "allow",
                "reason": "Manual verification completed",
                "manual_override": False
            }
            
            response = requests.post(f"{BASE_URL}/security/decision", json=decision_data, headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    log_test("Security Gate Access Decision", "PASS", f"Decision recorded: {data.get('decision')}")
                    return True
                else:
                    log_test("Security Gate Access Decision", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Security Gate Access Decision", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Security Gate Access Decision", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_audit_logs(self):
        """Test admin audit logs (Priority 7)"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin Audit Logs", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            
            response = requests.get(f"{BASE_URL}/admin/audit-logs", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    logs = data.get("logs", [])
                    log_test("Admin Audit Logs", "PASS", f"Retrieved {len(logs)} audit log entries")
                    return True
                else:
                    log_test("Admin Audit Logs", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Admin Audit Logs", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Admin Audit Logs", "FAIL", f"Error: {str(e)}")
            return False

    def test_admin_dashboard_stats(self):
        """Test admin dashboard statistics (Priority 7)"""
        try:
            if not test_data["admin_token"]:
                log_test("Admin Dashboard Stats", "FAIL", "No admin token available")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['admin_token']}"}
            
            response = requests.get(f"{BASE_URL}/admin/stats", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    stats = data.get("stats", {})
                    log_test("Admin Dashboard Stats", "PASS", 
                           f"Stats: {stats.get('total_users')} users, {stats.get('frt_adoption_rate')}% FRT adoption")
                    return True
                else:
                    log_test("Admin Dashboard Stats", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("Admin Dashboard Stats", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("Admin Dashboard Stats", "FAIL", f"Error: {str(e)}")
            return False

    def test_user_profile(self):
        """Test user profile endpoint"""
        try:
            if not test_data["test_users"] or not test_data["auth_tokens"]:
                log_test("User Profile", "FAIL", "No authenticated users available")
                return False
                
            user = test_data["test_users"][0]
            if user["user_id"] not in test_data["auth_tokens"]:
                log_test("User Profile", "FAIL", "No token for test user")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['auth_tokens'][user['user_id']]}"}
            
            response = requests.get(f"{BASE_URL}/user/profile", headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    profile = data.get("profile", {})
                    devices = data.get("devices", [])
                    log_test("User Profile", "PASS", 
                           f"Profile: {profile.get('name')}, {len(devices)} devices")
                    return True
                else:
                    log_test("User Profile", "FAIL", f"Response: {data}")
                    return False
            else:
                log_test("User Profile", "FAIL", f"Status: {response.status_code}")
                return False
                
        except Exception as e:
            log_test("User Profile", "FAIL", f"Error: {str(e)}")
            return False

    def test_jwt_token_management(self):
        """Test JWT token validation and management"""
        try:
            if not test_data["auth_tokens"]:
                log_test("JWT Token Management", "FAIL", "No tokens available for testing")
                return False
                
            # Test with valid token
            user = test_data["test_users"][0]
            if user["user_id"] not in test_data["auth_tokens"]:
                log_test("JWT Token Management", "FAIL", "No token for test user")
                return False
                
            headers = {"Authorization": f"Bearer {test_data['auth_tokens'][user['user_id']]}"}
            response = requests.get(f"{BASE_URL}/user/profile", headers=headers, timeout=TIMEOUT)
            
            valid_token_works = response.status_code == 200
            
            # Test with invalid token
            invalid_headers = {"Authorization": "Bearer invalid_token_12345"}
            response = requests.get(f"{BASE_URL}/user/profile", headers=invalid_headers, timeout=TIMEOUT)
            
            invalid_token_rejected = response.status_code == 401
            
            if valid_token_works and invalid_token_rejected:
                log_test("JWT Token Management", "PASS", "Valid tokens accepted, invalid tokens rejected")
                return True
            else:
                log_test("JWT Token Management", "FAIL", 
                       f"Valid token: {valid_token_works}, Invalid rejected: {invalid_token_rejected}")
                return False
                
        except Exception as e:
            log_test("JWT Token Management", "FAIL", f"Error: {str(e)}")
            return False

    def run_all_tests(self):
        """Run all SmartGate backend tests in priority order"""
        print("=" * 80)
        print("SMARTGATE SECURITY MVP - BACKEND API TESTING")
        print("=" * 80)
        print(f"Testing against: {BASE_URL}")
        print(f"Started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 80)
        
        test_results = {}
        
        # Priority 1: Admin Setup
        test_results["admin_setup"] = self.test_api_health() and self.test_admin_setup()
        
        # Priority 2: User Enrollment
        test_results["user_enrollment"] = self.test_user_enrollment()
        test_results["admin_pending_enrollments"] = self.test_admin_pending_enrollments()
        
        # Priority 4: Admin Approvals (needed before face verification)
        test_results["admin_approve_enrollments"] = self.test_admin_approve_enrollments()
        
        # Priority 3: Face Verification (after approvals)
        test_results["face_verification"] = self.test_face_verification()
        
        # Priority 4: OTP Flow
        test_results["otp_request"] = self.test_otp_request()
        test_results["otp_verification"] = self.test_otp_verification()
        
        # Priority 5: Device Binding
        test_results["device_binding"] = self.test_device_binding()
        
        # Admin Management
        test_results["admin_user_management"] = self.test_admin_user_management()
        test_results["admin_device_management"] = self.test_admin_device_management()
        
        # Priority 6: Security Gate
        test_results["security_access_requests"] = self.test_security_gate_access_requests()
        test_results["security_access_decision"] = self.test_security_gate_access_decision()
        
        # Priority 7: Audit & Stats
        test_results["admin_audit_logs"] = self.test_admin_audit_logs()
        test_results["admin_dashboard_stats"] = self.test_admin_dashboard_stats()
        
        # Additional Tests
        test_results["user_profile"] = self.test_user_profile()
        test_results["jwt_token_management"] = self.test_jwt_token_management()
        
        # Summary
        print("\n" + "=" * 80)
        print("TEST SUMMARY")
        print("=" * 80)
        
        passed = sum(1 for result in test_results.values() if result)
        total = len(test_results)
        
        for test_name, result in test_results.items():
            status = "✅ PASS" if result else "❌ FAIL"
            print(f"{status} {test_name.replace('_', ' ').title()}")
        
        print("=" * 80)
        print(f"OVERALL RESULT: {passed}/{total} tests passed ({(passed/total)*100:.1f}%)")
        print(f"Completed at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 80)
        
        return test_results

if __name__ == "__main__":
    tester = SmartGateSecurityTester()
    results = tester.run_all_tests()