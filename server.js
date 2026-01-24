const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const cookieParser = require('cookie-parser');
const multer = require('multer'); // NEW: For File Uploads
const fs = require('fs'); // NEW: For File System Access

const app = express();
const server = http.createServer(app);

// --- SOCKET CONFIG (Keeping your Fix) ---
const io = new Server(server, {
    path: '/dash-socket/', 
    cors: { origin: "*", methods: ["GET", "POST"] }
});

const db = new sqlite3.Database('./visionlink.db');
const SECRET = 'vision_secure_alpha_99';

// --- FILE STORAGE SETUP ---
const uploadDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure Multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        // Safe filename: timestamp + original name
        cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_'));
    }
});
const upload = multer({ storage: storage });

app.use(express.json());
app.use(cookieParser());
app.use(express.static('public'));

// --- SESSION TRACKING ---
const activeSessions = new Map(); 

// --- HEARTBEAT ---
setInterval(() => {
    const userCount = activeSessions.size;
    if (userCount > 0 || new Date().getSeconds() % 30 === 0) {
        console.log(`❤️ [System] Active Users: ${userCount}`);
    }
}, 10000);

// --- DATABASE SETUP (Updated) ---
db.serialize(() => {
    // Existing Tables
    db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, email TEXT UNIQUE, password TEXT, designation TEXT DEFAULT 'user', invite_key TEXT, status TEXT DEFAULT 'active')`);
    db.run(`CREATE TABLE IF NOT EXISTS invite_keys (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, email TEXT, designation TEXT, is_used INTEGER DEFAULT 0)`);

    // NEW: Project Module Tables
    db.run(`CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER,
        parent_id INTEGER,
        name TEXT,
        type TEXT, 
        path TEXT,
        uploaded_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
});

// --- AUTH MIDDLEWARE ---
const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    jwt.verify(token, SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Forbidden' });
        req.user = user;
        next();
    });
};

// --- SOCKET LOGIC ---
io.on('connection', (socket) => {
    console.log(`[+] Socket Connected: ${socket.id}`);

    // Join a Project Room (for real-time file updates)
    socket.on('join_project', (projectId) => {
        socket.join(`project_${projectId}`);
        console.log(`📂 Socket ${socket.id} joined Project ${projectId}`);
    });

    socket.on('register_session', (rawUserId) => {
        const userId = String(rawUserId);
        
        // FORCE LOGOUT LOGIC
        if (activeSessions.has(userId)) {
            const oldSocketId = activeSessions.get(userId);
            if (oldSocketId !== socket.id) {
                console.log(`>>> KICKING OLD SOCKET: ${oldSocketId}`);
                io.to(oldSocketId).emit('force_logout', { message: 'New login detected.' });
            }
        }
        activeSessions.set(userId, socket.id);
        socket.userId = userId;
    });

    socket.on('disconnect', () => {
        if (socket.userId && activeSessions.get(socket.userId) === socket.id) {
            activeSessions.delete(socket.userId);
        }
    });
});

// --- API ROUTES ---

// 1. PROJECTS (Admin Creates, Everyone Views)
app.post('/api/projects', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admins only" });
    const { name } = req.body;
    db.run("INSERT INTO projects (name, created_by) VALUES (?, ?)", [name, req.user.id], function(err) {
        if (err) return res.status(500).json({ error: "DB Error" });
        io.emit('project_created', { id: this.lastID, name }); // Tell everyone a new project exists
        res.json({ message: "Project Created", id: this.lastID });
    });
});

app.get('/api/projects', authenticate, (req, res) => {
    db.all("SELECT * FROM projects ORDER BY created_at DESC", [], (err, rows) => {
        res.json(rows);
    });
});

// 2. FILES & FOLDERS
// Get Files in a Project (or Subfolder)
app.get('/api/projects/:id/files', authenticate, (req, res) => {
    const projectId = req.params.id;
    const parentId = req.query.parent_id || null; // If null, we are at root
    
    // Note: handling NULL in SQL requires "IS NULL"
    const query = parentId 
        ? "SELECT * FROM files WHERE project_id = ? AND parent_id = ?"
        : "SELECT * FROM files WHERE project_id = ? AND parent_id IS NULL";
    
    const params = parentId ? [projectId, parentId] : [projectId];

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Create Folder
app.post('/api/files/folder', authenticate, (req, res) => {
    const { projectId, parentId, name } = req.body;
    db.run("INSERT INTO files (project_id, parent_id, name, type, uploaded_by) VALUES (?, ?, ?, 'folder', ?)", 
        [projectId, parentId || null, name, req.user.id], function(err) {
            if(err) return res.status(500).json({error: "DB Error"});
            
            // Real-time update
            io.to(`project_${projectId}`).emit('file_update', { action: 'create', folderId: parentId });
            res.json({ message: "Folder Created" });
    });
});

// Upload File
app.post('/api/files/upload', authenticate, upload.single('file'), (req, res) => {
    const { projectId, parentId } = req.body;
    if (!req.file) return res.status(400).json({ error: "No file sent" });

    const webPath = `/uploads/${req.file.filename}`; // Public URL

    db.run("INSERT INTO files (project_id, parent_id, name, type, path, uploaded_by) VALUES (?, ?, ?, 'file', ?, ?)", 
        [projectId, parentId || null, req.file.originalname, webPath, req.user.id], function(err) {
            if(err) return res.status(500).json({error: "DB Error"});
            
            // Real-time update
            io.to(`project_${projectId}`).emit('file_update', { action: 'upload', folderId: parentId });
            res.json({ message: "File Uploaded" });
    });
});

// --- EXISTING ROUTES (Login, Register, Admin, etc) ---
// ... (I am keeping your existing routes below for brevity, ensure you paste them back or use the previous full file logic for them)
app.post('/api/register', async (req, res) => { /* ... Paste from previous server.js ... */ 
    const { username, email, password, key } = req.body;
    if (!key || key.length !== 12) return res.status(400).json({ error: "Invalid key length" });
    db.get("SELECT * FROM invite_keys WHERE key = ? AND email = ? AND is_used = 0", [key, email], async (err, row) => {
        if (!row) return res.status(400).json({ error: "Invalid key" });
        const hashedPw = await bcrypt.hash(password, 10);
        db.run("INSERT INTO users (username, email, password, designation, invite_key) VALUES (?, ?, ?, ?, ?)", [username, email, hashedPw, row.designation, key], (err) => {
            if (err) return res.status(500).json({ error: "User exists" });
            db.run("UPDATE invite_keys SET is_used = 1 WHERE key = ?", [key]);
            res.json({ message: "Success" });
        });
    });
});

// DELETE FILE OR FOLDER
app.delete('/api/files/:id', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admins only" });
    
    const id = req.params.id;

    db.get("SELECT * FROM files WHERE id = ?", [id], (err, file) => {
        if (err || !file) return res.status(404).json({ error: "File not found" });

        // 1. Delete actual file from disk (if it's not a folder)
        if (file.type === 'file' && file.path) {
            // Convert web path (/uploads/...) to system path
            const filename = file.path.split('/').pop(); 
            const filePath = path.join(__dirname, 'public/uploads', filename);
            
            try {
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            } catch (e) {
                console.error("Error deleting physical file:", e);
            }
        }

        // 2. Delete from Database
        db.run("DELETE FROM files WHERE id = ?", [id], (err) => {
            if (err) return res.status(500).json({ error: "DB Error" });
            
            // 3. Notify Clients
            io.to(`project_${file.project_id}`).emit('file_update', { 
                action: 'delete', 
                folderId: file.parent_id 
            });
            
            res.json({ message: "Deleted successfully" });
        });
    });
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
        if (!user || user.status === 'disabled') return res.status(401).json({ error: "Invalid" });
        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ error: "Wrong password" });
        const token = jwt.sign({ id: user.id, role: user.designation, username: user.username }, SECRET);
        res.cookie('session_active', 'true', { httpOnly: false, secure: false, sameSite: 'Lax' });
        res.json({ token, username: user.username, role: user.designation, userId: user.id });
    });
});

app.post('/api/profile/update', authenticate, async (req, res) => {
    const { newUsername, newPassword, confirmKey } = req.body;
    db.get("SELECT invite_key FROM users WHERE id = ?", [req.user.id], async (err, user) => {
        if (user.invite_key !== confirmKey) return res.status(403).json({ error: "Incorrect Invite Key." });
        if (newPassword) {
            const hashedPw = await bcrypt.hash(newPassword, 10);
            db.run("UPDATE users SET username = ?, password = ? WHERE id = ?", [newUsername, hashedPw, req.user.id]);
        } else {
            db.run("UPDATE users SET username = ? WHERE id = ?", [newUsername, req.user.id]);
        }
        res.json({ message: "Updated" });
    });
});

app.post('/api/admin/generate-key', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admin Only" });
    const { email, designation } = req.body;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let randPart = '';
    for(let i=0; i<9; i++) randPart += chars.charAt(Math.floor(Math.random() * chars.length));
    const newKey = 'VL-' + randPart;
    db.run(`REPLACE INTO invite_keys (email, key, designation, is_used) VALUES (?, ?, ?, 0)`, [email, newKey, designation], function(err) {
        if (err) return res.status(500).json({ error: "DB Error" });
        res.json({ key: newKey });
    });
});

app.get('/api/admin/users', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admin only." });
    db.all("SELECT id, username, email, designation, status, invite_key FROM users", [], (err, rows) => {
        res.json(rows);
    });
});

app.post('/api/admin/user-status', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admin only." });
    const { userId, newStatus } = req.body;
    db.run("UPDATE users SET status = ? WHERE id = ?", [newStatus, userId], (err) => {
        if (err) return res.status(500).json({ error: "Error" });
        if (newStatus === 'disabled') {
            const uid = String(userId);
            if(activeSessions.has(uid)) {
                io.to(activeSessions.get(uid)).emit('force_logout', { message: 'Account disabled.' });
            }
        }
        res.json({ message: "Updated" });
    });
});

app.post('/api/admin/delete-user', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Admin only." });
    const { userId } = req.body;
    db.run("DELETE FROM users WHERE id = ?", [userId], (err) => {
        if (err) return res.status(500).json({ error: "Error" });
        res.json({ message: "Deleted" });
    });
});

// --- KANBAN BOARD ROUTES ---

// 1. Get Tasks for a Room
app.get('/api/kanban/:room', authenticate, (req, res) => {
    const room = req.params.room;
    db.all("SELECT * FROM tasks WHERE room_name = ? ORDER BY created_at ASC", [room], (err, rows) => {
        if (err) return res.status(500).json({ error: "DB Error" });
        res.json(rows);
    });
});

// 2. Create New Task
app.post('/api/kanban/add', authenticate, (req, res) => {
    const { room, content } = req.body;
    // Default status is 'todo'
    db.run("INSERT INTO tasks (room_name, content, status, created_by) VALUES (?, ?, 'todo', ?)", 
        [room, content, req.user.id], function(err) {
            if (err) return res.status(500).json({ error: "DB Error" });
            
            // Real-time broadcast
            const newTask = { id: this.lastID, room_name: room, content, status: 'todo' };
            io.emit('kanban_update', { action: 'create', task: newTask, room });
            
            res.json({ message: "Task added", id: this.lastID });
    });
});

// 3. Move Task (Drag & Drop Status Update)
app.post('/api/kanban/move', authenticate, (req, res) => {
    const { taskId, newStatus, room } = req.body;
    
    db.run("UPDATE tasks SET status = ? WHERE id = ?", [newStatus, taskId], (err) => {
        if (err) return res.status(500).json({ error: "DB Error" });

        // Real-time broadcast
        io.emit('kanban_update', { action: 'move', taskId, newStatus, room });
        res.json({ message: "Task moved" });
    });
});

// 4. Delete Task
app.delete('/api/kanban/:id', authenticate, (req, res) => {
    const id = req.params.id;
    // Get room name first for broadcasting
    db.get("SELECT room_name FROM tasks WHERE id = ?", [id], (err, task) => {
        if (!task) return res.status(404).json({ error: "Not found" });
        
        db.run("DELETE FROM tasks WHERE id = ?", [id], (err) => {
            if (err) return res.status(500).json({ error: "Error" });
            
            io.emit('kanban_update', { action: 'delete', taskId: id, room: task.room_name });
            res.json({ message: "Deleted" });
        });
    });
});

server.listen(5000, () => console.log('Server running on port 5000'));
