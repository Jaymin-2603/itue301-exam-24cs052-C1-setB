const appointmentEvents = require('../events/appointmentEvents')

function simulateSmsReminder(appointment) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (!appointment?.appointmentNo) {
        reject(new Error('Appointment details are missing.'))
        return
      }
      resolve()
    }, 2000)
  })
}

async function handleAppointmentBooked(appointment, sendReminder = simulateSmsReminder) {
  try {
    console.log(`[REMINDER] start ${new Date().toISOString()} appointment=${appointment.appointmentNo}`)
    await sendReminder(appointment)
    console.log(`[REMINDER] done ${new Date().toISOString()} appointment=${appointment.appointmentNo}`)
  } catch (error) {
    console.error(`[REMINDER] error ${new Date().toISOString()}: ${error.message}`)
  }
}

appointmentEvents.on('appointment-booked', (appointment) => {
  void handleAppointmentBooked(appointment)
})

module.exports = { simulateSmsReminder, handleAppointmentBooked }
