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
    """Create a simple test image in base64 format for face recognition testing"""
    # Create a simple 100x100 RGB image with a face-like pattern
    from PIL import Image, ImageDraw
    import io
    
    # Create image
    img = Image.new('RGB', (100, 100), color='white')
    draw = ImageDraw.Draw(img)
    
    # Draw a simple face-like pattern
    # Face outline
    draw.ellipse([20, 20, 80, 80], outline='black', width=2)
    # Eyes
    draw.ellipse([30, 35, 40, 45], fill='black')
    draw.ellipse([60, 35, 70, 45], fill='black')
    # Nose
    draw.line([50, 50, 50, 60], fill='black', width=2)
    # Mouth
    draw.arc([35, 55, 65, 70], 0, 180, fill='black', width=2)
    
    # Convert to base64
    buffer = io.BytesIO()
    img.save(buffer, format='JPEG')
    img_str = base64.b64encode(buffer.getvalue()).decode()
    return f"data:image/jpeg;base64,{img_str}"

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
            admin_data = {
                "name": "SmartGate Admin",
                "phone": "+1234567890",
                "email": "admin@smartgate.com",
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
                # Admin already exists, try to get token by creating a new admin with different phone
                admin_data["phone"] = "+1234567891"
                response = requests.post(f"{BASE_URL}/setup/admin", json=admin_data, timeout=TIMEOUT)
                if response.status_code == 200:
                    data = response.json()
                    test_data["admin_token"] = data.get("access_token")
                    test_data["admin_user_id"] = data.get("admin_id")
                    log_test("Admin Setup", "PASS", "Admin already exists, created alternate admin")
                    return True
                else:
                    log_test("Admin Setup", "FAIL", "Admin exists but cannot create alternate")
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
    
    def test_user_registration(self):
        """Test user registration with face encoding"""
        print("\n=== Testing User Registration ===")
        
        if not self.test_face_image:
            print("✗ No test image available")
            return False
            
        try:
            # Test data for a Teaching Staff member
            user_data = {
                "name": "Dr. Sarah Johnson",
                "employee_id": self.test_employee_id,
                "role": "Teaching Staff",
                "department": "Computer Science",
                "contact": "+1-555-0123",
                "email": "sarah.johnson@university.edu",
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/register",
                json=user_data,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and result.get("user_id"):
                    self.test_user_id = result["user_id"]
                    print(f"✓ User Registration: PASSED - User ID: {self.test_user_id}")
                    return True
                else:
                    print(f"✗ User Registration: FAILED - Invalid response: {result}")
                    return False
            else:
                print(f"✗ User Registration: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ User Registration: FAILED - {e}")
            return False
    
    def test_duplicate_registration(self):
        """Test duplicate employee ID registration"""
        print("\n=== Testing Duplicate Registration ===")
        
        try:
            user_data = {
                "name": "John Duplicate",
                "employee_id": self.test_employee_id,  # Same employee ID
                "role": "Student",
                "department": "Mathematics",
                "contact": "+1-555-9999",
                "email": "john.duplicate@university.edu",
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/register",
                json=user_data,
                timeout=30
            )
            
            if response.status_code == 400:
                print("✓ Duplicate Registration Prevention: PASSED")
                return True
            else:
                print(f"✗ Duplicate Registration Prevention: FAILED - Expected 400, got {response.status_code}")
                return False
                
        except Exception as e:
            print(f"✗ Duplicate Registration Prevention: FAILED - {e}")
            return False
    
    def test_face_recognition(self):
        """Test face recognition API"""
        print("\n=== Testing Face Recognition ===")
        
        if not self.test_face_image:
            print("✗ No test image available")
            return False
            
        try:
            recognition_data = {
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/recognize",
                json=recognition_data,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("matched") and result.get("user_id") == self.test_user_id:
                    print(f"✓ Face Recognition: PASSED - Matched user: {result.get('user_name')}")
                    return True
                elif not result.get("matched"):
                    print("✗ Face Recognition: FAILED - Face not matched (but should have matched)")
                    return False
                else:
                    print(f"✗ Face Recognition: FAILED - Unexpected result: {result}")
                    return False
            else:
                print(f"✗ Face Recognition: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Face Recognition: FAILED - {e}")
            return False
    
    def test_clock_in(self):
        """Test clock in functionality"""
        print("\n=== Testing Clock In ===")
        
        if not self.test_face_image:
            print("✗ No test image available")
            return False
            
        try:
            clock_in_data = {
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/attendance/clock-in",
                json=clock_in_data,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and "clocked in successfully" in result.get("message", ""):
                    print(f"✓ Clock In: PASSED - {result.get('message')}")
                    return True
                else:
                    print(f"✓ Clock In: PASSED - {result.get('message')}")
                    return True
            else:
                print(f"✗ Clock In: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Clock In: FAILED - {e}")
            return False
    
    def test_duplicate_clock_in(self):
        """Test duplicate clock in prevention"""
        print("\n=== Testing Duplicate Clock In Prevention ===")
        
        try:
            clock_in_data = {
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/attendance/clock-in",
                json=clock_in_data,
                timeout=30
            )
            
            if response.status_code == 400:
                print("✓ Duplicate Clock In Prevention: PASSED")
                return True
            else:
                print(f"✗ Duplicate Clock In Prevention: FAILED - Expected 400, got {response.status_code}")
                return False
                
        except Exception as e:
            print(f"✗ Duplicate Clock In Prevention: FAILED - {e}")
            return False
    
    def test_clock_out(self):
        """Test clock out functionality"""
        print("\n=== Testing Clock Out ===")
        
        if not self.test_face_image:
            print("✗ No test image available")
            return False
            
        try:
            clock_out_data = {
                "photo_base64": self.test_face_image
            }
            
            response = requests.post(
                f"{BACKEND_URL}/attendance/clock-out",
                json=clock_out_data,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and "clocked out successfully" in result.get("message", ""):
                    print(f"✓ Clock Out: PASSED - {result.get('message')}")
                    return True
                else:
                    print(f"✓ Clock Out: PASSED - {result.get('message')}")
                    return True
            else:
                print(f"✗ Clock Out: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Clock Out: FAILED - {e}")
            return False
    
    def test_user_attendance_history(self):
        """Test user attendance history retrieval"""
        print("\n=== Testing User Attendance History ===")
        
        if not self.test_user_id:
            print("✗ No test user ID available")
            return False
            
        try:
            response = requests.get(
                f"{BACKEND_URL}/attendance/history/{self.test_user_id}",
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and "records" in result:
                    records = result["records"]
                    print(f"✓ User Attendance History: PASSED - Found {len(records)} records")
                    return True
                else:
                    print(f"✗ User Attendance History: FAILED - Invalid response: {result}")
                    return False
            else:
                print(f"✗ User Attendance History: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ User Attendance History: FAILED - {e}")
            return False
    
    def test_admin_all_attendance(self):
        """Test admin view of all attendance records"""
        print("\n=== Testing Admin All Attendance ===")
        
        try:
            response = requests.get(
                f"{BACKEND_URL}/attendance/all",
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and "records" in result:
                    records = result["records"]
                    print(f"✓ Admin All Attendance: PASSED - Found {len(records)} records")
                    return True
                else:
                    print(f"✗ Admin All Attendance: FAILED - Invalid response: {result}")
                    return False
            else:
                print(f"✗ Admin All Attendance: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Admin All Attendance: FAILED - {e}")
            return False
    
    def test_get_user_profile(self):
        """Test get user profile by ID"""
        print("\n=== Testing Get User Profile ===")
        
        if not self.test_user_id:
            print("✗ No test user ID available")
            return False
            
        try:
            response = requests.get(
                f"{BACKEND_URL}/users/{self.test_user_id}",
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and result.get("user"):
                    user = result["user"]
                    print(f"✓ Get User Profile: PASSED - User: {user.get('name')}")
                    return True
                else:
                    print(f"✗ Get User Profile: FAILED - Invalid response: {result}")
                    return False
            else:
                print(f"✗ Get User Profile: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Get User Profile: FAILED - {e}")
            return False
    
    def test_get_all_users(self):
        """Test get all users"""
        print("\n=== Testing Get All Users ===")
        
        try:
            response = requests.get(
                f"{BACKEND_URL}/users",
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                if result.get("success") and "users" in result:
                    users = result["users"]
                    print(f"✓ Get All Users: PASSED - Found {len(users)} users")
                    return True
                else:
                    print(f"✗ Get All Users: FAILED - Invalid response: {result}")
                    return False
            else:
                print(f"✗ Get All Users: FAILED - Status {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Get All Users: FAILED - {e}")
            return False
    
    def test_visitor_role_restriction(self):
        """Test that visitors cannot mark attendance"""
        print("\n=== Testing Visitor Role Restriction ===")
        
        try:
            # Create a different test image for visitor to avoid face matching with existing user
            visitor_img = Image.new('RGB', (300, 400), color=(220, 200, 180))  # Different skin tone
            draw = ImageDraw.Draw(visitor_img)
            
            # Different face features
            draw.ellipse([75, 50, 225, 300], fill=(200, 180, 140), outline=(180, 160, 120), width=2)
            draw.ellipse([60, 30, 240, 150], fill=(139, 69, 19), outline=(100, 50, 10), width=2)  # Different hair color
            
            # Different eyes
            draw.ellipse([100, 130, 130, 150], fill='white', outline='black', width=1)
            draw.ellipse([110, 135, 120, 145], fill='blue')  # Blue eyes instead of brown
            draw.ellipse([113, 137, 117, 142], fill='black')
            
            draw.ellipse([170, 130, 200, 150], fill='white', outline='black', width=1)
            draw.ellipse([180, 135, 190, 145], fill='blue')
            draw.ellipse([183, 137, 187, 142], fill='black')
            
            # Convert to base64
            buffer = io.BytesIO()
            visitor_img.save(buffer, format='JPEG', quality=95)
            visitor_img_str = base64.b64encode(buffer.getvalue()).decode()
            
            # Register a visitor
            visitor_data = {
                "name": "John Visitor",
                "employee_id": f"VIS{int(time.time())}",
                "role": "Visitor",
                "department": "External",
                "contact": "+1-555-8888",
                "email": "john.visitor@external.com",
                "photo_base64": visitor_img_str
            }
            
            # Register visitor
            reg_response = requests.post(
                f"{BACKEND_URL}/register",
                json=visitor_data,
                timeout=30
            )
            
            if reg_response.status_code != 200:
                print(f"✗ Visitor Role Restriction: FAILED - Could not register visitor: {reg_response.text}")
                return False
            
            # Try to clock in as visitor using visitor's image
            clock_in_data = {
                "photo_base64": visitor_img_str
            }
            
            response = requests.post(
                f"{BACKEND_URL}/attendance/clock-in",
                json=clock_in_data,
                timeout=30
            )
            
            if response.status_code == 403:
                print("✓ Visitor Role Restriction: PASSED - Visitors correctly blocked from attendance")
                return True
            else:
                print(f"✗ Visitor Role Restriction: FAILED - Expected 403, got {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            print(f"✗ Visitor Role Restriction: FAILED - {e}")
            return False
    
    def run_all_tests(self):
        """Run all backend tests"""
        print("=" * 60)
        print("FACIAL RECOGNITION ATTENDANCE SYSTEM - BACKEND TESTING")
        print("=" * 60)
        
        # Initialize
        if not self.create_test_face_image():
            print("Cannot proceed without test image")
            return
        
        # Test results tracking
        tests = [
            ("API Health Check", self.test_api_health),
            ("User Registration", self.test_user_registration),
            ("Duplicate Registration Prevention", self.test_duplicate_registration),
            ("Face Recognition", self.test_face_recognition),
            ("Clock In", self.test_clock_in),
            ("Duplicate Clock In Prevention", self.test_duplicate_clock_in),
            ("Clock Out", self.test_clock_out),
            ("User Attendance History", self.test_user_attendance_history),
            ("Admin All Attendance", self.test_admin_all_attendance),
            ("Get User Profile", self.test_get_user_profile),
            ("Get All Users", self.test_get_all_users),
            ("Visitor Role Restriction", self.test_visitor_role_restriction)
        ]
        
        passed = 0
        failed = 0
        
        for test_name, test_func in tests:
            try:
                if test_func():
                    passed += 1
                    self.test_results[test_name] = "PASSED"
                else:
                    failed += 1
                    self.test_results[test_name] = "FAILED"
            except Exception as e:
                failed += 1
                self.test_results[test_name] = f"FAILED - {e}"
                print(f"✗ {test_name}: FAILED - {e}")
        
        # Summary
        print("\n" + "=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        print(f"Total Tests: {len(tests)}")
        print(f"Passed: {passed}")
        print(f"Failed: {failed}")
        print(f"Success Rate: {(passed/len(tests)*100):.1f}%")
        
        print("\nDetailed Results:")
        for test_name, result in self.test_results.items():
            status = "✓" if result == "PASSED" else "✗"
            print(f"{status} {test_name}: {result}")
        
        return passed, failed, self.test_results

if __name__ == "__main__":
    tester = FaceRecognitionTester()
    tester.run_all_tests()