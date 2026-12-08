import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppointmentCard from '../components/AppointmentCard.jsx'
import { requestApi, unwrapData } from '../api/client.js'
import { useAuth } from '../context/useAuth.js'
import { filterAppointments, getAppointmentId, getUpdatedAppointment, mergeAppointmentUpdate } from '../utils/appointments.js'

const STATUS_OPTIONS = ['booked', 'checked-in', 'in-consultation', 'completed', 'cancelled']

function MyAppointmentsPage() {
  const { token, logout } = useAuth()
  const navigate = useNavigate()
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelingNo, setCancelingNo] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [visitTypeFilter, setVisitTypeFilter] = useState('All')

  const filteredAppointments = useMemo(
    () => filterAppointments(appointments, statusFilter, visitTypeFilter),
    [appointments, statusFilter, visitTypeFilter],
  )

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
        if (controller.signal.aborted || requestError.name === 'AbortError') return
        if (requestError.status === 401) {
          logout()
          navigate('/', { replace: true })
          return
        }
        setError('Unable to load your appointments. Please try again.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [token, logout, navigate])

  const handleCancel = async (appointmentNo) => {
    const selectedAppointment = appointments.find(
      (appointment) => String(appointment.appointmentNo) === String(appointmentNo),
    )
    if (!selectedAppointment) return
    const appointmentId = getAppointmentId(selectedAppointment)
    if (!appointmentId) return

    setCancelingNo(String(appointmentNo))
    setError('')
    try {
      const response = await requestApi(`/api/v1/appointments/${encodeURIComponent(appointmentId)}/cancel`, {
        method: 'PATCH',
        token,
      })
      const updatedAppointment = getUpdatedAppointment(response)
      if (!updatedAppointment || typeof updatedAppointment !== 'object') {
        throw new Error('The clinic service did not return the updated appointment.')
      }
      setAppointments((current) => mergeAppointmentUpdate(current, selectedAppointment, updatedAppointment))
    } catch (requestError) {
      if (requestError.status === 401) {
        logout()
        navigate('/', { replace: true })
        return
      }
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
      {loading ? (
        <div className="loading-panel appointments-loading" role="status"><span className="spinner" />Loading your appointments…</div>
      ) : error ? null : (
        <>
          <div className="appointment-filters" aria-label="Filter appointments">
            <label className="filter-control" htmlFor="status-filter">
              <span>Status</span>
              <select id="status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option>All</option>
                {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            <label className="filter-control" htmlFor="visit-type-filter">
              <span>Visit type</span>
              <select id="visit-type-filter" value={visitTypeFilter} onChange={(event) => setVisitTypeFilter(event.target.value)}>
                <option>All</option>
                <option value="in-person">in-person</option>
                <option value="video">video</option>
              </select>
            </label>
          </div>
          {filteredAppointments.length > 0 ? (
            <div className="appointments-list">
              {filteredAppointments.map((appointment) => {
                const appointmentNo = appointment.appointmentNo ?? appointment._id
                return (
                  <div className="appointment-card-wrap" key={getAppointmentId(appointment) ?? appointmentNo}>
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
                    {cancelingNo === String(appointmentNo) && <span className="canceling-label" role="status">Cancelling…</span>}
                  </div>
                )
              })}
            </div>
          ) : appointments.length > 0 ? (
            <div className="empty-state filter-empty-state">
              <p className="section-kicker">NO MATCHING VISITS</p>
              <h2>Try another filter.</h2>
              <p>Adjust the status or visit type to see more appointments.</p>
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
        </>
      )}
    </section>
  )
}

export default MyAppointmentsPage
