const jwt = require('jsonwebtoken');
const { extractTokenFromHeaders } = require('../middleware/auth');
const appEvents = require('../events/appEvents');

/**
 * Initialize Socket.IO real-time room chat and optional JWT handshake verification.
 */
function initChatSocket(io) {
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token ||
      extractTokenFromHeaders(socket.handshake.headers);

    if (!token) {
      return next();
    }

    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      return next();
    } catch (err) {
      return next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    const handleJoin = (payload) => {
      const room =
        typeof payload === 'string'
          ? payload.trim() || 'general'
          : (payload?.room || 'general').trim();
      const username =
        socket.user?.username ||
        (typeof payload === 'object' && payload?.username) ||
        socket.id;

      socket.join(room);
      console.log(`${socket.id} joined room ${room}`);

      io.to(room).emit('systemMessage', {
        room,
        message: `${username} joined room ${room}`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleChatMessage = (payload) => {
      const room = (payload?.room || 'general').trim();
      const text = typeof payload === 'string' ? payload : payload?.message;
      if (!text || !String(text).trim()) return;

      const sender =
        socket.user?.username ||
        (typeof payload === 'object' && payload?.username) ||
        socket.id;
      const cleanMessage = String(text).trim();

      const outbound = {
        room,
        sender,
        message: cleanMessage,
        timestamp: new Date().toISOString(),
      };

      console.log(`[${room}] ${sender}: ${cleanMessage}`);
      appEvents.emit('chat:message', outbound);

      io.to(room).emit('chatMessage', outbound);
    };

    socket.on('joinRoom', handleJoin);
    socket.on('join', handleJoin);
    socket.on('chatMessage', handleChatMessage);
    socket.on('message', handleChatMessage);

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = initChatSocket;
