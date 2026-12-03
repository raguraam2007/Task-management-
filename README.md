# TaskFlow — Task Management Application

A responsive full-stack task manager built with HTML, CSS, JavaScript, Node.js, Express and SQLite.

## Features
- Register, sign in and sign out
- Passwords hashed with bcrypt
- HTTP-only session cookies; sessions stored in SQLite
- User-specific task access (users can only manage their own tasks)
- Create, view, update and delete tasks
- Task status: To do, In progress, Completed
- Priority: Low, Medium, High
- Optional descriptions and due dates
- Search, status filter and dashboard counters
- Responsive desktop/mobile layout
- Lightweight refresh polling every 15 seconds

## Run locally
1. Install Node.js 18 or newer.
2. Open this folder in VS Code / terminal.
3. Run `npm install`.
4. Copy `.env.example` to `.env` and replace `SESSION_SECRET` with a long random secret.
5. Run `npm start`.
6. Open http://localhost:3000 and create an account.

For development with auto-restart: `npm run dev`.

## API
| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Current user |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/tasks` | List own tasks |
| POST | `/api/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update own task |
| DELETE | `/api/tasks/:id` | Delete own task |

## Folder structure
```text
task-management-app/
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── server.js
├── package.json
├── .env.example
├── .gitignore
└── README.md
```
The `data/` folder and SQLite database are created automatically on first run and are excluded from Git.

## Deployment
Use a Node.js host with persistent storage. SQLite requires a persistent disk/volume or the database may be lost when the service restarts/redeploys. Set `NODE_ENV=production`, configure a strong `SESSION_SECRET`, and use HTTPS. For a larger production system, add rate limiting, CSRF protection, password reset/email verification, tests and a managed database.

Use a unique password for this demo; do not reuse an important personal password.
