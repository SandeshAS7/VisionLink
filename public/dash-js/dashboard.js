const ui = {
    toggleSidebar: () => document.getElementById('sidebar').classList.toggle('active'),
    
    toggleAuth: () => {
        const l = document.getElementById('login-form'), r = document.getElementById('register-form');
        if (l.style.display === 'none') {
            l.style.display = 'block'; r.style.display = 'none';
        } else {
            l.style.display = 'none'; r.style.display = 'block';
        }
    },

    validateRoom: (val) => {
        const isValid = val.trim().length >= 3;
        ['btn-video', 'btn-doc', 'btn-kanban'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.disabled = !isValid;
        });
    },

    launch: (type) => {
        const room = document.getElementById('room-name').value.trim();
        if(!room) return alert("Please enter a room name");

        if (type === 'kanban') {
            // Special case: Kanban loads INSIDE the dashboard
            ui.loadView('kanban', room);
        } else {
            // Others open in new tabs
            const host = window.location.origin;
            const paths = { video: `/${room}`, doc: `/etherpad/p/${room}` };
            window.open(`${host}${paths[type]}`, '_blank');
        }
    },

    // --- CRITICAL FIX: Added 'data = null' parameter here ---
    loadView: async (viewName, data = null) => {
        const container = document.getElementById('view-container');
        try {
            const res = await fetch(`/dash-views/${viewName}.html`);
            if (!res.ok) throw new Error("View not found");
            
            container.innerHTML = await res.text();
            document.getElementById('sidebar').classList.remove('active');

            // 1. Initialize Admin Panel
            if (viewName === 'admin') admin.loadUsers();

            // 2. Initialize Projects Module
            if (viewName === 'projects' && window.projects) {
                window.projects.init();
            }

            // 3. Initialize Kanban Module (Passing 'data' which is the room name)
            if (viewName === 'kanban' && window.kanban) {
                console.log("Loading Kanban for room:", data);
                window.kanban.init(data); 
            }

        } catch (e) { 
            console.error(e);
            container.innerHTML = "<h2>View Error</h2><p>Check console for details.</p>"; 
        }
    }
};

const admin = {
    genKey: async () => {
        const email = document.getElementById('invite-email').value;
        const designation = document.getElementById('invite-role').value;
        const res = await fetch('/api/admin/generate-key', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}`
            },
            body: JSON.stringify({ email, designation })
        });
        const data = await res.json();
        if (res.ok) {
            document.getElementById('key-result').innerHTML = `Key: <strong>${data.key}</strong> <span onclick="admin.copy('${data.key}')" style="color:blue; cursor:pointer; text-decoration:underline; margin-left:10px;">Copy</span>`;
            admin.loadUsers();
        } else { alert(data.error); }
    },
    copy: (text) => { navigator.clipboard.writeText(text); alert("Copied!"); },
    loadUsers: async () => {
        const res = await fetch('/api/admin/users', { headers: { 'Authorization': `Bearer ${sessionStorage.getItem('token')}` } });
        const users = await res.json();
        const list = document.getElementById('user-list');
        if (list) list.innerHTML = users.map(u => `
            <tr>
                <td>${u.id}</td>
                <td>${u.username}</td>
                <td>${u.email}</td>
                <td><small>${u.invite_key || 'MASTER'}</small></td>
                <td>${u.designation}</td>
                <td><button onclick="admin.deleteUser(${u.id})" style="background:#ef4444; color:white; border:none; padding:5px 10px; border-radius:4px; cursor:pointer;">Delete</button></td>
            </tr>
        `).join('');
    },
    deleteUser: async (id) => {
        if (!confirm("Delete?")) return;
        await fetch('/api/admin/delete-user', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}`
            },
            body: JSON.stringify({ userId: id })
        });
        admin.loadUsers();
    }
};

window.onload = () => {
    const token = sessionStorage.getItem('token');
    const username = sessionStorage.getItem('username');
    const role = sessionStorage.getItem('role');

    if (token && username) {
        auth.initApp(username, role);
    } else {
        document.getElementById('auth-overlay').style.display = 'flex';
        document.getElementById('app-shell').style.display = 'none';
    }
};
