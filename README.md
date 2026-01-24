# VisionLink 👁️🔗

> **A Unified "Single Pane of Glass" Private Cloud Collaboration Platform.**

VisionLink is a self-hosted collaboration hub designed to reduce "context switching" for remote agile teams. It integrates high-definition video conferencing, real-time task management, and secure file storage into a single, cohesive dashboard.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node.js](https://img.shields.io/badge/Node.js-v18-green)
![Socket.io](https://img.shields.io/badge/Socket.io-RealTime-black)
![Jitsi](https://img.shields.io/badge/Jitsi-WebRTC-orange)

---

## 🚀 Features

* **📹 Integrated Video Conferencing:** Seamlessly embedded Jitsi Meet video calls with screen sharing and tile view.
* **📋 Real-Time Kanban Board:** Drag-and-drop task management powered by Socket.io for instant team synchronization.
* **📂 Private Project Drive:** Secure file upload and sharing system using a local SQLite database (Data Sovereignty).
* **🎨 Collaborative Whiteboard:** Integrated Excalidraw for sketching architecture and diagrams.
* **📝 Live Document Editing:** Real-time text collaboration via Etherpad integration.
* **🔐 Invite-Only Security:** Admin-generated access keys to prevent unauthorized registration.

---

## 🛠️ Tech Stack

* **Frontend:** HTML5, CSS3 (Grid/Flexbox), Vanilla JavaScript
* **Backend:** Node.js, Express.js
* **Database:** SQLite (Zero-configuration, file-based)
* **Real-Time Engine:** Socket.io (WebSockets)
* **Media Server:** Jitsi Meet External API (WebRTC)
* **Microservices:** Docker (hosting Excalidraw & Etherpad)
* **Reverse Proxy:** Nginx (SSL Termination & Routing)

---

## 📂 Project Structure

```text
VisionLink/
├── public/                 # Frontend Static Assets (HTML, CSS, JS)
│   ├── css/
│   ├── js/
│   └── dash-views/         # Dashboard HTML partials
├── infrastructure/         # System Configurations (Infrastructure as Code)
│   ├── nginx/              # Nginx server block configs
│   ├── jitsi/              # Jitsi Interface configs
│   └── docker/             # Docker Compose files for microservices
├── server.js               # Main Node.js Application Entry Point
├── database.js             # SQLite Connection & Schema
├── create-admin.js         # Script to generate initial Invite Keys
└── .env                    # Environment Variables (Not committed)
```

---

## ⚡ Getting Started

### Prerequisites

* Node.js (v16 or higher)
* NPM
* Docker & Docker Compose (for Whiteboard/Etherpad)

### 1. Installation

Clone the repository:

```bash
git clone https://github.com/Dhanush-Gowda-S/VisionLink.git
cd VisionLink
```

Install dependencies:

```bash
npm install
```

### 2. Environment Setup

Create a `.env` file in the root directory:

```env
PORT=3000
JWT_SECRET=your_super_secret_random_string
SESSION_SECRET=another_secret_string
ADMIN_KEY=setup_key
```

### 3. Database Initialization

The system uses SQLite. Run the setup script to initialize the tables and generate your first Invite Key:

```bash
node create-admin.js
```

*Copy the generated Invite Key (e.g., `8Xk-9Lp-2Ms`) - you will need it to register the first account.*

### 4. Running the Application

Start the server:

```bash
node server.js
```

Access the dashboard at `http://localhost:3000`.

---

## 🐳 Microservices Setup (Optional)

To enable the Whiteboard and Etherpad features, navigate to the infrastructure folder and start the containers:

```bash
cd infrastructure/docker
docker-compose -f excalidraw-compose.yml up -d
docker-compose -f etherpad-compose.yml up -d
```

---
---

## 🤝 Contributing

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

**Developed by Dhanush Gowda S (Leader),**
**Sandesh A S,**
**Dayasagar,**
**Aryan V Nair**
