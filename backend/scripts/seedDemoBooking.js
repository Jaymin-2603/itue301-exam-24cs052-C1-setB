const crypto = require('node:crypto')
const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const User = require('../models/User')
const Doctor = require('../models/Doctor')
const Appointment = require('../models/Appointment')
const { TIME_SLOTS } = require('../constants/appointment')

const patientDetails = {
  name: 'MediSlot Demo Patient',
  email: 'demo.patient@medislot.example',
  phone: '9000000001',
}
const doctorDetails = {
  name: 'Asha Mehta',
  email: 'demo.doctor@medislot.example',
  phone: '9000000002',
  specialization: 'Cardiology',
  consultationFee: 900,
}

function generateAppointmentNo() {
  return `MS${Date.now()}${crypto.randomInt(1000, 10000)}`
}

function generatePassword() {
  return `MediSlot-${crypto.randomBytes(18).toString('base64url')}-9A`
}

async function getOrCreateUser(details, role) {
  let user = await User.findOne({ email: details.email })
  let generatedPassword
  if (!user) {
    generatedPassword = generatePassword()
    user = await User.create({
      name: details.name,
      email: details.email,
      phone: details.phone,
      password: await bcrypt.hash(generatedPassword, 12),
      role,
    })
  } else if (user.role !== role || user.name !== details.name || user.phone !== details.phone) {
    user.role = role
    user.name = details.name
    user.phone = details.phone
    await user.save()
  }
  return { user, generatedPassword }
}

async function seedDemoBooking() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured in backend/.env.')
  await mongoose.connect(process.env.MONGO_URI)
  console.log(`[MongoDB] connected: ${mongoose.connection.name}`)

  try {
    const { user: patient, generatedPassword: patientPassword } = await getOrCreateUser(patientDetails, 'patient')
    const { user: doctorUser, generatedPassword: doctorPassword } = await getOrCreateUser(doctorDetails, 'doctor')

    let doctor = await Doctor.findOne({ name: doctorDetails.name, specialization: doctorDetails.specialization })
    if (!doctor) {
      doctor = await Doctor.create({
        name: doctorDetails.name,
        specialization: doctorDetails.specialization,
        consultationFee: doctorDetails.consultationFee,
        isAvailable: true,
      })
    }

    const appointmentDate = new Date()
    appointmentDate.setUTCDate(appointmentDate.getUTCDate() + 1)
    appointmentDate.setUTCHours(0, 0, 0, 0)

    let appointment = await Appointment.findOne({
      patientId: patient._id,
      doctorId: doctor._id,
      date: appointmentDate,
      status: { $ne: 'cancelled' },
    })

    if (!appointment) {
      let selectedSlot
      for (const timeSlot of TIME_SLOTS) {
        const clash = await Appointment.findOne({
          doctorId: doctor._id,
          date: appointmentDate,
          timeSlot,
          status: { $ne: 'cancelled' },
        })
        if (!clash) {
          selectedSlot = timeSlot
          break
        }
      }
      if (!selectedSlot) throw new Error('No free demo slot is available for this doctor tomorrow.')

      appointment = await Appointment.create({
        appointmentNo: generateAppointmentNo(),
        patientId: patient._id,
        doctorId: doctor._id,
        date: appointmentDate,
        timeSlot: selectedSlot,
        visitType: 'in-person',
        fee: doctor.consultationFee,
        status: 'booked',
      })
    }

    console.log(`[DEMO] patient: ${patient._id} ${patient.email} role=${patient.role}`)
    console.log(`[DEMO] doctor user: ${doctorUser._id} ${doctorUser.email} role=${doctorUser.role}`)
    console.log(`[DEMO] doctor profile: ${doctor._id} ${doctor.name} ${doctor.specialization} fee=${doctor.consultationFee}`)
    console.log(`[DEMO] appointment: ${appointment._id} ${appointment.appointmentNo} date=${appointment.date.toISOString().slice(0, 10)} slot=${appointment.timeSlot} status=${appointment.status} fee=${appointment.fee}`)
    if (patientPassword) console.log(`[DEMO] patient password (new account): ${patientPassword}`)
    if (doctorPassword) console.log(`[DEMO] doctor password (new account): ${doctorPassword}`)
  } finally {
    await mongoose.disconnect()
  }
}

if (require.main === module) {
  seedDemoBooking().catch((error) => {
    console.error(`[MongoDB] not connected or demo seed failed: ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { seedDemoBooking }
