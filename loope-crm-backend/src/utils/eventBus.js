const EventEmitter = require('events');

class EventBus extends EventEmitter {}

// Singleton instance
const eventBus = new EventBus();

module.exports = eventBus;
