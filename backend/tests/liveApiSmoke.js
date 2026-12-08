const assert = require('node:assert/strict')
const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const mongoose = require('mongoose')
const { performance } = require('node:perf_hooks')
const User = require('../models/User')
const Doctor = require('../models/Doctor')
const Appointment = require('../models/Appointment')
const { doctorCache, DOCTORS_CACHE_KEY } = require('../cache/doctorCache')
const { createApp } = require('../app')
require('../listeners/reminderListener')

async function runLiveApiSmoke() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    throw new Error('Configure MONGO_URI and JWT_SECRET in backend/.env before running this check.')
  }

  const tag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const patientEmail = `api-smoke-patient-${tag}@example.test`
  const doctorEmail = `api-smoke-doctor-${tag}@example.test`
  let patientId
  let doctorUserId
  let seededDoctorId
  let originalAvailability
  let server

  await mongoose.connect(process.env.MONGO_URI)
  try {
    server = createApp().listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const address = server.address()
    const send = async (pathName, { method = 'GET', token, body } = {}) => {
      const startedAt = performance.now()
      const response = await fetch(`http://127.0.0.1:${address.port}${pathName}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      const responseBody = await response.json()
      return {
        status: response.status,
        body: responseBody,
        cache: response.headers.get('x-cache'),
        elapsedMs: Number((performance.now() - startedAt).toFixed(2)),
      }
    }

    const patientRegister = await send('/api/v1/auth/register', {
      method: 'POST', body: { name: 'API Smoke Patient', email: patientEmail, password: 'smoke-test-pass' },
    })
    assert.equal(patientRegister.status, 201)
    patientId = patientRegister.body.data.user._id
    assert.equal(patientRegister.body.data.user.role, 'patient')
    assert.equal('password' in patientRegister.body.data.user, false)

    const doctorRegister = await send('/api/v1/auth/register', {
      method: 'POST', body: { name: 'API Smoke Doctor', email: doctorEmail, password: 'smoke-test-pass', role: 'doctor' },
    })
    assert.equal(doctorRegister.status, 201)
    doctorUserId = doctorRegister.body.data.user._id
    await User.updateOne({ _id: doctorUserId }, { $set: { role: 'doctor' } })

    const patientLogin = await send('/api/v1/auth/login', {
      method: 'POST', body: { email: patientEmail, password: 'smoke-test-pass' },
    })
    const doctorLogin = await send('/api/v1/auth/login', {
      method: 'POST', body: { email: doctorEmail, password: 'smoke-test-pass' },
    })
    assert.equal(patientLogin.status, 200)
    assert.equal(doctorLogin.status, 200)
    const patientToken = patientLogin.body.data.token
    const doctorToken = doctorLogin.body.data.token

    const doctors = await send('/api/v1/doctors')
    assert.equal(doctors.status, 200)
    assert.ok(doctors.body.data.doctors.length >= 3)
    assert.ok(doctors.body.data.doctors.some((item) => item.isAvailable === false))
    const doctor = doctors.body.data.doctors.find((item) => item.isAvailable)
    assert.ok(doctor && doctor.consultationFee >= 100)
    seededDoctorId = doctor._id
    originalAvailability = doctor.isAvailable

    const cacheSamples = { MISS: [], HIT: [] }
    doctorCache.del(DOCTORS_CACHE_KEY)
    for (let sample = 0; sample < 3; sample += 1) {
      const miss = await send('/api/v1/doctors')
      assert.equal(miss.status, 200)
      assert.equal(miss.cache, 'MISS')
      cacheSamples.MISS.push(miss.elapsedMs)

      const hit = await send('/api/v1/doctors')
      assert.equal(hit.status, 200)
      assert.equal(hit.cache, 'HIT')
      cacheSamples.HIT.push(hit.elapsedMs)

      if (sample < 2) {
        const toggled = await send(`/api/v1/doctors/${seededDoctorId}`, { method: 'PATCH', token: doctorToken })
        assert.equal(toggled.status, 200)
        assert.equal(doctorCache.get(DOCTORS_CACHE_KEY), undefined)
      }
    }
    console.log(`[CACHE-TIMINGS] ${JSON.stringify(cacheSamples)}`)

    const appointmentDate = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)
    const firstBooking = await send('/api/v1/appointments', {
      method: 'POST', token: patientToken,
      body: { doctorId: seededDoctorId, date: appointmentDate, timeSlot: '09:00', visitType: 'video', fee: 1 },
    })
    assert.equal(firstBooking.status, 201)
    assert.ok(firstBooking.elapsedMs < 2000, `booking waited ${firstBooking.elapsedMs}ms for the reminder`)
    const firstAppointment = firstBooking.body.data.appointment
    assert.equal(firstAppointment.fee, Math.round(doctor.consultationFee * 0.8))

    const clash = await send('/api/v1/appointments', {
      method: 'POST', token: patientToken,
      body: { doctorId: seededDoctorId, date: appointmentDate, timeSlot: '09:00', visitType: 'video' },
    })
    assert.equal(clash.status, 409)

    const myAppointments = await send('/api/v1/appointments/my', { token: patientToken })
    assert.equal(myAppointments.status, 200)
    assert.ok(myAppointments.body.data.appointments.some((item) => item._id === firstAppointment._id))

    const skipped = await send(`/api/v1/appointments/${firstAppointment._id}/status`, {
      method: 'PATCH', token: doctorToken, body: { status: 'in-consultation' },
    })
    assert.equal(skipped.status, 400)
    const checkedIn = await send(`/api/v1/appointments/${firstAppointment._id}/status`, {
      method: 'PATCH', token: doctorToken, body: { status: 'checked-in' },
    })
    assert.equal(checkedIn.status, 200)
    const tooLateToCancel = await send(`/api/v1/appointments/${firstAppointment._id}/cancel`, {
      method: 'PATCH', token: patientToken,
    })
    assert.equal(tooLateToCancel.status, 400)

    const secondBooking = await send('/api/v1/appointments', {
      method: 'POST', token: patientToken,
      body: { doctorId: seededDoctorId, date: appointmentDate, timeSlot: '09:30', visitType: 'in-person' },
    })
    assert.equal(secondBooking.status, 201)
    const canceled = await send(`/api/v1/appointments/${secondBooking.body.data.appointment._id}/cancel`, {
      method: 'PATCH', token: patientToken,
    })
    assert.equal(canceled.status, 200)
    assert.equal(canceled.body.data.appointment.status, 'cancelled')
    const rebooked = await send('/api/v1/appointments', {
      method: 'POST', token: patientToken,
      body: { doctorId: seededDoctorId, date: appointmentDate, timeSlot: '09:30', visitType: 'in-person' },
    })
    assert.equal(rebooked.status, 201)

    console.log('Live API smoke passed: auth, role guard, doctors, booking, conflict, patient list, cancellation, and status flow.')
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve))
    doctorCache.del(DOCTORS_CACHE_KEY)
    if (patientId) await Appointment.deleteMany({ patientId })
    if (seededDoctorId && originalAvailability !== undefined) {
      await Doctor.updateOne({ _id: seededDoctorId }, { $set: { isAvailable: originalAvailability } })
    }
    if (patientId) await User.deleteOne({ _id: patientId })
    if (doctorUserId) await User.deleteOne({ _id: doctorUserId })
    await mongoose.disconnect()
  }
}

if (require.main === module) {
  runLiveApiSmoke().catch((error) => {
    console.error('Live API smoke failed:', error.message)
    process.exitCode = 1
  })
}

module.exports = { runLiveApiSmoke }
