require('dotenv').config({ quiet: true });
const path = require('node:path');

const config = {
  port: process.env.PORT || 5000,
  host: process.env.HOST || '0.0.0.0',
  leadAttachmentsDirectory: path.resolve(process.env.LEAD_ATTACHMENTS_DIRECTORY || path.join(__dirname, '../../.private/lead-attachments')),
  uploadsDirectory: path.resolve(process.env.UPLOADS_DIRECTORY || path.join(__dirname, '../../uploads')),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  whatsappToken: process.env.WHATSAPP_TOKEN,
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3195',
  // Public HTTPS origin of this API (e.g. https://crm.example.com). Claude connects to `${publicApiOrigin}/mcp`.
  publicApiOrigin: (process.env.PUBLIC_API_ORIGIN || '').replace(/\/+$/, ''),
  // Hosts allowed to identify an OAuth client by a metadata-document URL (Claude's published identities).
  oauthMetadataHosts: (process.env.OAUTH_CLIENT_METADATA_HOSTS || 'claude.ai').split(',').map(h => h.trim().toLowerCase()).filter(Boolean),
  nodeEnv: process.env.NODE_ENV || 'development'
};

module.exports = config;
