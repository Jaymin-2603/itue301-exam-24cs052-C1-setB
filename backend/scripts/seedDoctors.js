const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const mongoose = require('mongoose')
const Doctor = require('../models/Doctor')

const doctors = [
  { name: 'Aarav Mehta', specialization: 'Cardiology', consultationFee: 900, isAvailable: true },
  { name: 'Mira Shah', specialization: 'Dermatology', consultationFee: 650, isAvailable: true },
  { name: 'Kabir Rao', specialization: 'Orthopedics', consultationFee: 1100, isAvailable: false },
]

async function seedDoctors() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set in backend/.env.')
  await mongoose.connect(process.env.MONGO_URI)
  try {
    for (const doctor of doctors) {
      await Doctor.updateOne({ name: doctor.name }, { $setOnInsert: doctor }, { upsert: true })
    }
    console.log(`Seeded ${doctors.length} doctors (reruns do not duplicate them).`)
  } finally {
    await mongoose.disconnect()
  }
}

if (require.main === module) {
  seedDoctors().catch((error) => {
    console.error('Doctor seed failed:', error.message)
    process.exitCode = 1
  })
}

module.exports = { seedDoctors }
