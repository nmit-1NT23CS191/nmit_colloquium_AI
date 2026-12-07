# NMIT Colloquium AI — Admin & Super-Admin Portal

The administrative React + Vite dashboard for **NMIT Colloquium AI**, supporting Role-Based Access Control (`Admin` and `Super-Admin`), multi-format notice ingestion, event management, Qdrant vector monitoring, role-scoped activity logs, and an AI-powered Admin Assistant.

---

## ✨ Implemented Features
- **JWT Authentication & RBAC (`Login.jsx`):** Separate `Super-Admin` and `Admin` sign-in backed by `POST /login` with JWT tokens (`src/utils/authHeaders.js`).
- **Executive Dashboard (`Dashboard.jsx`):** Live KPIs (Total Events, Monthly Events, Upcoming, Distinct Speakers), **Qdrant Vector Database & Advanced Hybrid RAG** status card (`GET /admin/vector-status`), and one-click **Reindex Qdrant Vectors** (`POST /admin/rebuild-embeddings`).
- **Document Upload Portal (`Upload.jsx`):** Drag-and-drop PDF and DOCX circulars for OCR + AI extraction (`POST /upload/`), manual event saving (`POST /events/save`), and duplicate/supersession conflict prompts.
- **Event Management (`Events.jsx`):** Search, department filter, pagination, inline edit (`PUT /update/{id}`), delete (`DELETE /delete/{id}`), and CSV / Excel export (`GET /export/csv`, `GET /export/excel`).
- **Analytics (`Analytics.jsx`):** Monthly distribution, department breakdown, top speakers, and upcoming schedule overview.
- **File Manager (`Files.jsx`):** View and delete physical uploaded notice files (`GET /files/list`, `DELETE /files/delete/{filename}`).
- **Role-Scoped Activity Logs (`ActivityLogs.jsx`):** Audit trail (`GET /logs`) where Super-Admin actions are visible only to the Super-Admin and hidden from regular admins.
- **User Management (`UserManagement.jsx`):** Super-Admin-only view to create, enable/disable, and delete Admin and Student accounts (`/users`).
- **Admin AI Assistant (`AdminChat.jsx`):** Streaming assistant (`POST /ask/`) with quick-prompt chips for department analytics, event summaries, uploaded files, speakers, and notice content.
- **Dark Mode & Multi-Language (`i18n.js`):** Theme persistence and `i18next` localization support.

---

## 🛠️ Tech Stack
- **Frontend:** React 19, Vite, Tailwind CSS
- **HTTP Client:** Axios & Fetch Streaming (`ReadableStream`)
- **Localization:** `i18next`, `react-i18next`

---

## 🚀 Getting Started
```bash
cd frontend/admin
npm install
npm run dev
```
Runs on `http://localhost:5173` and connects to the FastAPI backend at `http://localhost:8000`.
