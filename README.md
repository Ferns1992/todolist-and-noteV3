# Todo App - Multi-User with Admin Panel

A simple, lightweight todo app with multi-user support and admin panel.

## Features

- ✅ User registration and login
- ✅ Create, read, update, delete tasks
- ✅ Create, read, delete notes
- ✅ Admin panel to view all users' data
- ✅ SQLite database (lightweight, no separate DB server needed)
- ✅ Docker support for easy deployment

## Default Login

**Admin Account:**
- Username: `admin`
- Password: `admin`

## Running Locally

```bash
# Install dependencies
npm install

# Start the app
npm start

# Or with auto-reload (dev mode)
npm run dev
```

Access at: http://localhost:3000

## Running with Docker

```bash
# Build and run with docker-compose
docker-compose up -d
```

Access at: http://localhost:3000

## Running in Portainer

1. Create a new stack in Portainer
2. Paste the contents of `docker-compose.yml`
3. Deploy the stack
4. The data will be stored persistently in a Docker volume

## Data Persistence

The SQLite database is stored in `/app/data/todo.db` inside the container.
Using Docker volume `todo-data`, your data persists even if the container is recreated.

## Project Structure

```
.
├── Dockerfile           # Docker image definition
├── docker-compose.yml   # Docker Compose configuration
├── package.json         # Node.js dependencies
├── server.js           # Express server and API routes
├── database.js         # SQLite database setup
├── public/             # Frontend files
│   ├── index.html     # Main app interface
│   └── admin.html     # Admin panel
└── data/              # Database storage (created by Docker)
    └── todo.db
```

## API Endpoints

### Auth
- `POST /api/register` - Register new user
- `POST /api/login` - Login
- `POST /api/logout` - Logout
- `GET /api/user` - Get current user

### Tasks
- `GET /api/tasks` - Get user's tasks
- `POST /api/tasks` - Create task
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task

### Notes
- `GET /api/notes` - Get user's notes
- `POST /api/notes` - Create note
- `PUT /api/notes/:id` - Update note
- `DELETE /api/notes/:id` - Delete note

### Admin (requires admin)
- `GET /api/admin/users` - Get all users
- `GET /api/admin/tasks` - Get all tasks
- `GET /api/admin/notes` - Get all notes
- `DELETE /api/admin/users/:id` - Delete user
