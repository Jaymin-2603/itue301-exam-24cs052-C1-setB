export function filterAppointments(appointments, statusFilter = 'All', visitTypeFilter = 'All') {
  return appointments.filter((appointment) => (
    (statusFilter === 'All' || appointment.status === statusFilter) &&
    (visitTypeFilter === 'All' || appointment.visitType === visitTypeFilter)
  ))
}

export function getAppointmentId(appointment) {
  return appointment?._id ?? appointment?.id ?? appointment?.appointmentNo ?? null
}

export function getUpdatedAppointment(payload) {
  const response = payload?.data ?? payload
  return response?.appointment ?? response?.data?.appointment ?? response
}

export function mergeAppointmentUpdate(appointments, targetAppointment, updatedAppointment) {
  const targetId = getAppointmentId(targetAppointment)
  if (targetId === null || targetId === undefined) return appointments

  return appointments.map((appointment) => (
    String(getAppointmentId(appointment)) === String(targetId)
      ? { ...appointment, ...updatedAppointment }
      : appointment
  ))
}
