# Secure Connect and Communication Platform (Lab 4)

A backend security and real-time communication platform built with **Node.js**, **Express.js**, **MongoDB (Mongoose)**, **bcrypt**, **JSON Web Tokens (JWT)**, **dotenv**, **EventEmitter**, and **Socket.IO**.

## Features

- **Authentication**: User signup and login with `bcrypt` password hashing and `jsonwebtoken` stateless JWTs (returned in JSON and set as an HTTP-only `token` cookie).
- **Protected Routes & RBAC**: JWT authentication middleware (`Bearer` header or `Cookie: token=...`) and `authorizeRoles(...roles)` role-based access control (`user`, `admin`).
- **Secure Notes CRUD API**: Personal notes creation, listing, retrieval, updating, and deletion enforced by ownership/admin checks.
- **Event-Driven Architecture**: Centralized `AppEventEmitter` (`events/appEvents.js`) tracking signup, login, note CRUD, chat messages, and unauthorized access events.
- **Real-Time Chat**: Room-based bidirectional communication via Socket.IO with optional JWT handshake authentication.
- **Built-in Test Console**: Minimal web UI at `http://localhost:5000` for testing auth, notes, RBAC, and real-time chat.

## Project Structure

- `server.js` — Express + HTTP + Socket.IO server entry point
- `config/db.js` — MongoDB connection setup
- `events/appEvents.js` — Node.js `EventEmitter` audit hub
- `models/User.js`, `models/Note.js` — Mongoose schemas
- `middleware/auth.js`, `middleware/rbac.js` — JWT verification and RBAC middleware
- `routes/authRoutes.js`, `routes/noteRoutes.js`, `routes/adminRoutes.js` — REST API endpoints
- `sockets/chatSocket.js` — Socket.IO room chat handlers
- `public/index.html` — Interactive browser client

## Setup & Run

1. Configure `.env` (already preconfigured for local MongoDB on port `5000`).
2. Start the server:
   ```bash
   npm start
   ```
3. Run the end-to-end verification suite:
   ```bash
   npm test
   ```

## API Endpoints

- `POST /api/auth/signup` — Register user (`{ username, email, password, role? }`)
- `POST /api/auth/login` — Authenticate and receive JWT (`{ email, password }`)
- `POST /api/auth/logout` — Clear auth cookie
- `GET /api/auth/me` — Current user profile (JWT required)
- `GET /api/protected` — Sample protected endpoint (JWT required)
- `POST /api/notes` — Create note (JWT required)
- `GET /api/notes` — List own notes (JWT required)
- `GET /api/notes/:id` — Get note by ID (owner or admin)
- `PUT /api/notes/:id` — Update note by ID (owner or admin)
- `DELETE /api/notes/:id` — Delete note by ID (owner or admin)
- `GET /api/notes/all` — List all notes (`admin` role required)
- `GET /api/admin/users` — List all users (`admin` role required)
- `GET /api/admin/events` — View recent `EventEmitter` audit logs (`admin` role required)
