const express = require('express')
const cors = require('cors')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('./models/User')
const Doctor = require('./models/Doctor')
const Appointment = require('./models/Appointment')
const { ACTIVE_STATUS_FLOW } = require('./constants/appointment')
const appointmentEvents = require('./events/appointmentEvents')
const { doctorCache, DOCTORS_CACHE_KEY } = require('./cache/doctorCache')
const requestLogger = require('./middleware/requestLogger')
const { createAuthGuard } = require('./middleware/authGuard')
const authorize = require('./middleware/authorize')
const validateAppointment = require('./middleware/validateAppointment')
const { notFoundHandler, errorHandler } = require('./middleware/errorHandlers')

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  }
}

function plainAppointment(appointment) {
  return typeof appointment?.toObject === 'function' ? appointment.toObject() : { ...appointment }
}

function generateAppointmentNo() {
  return `MS${Date.now()}${Math.floor(1000 + Math.random() * 9000)}`
}

function calculateAppointmentFee(consultationFee, visitType) {
  return Math.round(Number(consultationFee) * (visitType === 'video' ? 0.8 : 1))
}

function createApp({
  UserModel = User,
  DoctorModel = Doctor,
  AppointmentModel = Appointment,
  doctorCache: doctorsCache = doctorCache,
  appointmentEvents: appointmentEventBus = appointmentEvents,
  jwtSecret,
  hashPassword = (password) => bcrypt.hash(password, 12),
  verifyPassword = (password, hash) => bcrypt.compare(password, hash),
  signToken = (claims, secret) => jwt.sign(claims, secret, { expiresIn: '1h' }),
} = {}) {
  const app = express()
  const authGuard = createAuthGuard(jwtSecret)

  app.use(requestLogger)
  app.use(cors())
  app.use(express.json({ limit: '20kb' }))

  app.post('/api/v1/auth/register', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = req.body?.password
    const phone = req.body?.phone

    if (!name || !email || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'name, email, and password are required.' })
    }
    if (phone !== undefined && phone !== '' && !/^\d{10}$/.test(String(phone))) {
      return res.status(400).json({ success: false, message: 'phone must contain exactly 10 digits.' })
    }

    const passwordHash = await hashPassword(password)
    const user = await UserModel.create({
      name,
      email,
      password: passwordHash,
      ...(phone ? { phone: String(phone) } : {}),
      role: 'patient',
    })

    return res.status(201).json({ success: true, data: { user: publicUser(user) } })
  })

  app.post('/api/v1/auth/login', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = req.body?.password
    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'email and password are required.' })
    }

    const user = await UserModel.findOne({ email }).select('+password')
    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect.' })
    }

    const secret = jwtSecret || process.env.JWT_SECRET
    if (!secret) throw new Error('JWT_SECRET is not configured')
    const role = user.role
    const token = signToken({ id: String(user._id), role }, secret)
    return res.status(200).json({ success: true, data: { token, role, user: publicUser(user) } })
  })

  app.get('/api/v1/doctors', async (req, res) => {
    const cachedDoctors = doctorsCache.get(DOCTORS_CACHE_KEY)
    if (cachedDoctors !== undefined) {
      res.set('X-Cache', 'HIT')
      return res.status(200).json({ success: true, data: { doctors: cachedDoctors } })
    }

    const doctorRecords = await DoctorModel.find().sort({ name: 1 })
    const doctors = doctorRecords.map((doctor) => (
      typeof doctor?.toObject === 'function' ? doctor.toObject() : doctor
    ))
    doctorsCache.set(DOCTORS_CACHE_KEY, doctors)
    res.set('X-Cache', 'MISS')
    return res.status(200).json({ success: true, data: { doctors } })
  })

  app.patch('/api/v1/doctors/:id', authGuard, authorize('doctor'), async (req, res) => {
    const doctor = await DoctorModel.findById(req.params.id)
    if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found.' })

    doctor.isAvailable = !doctor.isAvailable
    await doctor.save()
    doctorsCache.del(DOCTORS_CACHE_KEY)
    return res.status(200).json({ success: true, data: { doctor } })
  })

  app.post('/api/v1/appointments', authGuard, authorize('patient'), validateAppointment, async (req, res) => {
    const doctor = await DoctorModel.findById(req.body.doctorId)
    if (!doctor || !doctor.isAvailable) {
      return res.status(400).json({ success: false, message: 'The selected doctor does not exist or is unavailable.' })
    }

    const clash = await AppointmentModel.findOne({
      doctorId: req.body.doctorId,
      date: req.body.date,
      timeSlot: req.body.timeSlot,
      status: { $ne: 'cancelled' },
    })
    if (clash) {
      return res.status(409).json({ success: false, message: 'That appointment slot has already been booked.' })
    }

    const appointment = await AppointmentModel.create({
      appointmentNo: generateAppointmentNo(),
      patientId: req.user.id,
      doctorId: doctor._id,
      date: req.body.date,
      timeSlot: req.body.timeSlot,
      visitType: req.body.visitType,
      fee: calculateAppointmentFee(doctor.consultationFee, req.body.visitType),
      status: 'booked',
    })
    appointmentEventBus.emit('appointment-booked', {
      appointmentNo: appointment.appointmentNo,
      doctorName: doctor.name,
      date: appointment.date,
      timeSlot: appointment.timeSlot,
    })
    return res.status(201).json({ success: true, data: { appointment } })
  })

  app.get('/api/v1/appointments/my', authGuard, authorize('patient'), async (req, res) => {
    const records = await AppointmentModel.find({ patientId: req.user.id })
      .sort({ date: -1 })
      .populate('doctorId', 'name specialization')
    const appointments = records.map((record) => {
      const appointment = plainAppointment(record)
      appointment.doctorName = appointment.doctorId?.name || 'Your doctor'
      return appointment
    })
    return res.status(200).json({ success: true, data: { appointments } })
  })

  app.patch('/api/v1/appointments/:id/cancel', authGuard, async (req, res) => {
    const appointment = await AppointmentModel.findById(req.params.id)
    if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found.' })

    const ownerId = appointment.patientId?._id ?? appointment.patientId
    if (String(ownerId) !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only cancel your own appointment.' })
    }
    if (appointment.status !== 'booked') {
      return res.status(400).json({ success: false, message: 'Only booked appointments can be cancelled.' })
    }

    appointment.status = 'cancelled'
    await appointment.save()
    return res.status(200).json({ success: true, data: { appointment: plainAppointment(appointment) } })
  })

  app.patch('/api/v1/appointments/:id/status', authGuard, authorize('doctor'), async (req, res) => {
    const appointment = await AppointmentModel.findById(req.params.id)
    if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found.' })

    const currentIndex = ACTIVE_STATUS_FLOW.indexOf(appointment.status)
    const nextIndex = ACTIVE_STATUS_FLOW.indexOf(req.body?.status)
    if (currentIndex < 0 || nextIndex !== currentIndex + 1) {
      return res.status(400).json({ success: false, message: 'Appointment status must move forward one step at a time.' })
    }

    appointment.status = req.body.status
    await appointment.save()
    return res.status(200).json({ success: true, data: { appointment: plainAppointment(appointment) } })
  })

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}

module.exports = { createApp, calculateAppointmentFee, generateAppointmentNo, publicUser }
