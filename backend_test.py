#!/usr/bin/env python3
"""
Backend API Testing for Facial Recognition Attendance System
Tests all backend endpoints with realistic data and scenarios
"""

import requests
import json
import base64
import io
from PIL import Image, ImageDraw
import numpy as np
import time
from datetime import datetime

# Backend URL from frontend/.env
BACKEND_URL = "https://eduface-attend.preview.emergentagent.com/api"

class FaceRecognitionTester:
    def __init__(self):
        self.test_results = {}
        self.test_user_id = None
        self.test_employee_id = "EMP001"
        self.test_face_image = None
        
    def create_test_face_image(self):
        """Create a simple test face image as base64"""
        try:
            # Create a simple face-like image
            img = Image.new('RGB', (200, 200), color='white')
            draw = ImageDraw.Draw(img)
            
            # Draw a simple face
            # Face outline
            draw.ellipse([50, 50, 150, 150], fill='peachpuff', outline='black')
            # Eyes
            draw.ellipse([70, 80, 85, 95], fill='black')
            draw.ellipse([115, 80, 130, 95], fill='black')
            # Nose
            draw.ellipse([95, 100, 105, 115], fill='pink')
            # Mouth
            draw.arc([80, 120, 120, 140], 0, 180, fill='red', width=3)
            
            # Convert to base64
            buffer = io.BytesIO()
            img.save(buffer, format='JPEG')
            img_str = base64.b64encode(buffer.getvalue()).decode()
            self.test_face_image = f"data:image/jpeg;base64,{img_str}"
            
            print("✓ Test face image created successfully")
            return True
        except Exception as e:
            print(f"✗ Failed to create test face image: {e}")
            return False
    
    def test_api_health(self):
        """Test if API is accessible"""
        try:
            response = requests.get(f"{BACKEND_URL}/", timeout=10)
            if response.status_code == 200:
                print("✓ API Health Check: PASSED")
                return True
            else:
                print(f"✗ API Health Check: FAILED - Status {response.status_code}")
                return False
        except Exception as e:
            print(f"✗ API Health Check: FAILED - {e}")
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
                    print(f"✗ Clock In: FAILED - Unexpected response: {result}")
                    return False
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
                    print(f"✗ Clock Out: FAILED - Unexpected response: {result}")
                    return False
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
            # Register a visitor
            visitor_data = {
                "name": "John Visitor",
                "employee_id": "VIS001",
                "role": "Visitor",
                "department": "External",
                "contact": "+1-555-8888",
                "email": "john.visitor@external.com",
                "photo_base64": self.test_face_image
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
            
            # Try to clock in as visitor
            clock_in_data = {
                "photo_base64": self.test_face_image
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
                print(f"✗ Visitor Role Restriction: FAILED - Expected 403, got {response.status_code}")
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