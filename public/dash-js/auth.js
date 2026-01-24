// --- SOCKET INIT ---
function initSocket() {
    if (typeof io === 'undefined') {
        console.error("Socket.io not loaded");
        return;
    }
    if (window.socket) return; 

    // USE CUSTOM PATH HERE
    window.socket = io({
        path: '/dash-socket/',  // <--- MATCHES SERVER CONFIG
        transports: ['websocket', 'polling']
    });

    window.socket.on('connect', () => {
        console.log("✅ Dashboard Socket Connected:", window.socket.id);
        const userId = sessionStorage.getItem('userId');
        if (userId) {
            window.socket.emit('register_session', String(userId));
        }
    });

    window.socket.on('force_logout', (data) => {
        alert(data.message);
        auth.logout();
    });
}

// Start Socket
initSocket();

const auth = {
    initApp: (username, role) => {
        document.getElementById('auth-overlay').style.display = 'none';
        document.getElementById('app-shell').style.display = 'flex';
        document.getElementById('nav-username').innerText = username;
        const adminLink = document.getElementById('admin-link');
        if (role === 'admin' && adminLink) adminLink.style.display = 'flex';
        if (typeof ui !== 'undefined') ui.loadView('home');
    },

    login: async (event) => {
        if (event) event.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-pw').value;

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            
            if (res.ok) {
                sessionStorage.setItem('token', data.token);
                sessionStorage.setItem('username', data.username);
                sessionStorage.setItem('role', data.role);
                sessionStorage.setItem('userId', data.userId);

                if (!window.socket) initSocket();
                if (window.socket) {
                    window.socket.emit('register_session', String(data.userId));
                }
                
                auth.initApp(data.username, data.role);
            } else { alert("Login Failed: " + data.error); }
        } catch (err) { console.error(err); }
    },
    // ... (Keep existing register, checkStrength, updateProfile, logout logic here) ...
    register: async () => {
        const username = document.getElementById('reg-user').value;
        const email = document.getElementById('reg-email').value;
        const key = document.getElementById('reg-key').value;
        const password = document.getElementById('reg-pw').value;
        if (key.length !== 12) return alert("Invite Key must be 12 chars.");
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password, key })
        });
        if (res.ok) { alert("Success! Please login."); ui.toggleAuth(); } 
        else { alert("Error"); }
    },
    checkStrength: (p, b) => {
        const bar = document.getElementById(b); if(!bar) return;
        let s = 0; if(p.length>7)s++; if(/[A-Z]/.test(p))s++; if(/[0-9]/.test(p))s++; if(/[^A-Za-z0-9]/.test(p))s++;
        bar.style.width=(s*25)+'%'; bar.style.background=['#ef4444','#f59e0b','#10b981','#3b82f6'][s-1]||'#e2e8f0';
    },
    updateProfile: async () => { /* ... */ },
    logout: () => {
        sessionStorage.clear();
        document.cookie = "session_active=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
        location.reload();
    }
};
