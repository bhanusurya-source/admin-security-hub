#!/usr/bin/env python3
"""
CommunIDy Backend API Testing with Azure Face API Integration
Tests all endpoints including face enrollment and verification as requested in review
"""

import requests
import json
import base64
import time
from datetime import datetime
import hashlib
import os
from PIL import Image, ImageDraw
import io

# Configuration - Using the backend URL from review request
BASE_URL = "https://community-security.preview.emergentagent.com/api"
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

def create_realistic_face_image():
    """Create a more realistic test face image for Azure Face API testing"""
    try:
        # Create a larger, more realistic face image that Azure Face API can detect
        img = Image.new('RGB', (400, 500), color=(240, 220, 200))  # Skin tone background
        draw = ImageDraw.Draw(img)
        
        # Face outline (oval)
        draw.ellipse([100, 80, 300, 350], fill=(255, 220, 177), outline=(200, 180, 140), width=3)
        
        # Hair
        draw.ellipse([80, 60, 320, 200], fill=(101, 67, 33), outline=(80, 50, 20), width=2)
        
        # Eyes (more realistic and larger)
        # Left eye
        draw.ellipse([140, 180, 180, 210], fill='white', outline='black', width=2)
        draw.ellipse([155, 190, 165, 200], fill='brown')
        draw.ellipse([158, 192, 162, 197], fill='black')  # pupil
        
        # Right eye  
        draw.ellipse([220, 180, 260, 210], fill='white', outline='black', width=2)
        draw.ellipse([235, 190, 245, 200], fill='brown')
        draw.ellipse([238, 192, 242, 197], fill='black')  # pupil
        
        # Eyebrows
        draw.ellipse([135, 160, 185, 175], fill=(101, 67, 33))
        draw.ellipse([215, 160, 265, 175], fill=(101, 67, 33))
        
        # Nose (more detailed and prominent)
        draw.polygon([(200, 220), (190, 260), (210, 260)], fill=(240, 200, 160))
        draw.ellipse([185, 250, 195, 265], fill=(220, 180, 140))  # nostril
        draw.ellipse([205, 250, 215, 265], fill=(220, 180, 140))  # nostril
        
        # Mouth (more realistic and larger)
        draw.ellipse([170, 290, 230, 320], fill=(200, 100, 100), outline=(150, 50, 50), width=2)
        
        # Add facial features for better detection
        # Cheeks
        draw.ellipse([110, 240, 140, 270], fill=(255, 200, 177), outline=(240, 180, 160))
        draw.ellipse([260, 240, 290, 270], fill=(255, 200, 177), outline=(240, 180, 160))
        
        # Chin definition
        draw.ellipse([180, 340, 220, 370], fill=(250, 210, 167))
        
        # Add some texture/details for better face detection
        # Forehead
        draw.ellipse([170, 120, 230, 140], fill=(245, 215, 172))
        
        # Convert to base64
        buffer = io.BytesIO()
        img.save(buffer, format='JPEG', quality=95)
        img_str = base64.b64encode(buffer.getvalue()).decode()
        return img_str  # Return without data URL prefix
    except Exception as e:
        print(f"Error creating face image: {e}")
        return None

def hash_device_id(device_id):
    """Hash device ID using SHA256"""
    return hashlib.sha256(device_id.encode()).hexdigest()

class CommunIDyAzureFaceTester:
    def __init__(self):
        self.admin_token = None
        self.test_user_id = None
        self.test_face_image = None
        self.test_results = {}
        
    def log_test(self, test_name, status, details="", response_data=None):
        """Log test results with detailed information"""
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        status_symbol = "✅" if status == "PASS" else "❌" if status == "FAIL" else "⚠️"
        print(f"[{timestamp}] {status_symbol} {test_name}: {details}")
        
        if response_data and status == "FAIL":
            print(f"    Response: {json.dumps(response_data, indent=2)}")
        
        self.test_results[test_name] = {
            "status": status,
            "details": details,
            "response": response_data,
            "timestamp": timestamp
        }

    def test_1_health_check(self):
        """Test 1: Health Check - GET /api/"""
        try:
            response = requests.get(f"{BASE_URL}/", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if "CommunIDy" in data.get("message", ""):
                    self.log_test("1. Health Check", "PASS", f"API running: {data['message']}", data)
                    return True
                else:
                    self.log_test("1. Health Check", "FAIL", f"Unexpected response format", data)
                    return False
            else:
                self.log_test("1. Health Check", "FAIL", f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("1. Health Check", "FAIL", f"Connection error: {str(e)}")
            return False

    def test_2_admin_setup(self):
        """Test 2: Admin Setup - POST /api/setup/admin"""
        try:
            # Generate face image for admin
            admin_face = create_realistic_face_image()
            
            admin_data = {
                "name": "Test Admin",
                "phone": "+1234567890",
                "email": "admin@communidy.test",
                "face_image_base64": admin_face
            }
            
            response = requests.post(f"{BASE_URL}/setup/admin", json=admin_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("access_token"):
                    self.admin_token = data["access_token"]
                    self.log_test("2. Admin Setup", "PASS", 
                                f"Admin created/found: {data.get('name')}, Token obtained", data)
                    return True
                else:
                    self.log_test("2. Admin Setup", "FAIL", f"No access token in response", data)
                    return False
            else:
                self.log_test("2. Admin Setup", "FAIL", f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("2. Admin Setup", "FAIL", f"Error: {str(e)}")
            return False

    def test_3_user_enrollment_with_face(self):
        """Test 3: User Enrollment with Face (Azure Face API) - POST /api/auth/enroll"""
        try:
            # Generate realistic face image for enrollment
            self.test_face_image = create_realistic_face_image()
            if not self.test_face_image:
                self.log_test("3. User Enrollment with Face", "FAIL", "Failed to generate face image")
                return False
            
            enrollment_data = {
                "name": "John Doe",
                "phone": "+1987654321",
                "email": "john.doe@test.com",
                "role": "Resident-Owner",
                "apartment": "A101",
                "face_image_base64": self.test_face_image,
                "device_hash": "test-device-hash-12345",
                "device_platform": "iOS",
                "device_name": "iPhone 14",
                "consent_accepted": True,
                "liveness_check_passed": True
            }
            
            response = requests.post(f"{BASE_URL}/auth/enroll", json=enrollment_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("user_id"):
                    self.test_user_id = data["user_id"]
                    self.log_test("3. User Enrollment with Face", "PASS", 
                                f"User enrolled with Azure Face API, ID: {self.test_user_id}, Status: {data.get('status')}", data)
                    return True
                else:
                    self.log_test("3. User Enrollment with Face", "FAIL", f"Enrollment failed", data)
                    return False
            else:
                error_data = None
                try:
                    error_data = response.json()
                except:
                    error_data = response.text
                self.log_test("3. User Enrollment with Face", "FAIL", f"HTTP {response.status_code}", error_data)
                return False
                
        except Exception as e:
            self.log_test("3. User Enrollment with Face", "FAIL", f"Error: {str(e)}")
            return False

    def test_4_admin_login(self):
        """Test 4: Admin Login - POST /api/auth/admin/login"""
        try:
            if not self.admin_token:
                self.log_test("4. Admin Login", "FAIL", "No admin token from setup")
                return False
            
            # Test OTP-based admin login
            # First request OTP
            otp_response = requests.post(f"{BASE_URL}/auth/otp/request", 
                                       json={"phone": "+1234567890"}, timeout=TIMEOUT)
            
            if otp_response.status_code != 200:
                self.log_test("4. Admin Login", "FAIL", f"OTP request failed: {otp_response.text}")
                return False
            
            otp_data = otp_response.json()
            if not otp_data.get("success"):
                self.log_test("4. Admin Login", "FAIL", f"OTP request unsuccessful", otp_data)
                return False
            
            # Use the test OTP
            test_otp = otp_data.get("otp_for_testing", "123456")
            
            login_data = {
                "phone": "+1234567890",
                "otp_code": test_otp,
                "device_hash": "admin-device-hash",
                "device_platform": "Web"
            }
            
            response = requests.post(f"{BASE_URL}/auth/admin/login", json=login_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("access_token"):
                    # Update admin token with fresh one
                    self.admin_token = data["access_token"]
                    self.log_test("4. Admin Login", "PASS", 
                                f"Admin logged in via OTP: {data.get('name')}, Method: {data.get('auth_method')}", data)
                    return True
                else:
                    self.log_test("4. Admin Login", "FAIL", f"Login unsuccessful", data)
                    return False
            else:
                error_data = None
                try:
                    error_data = response.json()
                except:
                    error_data = response.text
                self.log_test("4. Admin Login", "FAIL", f"HTTP {response.status_code}", error_data)
                return False
                
        except Exception as e:
            self.log_test("4. Admin Login", "FAIL", f"Error: {str(e)}")
            return False

    def test_5_approve_enrollment(self):
        """Test 5: Approve Enrollment - POST /api/admin/approve"""
        try:
            if not self.admin_token:
                self.log_test("5. Approve Enrollment", "FAIL", "No admin token available")
                return False
            
            if not self.test_user_id:
                self.log_test("5. Approve Enrollment", "FAIL", "No test user ID available")
                return False
            
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            approval_data = {
                "target_id": self.test_user_id,
                "target_type": "enrollment",
                "action": "approve",
                "notes": "Test approval for Azure Face API testing"
            }
            
            response = requests.post(f"{BASE_URL}/admin/approve", 
                                   json=approval_data, headers=headers, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success"):
                    self.log_test("5. Approve Enrollment", "PASS", 
                                f"Enrollment approved: {data.get('message')}", data)
                    return True
                else:
                    self.log_test("5. Approve Enrollment", "FAIL", f"Approval unsuccessful", data)
                    return False
            else:
                error_data = None
                try:
                    error_data = response.json()
                except:
                    error_data = response.text
                self.log_test("5. Approve Enrollment", "FAIL", f"HTTP {response.status_code}", error_data)
                return False
                
        except Exception as e:
            self.log_test("5. Approve Enrollment", "FAIL", f"Error: {str(e)}")
            return False

    def test_6_face_login_azure_verification(self):
        """Test 6: Face Login (Azure Face API Verification) - POST /api/auth/verify"""
        try:
            if not self.test_face_image:
                self.log_test("6. Face Login (Azure Verification)", "FAIL", "No test face image available")
                return False
            
            # Wait a moment for approval to propagate
            time.sleep(3)
            
            verification_data = {
                "face_image_base64": self.test_face_image,  # Same face as enrollment
                "device_hash": "test-device-hash-12345",  # Same device as enrollment
                "device_platform": "iOS"
            }
            
            response = requests.post(f"{BASE_URL}/auth/verify", 
                                   json=verification_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("access_token"):
                    confidence = data.get("confidence", 0)
                    self.log_test("6. Face Login (Azure Verification)", "PASS", 
                                f"Azure Face API verified with {confidence:.1f}% confidence, User: {data.get('name')}", data)
                    return True
                else:
                    self.log_test("6. Face Login (Azure Verification)", "FAIL", 
                                f"Verification unsuccessful", data)
                    return False
            else:
                error_data = None
                try:
                    error_data = response.json()
                except:
                    error_data = response.text
                self.log_test("6. Face Login (Azure Verification)", "FAIL", f"HTTP {response.status_code}", error_data)
                return False
                
        except Exception as e:
            self.log_test("6. Face Login (Azure Verification)", "FAIL", f"Error: {str(e)}")
            return False

    def test_7_otp_fallback_login(self):
        """Test 7: OTP Fallback Login - POST /api/auth/otp/request and verify"""
        try:
            # Test OTP Request
            otp_request_data = {"phone": "+1987654321"}  # Test user phone
            
            response = requests.post(f"{BASE_URL}/auth/otp/request", 
                                   json=otp_request_data, timeout=TIMEOUT)
            
            if response.status_code != 200:
                error_data = None
                try:
                    error_data = response.json()
                except:
                    error_data = response.text
                self.log_test("7. OTP Fallback Login", "FAIL", f"OTP request failed - HTTP {response.status_code}", error_data)
                return False
            
            otp_data = response.json()
            if not otp_data.get("success"):
                self.log_test("7. OTP Fallback Login", "FAIL", f"OTP request unsuccessful", otp_data)
                return False
            
            # Get the test OTP (code "123456" as mentioned in review)
            test_otp = otp_data.get("otp_for_testing", "123456")
            
            # Test OTP Verification
            otp_verify_data = {
                "phone": "+1987654321",
                "otp_code": test_otp,
                "device_hash": "test-device-hash-otp"
            }
            
            verify_response = requests.post(f"{BASE_URL}/auth/otp/verify", 
                                          json=otp_verify_data, timeout=TIMEOUT)
            
            if verify_response.status_code == 200:
                verify_data = verify_response.json()
                if verify_data.get("success") and verify_data.get("access_token"):
                    self.log_test("7. OTP Fallback Login", "PASS", 
                                f"OTP login successful for user: {verify_data.get('name')}, Device status: {verify_data.get('device_status')}", verify_data)
                    return True
                else:
                    self.log_test("7. OTP Fallback Login", "FAIL", f"OTP verification unsuccessful", verify_data)
                    return False
            else:
                error_data = None
                try:
                    error_data = verify_response.json()
                except:
                    error_data = verify_response.text
                self.log_test("7. OTP Fallback Login", "FAIL", f"OTP verify failed - HTTP {verify_response.status_code}", error_data)
                return False
                
        except Exception as e:
            self.log_test("7. OTP Fallback Login", "FAIL", f"Error: {str(e)}")
            return False

    def run_azure_face_api_tests(self):
        """Run all Azure Face API integration tests as specified in review request"""
        print("🚀 CommunIDy Backend API Testing with Azure Face API Integration")
        print("=" * 80)
        print(f"Backend URL: {BASE_URL}")
        print(f"Test Focus: Azure Face API for face enrollment and verification")
        print(f"Started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 80)
        
        # Run tests in the exact order specified in review request
        tests = [
            ("1. Health Check", self.test_1_health_check),
            ("2. Admin Setup", self.test_2_admin_setup),
            ("3. User Enrollment with Face (Azure Face API)", self.test_3_user_enrollment_with_face),
            ("4. Admin Login", self.test_4_admin_login),
            ("5. Approve Enrollment", self.test_5_approve_enrollment),
            ("6. Face Login (Azure Face API Verification)", self.test_6_face_login_azure_verification),
            ("7. OTP Fallback Login", self.test_7_otp_fallback_login)
        ]
        
        passed = 0
        total = len(tests)
        
        for test_name, test_func in tests:
            try:
                print(f"\n🔄 Running {test_name}...")
                if test_func():
                    passed += 1
                time.sleep(2)  # Brief pause between tests for Azure API rate limiting
            except Exception as e:
                self.log_test(test_name, "FAIL", f"Test crashed: {str(e)}")
        
        # Print summary
        print("\n" + "=" * 80)
        print("📊 AZURE FACE API INTEGRATION TEST SUMMARY")
        print("=" * 80)
        print(f"Overall Result: {passed}/{total} tests passed ({passed/total*100:.1f}%)")
        
        # Print detailed results
        print("\n📋 DETAILED TEST RESULTS:")
        for test_name, result in self.test_results.items():
            status_symbol = "✅" if result["status"] == "PASS" else "❌"
            print(f"{status_symbol} {test_name}: {result['details']}")
        
        # Check for critical failures
        critical_tests = ["1. Health Check", "2. Admin Setup", "3. User Enrollment with Face (Azure Face API)"]
        critical_failures = [test for test in critical_tests if test in self.test_results and self.test_results[test]["status"] == "FAIL"]
        
        if critical_failures:
            print(f"\n🚨 CRITICAL FAILURES: {', '.join(critical_failures)}")
            print("These failures prevent testing of dependent functionality.")
        
        # Azure Face API specific notes
        print(f"\n📝 AZURE FACE API NOTES:")
        print("- Face IDs from Azure have 24-hour TTL")
        print("- Enrollment stores face_id from Azure, not embeddings")
        print("- Verification uses Azure's face-to-face verify endpoint")
        print("- Face detection requires clear, well-lit face images")
        
        print(f"\nCompleted at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 80)
        
        return passed, total, self.test_results
        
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
        """Test admin setup - FIXED to return token for existing admin (Priority 1)"""
        try:
            # Test the FIXED admin setup endpoint - should return token for existing admin
            admin_data = {}  # Empty data as per review request
            
            response = requests.post(f"{BASE_URL}/setup/admin", json=admin_data, timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("access_token"):
                    test_data["admin_token"] = data.get("access_token")
                    test_data["admin_user_id"] = data.get("admin_id")
                    log_test("Admin Setup/Login (FIXED)", "PASS", 
                           f"✅ ADMIN FIX VERIFIED: Token obtained for existing admin - ID: {data.get('admin_id')}")
                    return True
                else:
                    log_test("Admin Setup/Login (FIXED)", "FAIL", f"No access token in response: {data}")
                    return False
            else:
                log_test("Admin Setup/Login (FIXED)", "FAIL", f"Status: {response.status_code}, Response: {response.text}")
                return False
        except Exception as e:
            log_test("Admin Setup/Login (FIXED)", "FAIL", f"Error: {str(e)}")
            return False

    def test_user_enrollment(self):
        """Test user enrollment with face template (Priority 2)"""
        try:
            import random
            import time
            # Test multiple user roles with unique identifiers
            timestamp = int(time.time())
            test_users = [
                {
                    "name": "John Resident",
                    "phone": f"+1555{timestamp}01",
                    "email": f"john{timestamp}@example.com",
                    "role": "Resident-Owner",
                    "apartment": "A101",
                    "device_id": f"device_{timestamp}_001_john"
                },
                {
                    "name": "Jane Security",
                    "phone": f"+1555{timestamp}02", 
                    "email": f"jane{timestamp}@security.com",
                    "role": "Security",
                    "apartment": None,
                    "device_id": f"device_{timestamp}_002_jane"
                },
                {
                    "name": "Bob Staff",
                    "phone": f"+1555{timestamp}03",
                    "email": f"bob{timestamp}@staff.com", 
                    "role": "Staff",
                    "apartment": None,
                    "device_id": f"device_{timestamp}_003_bob"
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