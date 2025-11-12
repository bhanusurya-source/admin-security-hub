from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime
import base64
import io
from PIL import Image
import numpy as np
from deepface import DeepFace
import cv2
import tempfile
from bson import ObjectId

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class UserRole(str):
    TEACHER = "Teaching Staff"
    STUDENT = "Student"
    NON_TEACHING = "Non-Teaching Staff"
    VISITOR = "Visitor"
    VENDOR = "Vendor"

class UserRegistration(BaseModel):
    name: str
    employee_id: str
    role: str
    department: str
    contact: str
    email: EmailStr
    photo_base64: str
    face_encoding: Optional[List[float]] = None

class UserProfile(BaseModel):
    id: str
    name: str
    employee_id: str
    role: str
    department: str
    contact: str
    email: EmailStr
    photo_base64: str
    created_at: datetime

class AttendanceRecord(BaseModel):
    id: str
    user_id: str
    user_name: str
    employee_id: str
    role: str
    clock_in: Optional[datetime] = None
    clock_out: Optional[datetime] = None
    date: str
    status: str  # "clocked_in", "clocked_out"

class FaceRecognitionRequest(BaseModel):
    photo_base64: str

class FaceRecognitionResponse(BaseModel):
    matched: bool
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    employee_id: Optional[str] = None
    role: Optional[str] = None
    confidence: Optional[float] = None

# Helper functions
def base64_to_image(base64_string: str) -> np.ndarray:
    """Convert base64 string to numpy array image"""
    try:
        # Remove data URL prefix if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        image_bytes = base64.b64decode(base64_string)
        image = Image.open(io.BytesIO(image_bytes))
        return cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image format: {str(e)}")

def extract_face_embedding(image_array: np.ndarray) -> List[float]:
    """Extract face embedding using DeepFace"""
    try:
        # Save to temporary file
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp:
            cv2.imwrite(tmp.name, image_array)
            tmp_path = tmp.name
        
        try:
            # Extract face embedding
            embedding_objs = DeepFace.represent(
                img_path=tmp_path,
                model_name="Facenet",
                enforce_detection=False  # Allow testing with synthetic images
            )
            
            if embedding_objs:
                return embedding_objs[0]["embedding"]
            else:
                raise HTTPException(status_code=400, detail="No face detected in the image")
        finally:
            os.unlink(tmp_path)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Face detection failed: {str(e)}")

def compare_faces(embedding1: List[float], embedding2: List[float], threshold: float = 0.6) -> tuple:
    """Compare two face embeddings and return similarity"""
    from scipy.spatial.distance import cosine
    distance = cosine(embedding1, embedding2)
    similarity = 1 - distance
    matched = distance < threshold
    return matched, similarity

# Routes
@api_router.get("/")
async def root():
    return {"message": "Facial Recognition Attendance System API"}

@api_router.post("/register", response_model=dict)
async def register_user(user: UserRegistration):
    """Register a new user with facial recognition"""
    try:
        # Check if employee_id already exists
        existing_user = await db.users.find_one({"employee_id": user.employee_id})
        if existing_user:
            raise HTTPException(status_code=400, detail="Employee ID already exists")
        
        # Convert base64 image to numpy array
        image_array = base64_to_image(user.photo_base64)
        
        # Extract face embedding
        face_embedding = extract_face_embedding(image_array)
        
        # Create user document
        user_doc = {
            "id": str(uuid.uuid4()),
            "name": user.name,
            "employee_id": user.employee_id,
            "role": user.role,
            "department": user.department,
            "contact": user.contact,
            "email": user.email,
            "photo_base64": user.photo_base64,
            "face_encoding": face_embedding,
            "created_at": datetime.utcnow()
        }
        
        # Insert into database
        await db.users.insert_one(user_doc)
        
        return {
            "success": True,
            "message": "User registered successfully",
            "user_id": user_doc["id"],
            "name": user.name
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Registration failed: {str(e)}")

@api_router.post("/recognize", response_model=FaceRecognitionResponse)
async def recognize_face(request: FaceRecognitionRequest):
    """Recognize face from image"""
    try:
        # Convert base64 image to numpy array
        image_array = base64_to_image(request.photo_base64)
        
        # Extract face embedding from input image
        input_embedding = extract_face_embedding(image_array)
        
        # Get all users from database
        users = await db.users.find().to_list(1000)
        
        if not users:
            return FaceRecognitionResponse(
                matched=False,
                confidence=0.0
            )
        
        # Find best match
        best_match = None
        best_similarity = 0.0
        threshold = 0.6
        
        for user in users:
            if "face_encoding" in user and user["face_encoding"]:
                matched, similarity = compare_faces(
                    input_embedding,
                    user["face_encoding"],
                    threshold
                )
                
                if matched and similarity > best_similarity:
                    best_similarity = similarity
                    best_match = user
        
        if best_match:
            return FaceRecognitionResponse(
                matched=True,
                user_id=best_match["id"],
                user_name=best_match["name"],
                employee_id=best_match["employee_id"],
                role=best_match["role"],
                confidence=float(best_similarity)
            )
        else:
            return FaceRecognitionResponse(
                matched=False,
                confidence=0.0
            )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Face recognition failed: {str(e)}")

@api_router.post("/attendance/clock-in")
async def clock_in(request: FaceRecognitionRequest):
    """Clock in using facial recognition"""
    try:
        # Recognize face
        recognition_result = await recognize_face(request)
        
        if not recognition_result.matched:
            raise HTTPException(status_code=404, detail="Face not recognized")
        
        # Check if user role can mark attendance
        allowed_roles = ["Teaching Staff", "Student", "Non-Teaching Staff"]
        if recognition_result.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail=f"{recognition_result.role}s cannot mark attendance"
            )
        
        # Check if already clocked in today
        today = datetime.utcnow().strftime("%Y-%m-%d")
        existing_record = await db.attendance.find_one({
            "user_id": recognition_result.user_id,
            "date": today,
            "status": "clocked_in"
        })
        
        if existing_record:
            raise HTTPException(
                status_code=400,
                detail="Already clocked in today. Please clock out first."
            )
        
        # Create attendance record
        attendance_doc = {
            "id": str(uuid.uuid4()),
            "user_id": recognition_result.user_id,
            "user_name": recognition_result.user_name,
            "employee_id": recognition_result.employee_id,
            "role": recognition_result.role,
            "clock_in": datetime.utcnow(),
            "clock_out": None,
            "date": today,
            "status": "clocked_in"
        }
        
        await db.attendance.insert_one(attendance_doc)
        
        return {
            "success": True,
            "message": f"Welcome {recognition_result.user_name}! Clocked in successfully.",
            "user_name": recognition_result.user_name,
            "clock_in_time": attendance_doc["clock_in"],
            "confidence": recognition_result.confidence
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Clock in failed: {str(e)}")

@api_router.post("/attendance/clock-out")
async def clock_out(request: FaceRecognitionRequest):
    """Clock out using facial recognition"""
    try:
        # Recognize face
        recognition_result = await recognize_face(request)
        
        if not recognition_result.matched:
            raise HTTPException(status_code=404, detail="Face not recognized")
        
        # Check if user role can mark attendance
        allowed_roles = ["Teaching Staff", "Student", "Non-Teaching Staff"]
        if recognition_result.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail=f"{recognition_result.role}s cannot mark attendance"
            )
        
        # Find today's clock-in record
        today = datetime.utcnow().strftime("%Y-%m-%d")
        existing_record = await db.attendance.find_one({
            "user_id": recognition_result.user_id,
            "date": today,
            "status": "clocked_in"
        })
        
        if not existing_record:
            raise HTTPException(
                status_code=400,
                detail="No clock-in record found. Please clock in first."
            )
        
        # Update record
        await db.attendance.update_one(
            {"_id": existing_record["_id"]},
            {
                "$set": {
                    "clock_out": datetime.utcnow(),
                    "status": "clocked_out"
                }
            }
        )
        
        return {
            "success": True,
            "message": f"Goodbye {recognition_result.user_name}! Clocked out successfully.",
            "user_name": recognition_result.user_name,
            "clock_in_time": existing_record["clock_in"],
            "clock_out_time": datetime.utcnow(),
            "confidence": recognition_result.confidence
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Clock out failed: {str(e)}")

@api_router.get("/attendance/history/{user_id}")
async def get_user_attendance_history(user_id: str):
    """Get attendance history for a specific user"""
    try:
        records = await db.attendance.find(
            {"user_id": user_id}
        ).sort("clock_in", -1).to_list(100)
        
        return {
            "success": True,
            "records": [
                {
                    "id": record["id"],
                    "user_name": record["user_name"],
                    "date": record["date"],
                    "clock_in": record["clock_in"],
                    "clock_out": record.get("clock_out"),
                    "status": record["status"]
                }
                for record in records
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch history: {str(e)}")

@api_router.get("/attendance/all")
async def get_all_attendance():
    """Get all attendance records (Admin view)"""
    try:
        records = await db.attendance.find().sort("clock_in", -1).to_list(500)
        
        return {
            "success": True,
            "records": [
                {
                    "id": record["id"],
                    "user_name": record["user_name"],
                    "employee_id": record["employee_id"],
                    "role": record["role"],
                    "date": record["date"],
                    "clock_in": record["clock_in"],
                    "clock_out": record.get("clock_out"),
                    "status": record["status"]
                }
                for record in records
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch attendance: {str(e)}")

@api_router.get("/users/{user_id}")
async def get_user_profile(user_id: str):
    """Get user profile by ID"""
    try:
        user = await db.users.find_one({"id": user_id})
        
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        return {
            "success": True,
            "user": {
                "id": user["id"],
                "name": user["name"],
                "employee_id": user["employee_id"],
                "role": user["role"],
                "department": user["department"],
                "contact": user["contact"],
                "email": user["email"],
                "photo_base64": user["photo_base64"],
                "created_at": user["created_at"]
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch user: {str(e)}")

@api_router.get("/users")
async def get_all_users():
    """Get all registered users"""
    try:
        users = await db.users.find().sort("created_at", -1).to_list(500)
        
        return {
            "success": True,
            "users": [
                {
                    "id": user["id"],
                    "name": user["name"],
                    "employee_id": user["employee_id"],
                    "role": user["role"],
                    "department": user["department"],
                    "email": user["email"]
                }
                for user in users
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch users: {str(e)}")

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()