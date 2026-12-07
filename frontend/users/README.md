# NMIT Colloquium AI — Student & Faculty Event Portal

The user-facing React + Vite campus portal for **NMIT Colloquium AI**. Opens directly to the event portal home page with live **Upcoming / Current / Past** filtering and an integrated floating, expandable AI chatbot with voice support.

---

## ✨ Implemented Features
- **Direct Home Page (`App.jsx`):** No login barrier—loads directly with a dark-indigo responsive **Sidebar** (`Home`, `Events`, `Profile`, `Settings`), sticky **Header** (event search bar, live campus notification bell, portal dropdown), and NMIT campus **Welcome Banner**.
- **Time-Aware Event Filters (`EventFilters.jsx`, `utils/eventUtils.js`):**
  - **Upcoming Events** (default): Events whose start date/time is in the future in `Asia/Kolkata` (IST).
  - **Current Events:** Events currently in progress using parsed start/end dates and times.
  - **Past Events:** Events whose end date/time has passed or status is completed.
- **Category & Search Filtering:** Filter dynamically by `All Categories`, `Technical`, `Workshop`, `Seminar`, `Hackathon`, `Cultural`, and `Other`, combined with live search across event title, description, category, venue, speaker, and department.
- **Event Cards & Details Modal (`EventCard.jsx`, `EventDetailsModal.jsx`):** Responsive 1/2/3-column grid with loading skeletons, empty/error states, status badges, and an event detail modal linking to official circular files (`/files/preview/{filename}`).
- **Integrated Floating & Expandable AI Chatbot (`Chat.jsx`, `Voice.jsx`):**
  - **Floating Launcher:** Fixed bottom-right purple button visible while scrolling.
  - **Compact Window (`380px × 550px`):** Opens above the launcher with online status, quick suggestion chips, streaming markdown answers (`POST /ask/`), Web Speech voice input, and Text-to-Speech read-aloud.
  - **Full-Screen Mode (`100vw × 100vh`):** Expands seamlessly with minimize/restore and close controls while preserving conversation history and session ID across mode switches.

---

## 🛠️ Tech Stack
- **Frontend:** React 19, Vite, Tailwind CSS
- **HTTP & Streaming:** Axios (`GET /events/`, `GET /documents/`) & Fetch `ReadableStream` (`POST /ask/`)
- **Voice Interface:** Web Speech API (`SpeechRecognition` & `speechSynthesis`)

---

## 🚀 Getting Started
```bash
cd frontend/users
npm install
npm run dev
```
Runs on `http://localhost:5174` and connects to the FastAPI backend at `http://localhost:8000`.
