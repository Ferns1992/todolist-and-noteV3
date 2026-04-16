const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const bcrypt = require('bcryptjs');
const { initDatabase, getDb } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-this-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    secure: false,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Authentication middleware
function requireAuth(req, res, next) {
  if (req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

function requireAdmin(req, res, next) {
  if (req.session.userId && req.session.isAdmin) {
    next();
  } else {
    res.status(403).json({ error: 'Forbidden - Admin only' });
  }
}

// Routes

// Get current user info
app.get('/api/user', (req, res) => {
  if (req.session.userId) {
    res.json({ 
      id: req.session.userId, 
      username: req.session.username,
      isAdmin: req.session.isAdmin 
    });
  } else {
    res.json({ id: null });
  }
});

// Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  const db = getDb();
  const hashedPassword = await bcrypt.hash(password, 10);
  
  db.run(
    'INSERT INTO users (username, password) VALUES (?, ?)',
    [username, hashedPassword],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: 'Username already exists' });
        }
        return res.status(500).json({ error: 'Registration failed' });
      }
      
      req.session.userId = this.lastID;
      req.session.username = username;
      req.session.isAdmin = false;
      
      res.json({ 
        id: this.lastID, 
        username: username,
        isAdmin: false
      });
    }
  );
});

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  const db = getDb();
  
  db.get(
    'SELECT * FROM users WHERE username = ?',
    [username],
    async (err, user) => {
      if (err) {
        return res.status(500).json({ error: 'Login failed' });
      }
      
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      const validPassword = await bcrypt.compare(password, user.password);
      
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.isAdmin = user.is_admin === 1;
      
      res.json({ 
        id: user.id, 
        username: user.username,
        isAdmin: user.is_admin === 1
      });
    }
  );
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ message: 'Logged out' });
});

// ============ TASKS ============

// Get user's tasks
app.get('/api/tasks', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.session.isAdmin ? req.query.userId || req.session.userId : req.session.userId;
  
  db.all(
    'SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
    (err, tasks) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch tasks' });
      }
      res.json(tasks);
    }
  );
});

// Create task
app.post('/api/tasks', requireAuth, (req, res) => {
  const { title, description } = req.body;
  const userId = req.session.userId;
  
  if (!title) {
    return res.status(400).json({ error: 'Title required' });
  }
  
  const db = getDb();
  
  db.run(
    'INSERT INTO tasks (user_id, title, description) VALUES (?, ?, ?)',
    [userId, title, description || ''],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to create task' });
      }
      
      db.get('SELECT * FROM tasks WHERE id = ?', [this.lastID], (err, task) => {
        res.json(task);
      });
    }
  );
});

// Update task
app.put('/api/tasks/:id', requireAuth, (req, res) => {
  const { title, description, completed } = req.body;
  const taskId = req.params.id;
  const userId = req.session.userId;
  const isAdmin = req.session.isAdmin;
  
  const db = getDb();
  
  // Check ownership unless admin
  const checkQuery = isAdmin 
    ? 'SELECT * FROM tasks WHERE id = ?'
    : 'SELECT * FROM tasks WHERE id = ? AND user_id = ?';
  const checkParams = isAdmin ? [taskId] : [taskId, userId];
  
  db.get(checkQuery, checkParams, (err, task) => {
    if (err || !task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    db.run(
      'UPDATE tasks SET title = ?, description = ?, completed = ? WHERE id = ?',
      [title || task.title, description !== undefined ? description : task.description, 
       completed !== undefined ? (completed ? 1 : 0) : task.completed, taskId],
      (err) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to update task' });
        }
        
        db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err, updatedTask) => {
          res.json(updatedTask);
        });
      }
    );
  });
});

// Delete task
app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const taskId = req.params.id;
  const userId = req.session.userId;
  const isAdmin = req.session.isAdmin;
  
  const db = getDb();
  
  const deleteQuery = isAdmin
    ? 'DELETE FROM tasks WHERE id = ?'
    : 'DELETE FROM tasks WHERE id = ? AND user_id = ?';
  const deleteParams = isAdmin ? [taskId] : [taskId, userId];
  
  db.run(deleteQuery, deleteParams, function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to delete task' });
    }
    
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    res.json({ message: 'Task deleted' });
  });
});

// ============ NOTES ============

// Get user's notes
app.get('/api/notes', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.session.isAdmin ? req.query.userId || req.session.userId : req.session.userId;
  
  db.all(
    'SELECT * FROM notes WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
    (err, notes) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch notes' });
      }
      res.json(notes);
    }
  );
});

// Create note
app.post('/api/notes', requireAuth, (req, res) => {
  const { title, content } = req.body;
  const userId = req.session.userId;
  
  if (!title) {
    return res.status(400).json({ error: 'Title required' });
  }
  
  const db = getDb();
  
  db.run(
    'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
    [userId, title, content || ''],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to create note' });
      }
      
      db.get('SELECT * FROM notes WHERE id = ?', [this.lastID], (err, note) => {
        res.json(note);
      });
    }
  );
});

// Update note
app.put('/api/notes/:id', requireAuth, (req, res) => {
  const { title, content } = req.body;
  const noteId = req.params.id;
  const userId = req.session.userId;
  const isAdmin = req.session.isAdmin;
  
  const db = getDb();
  
  const checkQuery = isAdmin
    ? 'SELECT * FROM notes WHERE id = ?'
    : 'SELECT * FROM notes WHERE id = ? AND user_id = ?';
  const checkParams = isAdmin ? [noteId] : [noteId, userId];
  
  db.get(checkQuery, checkParams, (err, note) => {
    if (err || !note) {
      return res.status(404).json({ error: 'Note not found' });
    }
    
    db.run(
      'UPDATE notes SET title = ?, content = ? WHERE id = ?',
      [title || note.title, content !== undefined ? content : note.content, noteId],
      (err) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to update note' });
        }
        
        db.get('SELECT * FROM notes WHERE id = ?', [noteId], (err, updatedNote) => {
          res.json(updatedNote);
        });
      }
    );
  });
});

// Delete note
app.delete('/api/notes/:id', requireAuth, (req, res) => {
  const noteId = req.params.id;
  const userId = req.session.userId;
  const isAdmin = req.session.isAdmin;
  
  const db = getDb();
  
  const deleteQuery = isAdmin
    ? 'DELETE FROM notes WHERE id = ?'
    : 'DELETE FROM notes WHERE id = ? AND user_id = ?';
  const deleteParams = isAdmin ? [noteId] : [noteId, userId];
  
  db.run(deleteQuery, deleteParams, function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to delete note' });
    }
    
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Note not found' });
    }
    
    res.json({ message: 'Note deleted' });
  });
});

// ============ ADMIN ROUTES ============

// Get all users (admin only)
app.get('/api/admin/users', requireAdmin, (req, res) => {
  const db = getDb();
  
  db.all(
    'SELECT id, username, is_admin, created_at FROM users ORDER BY created_at DESC',
    [],
    (err, users) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch users' });
      }
      res.json(users);
    }
  );
});

// Get all tasks for admin
app.get('/api/admin/tasks', requireAdmin, (req, res) => {
  const db = getDb();
  
  db.all(
    `SELECT t.*, u.username as user_name 
     FROM tasks t 
     JOIN users u ON t.user_id = u.id 
     ORDER BY t.created_at DESC`,
    [],
    (err, tasks) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch tasks' });
      }
      res.json(tasks);
    }
  );
});

// Get all notes for admin
app.get('/api/admin/notes', requireAdmin, (req, res) => {
  const db = getDb();
  
  db.all(
    `SELECT n.*, u.username as user_name 
     FROM notes n 
     JOIN users u ON n.user_id = u.id 
     ORDER BY n.created_at DESC`,
    [],
    (err, notes) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch notes' });
      }
      res.json(notes);
    }
  );
});

// Delete user (admin only)
app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const userId = req.params.id;
  
  // Prevent deleting yourself
  if (parseInt(userId) === req.session.userId) {
    return res.status(400).json({ error: 'Cannot delete yourself' });
  }
  
  const db = getDb();
  
  db.run('DELETE FROM users WHERE id = ? AND is_admin = 0', [userId], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to delete user' });
    }
    
    if (this.changes === 0) {
      return res.status(404).json({ error: 'User not found or is admin' });
    }
    
    res.json({ message: 'User deleted' });
  });
});

// Create user (admin only)
app.post('/api/admin/users', requireAdmin, async (req, res) => {
  const { username, password, is_admin } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  
  const db = getDb();
  const hashedPassword = await bcrypt.hash(password, 10);
  
  db.run(
    'INSERT INTO users (username, password, is_admin) VALUES (?, ?, ?)',
    [username, hashedPassword, is_admin ? 1 : 0],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: 'Username already exists' });
        }
        return res.status(500).json({ error: 'Failed to create user' });
      }
      
      res.json({ 
        id: this.lastID, 
        username: username,
        is_admin: is_admin ? 1 : 0
      });
    }
  );
});

// Serve main HTML
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve admin HTML
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Initialize database and start server
initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Todo app running on port ${PORT}`);
      console.log(`Access the app at http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
