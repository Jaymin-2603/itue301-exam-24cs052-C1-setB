const mongoose = require('mongoose')
const { TIME_SLOTS, VISIT_TYPES, APPOINTMENT_STATUSES } = require('../constants/appointment')

const appointmentSchema = new mongoose.Schema({
  appointmentNo: { type: String, required: true, unique: true, trim: true },
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
  date: { type: Date, required: true },
  timeSlot: { type: String, enum: TIME_SLOTS, required: true },
  visitType: { type: String, enum: VISIT_TYPES, default: 'in-person' },
  fee: { type: Number, min: 0, required: true },
  status: { type: String, enum: APPOINTMENT_STATUSES, default: 'booked' },
}, { timestamps: true })

appointmentSchema.index({ doctorId: 1, date: 1, timeSlot: 1 })
appointmentSchema.index({ patientId: 1, date: -1 })

module.exports = mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema)
