const http = require('http');
const config = require('./src/config');
const socketUtil = require('./src/socket');
const app = require('./src/app');

// 1. Create the HTTP server with the Express app
// This handles the regular HTTP requests correctly.
const server = http.createServer(app);

// 2. Initialize Socket.io
// This attaches it to the server and handles the /socket.io requests.
const io = socketUtil.init(server, config);

// 3. Initialize Automation Engine (after everything else)
require('./src/automation');
require('./src/services/pocReminder.service').startReminders();
require('./src/services/ticketJob.service').startTicketJob();
require('./src/services/flag.service').startDigests();

// 4. Start server
const PORT = config.port;
server.listen(PORT, config.host, () => {
  console.log(`Loope CRM Backend running on port ${PORT} (Listening on ${config.host})`);
  console.log(`Environment: ${config.nodeEnv}`);
});

// Export utilities for backward compatibility
module.exports = {
  io,
  emitToUser: socketUtil.emitToUser,
  emitToRole: socketUtil.emitToRole
};
