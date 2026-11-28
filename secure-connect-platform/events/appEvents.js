const EventEmitter = require('events');

/**
 * Application-wide EventEmitter for auditing auth, notes, security, and chat activity.
 */
class AppEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.recentEvents = [];
    this.maxHistory = 50;
    this._registerListeners();
  }

  _record(type, payload) {
    this.recentEvents.unshift({
      type,
      payload,
      timestamp: new Date().toISOString(),
    });
    if (this.recentEvents.length > this.maxHistory) {
      this.recentEvents.pop();
    }
  }

  _registerListeners() {
    this.on('user:signup', ({ id, username, email, role }) => {
      this._record('user:signup', { id, username, email, role });
      console.log(`[event] user:signup -> ${username} (${email}) [role=${role}]`);
    });

    this.on('user:login', ({ id, username, email }) => {
      this._record('user:login', { id, username, email });
      console.log(`[event] user:login -> ${username} (${email})`);
    });

    this.on('note:created', ({ noteId, title, owner }) => {
      this._record('note:created', { noteId, title, owner });
      console.log(`[event] note:created -> "${title}" (${noteId}) by ${owner}`);
    });

    this.on('note:updated', ({ noteId, userId }) => {
      this._record('note:updated', { noteId, userId });
      console.log(`[event] note:updated -> ${noteId} by ${userId}`);
    });

    this.on('note:deleted', ({ noteId, userId }) => {
      this._record('note:deleted', { noteId, userId });
      console.log(`[event] note:deleted -> ${noteId} by ${userId}`);
    });

    this.on('chat:message', ({ room, sender, message }) => {
      this._record('chat:message', { room, sender, length: message.length });
    });

    this.on('security:unauthorized', ({ reason, path, method }) => {
      this._record('security:unauthorized', { reason, path, method });
      console.warn(`[event] security:unauthorized -> ${method} ${path} (${reason})`);
    });
  }

  getHistory() {
    return this.recentEvents;
  }
}

module.exports = new AppEventEmitter();
