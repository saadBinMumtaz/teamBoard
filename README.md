# TeamBoard

TeamBoard is a Final Year Project (FYP) management system for university departments. Students form groups, request supervisors, submit proposals, manage tasks on a live Kanban board, link GitHub commits, share files, chat, and submit milestones. Supervisors track group progress, review tasks and proposals, log meetings, and sign weekly reports. Coordinators and admins configure sessions, milestones, evaluation panels, announcements, audit logs, and project archives.

## Tech Stack

- **Client:** React, Vite, Tailwind CSS, React Router, Axios, `@dnd-kit`, Recharts, Socket.io Client
- **Server:** Node.js (20+), Express, MongoDB + Mongoose, Socket.io, JWT, bcryptjs, Multer, Nodemailer, node-cron, PDFKit, ExcelJS

---

## Local Setup

### 1. Server
```bash
cd server
npm install
cp .env.example .env
npm run dev
```

### 2. Client
```bash
cd client
npm install
cp .env.example .env
npm run dev
```

### 3. Seed Demo Data
Make sure MongoDB is running and `server/.env` has `MONGO_URI` set, then run:
```bash
cd server
npm run seed
```

---

## Environment Variables

### `server/.env`
| Key | Description |
|---|---|
| `PORT` | Server port (default `5000`) |
| `MONGO_URI` | MongoDB connection string (local or Atlas) |
| `JWT_SECRET` | Secret key for signing JWT auth tokens |
| `CLIENT_URL` | Frontend URL for CORS and reset links (e.g. `http://localhost:5173`) |
| `EMAIL_USER` | Gmail address used by Nodemailer |
| `EMAIL_PASS` | Gmail App Password for `EMAIL_USER` |

### `client/.env`
| Key | Description |
|---|---|
| `VITE_API_URL` | Backend base URL (e.g. `http://localhost:5000`) |

---

## Demo Test Accounts (after `npm run seed`)

All seeded accounts share the password: **`password123`**

| Role | Email | Notes |
|---|---|---|
| Admin | `admin@teamboard.edu` | Full admin panel access |
| Coordinator | `coordinator@teamboard.edu` | Assigned to Fall 2026 session |
| Supervisor 1 | `sup1@teamboard.edu` | Supervises group **Alpha AI** |
| Supervisor 2 | `sup2@teamboard.edu` | Supervises group **CloudForge** |
| Supervisor 3 | `sup3@teamboard.edu` | Supervises group **NetShield** |
| Students 1–9 | `student1@teamboard.edu` .. `student9@teamboard.edu` | 3 students per group (`student1`, `student4`, `student7` are leaders) |

---

## Deployment

1. **Database (MongoDB Atlas):** Create a free cluster, whitelist IP access, and copy the connection string for `MONGO_URI`.
2. **Server (Render):**
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set all 6 environment variables (`PORT`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `EMAIL_USER`, `EMAIL_PASS`).
3. **Client (Vercel):**
   - Root directory: `client`
   - Framework preset: Vite (`client/vercel.json` handles SPA routing)
   - Set `VITE_API_URL` to your deployed Render server URL.
   - Update `CLIENT_URL` on Render to your deployed Vercel URL.

---

## Git Branch Rules

- Four branches: `main`, `saad`, `zunaira`, `iqra`.
- Never work directly on `main` and never force-push (`git push -f`).
- Start each day by pulling `main` and merging `main` into your own branch.
- Edit only the files you own; open a Pull Request into `main` at the end of each round using **Create a merge commit** (do not squash).
