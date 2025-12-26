require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { connectDB } = require('./db');
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const messagesRoutes = require('./routes/messages');
const uploadRoutes = require('./routes/upload');
const groupsRoutes = require('./routes/groups');
const blockRoutes = require('./routes/block');
const { initWebSocket } = require('./websocket');

const PORT = process.env.PORT;

(async () => {
    await connectDB();

    const app = express();
    app.use(cors());
    app.use(express.json());

    app.use('/api/auth', authRoutes);
    app.use('/api/users', usersRoutes);
    app.use('/api/messages', messagesRoutes);
    app.use('/api/upload', uploadRoutes);
    app.use('/api/groups', groupsRoutes);
    app.use('/api/block', blockRoutes);

    app.get('/health', (req,res) => res.json({ ok:true}));

    const server = http.createServer(app);

    initWebSocket(server);

    server.listen(PORT, () => console.log(`Server listening on ${PORT}`));
})();