const assert = require('node:assert/strict')
const test = require('node:test')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const NodeCache = require('node-cache')
const EventEmitter = require('node:events')
const { createApp } = require('../app')
const User = require('../models/User')
const Doctor = require('../models/Doctor')
const Appointment = require('../models/Appointment')
const { doctorCache: sharedDoctorCache, DOCTORS_CACHE_KEY } = require('../cache/doctorCache')
const { handleAppointmentBooked } = require('../listeners/reminderListener')

const SECRET = 'unit-test-secret-that-is-long-enough'
const PATIENT_ID = '64b000000000000000000001'
const DOCTOR_ID = '64b000000000000000000002'
const APPOINTMENT_ID = '64b000000000000000000003'
const TOMORROW = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

function bearer(role = 'patient', id = PATIENT_ID) {
  return `Bearer ${jwt.sign({ id, role }, SECRET, { expiresIn: '1h' })}`
}

async function withApi(t, dependencies, run) {
  const app = createApp({ jwtSecret: SECRET, appointmentEvents: new EventEmitter(), ...dependencies })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
  await new Promise((resolve) => server.once('listening', resolve))
  const address = server.address()
  const request = (path, options = {}) => fetch(`http://127.0.0.1:${address.port}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
  })
  return run(request)
}

function makeAppointment(overrides = {}) {
  return {
    _id: APPOINTMENT_ID,
    appointmentNo: 'MS202612081234',
    patientId: PATIENT_ID,
    doctorId: DOCTOR_ID,
    date: new Date(`${TOMORROW}T00:00:00.000Z`),
    timeSlot: '09:00',
    visitType: 'in-person',
    fee: 900,
    status: 'booked',
    save: async function save() { return this },
    ...overrides,
  }
}

test('User, Doctor, and Appointment schemas enforce the required fields, defaults, timestamps, and indexes', () => {
  assert.equal(User.schema.options.timestamps, true)
  assert.equal(User.schema.path('email').options.unique, true)
  assert.equal(User.schema.path('email').options.lowercase, true)
  assert.equal(User.schema.path('password').options.select, false)
  assert.deepEqual(User.schema.path('role').enumValues, ['patient', 'doctor', 'admin'])
  assert.equal(User.schema.path('role').defaultValue, 'patient')
  assert.equal(Doctor.schema.options.timestamps, true)
  assert.equal(Doctor.schema.path('isAvailable').defaultValue, true)
  assert.equal(Appointment.schema.options.timestamps, true)
  assert.equal(Appointment.schema.path('visitType').defaultValue, 'in-person')
  assert.equal(Appointment.schema.path('status').defaultValue, 'booked')
  assert.deepEqual(Appointment.schema.indexes().map(([keys]) => keys).filter((keys) => Object.keys(keys).length > 1), [
    { doctorId: 1, date: 1, timeSlot: 1 },
    { patientId: 1, date: -1 },
  ])
})

test('register ignores a client-supplied role and never returns the password hash', async (t) => {
  let savedUser
  const UserModel = {
    create: async (values) => {
      savedUser = { ...values, _id: PATIENT_ID }
      return savedUser
    },
  }
  await withApi(t, { UserModel }, async (request) => {
    const response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Alex Patient', email: 'ALEX@example.com', password: 'secret123', role: 'admin' }),
    })
    const body = await response.json()
    assert.equal(response.status, 201)
    assert.equal(savedUser.email, 'alex@example.com')
    assert.equal(savedUser.role, 'patient')
    assert.equal(body.data.user.role, 'patient')
    assert.equal('password' in body.data.user, false)
  })
})

test('login verifies the password and issues a one-hour JWT with id and role', async (t) => {
  const hash = await bcrypt.hash('secret123', 4)
  const user = { _id: PATIENT_ID, name: 'Alex Patient', email: 'alex@example.com', password: hash, role: 'patient' }
  const UserModel = { findOne: () => ({ select: async () => user }) }
  await withApi(t, { UserModel }, async (request) => {
    const response = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ALEX@example.com', password: 'secret123' }),
    })
    const body = await response.json()
    assert.equal(response.status, 200)
    const claims = jwt.verify(body.data.token, SECRET)
    assert.deepEqual({ id: claims.id, role: claims.role }, { id: PATIENT_ID, role: 'patient' })
    assert.equal(claims.exp - claims.iat, 60 * 60)
    assert.equal('password' in body.data.user, false)
  })
})

test('protected routes return 401 for missing and invalid Bearer tokens', async (t) => {
  await withApi(t, {}, async (request) => {
    const missing = await request('/api/v1/appointments/my')
    const invalid = await request('/api/v1/appointments/my', { headers: { authorization: 'Bearer invalid' } })
    assert.equal(missing.status, 401)
    assert.equal(invalid.status, 401)
  })
})

test('invalid appointment fields return 400 before any database lookup', async (t) => {
  let lookupCount = 0
  const DoctorModel = { findById: async () => { lookupCount += 1; return null } }
  await withApi(t, { DoctorModel }, async (request) => {
    const valid = { doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '09:00', visitType: 'video' }
    const invalidBodies = [
      { ...valid, doctorId: 'not-an-id' },
      { ...valid, date: 'not-a-date' },
      { ...valid, date: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) },
      { ...valid, timeSlot: '13:00' },
      { ...valid, visitType: 'phone' },
    ]
    for (const body of invalidBodies) {
      const response = await request('/api/v1/appointments', {
        method: 'POST',
        headers: { authorization: bearer() },
        body: JSON.stringify(body),
      })
      assert.equal(response.status, 400)
    }
    assert.equal(lookupCount, 0)
  })
})

test('unavailable doctors cannot be booked', async (t) => {
  let clashChecks = 0
  const DoctorModel = { findById: async () => ({ _id: DOCTOR_ID, isAvailable: false }) }
  const AppointmentModel = { findOne: async () => { clashChecks += 1; return null } }
  await withApi(t, { DoctorModel, AppointmentModel }, async (request) => {
    const response = await request('/api/v1/appointments', {
      method: 'POST', headers: { authorization: bearer() },
      body: JSON.stringify({ doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '09:00', visitType: 'in-person' }),
    })
    assert.equal(response.status, 400)
    assert.equal(clashChecks, 0)
  })
})

test('booking checks the active-slot clash and computes the fee on the server', async (t) => {
  let savedValues
  let clashFilter
  const DoctorModel = { findById: async () => ({ _id: DOCTOR_ID, consultationFee: 1000, isAvailable: true }) }
  const AppointmentModel = {
    findOne: async (filter) => { clashFilter = filter; return null },
    create: async (values) => { savedValues = { _id: APPOINTMENT_ID, ...values }; return savedValues },
  }
  await withApi(t, { DoctorModel, AppointmentModel }, async (request) => {
    const response = await request('/api/v1/appointments', {
      method: 'POST',
      headers: { authorization: bearer() },
      body: JSON.stringify({ doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '10:30', visitType: 'video', fee: 1 }),
    })
    const body = await response.json()
    assert.equal(response.status, 201)
    assert.equal(savedValues.fee, 800)
    assert.equal(body.data.appointment.fee, 800)
    assert.equal(savedValues.patientId, PATIENT_ID)
    assert.equal(savedValues.status, 'booked')
    assert.equal(savedValues.date.toISOString(), `${TOMORROW}T00:00:00.000Z`)
    assert.deepEqual(clashFilter.status, { $ne: 'cancelled' })
    assert.match(savedValues.appointmentNo, /^MS\d{13,}$/)
  })
})

test('an occupied doctor/date/time slot returns 409 and is not saved', async (t) => {
  let createCount = 0
  const DoctorModel = { findById: async () => ({ _id: DOCTOR_ID, consultationFee: 700, isAvailable: true }) }
  const AppointmentModel = {
    findOne: async () => ({ _id: 'existing' }),
    create: async () => { createCount += 1 },
  }
  await withApi(t, { DoctorModel, AppointmentModel }, async (request) => {
    const response = await request('/api/v1/appointments', {
      method: 'POST',
      headers: { authorization: bearer() },
      body: JSON.stringify({ doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '09:00', visitType: 'in-person' }),
    })
    assert.equal(response.status, 409)
    assert.equal(createCount, 0)
  })
})

test('doctor list cache returns MISS then HIT and doctor availability changes invalidate it', async (t) => {
  assert.equal(sharedDoctorCache.options.stdTTL, 60)
  const cache = new NodeCache({ stdTTL: 60, useClones: true })
  const doctor = {
    _id: DOCTOR_ID,
    name: 'Mira Shah',
    specialization: 'Dermatology',
    consultationFee: 650,
    isAvailable: true,
    save: async function save() { return this },
  }
  let databaseReads = 0
  const DoctorModel = {
    find: () => ({ sort: async () => { databaseReads += 1; return [doctor] } }),
    findById: async () => doctor,
  }
  await withApi(t, { DoctorModel, doctorCache: cache }, async (request) => {
    const miss = await request('/api/v1/doctors')
    const missBody = await miss.json()
    assert.equal(miss.status, 200)
    assert.equal(miss.headers.get('x-cache'), 'MISS')
    assert.equal(missBody.data.doctors[0].isAvailable, true)

    const hit = await request('/api/v1/doctors')
    assert.equal(hit.headers.get('x-cache'), 'HIT')
    assert.equal(databaseReads, 1)

    const toggle = await request(`/api/v1/doctors/${DOCTOR_ID}`, {
      method: 'PATCH', headers: { authorization: bearer('doctor') },
    })
    assert.equal(toggle.status, 200)
    assert.equal(cache.get(DOCTORS_CACHE_KEY), undefined)

    const refreshed = await request('/api/v1/doctors')
    const refreshedBody = await refreshed.json()
    assert.equal(refreshed.headers.get('x-cache'), 'MISS')
    assert.equal(refreshedBody.data.doctors[0].isAvailable, false)
    assert.equal(databaseReads, 2)
  })
})

test('booking emits appointment details and does not wait for an asynchronous listener', async (t) => {
  const eventBus = new EventEmitter()
  const doctor = { _id: DOCTOR_ID, name: 'Mira Shah', consultationFee: 650, isAvailable: true }
  const appointment = {
    _id: APPOINTMENT_ID,
    appointmentNo: 'MS2026120812345',
    date: new Date(`${TOMORROW}T00:00:00.000Z`),
    timeSlot: '09:00',
    visitType: 'in-person',
    fee: 650,
    status: 'booked',
  }
  const DoctorModel = { findById: async () => doctor }
  const AppointmentModel = { findOne: async () => null, create: async () => appointment }
  let eventPayload
  let listenerFinished = false
  eventBus.on('appointment-booked', (payload) => { eventPayload = payload })
  eventBus.on('appointment-booked', () => new Promise((resolve) => {
    setTimeout(() => { listenerFinished = true; resolve() }, 2000)
  }))

  await withApi(t, { DoctorModel, AppointmentModel, appointmentEvents: eventBus }, async (request) => {
    const startedAt = performance.now()
    const response = await request('/api/v1/appointments', {
      method: 'POST', headers: { authorization: bearer() },
      body: JSON.stringify({ doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '09:00', visitType: 'in-person' }),
    })
    const elapsedMs = performance.now() - startedAt
    assert.equal(response.status, 201)
    assert.ok(elapsedMs < 2000, `booking waited ${elapsedMs.toFixed(1)}ms for the listener`)
    assert.equal(listenerFinished, false)
    assert.deepEqual(eventPayload, {
      appointmentNo: appointment.appointmentNo,
      doctorName: doctor.name,
      date: appointment.date,
      timeSlot: appointment.timeSlot,
    })
  })
})

test('reminder listener catches and logs simulated SMS failures', async () => {
  const errors = []
  const previousError = console.error
  console.error = (...parts) => errors.push(parts.join(' '))
  try {
    await handleAppointmentBooked({ appointmentNo: 'MS-test' }, async () => {
      throw new Error('simulated SMS failure')
    })
  } finally {
    console.error = previousError
  }
  assert.equal(errors.length, 1)
  assert.match(errors[0], /simulated SMS failure/)
})

test('a cancelled booking does not block the same slot from being booked again', async (t) => {
  let created = false
  const previousBooking = { status: 'cancelled' }
  const DoctorModel = { findById: async () => ({ _id: DOCTOR_ID, consultationFee: 700, isAvailable: true }) }
  const AppointmentModel = {
    findOne: async (filter) => filter.status.$ne === previousBooking.status ? null : previousBooking,
    create: async (values) => { created = true; return { _id: APPOINTMENT_ID, ...values } },
  }
  await withApi(t, { DoctorModel, AppointmentModel }, async (request) => {
    const response = await request('/api/v1/appointments', {
      method: 'POST', headers: { authorization: bearer() },
      body: JSON.stringify({ doctorId: DOCTOR_ID, date: TOMORROW, timeSlot: '09:00', visitType: 'in-person' }),
    })
    assert.equal(response.status, 201)
    assert.equal(created, true)
  })
})

test('only the appointment owner can cancel, and only while it is booked', async (t) => {
  let saves = 0
  const appointment = makeAppointment({ save: async function save() { saves += 1; return this } })
  const AppointmentModel = { findById: async () => appointment }
  await withApi(t, { AppointmentModel }, async (request) => {
    const forbidden = await request(`/api/v1/appointments/${APPOINTMENT_ID}/cancel`, {
      method: 'PATCH', headers: { authorization: bearer('patient', '64b000000000000000000099') },
    })
    assert.equal(forbidden.status, 403)
    assert.equal(saves, 0)

    const cancelled = await request(`/api/v1/appointments/${APPOINTMENT_ID}/cancel`, {
      method: 'PATCH', headers: { authorization: bearer() },
    })
    assert.equal(cancelled.status, 200)
    assert.equal(appointment.status, 'cancelled')
    assert.equal(saves, 1)

    appointment.status = 'checked-in'
    const tooLate = await request(`/api/v1/appointments/${APPOINTMENT_ID}/cancel`, {
      method: 'PATCH', headers: { authorization: bearer() },
    })
    assert.equal(tooLate.status, 400)
    assert.equal(saves, 1)
  })
})

test('doctor status changes must advance exactly one step', async (t) => {
  const appointment = makeAppointment()
  const AppointmentModel = { findById: async () => appointment }
  await withApi(t, { AppointmentModel }, async (request) => {
    const skipped = await request(`/api/v1/appointments/${APPOINTMENT_ID}/status`, {
      method: 'PATCH', headers: { authorization: bearer('doctor') }, body: JSON.stringify({ status: 'in-consultation' }),
    })
    assert.equal(skipped.status, 400)
    assert.equal(appointment.status, 'booked')

    const next = await request(`/api/v1/appointments/${APPOINTMENT_ID}/status`, {
      method: 'PATCH', headers: { authorization: bearer('doctor') }, body: JSON.stringify({ status: 'checked-in' }),
    })
    assert.equal(next.status, 200)
    assert.equal(appointment.status, 'checked-in')
  })
})

test('my appointments are scoped to the patient and populated with doctor details', async (t) => {
  let filter
  let sort
  let populate
  const records = [{ ...makeAppointment(), doctorId: { name: 'Mira Shah', specialization: 'Dermatology' } }]
  const AppointmentModel = {
    find: (query) => {
      filter = query
      return {
        sort(value) { sort = value; return this },
        async populate(path, projection) { populate = [path, projection]; return records },
      }
    },
  }
  await withApi(t, { AppointmentModel }, async (request) => {
    const response = await request('/api/v1/appointments/my', { headers: { authorization: bearer() } })
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.deepEqual(filter, { patientId: PATIENT_ID })
    assert.deepEqual(sort, { date: -1 })
    assert.deepEqual(populate, ['doctorId', 'name specialization'])
    assert.equal(body.data.appointments[0].doctorName, 'Mira Shah')
  })
})

test('Mongoose validation, duplicate key, CastError, and unknown routes have structured responses', async (t) => {
  const validationError = Object.assign(new Error('raw schema message'), {
    name: 'ValidationError', errors: { phone: { message: 'Phone must contain exactly 10 digits' } },
  })
  const UserModel = { create: async () => { throw validationError } }
  await withApi(t, { UserModel }, async (request) => {
    const validation = await request('/api/v1/auth/register', {
      method: 'POST', body: JSON.stringify({ name: 'Alex', email: 'alex@example.com', password: 'pw' }),
    })
    const validationBody = await validation.json()
    assert.equal(validation.status, 400)
    assert.deepEqual(validationBody.errors, ['Phone must contain exactly 10 digits'])
    assert.equal('stack' in validationBody, false)

    const missing = await request('/unknown')
    const missingBody = await missing.json()
    assert.equal(missing.status, 404)
    assert.deepEqual(Object.keys(missingBody).sort(), ['message', 'success'])
  })

  const duplicateModel = { create: async () => { throw Object.assign(new Error('duplicate'), { code: 11000, keyPattern: { email: 1 } }) } }
  await withApi(t, { UserModel: duplicateModel }, async (request) => {
    const response = await request('/api/v1/auth/register', {
      method: 'POST', body: JSON.stringify({ name: 'Alex', email: 'alex@example.com', password: 'pw' }),
    })
    assert.equal(response.status, 409)
    assert.match((await response.json()).message, /email already exists/i)
  })

  const castModel = { findById: async () => { throw Object.assign(new Error('cast'), { name: 'CastError' }) } }
  await withApi(t, { DoctorModel: castModel }, async (request) => {
    const response = await request('/api/v1/doctors/not-an-id', { method: 'PATCH', headers: { authorization: bearer('doctor') } })
    assert.equal(response.status, 400)
    assert.equal((await response.json()).message, 'The supplied id or value is invalid.')
  })
})
