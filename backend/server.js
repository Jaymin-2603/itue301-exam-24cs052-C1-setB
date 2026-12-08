const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '.env') })

const mongoose = require('mongoose')
const { createApp } = require('./app')
require('./listeners/reminderListener')

async function startServer() {
  if (!process.env.MONGO_URI) {
    console.error('[MongoDB] not connected: MONGO_URI is not configured.')
    throw new Error('MONGO_URI is not set. Copy .env.example to .env and configure it.')
  }
  if (!process.env.JWT_SECRET) {
    console.error('[MongoDB] not connected: JWT_SECRET is not configured; startup stopped before connecting.')
    throw new Error('JWT_SECRET is not set. Configure it in backend/.env.')
  }

  mongoose.connection.on('disconnected', () => console.error('[MongoDB] disconnected.'))
  mongoose.connection.on('error', (error) => console.error(`[MongoDB] connection error: ${error.message}`))
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log(`[MongoDB] connected: ${mongoose.connection.name}`)
  } catch (error) {
    console.error(`[MongoDB] not connected: ${error.message}`)
    throw error
  }

  const port = Number(process.env.PORT) || 5000
  const app = createApp()
  return app.listen(port, () => console.log(`MediSlot API listening on port ${port}`))
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('[MediSlot] startup failed:', error.message)
    process.exitCode = 1
  })
}

module.exports = { startServer }
