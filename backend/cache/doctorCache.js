const NodeCache = require('node-cache')

const DOCTORS_CACHE_KEY = 'doctors:all'
const doctorCache = new NodeCache({ stdTTL: 60, checkperiod: 120, useClones: true })

module.exports = { doctorCache, DOCTORS_CACHE_KEY }
