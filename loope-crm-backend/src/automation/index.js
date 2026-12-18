const eventBus = require('../utils/eventBus');
const { registerHandlers } = require('./handlers');

// Initialize all automation handlers
registerHandlers(eventBus);

console.log('[Automation Engine] Handlers registered and active.');

module.exports = eventBus;
