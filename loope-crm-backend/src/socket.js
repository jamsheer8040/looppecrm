let io;

module.exports = {
  init: (server, config) => {
    const socketIo = require('socket.io');
    const { authenticateToken } = require('./services/session.service');

    io = socketIo(server, {
      cors: {
        origin: true,
        methods: ['GET', 'POST'],
        credentials: true
      }
    });

    // Socket.io Middleware: JWT Authentication
    io.use(async (socket, next) => {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication error: No token provided'));

      try {
        const session = await authenticateToken(token, config.jwtSecret);
        socket.data.user = session.user;
        socket.data.expiresAt = session.expiresAt;
      } catch {
        return next(new Error('Authentication error: Account or token unavailable'));
      }
      next();
    });

    // Socket.io connection logic
    io.on('connection', (socket) => {
      const user = socket.data.user;
      console.log(`User connected: ${user.email} (Role: ${user.role})`);
      
      socket.join(`user_${user.id}`);
      socket.join(`role_${user.role}`);
      const expiryTimer = socket.data.expiresAt && setTimeout(
        () => socket.disconnect(true),
        Math.min(Math.max(0, socket.data.expiresAt * 1000 - Date.now()), 2147483647)
      );
      if (expiryTimer) expiryTimer.unref();
      
      socket.on('disconnect', () => {
        if (expiryTimer) clearTimeout(expiryTimer);
        console.log(`User disconnected: ${socket.id}`);
      });
    });

    return io;
  },
  getIo: () => {
    if (!io) {
      throw new Error('Socket.io not initialized');
    }
    return io;
  },
  emitToUser: (userId, event, data) => {
    if (io) {
      io.to(`user_${userId}`).emit(event, data);
    }
  },
  emitToRole: (role, event, data) => {
    if (io) {
      io.to(`role_${role}`).emit(event, data);
    }
  },
  disconnectUser: (userId) => {
    if (io) io.in(`user_${userId}`).disconnectSockets(true);
  }
};
