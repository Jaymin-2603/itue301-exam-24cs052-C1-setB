import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppointmentCard from '../components/AppointmentCard.jsx'
import { requestApi, unwrapData } from '../api/client.js'
import { useAuth } from '../context/useAuth.js'

function MyAppointmentsPage() {
  const { token } = useAuth()
  const [appointments, setAppointments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelingNo, setCancelingNo] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    requestApi('/api/v1/appointments/my', { token, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return
        const payload = unwrapData(response)
        const list = Array.isArray(payload) ? payload : payload?.appointments ?? []
        setAppointments(list)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && requestError.name !== 'AbortError') {
          setError('We couldn’t load your appointments. Please try again in a moment.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [token])

  const handleCancel = async (appointmentNo) => {
    setCancelingNo(appointmentNo)
    setError('')
    try {
      await requestApi(`/api/v1/appointments/${encodeURIComponent(appointmentNo)}/cancel`, {
        method: 'PATCH',
        token,
      })
      setAppointments((current) => current.map((appointment) => (
        appointment.appointmentNo === appointmentNo
          ? { ...appointment, status: 'cancelled' }
          : appointment
      )))
    } catch (requestError) {
      setError(requestError.message || 'We couldn’t cancel this appointment. Please try again.')
    } finally {
      setCancelingNo('')
    }
  }

  return (
    <section className="page-container appointments-page">
      <div className="page-heading-row">
        <div>
          <p className="breadcrumb">PATIENT PORTAL <span>/</span> YOUR CARE</p>
          <h1>My appointments.</h1>
          <p className="page-subtitle">Your upcoming and past visits, all together.</p>
        </div>
        <Link className="primary-button compact-button" to="/book">Book a visit <span aria-hidden="true">↗</span></Link>
      </div>

      {error && <div className="page-error" role="alert">{error}</div>}
      {isLoading ? (
        <div className="loading-panel appointments-loading" role="status"><span className="spinner" />Loading your appointments…</div>
      ) : appointments.length > 0 ? (
        <div className="appointments-list">
          {appointments.map((appointment) => {
            const appointmentNo = appointment.appointmentNo ?? appointment._id
            return (
              <div className="appointment-card-wrap" key={appointmentNo}>
                <AppointmentCard
                  appointmentNo={appointmentNo}
                  doctorName={appointment.doctorName ?? appointment.doctor?.name ?? 'Your doctor'}
                  date={appointment.date}
                  timeSlot={appointment.timeSlot}
                  visitType={appointment.visitType}
                  status={appointment.status}
                  fee={appointment.fee}
                  onCancel={handleCancel}
                />
                {cancelingNo === appointmentNo && <span className="canceling-label" role="status">Cancelling…</span>}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-calendar" aria-hidden="true">▦</div>
          <p className="section-kicker">A CLEAR START</p>
          <h2>No appointments yet.</h2>
          <p>Your visits will show up here once you book one.</p>
          <Link className="primary-button" to="/book">Find a doctor <span aria-hidden="true">↗</span></Link>
        </div>
      )}
    </section>
  )
}

export default MyAppointmentsPage
