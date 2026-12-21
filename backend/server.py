from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, Body
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import base64
import io
from PIL import Image, ImageFilter, ImageStat
from bson import ObjectId
import hashlib
import jwt
from passlib.context import CryptContext
import secrets
import re
import numpy as np

# Azure Face API imports
from azure.ai.vision.face import FaceClient, FaceAdministrationClient
from azure.ai.vision.face.models import (
    FaceDetectionModel,
    FaceRecognitionModel,
    FaceAttributeTypeDetection03,
)
from azure.core.credentials import AzureKeyCredential

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Azure Face API Configuration
AZURE_FACE_API_KEY = os.environ.get('AZURE_FACE_API_KEY')
AZURE_FACE_ENDPOINT = os.environ.get('AZURE_FACE_ENDPOINT')
PERSON_GROUP_ID = "communidy-users"  # PersonGroup for all enrolled users

# Initialize Azure Face Client
face_client = None
face_admin_client = None
if AZURE_FACE_API_KEY and AZURE_FACE_ENDPOINT:
    try:
        face_client = FaceClient(
            endpoint=AZURE_FACE_ENDPOINT,
            credential=AzureKeyCredential(AZURE_FACE_API_KEY)
        )
        face_admin_client = FaceAdministrationClient(
            endpoint=AZURE_FACE_ENDPOINT,
            credential=AzureKeyCredential(AZURE_FACE_API_KEY)
        )
        logging.info("Azure Face API clients initialized successfully")
    except Exception as e:
        logging.error(f"Failed to initialize Azure Face API: {e}")

# Security
SECRET_KEY = os.environ.get('JWT_SECRET_KEY')
if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY environment variable must be set")
ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Create the main app
app = FastAPI(title="CommunIDy Security API")
api_router = APIRouter(prefix="/api")

# Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Startup event to ensure PersonGroup exists
@app.on_event("startup")
async def startup_event():
    """Initialize LargePersonGroup on startup"""
    if face_admin_client:
        try:
            # Try to get the LargePersonGroup
            try:
                face_admin_client.large_person_group.get(PERSON_GROUP_ID)
                logger.info(f"LargePersonGroup '{PERSON_GROUP_ID}' exists")
            except Exception:
                # Create the LargePersonGroup if it doesn't exist
                face_admin_client.large_person_group.create(
                    PERSON_GROUP_ID,
                    name="CommunIDy Users",
                    recognition_model=FaceRecognitionModel.RECOGNITION04
                )
                logger.info(f"Created LargePersonGroup '{PERSON_GROUP_ID}'")
        except Exception as e:
            logger.warning(f"LargePersonGroup initialization warning: {str(e)}")

# ==================== MODELS ====================

class UserRole(str):
    ADMIN = "Admin"
    RESIDENT_OWNER = "Resident-Owner"
    RESIDENT_TENANT = "Resident-Tenant"
    STAFF = "Staff"
    SECURITY = "Security"
    OTHER = "Other"

class EnrollmentStatus(str):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"

class AuthMethod(str):
    FRT = "FRT"
    OTP = "OTP"
    MANUAL = "MANUAL"

class ConsentRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    consent_text: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    ip_address: Optional[str] = None
    accepted: bool = True

class FaceTemplate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    azure_person_id: Optional[str] = None  # Azure PersonGroup Person ID (persistent)
    azure_face_id: Optional[str] = None  # Azure Face API face_id (temporary, expires in 24h)
    persisted_face_id: Optional[str] = None  # Persisted face ID in PersonGroup (permanent)
    face_encoding: Optional[List[float]] = None  # Legacy field for backward compatibility
    consent_record_id: str
    quality_score: Optional[float] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    liveness_passed: bool = False

class Device(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    device_hash: str
    platform: str
    device_name: Optional[str] = None
    is_primary: bool = False
    status: str = "pending"  # pending, approved, rejected
    last_seen: datetime = Field(default_factory=datetime.utcnow)
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    email: Optional[EmailStr] = None
    role: str
    apartment: Optional[str] = None
    community_id: str = "default"
    status: str = "pending"  # pending, approved, active, blocked
    primary_device_hash: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class AuthAttempt(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: Optional[str] = None
    phone: Optional[str] = None
    method: str  # FRT, OTP, MANUAL
    device_hash: str
    result: str  # success, failure, pending
    reason: Optional[str] = None
    confidence_score: Optional[float] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    location: Optional[Dict[str, Any]] = None

class AdminAction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    admin_id: str
    admin_name: str
    action_type: str
    target_id: str
    target_type: str
    details: Optional[Dict[str, Any]] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class OTPRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    phone: str
    otp_code: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    expires_at: datetime
    attempts: int = 0
    verified: bool = False

# ==================== REQUEST/RESPONSE MODELS ====================

class EnrollmentRequest(BaseModel):
    name: str
    phone: str
    email: Optional[EmailStr] = None
    role: str
    apartment: Optional[str] = None
    face_image_base64: str
    device_hash: str
    device_platform: str
    device_name: Optional[str] = None
    consent_accepted: bool
    liveness_check_passed: bool = False

class LoginRequest(BaseModel):
    phone: Optional[str] = None
    face_image_base64: Optional[str] = None
    otp_code: Optional[str] = None
    device_hash: str
    device_platform: str

class OTPRequest(BaseModel):
    phone: str

class OTPVerifyRequest(BaseModel):
    phone: str
    otp_code: str
    device_hash: str

class ApprovalRequest(BaseModel):
    target_id: str
    target_type: str  # enrollment, device
    action: str  # approve, reject
    notes: Optional[str] = None

class AccessDecisionRequest(BaseModel):
    user_id: str
    decision: str  # allow, deny
    reason: Optional[str] = None
    manual_override: bool = False

# ==================== HELPER FUNCTIONS ====================

def hash_device_id(device_id: str) -> str:
    """Hash device ID for secure storage"""
    return hashlib.sha256(device_id.encode()).hexdigest()

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Create JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(hours=24)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def verify_token(token: str) -> dict:
    """Verify JWT token"""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except Exception as e:
        if "expired" in str(e).lower():
            raise HTTPException(status_code=401, detail="Token expired")
        else:
            raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Dependency to get current authenticated user"""
    token = credentials.credentials
    payload = verify_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return user

async def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Dependency to get current admin user"""
    user = await get_current_user(credentials)
    if user.get("role") != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

def decode_base64_image(base64_string: str) -> bytes:
    """Decode base64 image string to bytes for Azure Face API"""
    try:
        # Handle data URL format if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        image_bytes = base64.b64decode(base64_string)
        # Validate image by opening it
        Image.open(io.BytesIO(image_bytes))
        return image_bytes
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image format: {str(e)}")

# ==================== ENHANCED LIVENESS DETECTION ====================

def calculate_blur_score(image: Image.Image) -> float:
    """
    Calculate blur score using Laplacian variance.
    Higher score = sharper image (less blur).
    Returns score from 0-100.
    """
    try:
        # Convert to grayscale
        gray = image.convert('L')
        
        # Apply Laplacian filter (edge detection)
        laplacian = gray.filter(ImageFilter.FIND_EDGES)
        
        # Calculate variance of Laplacian
        stat = ImageStat.Stat(laplacian)
        variance = stat.var[0]
        
        # Normalize to 0-100 scale (typical variance ranges from 0 to ~5000+)
        # A variance < 100 is typically very blurry
        normalized_score = min(100, (variance / 50) * 100)
        
        return normalized_score
    except Exception as e:
        logger.error(f"Blur detection error: {str(e)}")
        return 50.0  # Default middle score on error

def calculate_brightness_score(image: Image.Image) -> dict:
    """
    Calculate brightness and contrast metrics.
    Returns dict with brightness, contrast, and whether image is acceptable.
    """
    try:
        # Convert to grayscale for analysis
        gray = image.convert('L')
        stat = ImageStat.Stat(gray)
        
        # Mean brightness (0-255)
        brightness = stat.mean[0]
        
        # Standard deviation as contrast measure
        contrast = stat.stddev[0]
        
        # Normalize to percentages
        brightness_pct = (brightness / 255) * 100
        contrast_pct = (contrast / 128) * 100  # 128 is max theoretical stddev
        
        # Check if acceptable (not too dark, not too bright, has good contrast)
        is_acceptable = (
            20 <= brightness_pct <= 85 and  # Not too dark or washed out
            contrast_pct >= 15  # Has reasonable contrast
        )
        
        return {
            "brightness": round(brightness_pct, 2),
            "contrast": round(contrast_pct, 2),
            "is_acceptable": is_acceptable,
            "issues": []
        }
    except Exception as e:
        logger.error(f"Brightness analysis error: {str(e)}")
        return {"brightness": 50, "contrast": 50, "is_acceptable": True, "issues": []}

def detect_screen_patterns(image: Image.Image) -> dict:
    """
    Detect patterns that might indicate the image is of a screen or printed photo.
    Checks for:
    - Moire patterns (screen capture)
    - Uniform edge patterns (printed photo borders)
    - Color banding (low-quality displays)
    Returns dict with detection results.
    """
    try:
        # Resize for faster processing
        small = image.resize((200, 200), Image.Resampling.LANCZOS)
        
        # Convert to numpy array for analysis
        img_array = np.array(small.convert('RGB'))
        
        issues = []
        risk_score = 0
        
        # Check 1: Color channel uniformity (screens often have distinct RGB patterns)
        r_channel = img_array[:, :, 0].astype(float)
        g_channel = img_array[:, :, 1].astype(float)
        b_channel = img_array[:, :, 2].astype(float)
        
        # High frequency analysis for moire patterns
        r_diff = np.abs(np.diff(r_channel, axis=1))
        g_diff = np.abs(np.diff(g_channel, axis=1))
        b_diff = np.abs(np.diff(b_channel, axis=1))
        
        # Check for periodic high-frequency patterns (moire)
        r_freq_var = np.var(r_diff)
        g_freq_var = np.var(g_diff)
        b_freq_var = np.var(b_diff)
        
        avg_freq_var = (r_freq_var + g_freq_var + b_freq_var) / 3
        
        # Screens typically have higher frequency variance due to pixel patterns
        if avg_freq_var > 2000:
            issues.append("potential_screen_pattern")
            risk_score += 25
        
        # Check 2: Edge uniformity (printed photos often have very uniform edges)
        gray = small.convert('L')
        edges = gray.filter(ImageFilter.FIND_EDGES)
        edge_array = np.array(edges)
        
        # Check border regions for uniform edges (sign of printed photo)
        border_size = 10
        top_edge = edge_array[:border_size, :].mean()
        bottom_edge = edge_array[-border_size:, :].mean()
        left_edge = edge_array[:, :border_size].mean()
        right_edge = edge_array[:, -border_size:].mean()
        
        edge_uniformity = np.std([top_edge, bottom_edge, left_edge, right_edge])
        
        # Very uniform edges might indicate a rectangular printed photo
        if edge_uniformity < 5 and max(top_edge, bottom_edge, left_edge, right_edge) > 50:
            issues.append("potential_printed_border")
            risk_score += 20
        
        # Check 3: Color banding (low quality screens/prints)
        unique_colors = len(np.unique(img_array.reshape(-1, 3), axis=0))
        color_diversity = unique_colors / (200 * 200)  # Ratio of unique colors
        
        if color_diversity < 0.1:  # Less than 10% unique colors suggests banding
            issues.append("low_color_diversity")
            risk_score += 15
        
        # Check 4: Reflection patterns (screens often have reflections)
        # Look for bright spots that might be reflections
        gray_array = np.array(gray)
        bright_pixels = np.sum(gray_array > 240) / gray_array.size
        
        if bright_pixels > 0.05:  # More than 5% very bright pixels
            issues.append("potential_reflection")
            risk_score += 10
        
        # Determine if likely spoofing attempt
        is_suspicious = risk_score >= 35 or len(issues) >= 2
        
        return {
            "risk_score": min(100, risk_score),
            "issues": issues,
            "is_suspicious": is_suspicious,
            "details": {
                "frequency_variance": round(avg_freq_var, 2),
                "edge_uniformity": round(edge_uniformity, 2),
                "color_diversity": round(color_diversity * 100, 2),
                "bright_pixel_ratio": round(bright_pixels * 100, 2)
            }
        }
    except Exception as e:
        logger.error(f"Screen pattern detection error: {str(e)}")
        return {"risk_score": 0, "issues": [], "is_suspicious": False, "details": {}}

def check_face_size_ratio(image: Image.Image, face_rectangle: dict) -> dict:
    """
    Check if face size is appropriate relative to image size.
    Too small = might be distant photo, too large = cropped from larger image.
    """
    try:
        img_width, img_height = image.size
        face_width = face_rectangle.get("width", 0)
        face_height = face_rectangle.get("height", 0)
        
        img_area = img_width * img_height
        face_area = face_width * face_height
        
        face_ratio = (face_area / img_area) * 100 if img_area > 0 else 0
        
        # Ideal face should be 5-40% of image area for a selfie
        is_acceptable = 5 <= face_ratio <= 50
        
        issues = []
        if face_ratio < 5:
            issues.append("face_too_small")
        elif face_ratio > 50:
            issues.append("face_too_large")
        
        return {
            "face_ratio": round(face_ratio, 2),
            "is_acceptable": is_acceptable,
            "issues": issues
        }
    except Exception as e:
        logger.error(f"Face size ratio check error: {str(e)}")
        return {"face_ratio": 20, "is_acceptable": True, "issues": []}

async def perform_liveness_check(image_bytes: bytes, face_rectangle: dict = None) -> dict:
    """
    Perform comprehensive liveness/anti-spoofing checks on the image.
    Returns a detailed assessment of whether the image appears to be a live capture.
    """
    try:
        image = Image.open(io.BytesIO(image_bytes))
        
        # Perform all checks
        blur_score = calculate_blur_score(image)
        brightness_result = calculate_brightness_score(image)
        screen_result = detect_screen_patterns(image)
        
        # Face size check if rectangle provided
        face_size_result = None
        if face_rectangle:
            face_size_result = check_face_size_ratio(image, face_rectangle)
        
        # Aggregate results
        all_issues = []
        liveness_score = 100
        
        # Blur check (weight: 25%)
        if blur_score < 30:
            all_issues.append("image_too_blurry")
            liveness_score -= 25
        elif blur_score < 50:
            all_issues.append("image_slightly_blurry")
            liveness_score -= 10
        
        # Brightness check (weight: 20%)
        if not brightness_result["is_acceptable"]:
            if brightness_result["brightness"] < 20:
                all_issues.append("image_too_dark")
            elif brightness_result["brightness"] > 85:
                all_issues.append("image_too_bright")
            if brightness_result["contrast"] < 15:
                all_issues.append("low_contrast")
            liveness_score -= 20
        
        # Screen/print detection (weight: 35%)
        if screen_result["is_suspicious"]:
            all_issues.extend(screen_result["issues"])
            liveness_score -= screen_result["risk_score"]
        
        # Face size check (weight: 20%)
        if face_size_result and not face_size_result["is_acceptable"]:
            all_issues.extend(face_size_result["issues"])
            liveness_score -= 20
        
        # Ensure score is within bounds
        liveness_score = max(0, min(100, liveness_score))
        
        # Determine overall result
        passed = liveness_score >= 60 and not screen_result["is_suspicious"]
        
        return {
            "passed": passed,
            "liveness_score": liveness_score,
            "issues": all_issues,
            "details": {
                "blur_score": round(blur_score, 2),
                "brightness": brightness_result["brightness"],
                "contrast": brightness_result["contrast"],
                "screen_detection": screen_result,
                "face_size": face_size_result
            },
            "recommendation": _get_liveness_recommendation(all_issues)
        }
    except Exception as e:
        logger.error(f"Liveness check error: {str(e)}")
        # Return passing result on error to not block legitimate users
        return {
            "passed": True,
            "liveness_score": 70,
            "issues": ["check_error"],
            "details": {"error": str(e)},
            "recommendation": None
        }

def _get_liveness_recommendation(issues: list) -> Optional[str]:
    """Get user-friendly recommendation based on detected issues."""
    if not issues:
        return None
    
    recommendations = {
        "image_too_blurry": "Please hold your device steady and ensure the camera is focused.",
        "image_slightly_blurry": "Try to hold your device more steady for a clearer image.",
        "image_too_dark": "Please move to a brighter area or turn on more lights.",
        "image_too_bright": "There's too much light. Try moving away from direct light sources.",
        "low_contrast": "Please ensure there's good lighting on your face.",
        "potential_screen_pattern": "Please take a live photo instead of using an image from a screen.",
        "potential_printed_border": "Please take a live selfie rather than photographing a printed image.",
        "low_color_diversity": "Image quality is too low. Please use better lighting.",
        "potential_reflection": "Please avoid reflections and glare in your image.",
        "face_too_small": "Please move closer to the camera.",
        "face_too_large": "Please move slightly away from the camera."
    }
    
    # Return the first applicable recommendation
    for issue in issues:
        if issue in recommendations:
            return recommendations[issue]
    
    return "Please ensure you're taking a clear, live photo in good lighting."

async def detect_face_azure(image_bytes: bytes) -> dict:
    """Detect face using Azure Face API and return face ID with quality metrics"""
    if not face_client:
        raise HTTPException(status_code=503, detail="Azure Face API not configured")
    
    try:
        detected_faces = None
        quality = "medium"  # Default quality
        
        # Try detection with quality attributes first
        try:
            detected_faces = face_client.detect(
                image_content=image_bytes,
                detection_model=FaceDetectionModel.DETECTION03,
                recognition_model=FaceRecognitionModel.RECOGNITION04,
                return_face_id=True,
                return_face_attributes=[FaceAttributeTypeDetection03.QUALITY_FOR_RECOGNITION],
                face_id_time_to_live=86400  # 24 hours
            )
        except Exception as e:
            error_str = str(e).upper()
            logger.warning(f"Detection with quality failed: {str(e)}")
            
            # If quality check causes the error, retry without quality attributes
            if "QUALITY" in error_str or "ATTRIBUTE" in error_str:
                logger.info("Retrying face detection without quality attributes...")
                try:
                    detected_faces = face_client.detect(
                        image_content=image_bytes,
                        detection_model=FaceDetectionModel.DETECTION03,
                        recognition_model=FaceRecognitionModel.RECOGNITION04,
                        return_face_id=True,
                        face_id_time_to_live=86400
                    )
                except Exception as retry_error:
                    logger.error(f"Retry also failed: {str(retry_error)}")
                    raise retry_error
            else:
                raise e
        
        if not detected_faces:
            return {
                "success": False, 
                "error": "No face detected in image. Please ensure your face is clearly visible, well-lit, and facing the camera."
            }
        
        if len(detected_faces) > 1:
            return {
                "success": False, 
                "error": "Multiple faces detected. Please ensure only one face is visible in the frame."
            }
        
        face = detected_faces[0]
        
        # Safely get quality attribute if available
        if face.face_attributes and hasattr(face.face_attributes, 'quality_for_recognition'):
            try:
                quality = str(face.face_attributes.quality_for_recognition).lower()
            except Exception:
                quality = "medium"
        
        # Map quality to score
        quality_scores = {"high": 95.0, "medium": 75.0, "low": 45.0}
        quality_score = quality_scores.get(quality, 75.0)
        
        # Log success for debugging
        logger.info(f"Face detected successfully - Quality: {quality}, Score: {quality_score}")
        
        return {
            "success": True,
            "face_id": str(face.face_id),
            "quality": quality,
            "quality_score": quality_score,
            "rectangle": {
                "left": face.face_rectangle.left,
                "top": face.face_rectangle.top,
                "width": face.face_rectangle.width,
                "height": face.face_rectangle.height
            }
        }
    except Exception as e:
        error_message = str(e)
        error_upper = error_message.upper()
        logger.error(f"Azure Face detection error: {error_message}")
        
        # Provide user-friendly error messages based on common issues
        if "QUALITY" in error_upper or "RECOGNITION" in error_upper:
            return {
                "success": False, 
                "error": "Image quality is insufficient. Please ensure: good lighting, hold device steady, face the camera directly, and avoid shadows on your face."
            }
        elif "NO FACE" in error_upper or "FACE NOT FOUND" in error_upper or "NOT DETECTED" in error_upper:
            return {
                "success": False, 
                "error": "No face detected. Please ensure your face is clearly visible in the frame."
            }
        elif "MULTIPLE" in error_upper:
            return {
                "success": False, 
                "error": "Multiple faces detected. Please ensure only you are in the frame."
            }
        elif "TIMEOUT" in error_upper or "CONNECTION" in error_upper:
            return {
                "success": False, 
                "error": "Connection issue. Please check your internet and try again."
            }
        elif "401" in error_message or "UNAUTHORIZED" in error_upper:
            return {
                "success": False, 
                "error": "Service configuration issue. Please contact support."
            }
        elif "UNSUPPORTEDFEATURE" in error_upper or "IDENTIFICATION" in error_upper or "VERIFICATION" in error_upper or "APPROVAL" in error_upper:
            return {
                "success": False, 
                "error": "Face recognition service is pending activation. Please use OTP login for now."
            }
        else:
            return {
                "success": False, 
                "error": "Face detection failed. Please try again with better lighting and positioning."
            }

async def verify_faces_azure(face_id1: str, face_id2: str) -> dict:
    """Verify if two faces belong to the same person using Azure Face API"""
    if not face_client:
        raise HTTPException(status_code=503, detail="Azure Face API not configured")
    
    try:
        # Call Azure Face API to verify faces
        result = face_client.verify_face_to_face(
            face_id1=face_id1,
            face_id2=face_id2
        )
        
        confidence = result.confidence * 100  # Convert to percentage
        is_identical = result.is_identical
        
        return {
            "success": True,
            "is_identical": is_identical,
            "confidence": confidence,
            "matched": is_identical and confidence >= 70.0
        }
    except Exception as e:
        logger.error(f"Azure Face verification error: {str(e)}")
        return {"success": False, "error": f"Face verification failed: {str(e)}"}

# ==================== PERSONGROUP MANAGEMENT ====================

async def ensure_person_group_exists():
    """Ensure the LargePersonGroup exists, create if not"""
    if not face_admin_client:
        return False
    
    try:
        # Try to get the LargePersonGroup
        face_admin_client.large_person_group.get(PERSON_GROUP_ID)
        logger.info(f"LargePersonGroup '{PERSON_GROUP_ID}' exists")
        return True
    except Exception as e:
        error_str = str(e).upper()
        if "NOT FOUND" in error_str or "DOES NOT EXIST" in error_str:
            # Create the LargePersonGroup
            try:
                face_admin_client.large_person_group.create(
                    PERSON_GROUP_ID,
                    name="CommunIDy Users",
                    recognition_model=FaceRecognitionModel.RECOGNITION04
                )
                logger.info(f"Created LargePersonGroup '{PERSON_GROUP_ID}'")
                return True
            except Exception as create_error:
                logger.error(f"Failed to create LargePersonGroup: {str(create_error)}")
                return False
        else:
            logger.error(f"Error checking LargePersonGroup: {str(e)}")
            return False

async def create_person_in_group(user_id: str, name: str) -> Optional[str]:
    """Create a Person in the LargePersonGroup for a user"""
    if not face_admin_client:
        return None
    
    try:
        # Ensure LargePersonGroup exists
        await ensure_person_group_exists()
        
        # Create Person
        person = face_admin_client.large_person_group.create_person(
            PERSON_GROUP_ID,
            name=name,
            user_data=user_id  # Store user_id as user_data for reference
        )
        
        person_id = str(person.person_id)
        logger.info(f"Created Person '{person_id}' for user '{user_id}'")
        return person_id
    except Exception as e:
        logger.error(f"Failed to create Person: {str(e)}")
        return None

async def add_face_to_person(person_id: str, image_bytes: bytes) -> Optional[str]:
    """Add a face to a Person in the LargePersonGroup"""
    if not face_admin_client:
        return None
    
    try:
        result = face_admin_client.large_person_group.add_face(
            PERSON_GROUP_ID,
            person_id,
            image_bytes,
            detection_model=FaceDetectionModel.DETECTION03
        )
        
        persisted_face_id = str(result.persisted_face_id)
        logger.info(f"Added face '{persisted_face_id}' to Person '{person_id}'")
        return persisted_face_id
    except Exception as e:
        logger.error(f"Failed to add face to Person: {str(e)}")
        return None

async def train_person_group():
    """Train the LargePersonGroup after adding faces"""
    if not face_admin_client:
        return False
    
    try:
        # Start training
        poller = face_admin_client.large_person_group.begin_train(PERSON_GROUP_ID)
        logger.info(f"Started training LargePersonGroup '{PERSON_GROUP_ID}'")
        
        # Wait for training to complete (with timeout)
        try:
            poller.wait(timeout=60)  # 60 second timeout
            logger.info("LargePersonGroup training completed")
            return True
        except Exception as timeout_error:
            logger.warning(f"Training timeout or error: {str(timeout_error)}")
            return False
    except Exception as e:
        logger.error(f"Failed to train LargePersonGroup: {str(e)}")
        return False

async def identify_face_in_group(face_id: str) -> Optional[dict]:
    """Identify a face against the LargePersonGroup"""
    if not face_client:
        return None
    
    try:
        # Identify faces
        results = face_client.identify_from_large_person_group(
            face_ids=[face_id],
            large_person_group_id=PERSON_GROUP_ID,
            max_num_of_candidates_returned=1,
            confidence_threshold=0.7
        )
        
        if results and len(results) > 0 and results[0].candidates:
            best_candidate = results[0].candidates[0]
            person_id = str(best_candidate.person_id)
            confidence = best_candidate.confidence * 100
            
            logger.info(f"Face identified as Person '{person_id}' with confidence {confidence:.2f}%")
            return {
                "success": True,
                "person_id": person_id,
                "confidence": confidence,
                "matched": True
            }
        else:
            logger.info("Face not identified in LargePersonGroup")
            return {
                "success": True,
                "person_id": None,
                "confidence": 0,
                "matched": False
            }
    except Exception as e:
        logger.error(f"Face identification error: {str(e)}")
        return {"success": False, "error": str(e)}

async def delete_person_from_group(person_id: str) -> bool:
    """Delete a Person from the LargePersonGroup"""
    if not face_admin_client:
        return False
    
    try:
        face_admin_client.large_person_group.delete_person(
            PERSON_GROUP_ID,
            person_id
        )
        logger.info(f"Deleted Person '{person_id}' from LargePersonGroup")
        return True
    except Exception as e:
        logger.error(f"Failed to delete Person: {str(e)}")
        return False

# Legacy function for backward compatibility
def base64_to_image(base64_string: str) -> bytes:
    """Convert base64 string to bytes - now uses decode_base64_image"""
    return decode_base64_image(base64_string)

def extract_face_embedding(image_bytes: bytes) -> tuple:
    """Extract face embedding - now uses Azure Face API detection"""
    # This function is kept for backward compatibility
    # Returns a placeholder since Azure doesn't return embeddings directly
    return [], 0.85

def compare_faces(embedding1: List[float], embedding2: List[float]) -> tuple:
    """Compare two face embeddings - legacy function"""
    # This is now handled by Azure Face API's verify endpoint
    return False, 0.0

async def log_auth_attempt(user_id: Optional[str], phone: Optional[str], method: str, 
                          device_hash: str, result: str, reason: Optional[str] = None,
                          confidence: Optional[float] = None):
    """Log authentication attempt"""
    attempt = AuthAttempt(
        user_id=user_id,
        phone=phone,
        method=method,
        device_hash=device_hash,
        result=result,
        reason=reason,
        confidence_score=confidence
    )
    await db.auth_attempts.insert_one(attempt.dict())

async def log_admin_action(admin_id: str, admin_name: str, action_type: str, 
                          target_id: str, target_type: str, details: Optional[Dict] = None):
    """Log admin action for audit trail"""
    action = AdminAction(
        admin_id=admin_id,
        admin_name=admin_name,
        action_type=action_type,
        target_id=target_id,
        target_type=target_type,
        details=details
    )
    await db.admin_actions.insert_one(action.dict())

def generate_otp() -> str:
    """Generate 6-digit OTP"""
    return str(secrets.randbelow(1000000)).zfill(6)

# ==================== ROUTES ====================

@api_router.get("/")
async def root():
    return {"message": "CommunIDy Security API", "version": "1.0.0"}

# ==================== FEEDBACK ====================

@api_router.post("/feedback")
async def submit_feedback(request: dict = Body(...)):
    """Submit user feedback for MVP testing"""
    try:
        feedback_data = {
            "id": str(uuid.uuid4()),
            "user_id": request.get("user_id"),
            "overall_experience": request.get("overall_experience"),
            "frt_experience": request.get("frt_experience"),
            "otp_reasons": request.get("otp_reasons", []),
            "ease_of_use": request.get("ease_of_use"),
            "trust_level": request.get("trust_level"),
            "open_feedback": request.get("open_feedback"),
            "has_technical_issue": request.get("has_technical_issue", False),
            "issue_type": request.get("issue_type"),
            "submitted_at": request.get("submitted_at", datetime.utcnow().isoformat()),
            "created_at": datetime.utcnow()
        }
        
        await db.feedback.insert_one(feedback_data)
        
        return {
            "success": True,
            "message": "Feedback submitted successfully",
            "feedback_id": feedback_data["id"]
        }
    
    except Exception as e:
        logger.error(f"Submit feedback error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to submit feedback")

@api_router.get("/admin/feedback")
async def get_all_feedback(current_user: dict = Depends(get_current_admin), limit: int = 100):
    """Get all submitted feedback (admin only)"""
    try:
        feedback_list = await db.feedback.find().sort("created_at", -1).limit(limit).to_list(limit)
        
        return {
            "success": True,
            "feedback": [
                {
                    "id": f.get("id"),
                    "user_id": f.get("user_id"),
                    "overall_experience": f.get("overall_experience"),
                    "frt_experience": f.get("frt_experience"),
                    "otp_reasons": f.get("otp_reasons", []),
                    "ease_of_use": f.get("ease_of_use"),
                    "trust_level": f.get("trust_level"),
                    "open_feedback": f.get("open_feedback"),
                    "has_technical_issue": f.get("has_technical_issue"),
                    "issue_type": f.get("issue_type"),
                    "submitted_at": f.get("submitted_at"),
                }
                for f in feedback_list
            ],
            "count": len(feedback_list)
        }
    
    except Exception as e:
        logger.error(f"Get feedback error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch feedback")

# ==================== ENROLLMENT ====================

@api_router.post("/auth/enroll")
async def enroll_user(request: EnrollmentRequest):
    """Enroll a new user with face template and device"""
    try:
        # Validate phone
        if not re.match(r'^\+?1?\d{10,15}$', request.phone):
            raise HTTPException(status_code=400, detail="Invalid phone number")
        
        # Check if user already exists
        existing_user = await db.users.find_one({"phone": request.phone})
        if existing_user:
            raise HTTPException(status_code=400, detail="User already enrolled")
        
        # Check consent
        if not request.consent_accepted:
            raise HTTPException(status_code=400, detail="Consent required for enrollment")
        
        # Detect face using Azure Face API
        image_bytes = decode_base64_image(request.face_image_base64)
        face_result = await detect_face_azure(image_bytes)
        
        if not face_result["success"]:
            raise HTTPException(status_code=400, detail=face_result["error"])
        
        face_id = face_result["face_id"]
        quality_score = face_result["quality_score"]
        face_rectangle = face_result.get("rectangle")
        
        # Perform enhanced liveness/anti-spoofing checks
        liveness_result = await perform_liveness_check(image_bytes, face_rectangle)
        
        if not liveness_result["passed"]:
            # Log the failed attempt
            logger.warning(f"Liveness check failed for enrollment: {liveness_result['issues']}")
            recommendation = liveness_result.get("recommendation", "Please take a clear, live photo.")
            raise HTTPException(
                status_code=400, 
                detail=f"LIVENESS_FAILED: {recommendation}"
            )
        
        # Create user
        user = User(
            name=request.name,
            phone=request.phone,
            email=request.email,
            role=request.role,
            apartment=request.apartment,
            status=EnrollmentStatus.PENDING,
            primary_device_hash=hash_device_id(request.device_hash)
        )
        await db.users.insert_one(user.dict())
        
        # Store consent record
        consent = ConsentRecord(
            user_id=user.id,
            consent_text="I consent to the collection and processing of my facial biometric data for authentication purposes.",
            accepted=True
        )
        await db.consent_records.insert_one(consent.dict())
        
        # Store face template with Azure Face ID and liveness result
        template = FaceTemplate(
            user_id=user.id,
            azure_face_id=face_id,  # Store Azure face_id as string (temporary)
            consent_record_id=consent.id,
            quality_score=quality_score,
            liveness_passed=liveness_result["passed"]
        )
        
        # Create Person in PersonGroup and add face (for persistent face recognition)
        try:
            person_id = await create_person_in_group(user.id, request.name)
            if person_id:
                persisted_face_id = await add_face_to_person(person_id, image_bytes)
                if persisted_face_id:
                    template.azure_person_id = person_id
                    template.persisted_face_id = persisted_face_id
                    # Train the PersonGroup in background (don't block enrollment)
                    # Training will happen when user is approved
                    logger.info(f"Added face to PersonGroup for user {user.id}")
        except Exception as pg_error:
            logger.warning(f"PersonGroup operations failed (non-blocking): {str(pg_error)}")
            # Continue enrollment even if PersonGroup fails - face_id still stored
        
        await db.face_templates.insert_one(template.dict())
        
        # Store liveness check details for audit
        liveness_record = {
            "id": str(uuid.uuid4()),
            "user_id": user.id,
            "check_type": "enrollment",
            "passed": liveness_result["passed"],
            "liveness_score": liveness_result["liveness_score"],
            "issues": liveness_result["issues"],
            "details": liveness_result["details"],
            "timestamp": datetime.utcnow()
        }
        await db.liveness_checks.insert_one(liveness_record)
        
        # Register device
        device = Device(
            user_id=user.id,
            device_hash=hash_device_id(request.device_hash),
            platform=request.device_platform,
            device_name=request.device_name,
            is_primary=True,
            status="pending"
        )
        await db.devices.insert_one(device.dict())
        
        # Log enrollment
        await log_auth_attempt(
            user_id=user.id,
            phone=user.phone,
            method="ENROLLMENT",
            device_hash=device.device_hash,
            result="pending",
            reason="Awaiting admin approval"
        )
        
        return {
            "success": True,
            "message": "Enrollment submitted for approval",
            "user_id": user.id,
            "status": "pending"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Enrollment error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Enrollment failed: {str(e)}")

# ==================== AUTHENTICATION ====================

@api_router.post("/auth/verify")
async def verify_face(request: LoginRequest):
    """Verify user via face recognition"""
    try:
        if not request.face_image_base64:
            raise HTTPException(status_code=400, detail="Face image required")
        
        # Detect face in input image using Azure Face API
        image_bytes = decode_base64_image(request.face_image_base64)
        input_face_result = await detect_face_azure(image_bytes)
        
        if not input_face_result["success"]:
            raise HTTPException(status_code=400, detail=input_face_result["error"])
        
        input_face_id = input_face_result["face_id"]
        face_rectangle = input_face_result.get("rectangle")
        device_hash = hash_device_id(request.device_hash)
        
        # Perform enhanced liveness/anti-spoofing checks
        liveness_result = await perform_liveness_check(image_bytes, face_rectangle)
        
        if not liveness_result["passed"]:
            logger.warning(f"Liveness check failed for login: {liveness_result['issues']}")
            recommendation = liveness_result.get("recommendation", "Please take a clear, live photo.")
            
            # Log the failed attempt
            await log_auth_attempt(
                user_id=None,
                phone=request.phone,
                method=AuthMethod.FRT,
                device_hash=device_hash,
                result="failure",
                reason=f"Liveness check failed: {', '.join(liveness_result['issues'])}"
            )
            
            raise HTTPException(
                status_code=400, 
                detail=f"LIVENESS_FAILED: {recommendation}"
            )
        
        # Find all active users with face templates
        users = await db.users.find({"status": "approved"}).to_list(10000)
        
        best_match = None
        best_confidence = 0.0
        
        # First, try PersonGroup identification (preferred method - persistent)
        # NOTE: No training needed during login - training happens during enrollment/approval
        try:
            identify_result = await identify_face_in_group(input_face_id)
            
            if identify_result and identify_result.get("success") and identify_result.get("matched"):
                person_id = identify_result["person_id"]
                confidence = identify_result["confidence"]
                
                # Find user by person_id
                template = await db.face_templates.find_one({"azure_person_id": person_id})
                if template:
                    user = await db.users.find_one({"id": template["user_id"], "status": "approved"})
                    if user:
                        best_match = user
                        best_confidence = confidence
                        logger.info(f"User identified via PersonGroup with {confidence:.2f}% confidence")
        except Exception as pg_error:
            logger.warning(f"PersonGroup identification failed, falling back to face-to-face: {str(pg_error)}")
        
        # Fallback: Try face-to-face verification with stored face IDs (may fail if expired)
        if not best_match:
            for user in users:
                template = await db.face_templates.find_one({"user_id": user["id"]})
                if not template:
                    continue
                
                # Try azure_face_id first, then legacy face_encoding
                stored_face_id = template.get("azure_face_id")
                if not stored_face_id and template.get("face_encoding"):
                    stored_face_id = template["face_encoding"][0] if isinstance(template["face_encoding"], list) and template["face_encoding"] else None
                
                if not stored_face_id:
                    continue
                
                try:
                    verification_result = await verify_faces_azure(input_face_id, stored_face_id)
                    
                    if verification_result["success"] and verification_result["matched"]:
                        confidence = verification_result["confidence"]
                        if confidence > best_confidence:
                            best_confidence = confidence
                            best_match = user
                except Exception as verify_error:
                    # Face ID might be expired, skip this user
                    logger.debug(f"Face verification failed for user {user['id']}: {str(verify_error)}")
                    continue
        
        if not best_match:
            # Check if there's a pending user with this face
            pending_users = await db.users.find({"status": "pending"}).to_list(10000)
            for pending_user in pending_users:
                template = await db.face_templates.find_one({"user_id": pending_user["id"]})
                if not template:
                    continue
                
                # Check via PersonGroup first
                person_id = template.get("azure_person_id")
                if person_id:
                    try:
                        identify_result = await identify_face_in_group(input_face_id)
                        if identify_result and identify_result.get("success") and identify_result.get("matched"):
                            if identify_result["person_id"] == person_id and identify_result["confidence"] > 70:
                                await log_auth_attempt(
                                    user_id=pending_user["id"],
                                    phone=pending_user.get("phone"),
                                    method=AuthMethod.FRT,
                                    device_hash=device_hash,
                                    result="failure",
                                    reason="Account pending approval"
                                )
                                raise HTTPException(status_code=403, detail="PENDING_APPROVAL: Your account is awaiting admin approval. Please wait for approval before logging in.")
                    except HTTPException:
                        raise
                    except Exception:
                        pass
            
            await log_auth_attempt(
                user_id=None,
                phone=request.phone,
                method=AuthMethod.FRT,
                device_hash=device_hash,
                result="failure",
                reason="Face not recognized"
            )
            raise HTTPException(status_code=404, detail="Face not recognized")
        
        # Check device
        device = await db.devices.find_one({
            "user_id": best_match["id"],
            "device_hash": device_hash
        })
        
        if not device:
            # New device - requires approval
            await log_auth_attempt(
                user_id=best_match["id"],
                phone=best_match["phone"],
                method=AuthMethod.FRT,
                device_hash=device_hash,
                result="pending",
                reason="New device requires approval",
                confidence=best_confidence
            )
            return {
                "success": False,
                "requires_approval": True,
                "message": "New device detected. OTP verification required.",
                "user_id": best_match["id"],
                "confidence": best_confidence
            }
        
        if device["status"] != "approved":
            raise HTTPException(status_code=403, detail="Device not approved")
        
        # Update device last seen
        await db.devices.update_one(
            {"id": device["id"]},
            {"$set": {"last_seen": datetime.utcnow()}}
        )
        
        # Log successful auth
        await log_auth_attempt(
            user_id=best_match["id"],
            phone=best_match["phone"],
            method=AuthMethod.FRT,
            device_hash=device_hash,
            result="success",
            confidence=best_confidence
        )
        
        # Generate token
        token = create_access_token({"sub": best_match["id"], "role": best_match["role"]})
        
        return {
            "success": True,
            "user_id": best_match["id"],
            "name": best_match["name"],
            "role": best_match["role"],
            "confidence": best_confidence,
            "access_token": token,
            "token_type": "bearer"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Verification error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Verification failed: {str(e)}")

@api_router.post("/auth/otp/request")
async def request_otp(request: OTPRequest):
    """Request OTP (mocked for MVP)"""
    try:
        # Check if user exists
        user = await db.users.find_one({"phone": request.phone})
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Check rate limiting
        recent_otps = await db.otp_records.count_documents({
            "phone": request.phone,
            "created_at": {"$gte": datetime.utcnow() - timedelta(minutes=5)}
        })
        
        if recent_otps >= 3:
            raise HTTPException(status_code=429, detail="Too many OTP requests. Try again later.")
        
        # Generate OTP
        otp_code = generate_otp()
        
        # Store OTP
        otp_record = OTPRecord(
            phone=request.phone,
            otp_code=otp_code,
            expires_at=datetime.utcnow() + timedelta(minutes=5)
        )
        await db.otp_records.insert_one(otp_record.dict())
        
        # Mock SMS - In production, integrate with Twilio/AWS SNS
        
        return {
            "success": True,
            "message": "OTP sent successfully",
            "otp_for_testing": otp_code,  # Remove in production
            "expires_in": 300
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"OTP request error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to send OTP")

@api_router.post("/auth/otp/verify")
async def verify_otp(request: OTPVerifyRequest):
    """Verify OTP and login"""
    try:
        # Find valid OTP
        otp_record = await db.otp_records.find_one({
            "phone": request.phone,
            "otp_code": request.otp_code,
            "verified": False,
            "expires_at": {"$gt": datetime.utcnow()}
        })
        
        if not otp_record:
            await log_auth_attempt(
                user_id=None,
                phone=request.phone,
                method=AuthMethod.OTP,
                device_hash=hash_device_id(request.device_hash),
                result="failure",
                reason="Invalid or expired OTP"
            )
            raise HTTPException(status_code=401, detail="Invalid or expired OTP")
        
        # Check attempts
        if otp_record["attempts"] >= 3:
            raise HTTPException(status_code=403, detail="Too many failed attempts")
        
        # Mark as verified
        await db.otp_records.update_one(
            {"id": otp_record["id"]},
            {"$set": {"verified": True}}
        )
        
        # Get user
        user = await db.users.find_one({"phone": request.phone})
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Check if user account is pending approval
        if user.get("status") == "pending":
            await log_auth_attempt(
                user_id=user["id"],
                phone=request.phone,
                method=AuthMethod.OTP,
                device_hash=hash_device_id(request.device_hash),
                result="failure",
                reason="Account pending approval"
            )
            raise HTTPException(status_code=403, detail="PENDING_APPROVAL: Your account is awaiting admin approval. Please wait for approval before logging in.")
        
        device_hash = hash_device_id(request.device_hash)
        
        # Check/register device
        device = await db.devices.find_one({
            "user_id": user["id"],
            "device_hash": device_hash
        })
        
        if not device:
            # Register new device (needs admin approval for multi-device)
            device = Device(
                user_id=user["id"],
                device_hash=device_hash,
                platform="unknown",
                status="pending"
            )
            await db.devices.insert_one(device.dict())
        
        # Log successful OTP auth
        await log_auth_attempt(
            user_id=user["id"],
            phone=user["phone"],
            method=AuthMethod.OTP,
            device_hash=device_hash,
            result="success"
        )
        
        # Generate token
        token = create_access_token({"sub": user["id"], "role": user["role"]})
        
        return {
            "success": True,
            "user_id": user["id"],
            "name": user["name"],
            "role": user["role"],
            "access_token": token,
            "token_type": "bearer",
            "device_status": device.get("status", "pending") if isinstance(device, dict) else device.status
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"OTP verification error: {str(e)}")
        raise HTTPException(status_code=500, detail="OTP verification failed")

# ==================== ADMIN ENDPOINTS ====================

@api_router.get("/admin/enrollments")
async def get_pending_enrollments(current_user: dict = Depends(get_current_admin)):
    """Get pending enrollment requests"""
    try:
        pending_users = await db.users.find({"status": "pending"}).sort("created_at", -1).to_list(1000)
        
        enriched_users = []
        for user in pending_users:
            # Get face template info
            template = await db.face_templates.find_one({"user_id": user["id"]})
            # Get device info
            device = await db.devices.find_one({"user_id": user["id"]})
            
            enriched_users.append({
                "id": user["id"],
                "name": user["name"],
                "phone": user["phone"],
                "email": user.get("email"),
                "role": user["role"],
                "apartment": user.get("apartment"),
                "status": user["status"],
                "created_at": user["created_at"],
                "has_face_template": template is not None,
                "liveness_passed": template.get("liveness_passed") if template else False,
                "device_platform": device.get("platform") if device else None
            })
        
        return {
            "success": True,
            "enrollments": enriched_users,
            "count": len(enriched_users)
        }
    
    except Exception as e:
        logger.error(f"Get enrollments error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch enrollments")

@api_router.post("/admin/approve")
async def approve_enrollment(request: ApprovalRequest, current_user: dict = Depends(get_current_admin)):
    """Approve or reject enrollment/device"""
    try:
        if request.target_type == "enrollment":
            # Approve user enrollment
            user = await db.users.find_one({"id": request.target_id})
            if not user:
                raise HTTPException(status_code=404, detail="User not found")
            
            new_status = "approved" if request.action == "approve" else "rejected"
            
            await db.users.update_one(
                {"id": request.target_id},
                {"$set": {"status": new_status, "updated_at": datetime.utcnow()}}
            )
            
            # If approved, also approve primary device
            if request.action == "approve":
                await db.devices.update_one(
                    {"user_id": request.target_id, "is_primary": True},
                    {"$set": {
                        "status": "approved",
                        "approved_by": current_user["id"],
                        "approved_at": datetime.utcnow()
                    }}
                )
            
            # Log admin action
            await log_admin_action(
                admin_id=current_user["id"],
                admin_name=current_user["name"],
                action_type=f"{request.action}_enrollment",
                target_id=request.target_id,
                target_type="user",
                details={"notes": request.notes}
            )
            
            return {
                "success": True,
                "message": f"Enrollment {request.action}d successfully"
            }
        
        elif request.target_type == "device":
            # Approve device
            device = await db.devices.find_one({"id": request.target_id})
            if not device:
                raise HTTPException(status_code=404, detail="Device not found")
            
            new_status = "approved" if request.action == "approve" else "rejected"
            
            await db.devices.update_one(
                {"id": request.target_id},
                {"$set": {
                    "status": new_status,
                    "approved_by": current_user["id"],
                    "approved_at": datetime.utcnow()
                }}
            )
            
            await log_admin_action(
                admin_id=current_user["id"],
                admin_name=current_user["name"],
                action_type=f"{request.action}_device",
                target_id=request.target_id,
                target_type="device",
                details={"notes": request.notes}
            )
            
            return {
                "success": True,
                "message": f"Device {request.action}d successfully"
            }
        
        else:
            raise HTTPException(status_code=400, detail="Invalid target type")
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Approval error: {str(e)}")
        raise HTTPException(status_code=500, detail="Approval failed")

@api_router.get("/admin/users")
async def get_all_users(current_user: dict = Depends(get_current_admin),
                       status: Optional[str] = None,
                       role: Optional[str] = None):
    """Get all users with filters"""
    try:
        query = {}
        if status:
            query["status"] = status
        if role:
            query["role"] = role
        
        users = await db.users.find(query).sort("created_at", -1).to_list(10000)
        
        return {
            "success": True,
            "users": [
                {
                    "id": u.get("id", ""),
                    "name": u.get("name", "Unknown"),
                    "phone": u.get("phone", "N/A"),
                    "email": u.get("email"),
                    "role": u.get("role", "N/A"),
                    "apartment": u.get("apartment"),
                    "status": u.get("status", "unknown"),
                    "created_at": u.get("created_at", datetime.utcnow())
                }
                for u in users
            ],
            "count": len(users)
        }
    
    except Exception as e:
        logger.error(f"Get users error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch users: {str(e)}")

@api_router.get("/admin/devices/pending")
async def get_pending_devices(current_user: dict = Depends(get_current_admin)):
    """Get pending device approvals"""
    try:
        pending_devices = await db.devices.find({"status": "pending"}).to_list(1000)
        
        enriched_devices = []
        for device in pending_devices:
            user = await db.users.find_one({"id": device["user_id"]})
            if user:
                enriched_devices.append({
                    "device_id": device["id"],
                    "user_id": device["user_id"],
                    "user_name": user["name"],
                    "user_phone": user["phone"],
                    "user_role": user["role"],
                    "platform": device["platform"],
                    "device_name": device.get("device_name"),
                    "is_primary": device["is_primary"],
                    "created_at": device.get("last_seen")
                })
        
        return {
            "success": True,
            "devices": enriched_devices,
            "count": len(enriched_devices)
        }
    
    except Exception as e:
        logger.error(f"Get pending devices error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch pending devices")

@api_router.get("/admin/audit-logs")
async def get_audit_logs(current_user: dict = Depends(get_current_admin),
                        limit: int = 100,
                        method: Optional[str] = None):
    """Get authentication audit logs"""
    try:
        query = {}
        if method:
            query["method"] = method
        
        logs = await db.auth_attempts.find(query).sort("timestamp", -1).limit(limit).to_list(limit)
        
        return {
            "success": True,
            "logs": [
                {
                    "id": log["id"],
                    "user_id": log.get("user_id"),
                    "phone": log.get("phone"),
                    "method": log["method"],
                    "result": log["result"],
                    "reason": log.get("reason"),
                    "confidence": log.get("confidence_score"),
                    "timestamp": log["timestamp"]
                }
                for log in logs
            ],
            "count": len(logs)
        }
    
    except Exception as e:
        logger.error(f"Get audit logs error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch audit logs")

@api_router.get("/admin/activity-logs")
async def get_activity_logs(current_user: dict = Depends(get_current_admin),
                           limit: int = 100,
                           action_type: Optional[str] = None):
    """Get admin activity logs for transparency and accountability"""
    try:
        query = {}
        if action_type:
            query["action_type"] = action_type
        
        logs = await db.admin_actions.find(query).sort("timestamp", -1).limit(limit).to_list(limit)
        
        # Enrich logs with target user names
        enriched_logs = []
        for log in logs:
            target_user_name = "Unknown"
            if log.get("target_id"):
                user = await db.users.find_one({"id": log.get("target_id")})
                if user:
                    target_user_name = user.get("name", "Unknown")
            
            enriched_logs.append({
                "id": log.get("id", str(log.get("_id", ""))),
                "admin_name": log.get("admin_name", "Admin"),
                "admin_id": log.get("admin_id"),
                "action_type": log.get("action_type"),
                "target_user": target_user_name,
                "target_user_id": log.get("target_id"),
                "timestamp": log.get("timestamp"),
                "reason": log.get("details", {}).get("notes") if log.get("details") else None
            })
        
        return {
            "success": True,
            "logs": enriched_logs,
            "count": len(enriched_logs)
        }
    
    except Exception as e:
        logger.error(f"Get activity logs error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch activity logs")

@api_router.get("/admin/stats")
async def get_admin_stats(current_user: dict = Depends(get_current_admin)):
    """Get dashboard statistics"""
    try:
        total_users = await db.users.count_documents({})
        pending_enrollments = await db.users.count_documents({"status": "pending"})
        approved_users = await db.users.count_documents({"status": "approved"})
        pending_devices = await db.devices.count_documents({"status": "pending"})
        
        # Recent failed authentications
        failed_auths_24h = await db.auth_attempts.count_documents({
            "result": "failure",
            "timestamp": {"$gte": datetime.utcnow() - timedelta(hours=24)}
        })
        
        # FRT vs OTP usage
        frt_count = await db.auth_attempts.count_documents({"method": "FRT", "result": "success"})
        otp_count = await db.auth_attempts.count_documents({"method": "OTP", "result": "success"})
        
        return {
            "success": True,
            "stats": {
                "total_users": total_users,
                "pending_enrollments": pending_enrollments,
                "approved_users": approved_users,
                "pending_devices": pending_devices,
                "failed_auths_24h": failed_auths_24h,
                "frt_authentications": frt_count,
                "otp_authentications": otp_count,
                "frt_adoption_rate": round((frt_count / (frt_count + otp_count) * 100), 2) if (frt_count + otp_count) > 0 else 0
            }
        }
    
    except Exception as e:
        logger.error(f"Get stats error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch statistics")

# ==================== SECURITY GATE ENDPOINTS ====================

@api_router.get("/security/access-requests")
async def get_access_requests(current_user: dict = Depends(get_current_user)):
    """Get recent access attempts for gate security staff"""
    try:
        if current_user.get("role") not in [UserRole.SECURITY, UserRole.ADMIN]:
            raise HTTPException(status_code=403, detail="Security access required")
        
        # Get recent auth attempts
        recent_attempts = await db.auth_attempts.find().sort("timestamp", -1).limit(50).to_list(50)
        
        enriched_attempts = []
        for attempt in recent_attempts:
            user_data = None
            if attempt.get("user_id"):
                user = await db.users.find_one({"id": attempt["user_id"]})
                if user:
                    user_data = {
                        "name": user["name"],
                        "role": user["role"],
                        "apartment": user.get("apartment")
                    }
            
            enriched_attempts.append({
                "id": attempt["id"],
                "user_id": attempt.get("user_id"),
                "user": user_data,
                "method": attempt["method"],
                "result": attempt["result"],
                "confidence": attempt.get("confidence_score"),
                "timestamp": attempt["timestamp"]
            })
        
        return {
            "success": True,
            "requests": enriched_attempts
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Get access requests error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch access requests")

@api_router.post("/security/decision")
async def make_access_decision(request: AccessDecisionRequest, current_user: dict = Depends(get_current_user)):
    """Security staff makes access decision"""
    try:
        if current_user.get("role") not in [UserRole.SECURITY, UserRole.ADMIN]:
            raise HTTPException(status_code=403, detail="Security access required")
        
        # Log the manual decision
        await log_admin_action(
            admin_id=current_user["id"],
            admin_name=current_user["name"],
            action_type="access_decision",
            target_id=request.user_id,
            target_type="user",
            details={
                "decision": request.decision,
                "reason": request.reason,
                "manual_override": request.manual_override
            }
        )
        
        return {
            "success": True,
            "message": f"Access {request.decision}ed",
            "decision": request.decision
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Access decision error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to record decision")

@api_router.delete("/admin/users/{user_id}")
async def delete_user(user_id: str, current_user: dict = Depends(get_current_admin)):
    """Delete a user and all related data"""
    try:
        # Get user info before deletion
        user = await db.users.find_one({"id": user_id})
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Prevent deleting yourself
        if user_id == current_user["id"]:
            raise HTTPException(status_code=400, detail="Cannot delete your own account")
        
        # Delete user and all related data
        await db.users.delete_one({"id": user_id})
        await db.face_templates.delete_many({"user_id": user_id})
        await db.devices.delete_many({"user_id": user_id})
        await db.auth_attempts.delete_many({"user_id": user_id})
        await db.consent_records.delete_many({"user_id": user_id})
        
        # Log admin action
        await log_admin_action(
            admin_id=current_user["id"],
            admin_name=current_user["name"],
            action_type="delete_user",
            target_id=user_id,
            target_type="user",
            details={"user_name": user["name"], "user_phone": user["phone"]}
        )
        
        return {
            "success": True,
            "message": f"User {user['name']} deleted successfully"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Delete user error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to delete user")

@api_router.patch("/admin/users/{user_id}/status")
async def update_user_status(
    user_id: str, 
    status: str,
    current_user: dict = Depends(get_current_admin)
):
    """Update user status (approved, pending, blocked)"""
    try:
        valid_statuses = ["pending", "approved", "blocked"]
        if status not in valid_statuses:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
        
        user = await db.users.find_one({"id": user_id})
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        await db.users.update_one(
            {"id": user_id},
            {"$set": {"status": status, "updated_at": datetime.utcnow()}}
        )
        
        # Log admin action
        await log_admin_action(
            admin_id=current_user["id"],
            admin_name=current_user["name"],
            action_type="update_user_status",
            target_id=user_id,
            target_type="user",
            details={"old_status": user["status"], "new_status": status}
        )
        
        return {
            "success": True,
            "message": f"User status updated to {status}"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Update user status error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to update user status")

# ==================== USER ENDPOINTS ====================

@api_router.get("/user/profile")
async def get_user_profile(current_user: dict = Depends(get_current_user)):
    """Get current user's profile"""
    try:
        # Get devices
        devices = await db.devices.find({"user_id": current_user["id"]}).to_list(10)
        
        # Get recent auth attempts
        recent_auths = await db.auth_attempts.find(
            {"user_id": current_user["id"]}
        ).sort("timestamp", -1).limit(10).to_list(10)
        
        return {
            "success": True,
            "profile": {
                "id": current_user["id"],
                "name": current_user["name"],
                "phone": current_user["phone"],
                "email": current_user.get("email"),
                "role": current_user["role"],
                "apartment": current_user.get("apartment"),
                "status": current_user["status"],
                "created_at": current_user["created_at"]
            },
            "devices": [
                {
                    "id": d["id"],
                    "platform": d["platform"],
                    "device_name": d.get("device_name"),
                    "is_primary": d["is_primary"],
                    "status": d["status"],
                    "last_seen": d["last_seen"]
                }
                for d in devices
            ],
            "recent_access": [
                {
                    "method": auth["method"],
                    "result": auth["result"],
                    "timestamp": auth["timestamp"]
                }
                for auth in recent_auths
            ]
        }
    
    except Exception as e:
        logger.error(f"Get profile error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to fetch profile")

# ==================== VISITOR PASSES ====================

GUARD_ROLES = {UserRole.ADMIN, UserRole.STAFF, UserRole.SECURITY}
GATE_MAX_FAILURES = 3
GATE_LOCK_MINUTES = 15

class PreApproveRequest(BaseModel):
    guest_name: str = Field(min_length=1, max_length=80)
    guest_phone: Optional[str] = Field(default=None, max_length=20)
    valid_from: datetime
    valid_until: datetime
    pass_type: str = Field(default="one_time", pattern="^(one_time|weekly)$")
    weekdays: Optional[List[int]] = None  # 0=Mon .. 6=Sun (weekly only)
    daily_start: Optional[str] = None  # "HH:MM" local time (weekly only)
    daily_end: Optional[str] = None
    tz_offset: int = 0  # JS getTimezoneOffset() in minutes

WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

def _hhmm_to_min(v: str) -> int:
    m = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)", v or "")
    if not m:
        raise HTTPException(status_code=400, detail="Daily times must be HH:MM")
    return int(m.group(1)) * 60 + int(m.group(2))

def _weekly_open_now(p: dict, now: datetime) -> bool:
    local = now - timedelta(minutes=p.get("tz_offset", 0))
    minutes = local.hour * 60 + local.minute
    return (
        local.weekday() in p.get("weekdays", [])
        and _hhmm_to_min(p["daily_start"]) <= minutes < _hhmm_to_min(p["daily_end"])
    )

def _pass_open_now(p: dict, now: datetime) -> bool:
    if p["status"] != "active" or not (p["valid_from"] <= now <= p["valid_until"]):
        return False
    return p.get("pass_type") != "weekly" or _weekly_open_now(p, now)

class VisitorVerifyRequest(BaseModel):
    code: str

def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        dt = (dt - dt.utcoffset()).replace(tzinfo=None)
    return dt

def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() + "Z" if dt else None

def _pass_out(p: dict) -> dict:
    now = datetime.utcnow()
    status = p["status"]
    if status == "active":
        if now > p["valid_until"]:
            status = "expired"
        elif now < p["valid_from"]:
            status = "upcoming"
    return {
        "id": p["id"],
        "code": p["code"],
        "guest_name": p["guest_name"],
        "guest_phone": p.get("guest_phone"),
        "resident_name": p.get("resident_name"),
        "apartment": p.get("apartment"),
        "valid_from": _iso(p["valid_from"]),
        "valid_until": _iso(p["valid_until"]),
        "status": status,
        "entries": [{"at": _iso(e["at"]), "guard_name": e.get("guard_name")} for e in p.get("entries", [])],
        "created_at": _iso(p.get("created_at")),
        "pass_type": p.get("pass_type", "one_time"),
        "weekdays": p.get("weekdays"),
        "daily_start": p.get("daily_start"),
        "daily_end": p.get("daily_end"),
    }

async def get_current_approved_user(user: dict = Depends(get_current_user)):
    if user.get("status") != "approved":
        raise HTTPException(status_code=403, detail="Your account is not approved yet")
    return user

async def get_current_guard(user: dict = Depends(get_current_approved_user)):
    if user.get("role") not in GUARD_ROLES:
        raise HTTPException(status_code=403, detail="Only gate staff can verify visitors")
    return user

@api_router.post("/visitors/pre-approve")
async def pre_approve_visitor(request: PreApproveRequest, current_user: dict = Depends(get_current_approved_user)):
    if not request.guest_name.strip():
        raise HTTPException(status_code=400, detail="Guest name is required")
    valid_from = _to_naive_utc(request.valid_from)
    valid_until = _to_naive_utc(request.valid_until)
    if valid_until <= valid_from:
        raise HTTPException(status_code=400, detail="Arrival window end must be after its start")
    if valid_until <= datetime.utcnow():
        raise HTTPException(status_code=400, detail="Arrival window is already over")
    weekly = request.pass_type == "weekly"
    if weekly:
        if valid_until - valid_from > timedelta(days=186):
            raise HTTPException(status_code=400, detail="A weekly pass can last at most 6 months")
        days = sorted(set(request.weekdays or []))
        if not days or any(d < 0 or d > 6 for d in days):
            raise HTTPException(status_code=400, detail="Pick at least one weekday")
        if _hhmm_to_min(request.daily_end) <= _hhmm_to_min(request.daily_start):
            raise HTTPException(status_code=400, detail="Daily end time must be after the start time")
        if not -840 <= request.tz_offset <= 840:
            raise HTTPException(status_code=400, detail="Invalid timezone offset")
    elif valid_until - valid_from > timedelta(days=7):
        raise HTTPException(status_code=400, detail="Arrival window can be at most 7 days")

    # Code must be unique among passes that are still usable
    for _ in range(20):
        code = f"{secrets.randbelow(1000000):06d}"
        clash = await db.visitor_passes.find_one({
            "code": code, "status": "active", "valid_until": {"$gt": datetime.utcnow()}
        })
        if not clash:
            break
    else:
        raise HTTPException(status_code=500, detail="Could not generate a code, please try again")

    visitor_pass = {
        "id": str(uuid.uuid4()),
        "code": code,
        "resident_id": current_user["id"],
        "resident_name": current_user.get("name"),
        "apartment": current_user.get("apartment"),
        "guest_name": request.guest_name.strip(),
        "guest_phone": (request.guest_phone or "").strip() or None,
        "valid_from": valid_from,
        "valid_until": valid_until,
        "status": "active",
        "entries": [],
        "created_at": datetime.utcnow(),
        "pass_type": request.pass_type,
    }
    if weekly:
        visitor_pass.update({
            "weekdays": days,
            "daily_start": request.daily_start,
            "daily_end": request.daily_end,
            "tz_offset": request.tz_offset,
        })
    await db.visitor_passes.insert_one(visitor_pass)
    return {"success": True, "pass": _pass_out(visitor_pass)}

@api_router.get("/visitors/my")
async def my_visitor_passes(current_user: dict = Depends(get_current_approved_user)):
    passes = await db.visitor_passes.find({"resident_id": current_user["id"]}).sort("created_at", -1).to_list(100)
    return {"success": True, "passes": [_pass_out(p) for p in passes]}

@api_router.post("/visitors/{pass_id}/cancel")
async def cancel_visitor_pass(pass_id: str, current_user: dict = Depends(get_current_approved_user)):
    p = await db.visitor_passes.find_one({"id": pass_id, "resident_id": current_user["id"]})
    if not p:
        raise HTTPException(status_code=404, detail="Pass not found")
    if p["status"] != "active":
        raise HTTPException(status_code=400, detail="Pass is already cancelled")
    await db.visitor_passes.update_one({"id": pass_id}, {"$set": {"status": "cancelled", "cancelled_at": datetime.utcnow()}})
    p["status"] = "cancelled"
    return {"success": True, "pass": _pass_out(p)}

@api_router.post("/visitors/verify")
async def verify_visitor(request: VisitorVerifyRequest, current_user: dict = Depends(get_current_guard)):
    code = request.code.strip()
    if not re.fullmatch(r"\d{6}", code):
        raise HTTPException(status_code=400, detail="Enter the 6-digit code")
    now = datetime.utcnow()

    # Lock gate checking for this guard after repeated wrong codes
    lock = await db.gate_locks.find_one({"guard_id": current_user["id"]})
    if lock and lock["locked_until"] > now:
        minutes = max(1, int((lock["locked_until"] - now).total_seconds() // 60) + 1)
        raise HTTPException(
            status_code=429,
            detail=f"Too many wrong codes. Gate check is locked for {minutes} more minute{'s' if minutes != 1 else ''}.",
        )

    candidates = await db.visitor_passes.find({"code": code}).sort("created_at", -1).to_list(20)
    if not candidates:
        since = now - timedelta(minutes=GATE_LOCK_MINUTES)
        if lock and lock.get("locked_until") and lock["locked_until"] > since:
            since = lock["locked_until"]  # only count failures after the last lock ended
        await db.gate_failures.insert_one({"guard_id": current_user["id"], "code": code, "at": now})
        failures = await db.gate_failures.count_documents({"guard_id": current_user["id"], "at": {"$gt": since}})
        if failures >= GATE_MAX_FAILURES:
            await db.gate_locks.update_one(
                {"guard_id": current_user["id"]},
                {"$set": {"locked_until": now + timedelta(minutes=GATE_LOCK_MINUTES), "guard_name": current_user.get("name")}},
                upsert=True,
            )
            logger.warning(f"Gate check locked for guard {current_user['id']} after {failures} wrong codes")
            raise HTTPException(
                status_code=429,
                detail=f"Too many wrong codes. Gate check is locked for {GATE_LOCK_MINUTES} minutes.",
            )
        left = GATE_MAX_FAILURES - failures
        raise HTTPException(
            status_code=404,
            detail=f"No pass found for this code. {left} attempt{'s' if left != 1 else ''} left before lock.",
        )
    p = next((c for c in candidates if _pass_open_now(c, now)), None)
    if not p:
        latest = candidates[0]
        if latest["status"] == "cancelled":
            reason = "This pass was cancelled by the resident"
        elif latest.get("pass_type") == "weekly" and latest["valid_from"] <= now <= latest["valid_until"]:
            days = ", ".join(WEEKDAY_NAMES[d] for d in latest.get("weekdays", []))
            reason = f"Not allowed right now. This weekly pass works {days}, {latest['daily_start']}–{latest['daily_end']}"
        elif now < latest["valid_from"]:
            reason = f"Too early. Pass is valid from {_iso(latest['valid_from'])}"
        else:
            reason = "This pass has expired"
        raise HTTPException(status_code=403, detail=reason)

    entry = {"at": now, "guard_id": current_user["id"], "guard_name": current_user.get("name")}
    await db.visitor_passes.update_one({"id": p["id"]}, {"$push": {"entries": entry}})
    p.setdefault("entries", []).append(entry)
    return {"success": True, "allowed": True, "pass": _pass_out(p)}

@api_router.get("/admin/visitors/log")
async def admin_visitor_log(
    date: str,
    tz_offset: int = 0,
    current_user: dict = Depends(get_current_admin),
):
    """Every guest entry on a given local day. tz_offset = JS getTimezoneOffset() in minutes."""
    try:
        local_midnight = datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Date must be YYYY-MM-DD")
    if not -840 <= tz_offset <= 840:
        raise HTTPException(status_code=400, detail="Invalid timezone offset")
    start = local_midnight + timedelta(minutes=tz_offset)
    end = start + timedelta(days=1)

    pipeline = [
        {"$match": {"entries.at": {"$gte": start, "$lt": end}}},
        {"$unwind": "$entries"},
        {"$match": {"entries.at": {"$gte": start, "$lt": end}}},
        {"$sort": {"entries.at": -1}},
        {"$limit": 500},
    ]
    rows = await db.visitor_passes.aggregate(pipeline).to_list(500)
    entries = [
        {
            "pass_id": r["id"],
            "guest_name": r["guest_name"],
            "guest_phone": r.get("guest_phone"),
            "resident_name": r.get("resident_name"),
            "apartment": r.get("apartment"),
            "guard_name": r["entries"].get("guard_name"),
            "at": _iso(r["entries"]["at"]),
        }
        for r in rows
    ]
    return {
        "success": True,
        "date": date,
        "total_entries": len(entries),
        "unique_guests": len({e["pass_id"] for e in entries}),
        "entries": entries,
    }


# Include router
app.include_router(api_router)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origin_regex=r"https://([a-z0-9-]+\.)*(emergentagent\.com|emergent\.host)|http://localhost(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()