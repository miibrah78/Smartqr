# SmartQ - Smart Doctor Queue Management

QR-based doctor queue platform. Patients take a token from home (QR / link), track the queue live, and the doctor runs the day from a mobile-friendly dashboard.

```
smartq/
  backend/   Node + Express + TypeScript + Mongoose + Socket.IO   -> deploy on Render / Railway
  frontend/  Next.js 14 (App Router) + Tailwind + Recharts        -> deploy on Vercel
```

All data lives in MongoDB Atlas. The browser stores only the doctor's login token.

## 1. MongoDB Atlas

1. Create a free cluster at https://cloud.mongodb.com
2. Database Access -> add a user (username + password).
3. Network Access -> add IP `0.0.0.0/0` (needed for Render/Railway; the DB user password protects it).
4. Connect -> Drivers -> copy the connection string and put your database name in it:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/smartq?retryWrites=true&w=majority`
   (Special characters in the password must be URL-encoded.)

## 2. Run locally

**Backend**
```bash
cd backend
cp .env.example .env       # fill MONGODB_URI and JWT_SECRET
npm install
npm run dev                # http://localhost:5000  (health: /health)
```
Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

**Frontend**
```bash
cd frontend
cp .env.example .env.local   # defaults point to localhost:5000
npm install
npm run dev                  # http://localhost:3000
```

Checks: `npm run typecheck` (both), `npm test` (backend unit tests), `npm run build` (both).

## 3. Environment variables

| App | Variable | Meaning |
|---|---|---|
| backend | `MONGODB_URI` | Atlas connection string (required) |
| backend | `JWT_SECRET` | 32+ random chars (required) |
| backend | `FRONTEND_URL` | Frontend origin for CORS and QR/links, e.g. `https://smartq.vercel.app`. Several origins: comma separated, first one is used for links |
| backend | `PORT`, `NODE_ENV` | `PORT` is set by the host automatically; `NODE_ENV=production` |
| backend | `SMTP_*`, `MAIL_FROM` | Optional. Without SMTP the password-reset link is printed in the server log (dev only) |
| frontend | `NEXT_PUBLIC_API_URL` | Backend URL, no trailing slash, no `/api` |
| frontend | `NEXT_PUBLIC_SOCKET_URL` | Same backend URL |

## 4. Deploy

**Backend (Render)**: New Web Service -> root directory `backend` -> build `npm install --include=dev && npm run build` -> start `npm start` -> health check path `/health` -> add env vars above. (`render.yaml` is included.) Railway works the same way (set root directory `backend`).

**Frontend (Vercel)**: Import the repo -> root directory `frontend` -> add `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` (your Render URL) -> deploy.

**Order**: deploy backend first with a temporary `FRONTEND_URL`, deploy frontend, then set the backend `FRONTEND_URL` to the real Vercel URL and redeploy the backend. **QR codes contain `FRONTEND_URL`**, so set the final domain before printing a QR (opening the QR page refreshes it if the URL changed).

Render free instances sleep when idle; the first request after a pause can take ~30-50 s. Use a paid instance for a real clinic.

## 5. How it works (short)

- **Token numbers**: the day's `QueueSession.lastIssuedToken` is incremented atomically in MongoDB (`$inc`), so two simultaneous bookings never get the same token. Unique indexes are a second safety net.
- **Call Next**: runs on the server inside a per-session lock; a partial unique index guarantees only one patient can be "serving".
- **Live updates**: Socket.IO. Patient tracking pages receive only non-personal data (current token, status). The doctor's dashboard is told "something changed" and refetches its private data over authenticated REST. Pages also refetch after every reconnect and poll as a fallback.
- **Waiting time**: rolling average of the last 10 completed consultations (durations under 30 s or over 60 min ignored; 5 min default until data exists) x patients ahead + remaining time of the current consultation.
- **Privacy**: public endpoints never return mobile numbers or other patients' names. Every doctor query is scoped by the logged-in doctor's id.
- **Time**: stored in UTC, queue days and reports use the clinic timezone (`Asia/Kolkata`).

## 6. Known limits (MVP)

- One doctor = one clinic = one queue per day.
- The per-session lock is in-memory, so run **one backend instance** (the database indexes still protect token uniqueness and the single "serving" patient if you scale out later).
- Patient notifications are in-page (banner, vibration, browser notification while the page is open). No SMS/WhatsApp push yet.
- Logout removes the token on the device; JWTs are stateless and expire after 7 days.
