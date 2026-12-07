import os
import json
import datetime
import bcrypt
from pymongo import MongoClient, DESCENDING

MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "Colloquium_ai")

client = MongoClient(MONGODB_URI)
db = client[MONGODB_DATABASE]

def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt with random salt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plaintext password against bcrypt hash, with fallback to legacy match."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return plain_password == hashed_password

class ColloquiumEvent:
    def __init__(self, **kwargs):
        self.id = None
        self.topic = "Colloquium Event"
        self.speaker = "Speaker details not found"
        self.department = "Department not specified"
        self.date = "Date not found"
        self.time = "Time not mentioned"
        self.venue = "Venue not specified"
        self.abstract = "No abstract available"
        self.embedding = None
        
        for k, v in kwargs.items():
            if k != "_id":
                setattr(self, k, v)

class ActivityLog:
    def __init__(self, **kwargs):
        self.id = None
        self.timestamp = datetime.datetime.utcnow()
        self.admin_email = "admin@nmit.edu"
        self.action = "ACTION"
        self.target = "Target"
        self.actor_role = None
        
        for k, v in kwargs.items():
            if k != "_id":
                setattr(self, k, v)

def get_next_sequence(collection_name):
    counter = db["counters"].find_one_and_update(
        {"_id": collection_name},
        {"$inc": {"sequence_value": 1}},
        upsert=True,
        return_document=True
    )
    return counter["sequence_value"]

def init_db():
    # Create indexes for fast querying, uniqueness, and filtering
    db["colloquium_events"].create_index([("id", DESCENDING)], unique=True)
    db["colloquium_events"].create_index([("topic", 1), ("date", 1)])
    db["colloquium_events"].create_index([("date", 1), ("status", 1)])
    db["colloquium_events"].create_index([("department", 1)])
    db["colloquium_events"].create_index([("speaker", 1)])
    db["documents"].create_index([("document_id", 1)], unique=True)
    db["documents"].create_index([("file_hash", 1)])
    db["documents"].create_index([("event_id", 1)])
    db["documents"].create_index([("uploaded_at", -1)])
    db["document_versions"].create_index([("event_id", 1), ("version", -1)])
    db["activity_logs"].create_index([("id", DESCENDING)], unique=True)
    db["users"].create_index([("email", 1)], unique=True)
    db["users"].create_index([("role", 1)])

    # Seed initial system accounts if not present
    seed_users = [
        {
            "email": "superadmin@nmit.edu",
            "full_name": "Super Administrator",
            "role": "super-admin",
            "password_hash": hash_password("superadmin123"),
            "status": "active",
            "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "created_by": "system"
        },
        {
            "email": "admin@nmit.edu",
            "full_name": "Colloquium Administrator",
            "role": "admin",
            "password_hash": hash_password("admin123"),
            "status": "active",
            "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "created_by": "system"
        },
        {
            "email": "student@nmit.edu",
            "full_name": "Student User",
            "role": "user",
            "password_hash": hash_password("student123"),
            "status": "active",
            "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "created_by": "system"
        }
    ]
    for u in seed_users:
        if not db["users"].find_one({"email": u["email"]}):
            db["users"].insert_one(u)
    
    # Check if we need to migrate data from the backup
    backup_path = r'C:\Users\prajw\.gemini\antigravity-ide\brain\81c98b89-5321-4ee0-bc5c-c1d5d1de66ae\scratch\pg_backup.json'
    if os.path.exists(backup_path):
        try:
            with open(backup_path, 'r') as f:
                backup = json.load(f)
            
            # Migrate events if collection is empty
            if db["colloquium_events"].count_documents({}) == 0:
                print("Migrating events to MongoDB...")
                events = backup.get("events", [])
                max_id = 0
                for idx, event in enumerate(events):
                    event_id = idx + 1
                    event_doc = event.copy()
                    event_doc["id"] = event_id
                    db["colloquium_events"].insert_one(event_doc)
                    max_id = max(max_id, event_id)
                # Seed counter
                if max_id > 0:
                    db["counters"].update_one(
                        {"_id": "colloquium_events"},
                        {"$set": {"sequence_value": max_id}},
                        upsert=True
                    )
                print(f"Migrated {len(events)} events.")
            
            # Migrate logs if collection is empty
            if db["activity_logs"].count_documents({}) == 0:
                print("Migrating activity logs to MongoDB...")
                logs = backup.get("logs", [])
                max_id = 0
                for idx, log in enumerate(logs):
                    log_id = idx + 1
                    log_doc = log.copy()
                    log_doc["id"] = log_id
                    if "timestamp" in log_doc:
                        try:
                            log_doc["timestamp"] = datetime.datetime.fromisoformat(log_doc["timestamp"])
                        except:
                            log_doc["timestamp"] = datetime.datetime.utcnow()
                    db["activity_logs"].insert_one(log_doc)
                    max_id = max(max_id, log_id)
                # Seed counter
                if max_id > 0:
                    db["counters"].update_one(
                        {"_id": "activity_logs"},
                        {"$set": {"sequence_value": max_id}},
                        upsert=True
                    )
                print(f"Migrated {len(logs)} logs.")
            print("PostgreSQL -> MongoDB migration completed successfully.")
        except Exception as e:
            print("Migration failed:", e)
    else:
        print("No PostgreSQL backup found. Initializing empty database.")

def insert_event(event):
    if "id" not in event or event["id"] is None:
        event["id"] = get_next_sequence("colloquium_events")
    doc = event.copy()
    db["colloquium_events"].insert_one(doc)
    try:
        from src.services.embedding_service import ensure_event_embedding
        ensure_event_embedding(db, doc)
    except Exception as e:
        print(f"[Database] Warning: Failed to generate embedding for event {doc.get('id')}: {e}")

SUPER_ADMIN_ACTIONS = ["CREATE_USER", "DELETE_USER", "TOGGLE_USER_STATUS"]

def _get_super_admin_emails():
    emails = {"superadmin@nmit.edu", "superadmin@nmit.ac.in"}
    try:
        for u in db["users"].find({"role": "super-admin"}, {"email": 1, "_id": 0}):
            if u.get("email"):
                emails.add(u["email"].strip().lower())
    except Exception:
        pass
    return list(emails)

def log_activity(admin_email, action, target, actor_role=None):
    try:
        norm_email = (admin_email or "").strip().lower()
        resolved_role = actor_role
        if not resolved_role:
            if action in SUPER_ADMIN_ACTIONS or norm_email in _get_super_admin_emails():
                resolved_role = "super-admin"
            else:
                resolved_role = "admin"

        log_id = get_next_sequence("activity_logs")
        log = {
            "id": log_id,
            "timestamp": datetime.datetime.utcnow(),
            "admin_email": admin_email,
            "actor_role": resolved_role,
            "action": action,
            "target": target
        }
        db["activity_logs"].insert_one(log)
    except Exception as e:
        print(f"Logging error: {e}")

def fetch_logs(viewer_role="super-admin", viewer_email=None):
    super_emails = _get_super_admin_emails()
    super_email_patterns = super_emails + [e.upper() for e in super_emails]

    if viewer_role != "super-admin":
        query = {
            "actor_role": {"$ne": "super-admin"},
            "admin_email": {"$nin": super_email_patterns},
            "action": {"$nin": SUPER_ADMIN_ACTIONS}
        }
    elif viewer_email:
        norm_viewer = viewer_email.strip().lower()
        query = {
            "$or": [
                {
                    "actor_role": {"$ne": "super-admin"},
                    "admin_email": {"$nin": super_email_patterns},
                    "action": {"$nin": SUPER_ADMIN_ACTIONS}
                },
                {"admin_email": norm_viewer},
                {"admin_email": viewer_email.strip()}
            ]
        }
    else:
        query = {}

    docs = db["activity_logs"].find(query).sort("id", DESCENDING).limit(100)
    return [ActivityLog(**doc) for doc in docs]

def fetch_events():
    docs = db["colloquium_events"].find().sort("id", DESCENDING)
    return [ColloquiumEvent(**doc) for doc in docs]

def check_event_exists(topic, date):
    doc = db["colloquium_events"].find_one({"topic": topic, "date": date})
    return doc is not None

def get_event_by_id(event_id):
    doc = db["colloquium_events"].find_one({"id": event_id})
    return ColloquiumEvent(**doc) if doc else None

def delete_event_by_id(event_id):
    db["colloquium_events"].delete_one({"id": event_id})

def update_event_by_id(event_id, update_data):
    db["colloquium_events"].update_one({"id": event_id}, {"$set": update_data})
    try:
        updated_doc = db["colloquium_events"].find_one({"id": event_id})
        if updated_doc:
            from src.services.embedding_service import ensure_event_embedding
            ensure_event_embedding(db, updated_doc, force=True)
    except Exception as e:
        print(f"[Database] Warning: Failed to update embedding for event {event_id}: {e}")

# ---------------------------------------------------------------------------
# User Management Helpers
# ---------------------------------------------------------------------------
def get_user_by_email(email: str):
    """Fetch user document by normalized email."""
    if not email:
        return None
    return db["users"].find_one({"email": email.strip().lower()})

def create_user(email: str, password: str, role: str, full_name: str = None, created_by: str = "superadmin"):
    """Create a new user with bcrypt-hashed password."""
    norm_email = email.strip().lower()
    if get_user_by_email(norm_email):
        raise ValueError(f"User with email '{norm_email}' already exists.")

    valid_roles = ["admin", "user", "super-admin"]
    if role not in valid_roles:
        raise ValueError(f"Invalid role '{role}'. Allowed roles: {valid_roles}")

    user_doc = {
        "email": norm_email,
        "full_name": full_name.strip() if (full_name and full_name.strip()) else norm_email.split("@")[0].title(),
        "role": role,
        "password_hash": hash_password(password),
        "status": "active",
        "created_at": datetime.datetime.utcnow().isoformat(),
        "created_by": created_by
    }
    db["users"].insert_one(user_doc)
    user_doc.pop("_id", None)
    user_doc.pop("password_hash", None)
    return user_doc

def list_users():
    """List all registered users without password hashes."""
    users = list(db["users"].find().sort("created_at", DESCENDING))
    for u in users:
        u.pop("_id", None)
        u.pop("password_hash", None)
    return users

def delete_user_by_email(email: str):
    """Delete a user account by email. Primary superadmin cannot be deleted."""
    norm_email = email.strip().lower()
    if norm_email == "superadmin@nmit.edu":
        raise ValueError("The primary Super Administrator account cannot be deleted.")
    res = db["users"].delete_one({"email": norm_email})
    return res.deleted_count > 0

def toggle_user_status(email: str):
    """Toggle a user's active/disabled status."""
    norm_email = email.strip().lower()
    if norm_email == "superadmin@nmit.edu":
        raise ValueError("The primary Super Administrator account cannot be disabled.")
    user = get_user_by_email(norm_email)
    if not user:
        raise ValueError(f"User '{norm_email}' not found.")
    new_status = "disabled" if user.get("status") == "active" else "active"
    db["users"].update_one({"email": norm_email}, {"$set": {"status": new_status}})
    user["status"] = new_status
    user.pop("_id", None)
    user.pop("password_hash", None)
    return user