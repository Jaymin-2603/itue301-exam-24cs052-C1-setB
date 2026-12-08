function notFoundHandler(req, res) {
  return res.status(404).json({ success: false, message: 'Route not found.' })
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  if (error?.name === 'ValidationError') {
    const messages = Object.values(error.errors || {}).map((item) => item.message)
    return res.status(400).json({
      success: false,
      message: 'Validation failed.',
      errors: messages.length ? messages : [error.message],
    })
  }

  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0]
    const message = field === 'email'
      ? 'An account with this email already exists.'
      : field === 'appointmentNo'
        ? 'That appointment number is already in use.'
        : 'A record with those details already exists.'
    return res.status(409).json({ success: false, message })
  }

  if (error?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'The supplied id or value is invalid.' })
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ success: false, message: 'Request body must contain valid JSON.' })
  }

  if (Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500) {
    return res.status(error.statusCode).json({ success: false, message: error.message })
  }

  console.error('Request failed:', error?.message || 'Unknown error')
  return res.status(500).json({ success: false, message: 'Internal server error.' })
}

module.exports = { notFoundHandler, errorHandler }
