const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs'); // Changed to bcryptjs to match your server
const db = new sqlite3.Database('./visionlink.db');

console.log("⏳ Initializing Database...");

db.serialize(() => {
  // 1. Users Table
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    email TEXT UNIQUE,
    password TEXT,
    designation TEXT DEFAULT 'user',
    invite_key TEXT,
    status TEXT DEFAULT 'active'
  )`);

  // 2. Invite Keys Table
  db.run(`CREATE TABLE IF NOT EXISTS invite_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE,
    email TEXT,
    designation TEXT,
    is_used INTEGER DEFAULT 0
  )`);

  // 3. Projects Table (NEW - This was missing)
  db.run(`CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 4. Files Table (NEW - This was missing)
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

// 6. Kanban Tasks Table (NEW)
  db.run(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_name TEXT,
    content TEXT,
    status TEXT DEFAULT 'todo',
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 5. Create Default Admin
  const adminEmail = 'admin@vision.com';
  const adminPass = 'Admin@123';
  
  db.get(`SELECT * FROM users WHERE email = ?`, [adminEmail], async (err, row) => {
    if (err) {
        console.error("❌ Error checking admin:", err);
        return;
    }
    if (!row) {
      const hashedPw = await bcrypt.hash(adminPass, 10);
      db.run(
        `INSERT INTO users (username, email, password, designation, invite_key, status) VALUES (?, ?, ?, ?, ?, ?)`,
        ['Admin', adminEmail, hashedPw, 'admin', 'VL-ADMIN1234', 'active'],
        (err) => {
            if (err) console.error("❌ Failed to create admin:", err);
            else console.log("✅ Default Admin Created: admin@vision.com / Admin@123");
        }
      );
    } else {
        console.log("ℹ️ Admin account already exists.");
    }
  });
});

// Close connection after short delay to allow ops to finish
setTimeout(() => {
    db.close((err) => {
        if (err) console.error(err.message);
        console.log('✅ Database setup complete.');
    });
}, 2000);
