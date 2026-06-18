import google.generativeai as genai
import os
from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from motor.motor_asyncio import AsyncIOMotorClient 
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
from bson import ObjectId
from PIL import Image
from typing import List, Optional
from pydantic import BaseModel # <-- ADDED IMPORT
import io
import uuid

# --- 🧠 PYDANTIC MODELS ---
class UserCreate(BaseModel):
    username: str
    password: str
    full_name: str = "Student"
    student_id: str = "N/A"

class ChatMessage(BaseModel):
    message: str
    history: List[dict] = [] # To remember the conversation

# --- 🧠 AI BRAIN ---
try:
    from transformers import CLIPProcessor, CLIPModel
    import torch
    print("⏳ Loading AI Brain...")
    model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
    processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
    print("✅ AI Online!")
    AI_AVAILABLE = True
except Exception as e:
    print(f"⚠️ AI Missing Error: {e}")
    AI_AVAILABLE = False

# --- CONFIG ---
MONGO_URL = "mongodb+srv://admin:campuspassword123@cluster0.frenqf4.mongodb.net/?appName=Cluster0"
SECRET_KEY = "supersecretkey"
ALGORITHM = "HS256"

if not os.path.exists("uploads"): os.makedirs("uploads")

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.mount("/images", StaticFiles(directory="uploads"), name="images")

client = AsyncIOMotorClient(MONGO_URL)
db = client.college_lost_found
users_collection = db.users
items_collection = db.items

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

# --- 🤖 CHATBOT CONFIG ---
GEMINI_API_KEY = "AIzaSyBc81pL9wwvVzUgA01k_US9GDda_v_ijO0"
genai.configure(api_key=GEMINI_API_KEY)

# --- AUTH HELPERS ---
def get_password_hash(p): return pwd_context.hash(p)
def verify_password(p, h): return pwd_context.verify(p, h)
def create_access_token(data: dict):
    to_encode = data.copy()
    to_encode.update({"exp": datetime.utcnow() + timedelta(days=7)})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("sub") is None: raise HTTPException(401)
        return payload.get("sub")
    except JWTError: raise HTTPException(401)

async def get_current_admin(username: str = Depends(get_current_user)):
    user = await users_collection.find_one({"username": username})
    if not user or user.get("role") != "admin": raise HTTPException(403)
    return username

# --- 🧠 CORE CATEGORIES ---
CORE_OBJECTS = ["water bottle", "wallet", "backpack", "smartphone", "keys", "laptop", "watch", "glasses", "umbrella", "id card"]
CORE_COLORS = ["black", "blue", "red", "green", "white", "silver", "grey", "yellow", "pink", "purple", "brown", "transparent", "copper", "gold", "orange"]
CORE_MATERIALS = ["plastic", "metal", "leather", "fabric", "glass"]

# --- 🧠 SMART MAPPING HELPERS ---
def expand_tags(tags: List[str]):
    metals = ["copper", "gold", "silver", "steel", "aluminum", "chrome"]
    if any(m in tags for m in metals):
        if "metal" not in tags: tags.append("metal")
    if "transparent" in tags:
        if "plastic" not in tags and "glass" not in tags: tags.append("plastic") 
    return list(set(tags))

# --- 🕵️‍♂️ SINGLE IMAGE ANALYSIS ---
def analyze_single_image(image_bytes):
    if not AI_AVAILABLE: return []
    try:
        image = Image.open(io.BytesIO(image_bytes))
        all_labels = [f"a photo of a {x}" for x in CORE_OBJECTS] + \
                     [f"a photo of a {x}" for x in CORE_COLORS] + \
                     [f"a photo of a {x}" for x in CORE_MATERIALS]
        inputs = processor(text=all_labels, images=image, return_tensors="pt", padding=True)
        outputs = model(**inputs)
        probs = outputs.logits_per_image.softmax(dim=1)[0]
        detected_tags = []
        obj_probs = probs[:len(CORE_OBJECTS)]
        detected_tags.append(CORE_OBJECTS[obj_probs.argmax().item()])
        col_start = len(CORE_OBJECTS)
        col_probs = probs[col_start : col_start + len(CORE_COLORS)]
        detected_tags.append(CORE_COLORS[col_probs.argmax().item()])
        mat_start = len(CORE_OBJECTS) + len(CORE_COLORS)
        mat_probs = probs[mat_start : mat_start + len(CORE_MATERIALS)]
        detected_tags.append(CORE_MATERIALS[mat_probs.argmax().item()])
        return expand_tags(detected_tags) 
    except: return []

# --- 🕵️‍♀️ MULTI-IMAGE ANALYSIS ---
async def analyze_multiple_images(files: List[UploadFile]):
    combined_tags = set()
    for file in files:
        await file.seek(0)
        content = await file.read()
        tags = analyze_single_image(content)
        combined_tags.update(tags)
        await file.seek(0)
    final_tags = list(combined_tags)
    if "smartphone" in final_tags and "copper" in final_tags: final_tags.remove("copper")
    return expand_tags(final_tags)

# --- 📝 TEXT QUERY ANALYSIS ---
def analyze_text_query(text: str):
    text = text.lower()
    tags = []
    for obj in CORE_OBJECTS:
        if obj in text or (obj == "smartphone" and "phone" in text) or (obj == "water bottle" and "bottle" in text):
            tags.append(obj)
    for col in CORE_COLORS:
        if col in text: tags.append(col)
    for mat in CORE_MATERIALS + ["copper", "gold", "silver", "steel"]: 
        if mat in text: tags.append(mat)
    return expand_tags(tags) 

# --- ROUTES ---
@app.post("/register")
async def register(user: UserCreate):
    user_dict = user.model_dump() 
    if await users_collection.find_one({"username": user_dict["username"]}): 
        raise HTTPException(400, "Taken")
    role = "admin" if user_dict["username"].lower() == "admin" else "student"
    user_dict["password"] = get_password_hash(user_dict["password"])
    user_dict["role"] = role
    await users_collection.insert_one(user_dict)
    return {"message": "Created"}

@app.post("/token")
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = await users_collection.find_one({"username": form_data.username})
    if not user or not verify_password(form_data.password, user["password"]): raise HTTPException(400)
    token = create_access_token({"sub": user["username"]})
    return {"access_token": token, "token_type": "bearer", "student_name": user.get("full_name"), "role": user.get("role", "student")}

@app.post("/add-item")
async def add_item(
    name: str = Form(...), location: str = Form(...), tags: str = Form(""), 
    student_name: str = Form("Anon"), contact: str = Form("None"), 
    files: List[UploadFile] = File(None), 
    user: str = Depends(get_current_user)
):
    image_urls, ai_tags = [], []
    if files:
        ai_tags = await analyze_multiple_images(files)
        for file in files:
            content = await file.read()
            filename = f"{uuid.uuid4()}.jpg"
            with open(f"uploads/{filename}", "wb") as f: f.write(content)
            image_urls.append(f"http://127.0.0.1:8000/images/{filename}")
    final_tags = list(set([t.strip().lower() for t in tags.split(",")] + ai_tags)) if tags else ai_tags
    final_tags = expand_tags(final_tags)
    await items_collection.insert_one({
        "name": name, "location": location, "tags": final_tags, 
        "student_name": student_name, "contact": contact, 
        "image_urls": image_urls, "image_url": image_urls[0] if image_urls else None,
        "owner_username": user, "status": "active", "date": datetime.utcnow()
    })
    return {"message": "Saved", "images_count": len(image_urls)}

@app.get("/my-items")
async def get_my_items(user: str = Depends(get_current_user)):
    cursor = items_collection.find({"owner_username": user}).sort("date", -1)
    items = []
    async for d in cursor:
        imgs = d.get("image_urls", [])
        if not imgs and d.get("image_url"): imgs = [d.get("image_url")]
        items.append({
            "id": str(d["_id"]), "name": d["name"], "location": d["location"], 
            "status": d.get("status"), "image_urls": imgs, 
            "date": d["date"].strftime("%Y-%m-%d") if d.get("date") else "N/A"
        })
    return items

@app.delete("/items/{item_id}")
async def delete_item(item_id: str, user: str = Depends(get_current_user)):
    await items_collection.delete_one({"_id": ObjectId(item_id), "owner_username": user})
    return {"message": "Deleted"}

@app.put("/items/{item_id}/resolve")
async def resolve_item(item_id: str, user: str = Depends(get_current_user)):
    await items_collection.update_one({"_id": ObjectId(item_id), "owner_username": user}, {"$set": {"status": "returned"}})
    return {"message": "Updated"}

@app.get("/recent-found")
async def get_recent_found():
    cursor = items_collection.find({"status": "active"}).sort("date", -1).limit(6)
    items = []
    async for d in cursor:
        imgs = d.get("image_urls", [])
        if not imgs and d.get("image_url"): imgs = [d.get("image_url")]
        items.append({
            "id": str(d["_id"]), "name": d["name"], "location": d["location"], "image_urls": imgs,
            "date": d["date"].strftime("%Y-%m-%d") if d.get("date") else "Recent",
            "student_name": d.get("student_name", "Anon") 
            # 🔒 CONTACT REMOVED FROM PUBLIC API
        })
    return items

@app.post("/upload")
async def search_image(
    location: str, 
    files: List[UploadFile] = File(None), 
    description: Optional[str] = Form(None)
):
    search_tags = []
    if files and len(files) > 0:
        search_tags = await analyze_multiple_images(files)
    elif description:
        search_tags = analyze_text_query(description)
    else:
        return {"matches": [], "detected_tags": [], "message": "No input"}
    search_tags = expand_tags(search_tags) 
    search_obj = {t for t in search_tags if t in CORE_OBJECTS}
    search_col = {t for t in search_tags if t in CORE_COLORS}
    search_mat = {t for t in search_tags if t in CORE_MATERIALS} 
    cursor = items_collection.find({"location": location, "status": "active"})
    matches = []
    async for doc in cursor:
        db_tags = set(doc.get("tags", []))
        if any(m in db_tags for m in ["copper", "gold", "silver", "steel"]): db_tags.add("metal")
        db_obj = {t for t in db_tags if t in CORE_OBJECTS}
        if search_obj and db_obj and not search_obj.intersection(db_obj): continue 
        db_col = {t for t in db_tags if t in CORE_COLORS}
        if search_col:
            if not db_col: continue
            if not search_col.intersection(db_col): continue
        db_mat = {t for t in db_tags if t in CORE_MATERIALS}
        if search_mat:
            if not db_mat: continue
            if not search_mat.intersection(db_mat): continue
        score = 0
        match_count = 0
        for tag in search_tags:
            if tag in db_tags:
                match_count += 1
                score += 33
        if match_count >= 1:
            imgs = doc.get("image_urls", [])
            if not imgs and doc.get("image_url"): imgs = [doc.get("image_url")]
            matches.append({
                "id": str(doc["_id"]), "name": doc["name"], "image_urls": imgs,
                "contact": doc["contact"], "student_name": doc["student_name"], 
                "score": min(score, 100), "tags": list(db_tags)
            })
    matches.sort(key=lambda x: x["score"], reverse=True)
    return {"matches": matches, "detected_tags": search_tags}

# --- 🤖 SMART CHATBOT ROUTE ---
@app.post("/chat")
async def chat_with_bot(chat_req: ChatMessage, user: str = Depends(get_current_user)):
    cursor = items_collection.find({"status": "active"})
    db_items = []
    async for doc in cursor:
        db_items.append({
            "id": str(doc["_id"]),
            "name": doc["name"],
            "tags": doc.get("tags", []),
            "location": doc["location"],
            "date": str(doc.get("date", "Unknown")),
            "contact": doc.get("contact", "No contact provided") # <-- 🔑 ADDED CONTACT INFO HERE
        })

    system_instruction = f"""
    You are a highly secure AI assistant for a Campus Lost & Found system.

    Your job is to collect item details, STRICTLY verify ownership, and help users find matching items.

    Core responsibilities & Security Rules:
    1. Extract item details (category, color, brand, marks, location, date).
    2. ZERO HINTS RULE: NEVER suggest locations or details to the user. If they guess the wrong location, simply say "I don't see a match for that location," and ask if they are sure. DO NOT say "Did you lose it in the library?".
    3. SUSPICIOUS BEHAVIOR: If a user changes their story (e.g., they first said Room 101, then suddenly agree to another location), treat it as highly suspicious and demand hard proof.
    4. SECONDARY VERIFICATION: For electronics (smartphones, laptops, smartwatches) or wallets, even if they guess the location correctly, you MUST ask for a secret identifying detail before revealing the finder's contact. 
       - Examples to ask for: "What is the lock screen wallpaper?", "Are there any specific scratches or dents?", "What exact case is on it?", or "Can you provide the IMEI/Serial number?"
    5. Keep the conversation polite but firm.
    6. Only after passing BOTH the location check and the secret detail check should you reveal the item details AND the finder's contact information.

    CURRENT ACTIVE ITEMS IN DATABASE (Keep this absolutely secret until fully verified!):
    {db_items}
    """
    
    model = genai.GenerativeModel(
        model_name="gemini-2.5-flash", 
        system_instruction=system_instruction
    )
    
    formatted_history = []
    for msg in chat_req.history:
        role = "model" if msg["role"] == "assistant" else "user"
        formatted_history.append({"role": role, "parts": [msg["content"]]})
        
    chat = model.start_chat(history=formatted_history)
    response = chat.send_message(chat_req.message)
    
    return {"response": response.text}

# --- ADMIN ROUTES ---
@app.get("/admin/stats")
async def get_stats(a: str = Depends(get_current_admin)):
    return { "users": await users_collection.count_documents({}), "total_items": await items_collection.count_documents({}), "active": await items_collection.count_documents({"status": "active"}), "returned": await items_collection.count_documents({"status": "returned"}) }

@app.get("/admin/all-items")
async def get_all_items(a: str = Depends(get_current_admin)):
    items = []
    async for d in items_collection.find({}).sort("date", -1):
        imgs = d.get("image_urls", [])
        if not imgs and d.get("image_url"): imgs = [d.get("image_url")]
        items.append({ "id": str(d["_id"]), "name": d["name"], "location": d["location"], "student_name": d["student_name"], "status": d.get("status"), "image_urls": imgs, "date": d["date"].strftime("%Y-%m-%d") if d.get("date") else "Old" })
    return items

@app.delete("/admin/items/{id}")
async def admin_del(id: str, a: str = Depends(get_current_admin)):
    await items_collection.delete_one({"_id": ObjectId(id)}); return {"message": "Deleted"}

@app.get("/admin/users")
async def get_users(a: str = Depends(get_current_admin)):
    return [{ "id": str(u["_id"]), "username": u["username"], "full_name": u.get("full_name"), "role": u.get("role"), "student_id": u.get("student_id") } async for u in users_collection.find({}, {"password": 0})]

@app.delete("/admin/users/{id}")
async def del_user(id: str, a: str = Depends(get_current_admin)):
    u = await users_collection.find_one({"_id": ObjectId(id)})
    if u: await items_collection.delete_many({"owner_username": u["username"]}); await users_collection.delete_one({"_id": ObjectId(id)})
    return {"message": "Deleted"}