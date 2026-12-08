const mongoose = require('mongoose')
const { TIME_SLOTS, VISIT_TYPES } = require('../constants/appointment')

function validateAppointment(req, res, next) {
  const { doctorId, date, timeSlot } = req.body || {}
  const visitType = req.body?.visitType ?? 'in-person'

  if (!mongoose.isValidObjectId(doctorId)) {
    return res.status(400).json({ success: false, message: 'doctorId must be a valid ObjectId.' })
  }

  const parsedDate = typeof date === 'string' || date instanceof Date ? new Date(date) : new Date(Number.NaN)
  if (Number.isNaN(parsedDate.getTime())) {
    return res.status(400).json({ success: false, message: 'date must be a valid date.' })
  }

  const utcDate = new Date(Date.UTC(
    parsedDate.getUTCFullYear(),
    parsedDate.getUTCMonth(),
    parsedDate.getUTCDate(),
  ))
  const todayUtc = new Date()
  todayUtc.setUTCHours(0, 0, 0, 0)
  if (utcDate < todayUtc) {
    return res.status(400).json({ success: false, message: 'date cannot be in the past.' })
  }

  if (!TIME_SLOTS.includes(timeSlot)) {
    return res.status(400).json({ success: false, message: 'timeSlot is not an allowed appointment slot.' })
  }
  if (!VISIT_TYPES.includes(visitType)) {
    return res.status(400).json({ success: false, message: 'visitType must be in-person or video.' })
  }

  req.body.date = utcDate
  req.body.visitType = visitType
  return next()
}

module.exports = validateAppointment
