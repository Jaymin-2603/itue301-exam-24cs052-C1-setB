const jwt = require('jsonwebtoken')

function createAuthGuard(configuredSecret) {
  return function authGuard(req, res, next) {
    const authorization = req.get('authorization') || ''
    const match = authorization.match(/^Bearer\s+(.+)$/i)
    if (!match) {
      return res.status(401).json({ success: false, message: 'A valid Bearer token is required.' })
    }

    try {
      const secret = configuredSecret || process.env.JWT_SECRET
      if (!secret) throw new Error('JWT secret is not configured')
      const claims = jwt.verify(match[1], secret)
      if (!claims || typeof claims.id !== 'string' || typeof claims.role !== 'string') {
        return res.status(401).json({ success: false, message: 'The token is invalid or expired.' })
      }
      req.user = { id: claims.id, role: claims.role }
      return next()
    } catch {
      return res.status(401).json({ success: false, message: 'The token is invalid or expired.' })
    }
  }
}

const authGuard = createAuthGuard()

module.exports = authGuard
module.exports.createAuthGuard = createAuthGuard
