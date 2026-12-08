const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '.env') })

const mongoose = require('mongoose')
const { createApp } = require('./app')

async function startServer() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set. Copy .env.example to .env and configure it.')
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set. Configure it in backend/.env.')

  await mongoose.connect(process.env.MONGO_URI)
  const port = Number(process.env.PORT) || 5000
  const app = createApp()
  return app.listen(port, () => console.log(`MediSlot API listening on port ${port}`))
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('MediSlot API could not start:', error.message)
    process.exitCode = 1
  })
}

module.exports = { startServer }
