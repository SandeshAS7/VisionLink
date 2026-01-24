window.kanban = {
    currentRoom: null,

    // 1. INIT
    init: (roomName) => {
        if (!roomName) {
            alert("No room selected!");
            return ui.loadView('home'); // Go back if no room
        }
        window.kanban.currentRoom = roomName;
        document.getElementById('kb-room-title').innerText = `Board: ${roomName}`;
        
        window.kanban.loadTasks();
        window.kanban.setupSocket();
    },

    setupSocket: () => {
        if (!window.socket) return;
        window.socket.off('kanban_update'); // Clear old listeners
        
        window.socket.on('kanban_update', (data) => {
            // Only update if it belongs to THIS room
            if (data.room === window.kanban.currentRoom) {
                console.log("🔄 Kanban Update:", data);
                // Simple strategy: Reload all tasks to stay perfectly synced
                // (For production, you'd insert/move specific DOM elements to be smoother)
                window.kanban.loadTasks(); 
            }
        });
    },

    // 2. LOAD TASKS
    loadTasks: async () => {
        try {
            const res = await fetch(`/api/kanban/${window.kanban.currentRoom}`, {
                headers: { 'Authorization': `Bearer ${sessionStorage.getItem('token')}` }
            });
            const tasks = await res.json();
            
            // Clear Columns
            ['todo', 'inprogress', 'done'].forEach(status => {
                document.getElementById(`col-${status}`).innerHTML = '';
                document.getElementById(`count-${status}`).innerText = '0';
            });

            // Render Cards
            const counts = { todo: 0, inprogress: 0, done: 0 };
            
            tasks.forEach(t => {
                const col = document.getElementById(`col-${t.status}`);
                if (col) {
                    counts[t.status]++;
                    col.innerHTML += `
                        <div class="kb-card" id="task-${t.id}" draggable="true" ondragstart="kanban.drag(event)">
                            <div style="font-weight:500; color:#334155;">${t.content}</div>
                            <div style="font-size:0.75rem; color:#94a3b8; margin-top:5px;">ID: ${t.id}</div>
                            <button class="btn-del-task" onclick="kanban.deleteTask(${t.id})">×</button>
                        </div>
                    `;
                }
            });

            // Update Counts
            Object.keys(counts).forEach(k => document.getElementById(`count-${k}`).innerText = counts[k]);

        } catch (err) { console.error("Kanban Load Error", err); }
    },

    // 3. ACTIONS
    createTask: async () => {
        const content = prompt("Task description:");
        if (!content) return;

        await fetch('/api/kanban/add', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}` 
            },
            body: JSON.stringify({ room: window.kanban.currentRoom, content })
        });
        // Socket will trigger reload
    },

    deleteTask: async (id) => {
        if (!confirm("Delete this task?")) return;
        await fetch(`/api/kanban/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${sessionStorage.getItem('token')}` }
        });
    },

    exit: () => {
        ui.loadView('home');
    },

    // 4. DRAG & DROP LOGIC
    drag: (ev) => {
        // Save the Task ID being dragged
        ev.dataTransfer.setData("text", ev.target.id);
    },

    allowDrop: (ev) => {
        ev.preventDefault(); // Necessary to allow dropping
    },

    drop: async (ev, newStatus) => {
        ev.preventDefault();
        const data = ev.dataTransfer.getData("text"); // Get "task-123"
        const taskId = data.replace("task-", "");
        
        // Optimistic UI Update (Visual Move)
        const card = document.getElementById(data);
        ev.target.closest('.kb-list').appendChild(card);

        // Send API Request
        await fetch('/api/kanban/move', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}` 
            },
            body: JSON.stringify({ 
                taskId, 
                newStatus, 
                room: window.kanban.currentRoom 
            })
        });
    }
};
