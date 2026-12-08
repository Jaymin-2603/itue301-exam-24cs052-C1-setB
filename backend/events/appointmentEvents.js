const EventEmitter = require('node:events')

class AppointmentEvents extends EventEmitter {}

module.exports = new AppointmentEvents()
