// ATTACH TO WINDOW TO ENSURE GLOBAL ACCESS
window.projects = {
    currentView: 'projects',
    currentProjectId: null,
    currentFolderId: null,

    // --- 1. INITIALIZATION ---
    init: () => {
        console.log("🚀 [Projects] Module Initializing...");
        
        // Check User Role for Admin Features
        const role = sessionStorage.getItem('role');
        console.log("👤 [Projects] User Role:", role);
        
        if (role === 'admin') {
            const btn = document.getElementById('btn-create-proj');
            if(btn) {
                btn.style.display = 'flex'; // Use flex to align icon
                console.log("✅ [Projects] Create Button Enabled");
            }
        }
        
        window.projects.loadProjectList();
        window.projects.setupSocketListeners();
    },

    setupSocketListeners: () => {
        if (!window.socket) {
            console.warn("⚠️ [Projects] Socket not found, skipping listeners");
            return;
        }
        
        console.log("🔌 [Projects] Setting up Socket Listeners");
        window.socket.off('project_created'); 
        window.socket.off('file_update');

        window.socket.on('project_created', (data) => {
            console.log("📨 [Projects] New Project Created:", data);
            if (window.projects.currentView === 'projects') window.projects.loadProjectList();
        });

        window.socket.on('file_update', (data) => {
            console.log("📨 [Projects] File Update:", data);
            // Refresh only if we are in the affected folder
            if (window.projects.currentView === 'files' && window.projects.currentFolderId == data.folderId) {
                window.projects.loadFiles(window.projects.currentProjectId, window.projects.currentFolderId);
            }
        });
    },

    // --- 2. PROJECT LIST LOGIC ---
    loadProjectList: async () => {
        console.log("🔄 [Projects] Loading Project List...");
        window.projects.currentView = 'projects';
        window.projects.currentProjectId = null;
        
        // UI Reset
        document.getElementById('proj-title').innerText = "My Projects";
        const toolbarInfo = document.getElementById('toolbar-info');
        if(toolbarInfo) toolbarInfo.innerText = "Select a project to start";

        // Hide File Actions, Show Project Create Button (if admin)
        const fileActions = document.getElementById('file-actions');
        const breadcrumbs = document.getElementById('breadcrumbs');
        const createBtn = document.getElementById('btn-create-proj');
        
        if(fileActions) fileActions.style.display = 'none';
        if(breadcrumbs) breadcrumbs.style.display = 'none';
        if(createBtn && sessionStorage.getItem('role') === 'admin') createBtn.style.display = 'flex';
        
        const grid = document.getElementById('proj-grid');
        grid.innerHTML = '<p>Loading projects...</p>';

        try {
            const token = sessionStorage.getItem('token');
            if (!token) throw new Error("No Auth Token");

            const res = await fetch('/api/projects', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!res.ok) throw new Error(`Server Error (${res.status})`);
            
            const data = await res.json();
            grid.innerHTML = '';
            
            if (data.length === 0) {
                grid.innerHTML = '<p style="color:#94a3b8; grid-column:1/-1; text-align:center;">No projects found.</p>';
                return;
            }

            data.forEach(p => {
                grid.innerHTML += `
                    <div class="grid-item" onclick="projects.openProject(${p.id}, '${p.name}')">
                        <span class="item-icon">📁</span>
                        <div class="item-name">${p.name}</div>
                        <div class="item-type">Project</div>
                    </div>
                `;
            });
            console.log("✅ [Projects] List Rendered");

        } catch (err) { 
            console.error("❌ [Projects] Load Error:", err); 
            grid.innerHTML = `<p style="color:red; text-align:center;">Error: ${err.message}</p>`;
        }
    },

    openCreateModal: () => {
        document.getElementById('modal-create-proj').style.display = 'flex';
    },

    submitCreateProject: async () => {
        const name = document.getElementById('new-proj-name').value;
        if (!name) return alert("Enter a name");

        console.log("📤 [Projects] Creating:", name);
        const res = await fetch('/api/projects', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}` 
            },
            body: JSON.stringify({ name })
        });

        if (res.ok) {
            document.getElementById('modal-create-proj').style.display = 'none';
            document.getElementById('new-proj-name').value = '';
            // Socket will trigger reload, but we force it just in case
            window.projects.loadProjectList();
        } else {
            alert("Failed to create project");
        }
    },

    // --- 3. FILE BROWSER LOGIC ---
    openProject: (id, name) => {
        console.log(`📂 [Projects] Opening Project: ${name}`);
        window.projects.currentView = 'files';
        window.projects.currentProjectId = id;
        window.projects.currentFolderId = null; 
        
        if (window.socket) window.socket.emit('join_project', id);

        // Update UI
        document.getElementById('proj-title').innerText = name;
        const toolbarInfo = document.getElementById('toolbar-info');
        if(toolbarInfo) toolbarInfo.innerText = "Browsing files...";

        // Toggle Buttons
        const createBtn = document.getElementById('btn-create-proj');
        if(createBtn) createBtn.style.display = 'none';
        
        document.getElementById('file-actions').style.display = 'flex';
        document.getElementById('breadcrumbs').style.display = 'block';
        
        window.projects.updateBreadcrumbs(name);
        window.projects.loadFiles(id, null);
    },

// [REPLACE THIS FUNCTION]
    loadFiles: async (projectId, folderId) => {
        window.projects.currentFolderId = folderId;
        const grid = document.getElementById('proj-grid');
        grid.innerHTML = '<p>Loading files...</p>';
        
        // CHECK ROLE
        const isAdmin = sessionStorage.getItem('role') === 'admin';

        let url = `/api/projects/${projectId}/files`;
        if (folderId) url += `?parent_id=${folderId}`;

        try {
            const res = await fetch(url, {
                headers: { 'Authorization': `Bearer ${sessionStorage.getItem('token')}` }
            });
            const files = await res.json();
            
            grid.innerHTML = '';
            if (files.length === 0) grid.innerHTML = '<p style="color:#cbd5e1; grid-column:1/-1; text-align:center;">Empty Folder</p>';

            files.forEach(f => {
                let icon = '📄';
                let action = `onclick="window.open('${f.path}', '_blank')"`; 
                let btnsHtml = '';

                // Define Icon & Action
                if (f.type === 'folder') {
                    icon = '📂';
                    action = `onclick="projects.enterFolder(${f.id}, '${f.name}')"`;
                } else {
                    if (f.name.match(/\.(jpg|jpeg|png|gif)$/i)) icon = '🖼️';
                    else if (f.name.match(/\.(pdf)$/i)) icon = '📕';
                    else if (f.name.match(/\.(zip|rar)$/i)) icon = '📦';
                }

                // BUILD BUTTONS (Download + Admin Delete)
                let deleteBtn = '';
                if (isAdmin) {
                    // We add event.stopPropagation() so clicking delete doesn't open the file
                    deleteBtn = `
                        <button class="mini-btn btn-del" onclick="event.stopPropagation(); projects.deleteFile(${f.id}, '${f.name}')" title="Delete">
                            🗑️
                        </button>
                    `;
                }
                
                // Only files get download buttons, but folders can be deleted by admin
                let downloadLink = (f.type !== 'folder') 
                    ? `<a href="${f.path}" download="${f.name}" class="mini-btn" title="Download">⬇️</a>` 
                    : '';

                btnsHtml = `
                    <div class="item-actions">
                        ${downloadLink}
                        ${deleteBtn}
                    </div>
                `;

                grid.innerHTML += `
                    <div class="grid-item" ${action}>
                        ${btnsHtml}
                        <span class="item-icon">${icon}</span>
                        <div class="item-name" title="${f.name}">${f.name}</div>
                        <div class="item-type">${f.type === 'folder' ? 'Folder' : 'File'}</div>
                    </div>
                `;
            });

        } catch (err) { console.error("❌ [Projects] File Load Error:", err); }
    },

    // [ADD THIS NEW FUNCTION]
    deleteFile: async (id, name) => {
        if (!confirm(`Are you sure you want to permanently delete "${name}"?`)) return;

        try {
            const res = await fetch(`/api/files/${id}`, {
                method: 'DELETE',
                headers: { 
                    'Authorization': `Bearer ${sessionStorage.getItem('token')}` 
                }
            });

            if (res.ok) {
                console.log("✅ Deleted:", name);
                // Socket will auto-refresh the view for everyone
            } else {
                alert("Failed to delete. Check permissions.");
            }
        } catch (err) { console.error(err); }
    },
    // --- 4. FOLDER & UPLOAD LOGIC ---
    createFolder: async () => {
        const name = prompt("Folder Name:");
        if (!name) return;
        await fetch('/api/files/folder', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sessionStorage.getItem('token')}` 
            },
            body: JSON.stringify({ 
                projectId: window.projects.currentProjectId, 
                parentId: window.projects.currentFolderId,
                name 
            })
        });
    },

    enterFolder: (id, name) => {
        window.projects.currentFolderId = id;
        const bc = document.getElementById('breadcrumbs');
        bc.innerHTML += ` > <span style="cursor:pointer; color:#334155;" onclick="projects.loadFiles(${window.projects.currentProjectId}, ${id})">${name}</span>`;
        window.projects.loadFiles(window.projects.currentProjectId, id);
    },

    uploadFile: async (input) => {
        if (!input.files[0]) return;
        const file = input.files[0];
        const formData = new FormData();
        formData.append('file', file);
        formData.append('projectId', window.projects.currentProjectId);
        if (window.projects.currentFolderId) formData.append('parentId', window.projects.currentFolderId);

        // Find the upload button to show status
        // We look for the button inside #file-actions that triggers the click
        // But since we can't easily grab it, we'll just log for now or assume UI handles it
        console.log("⏳ Uploading...");

        const res = await fetch('/api/files/upload', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${sessionStorage.getItem('token')}` },
            body: formData
        });

        if (res.ok) {
            console.log("✅ Upload Complete");
            input.value = ''; 
        } else {
            alert("Upload Failed");
        }
    },

    updateBreadcrumbs: (projectName) => {
        const bc = document.getElementById('breadcrumbs');
        bc.innerHTML = `<span onclick="projects.loadProjectList()" style="cursor:pointer; font-weight:600; color:var(--primary);">Projects</span> > ${projectName}`;
    }
};
