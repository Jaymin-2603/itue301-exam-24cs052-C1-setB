const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const User = require('../models/User')
const Doctor = require('../models/Doctor')

async function runPostmanCacheEvidence() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    throw new Error('Configure MONGO_URI and JWT_SECRET in backend/.env.')
  }

  await mongoose.connect(process.env.MONGO_URI)
  const tag = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
  const email = `postman-cache-${tag}@example.test`
  const doctor = await Doctor.findOne().sort({ name: 1 })
  if (!doctor) throw new Error('Seed doctors before recording cache timings.')

  let user
  let tempDir
  let doctorToken
  const apiBaseUrl = process.env.API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5000}`
  const originalAvailability = doctor.isAvailable
  try {
    user = await User.create({
      name: 'Temporary Postman Cache Tester',
      email,
      password: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10),
      role: 'doctor',
    })
    doctorToken = jwt.sign({ id: String(user._id), role: 'doctor' }, process.env.JWT_SECRET, { expiresIn: '1h' })
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medislot-postman-cache-'))
    const environmentPath = path.join(tempDir, 'local.postman_environment.json')
    fs.writeFileSync(environmentPath, JSON.stringify({
      name: 'MediSlot temporary timing run',
      values: [
        { key: 'baseUrl', value: apiBaseUrl, type: 'default', enabled: true },
        { key: 'doctorId', value: String(doctor._id), type: 'default', enabled: true },
        { key: 'doctorToken', value: doctorToken, type: 'secret', enabled: true },
      ],
      _postman_variable_scope: 'environment',
      _postman_exported_using: 'Postman',
    }))

    const collectionPath = path.join(__dirname, '..', 'postman', 'MediSlot-Cache-Timing.postman_collection.json')
    const run = spawnSync('postman', [
      'collection', 'run', collectionPath,
      '--environment', environmentPath,
      '--no-report-events',
      '--verbose',
    ], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 120_000, windowsHide: true })

    if (run.error) throw new Error(`Postman CLI failed to start: ${run.error.message}`)
    const output = `${run.stdout || ''}\n${run.stderr || ''}`
    const samples = { MISS: [], HIT: [] }
    for (const match of output.matchAll(/POSTMAN_CACHE_TIMING (MISS|HIT) \d (\d+(?:\.\d+)?)ms/g)) {
      samples[match[1]].push(Number(match[2]))
    }
    if (run.status !== 0) {
      const safeOutput = output.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
      console.error(safeOutput.slice(-3500))
      throw new Error('Postman collection run failed. Check the local API and collection variables.')
    }
    if (samples.MISS.length !== 3 || samples.HIT.length !== 3) {
      throw new Error('Postman completed without reporting all six cache timings. Run the collection in Postman and inspect its request response times.')
    }

    const average = (values) => Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2))
    console.log(`Postman GET /api/v1/doctors response times (ms): MISS ${samples.MISS.join(', ')} (avg ${average(samples.MISS)}); HIT ${samples.HIT.join(', ')} (avg ${average(samples.HIT)}).`)
    console.log('Postman cache assertions passed: three MISS, three HIT, and invalidation after each doctor toggle.')
  } finally {
    const currentDoctor = await Doctor.findById(doctor._id)
    if (currentDoctor && currentDoctor.isAvailable !== originalAvailability && doctorToken) {
      try {
        const restoreResponse = await fetch(`${apiBaseUrl}/api/v1/doctors/${doctor._id}`, {
          method: 'PATCH',
          headers: { authorization: `Bearer ${doctorToken}` },
        })
        if (!restoreResponse.ok) throw new Error('Doctor availability could not be restored through the API.')
      } catch {
        await Doctor.updateOne({ _id: doctor._id }, { $set: { isAvailable: originalAvailability } })
      }
    }
    if (user) await User.deleteOne({ _id: user._id })
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true })
    await mongoose.disconnect()
  }
}

if (require.main === module) {
  runPostmanCacheEvidence().catch((error) => {
    console.error('Postman cache evidence failed:', error.message)
    process.exitCode = 1
  })
}

module.exports = { runPostmanCacheEvidence }
