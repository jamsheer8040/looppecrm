const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const routes = require('./routes');
const errorHandler = require('./middleware/error.middleware');
const config = require('./config');

const app = express();

// The web app's server may forward /api to this API on the same machine; trust only that hop
// so req.ip (used by sign-in rate limits) is the real visitor address.
app.set('trust proxy', 'loopback');

// Security Middleware
app.use(helmet({
  crossOriginResourcePolicy: false
}));

// Apply response security headers to uploaded files too.
app.use('/uploads', express.static(config.uploadsDirectory));

app.use(cors({
  origin: true,
  credentials: true
}));


// Logging Middleware
app.use(morgan('dev', { skip: req => /^\/api\/purchases\/email-handoff\//.test(req.path) }));

// Body Parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Root Route & Health Check
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Loope CRM API Backend Server is running',
    health: '/api/health',
    clientUrl: config.clientUrl
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// Claude connector: OAuth discovery/sign-in at the root, MCP endpoint at /mcp (read-only).
app.use(require('./routes/oauth.routes'));
app.use(require('./routes/mcp.routes'));

// Routes
app.use('/api', routes);


// Error Handling
app.use(errorHandler);

module.exports = app;
