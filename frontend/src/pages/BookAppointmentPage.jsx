import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { requestApi, unwrapData } from '../api/client.js'
import { useAuth } from '../context/useAuth.js'
import { getPayableFee } from '../utils/appointment.js'

const TIME_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30']

function getDoctorId(doctor) {
  return String(doctor?._id ?? doctor?.id ?? '')
}

function BookAppointmentPage() {
  const { token } = useAuth()
  const [doctors, setDoctors] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [form, setForm] = useState({ doctor: '', date: '', timeSlot: '', visitType: 'in-person' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [bookingComplete, setBookingComplete] = useState(false)
  const [confirmedAppointmentNo, setConfirmedAppointmentNo] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    requestApi('/api/v1/doctors', { signal: controller.signal })
      .then((payload) => {
        const response = unwrapData(payload)
        const list = Array.isArray(response) ? response : response?.doctors ?? []
        setDoctors(list.filter((doctor) => doctor.isAvailable !== false))
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setLoadError('We couldn’t load the doctor list. Check the clinic service and try again.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [reloadKey])

  const selectedDoctor = useMemo(
    () => doctors.find((doctor) => getDoctorId(doctor) === form.doctor),
    [doctors, form.doctor],
  )
  const payableFee = selectedDoctor
    ? getPayableFee(selectedDoctor.consultationFee, form.visitType)
    : null

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
    setBookingComplete(false)
    setConfirmedAppointmentNo('')
    setSubmitError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitError('')
    setIsSubmitting(true)
    try {
      const response = unwrapData(await requestApi('/api/v1/appointments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          doctorId: form.doctor,
          date: form.date,
          timeSlot: form.timeSlot,
          visitType: form.visitType,
        }),
      }))
      const appointment = response?.appointment ?? response
      setConfirmedAppointmentNo(appointment?.appointmentNo ?? '')
      setBookingComplete(true)
    } catch (error) {
      setSubmitError(error.message || 'We couldn’t book that visit. Please try another time.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="page-container booking-page">
      <div className="page-heading-row">
        <div>
          <p className="breadcrumb">PATIENT PORTAL <span>/</span> NEW APPOINTMENT</p>
          <h1>Make time for your health.</h1>
          <p className="page-subtitle">Choose your specialist and a time that works for you.</p>
        </div>
        <Link className="subtle-link" to="/my-appointments">View my appointments <span aria-hidden="true">↗</span></Link>
      </div>

      <div className="booking-grid">
        <form className="booking-form panel" onSubmit={handleSubmit}>
          <div className="panel-heading">
            <span className="step-number">01</span>
            <div><h2>Appointment details</h2><p>Pick your doctor, date, and visit format.</p></div>
          </div>

          {isLoading ? (
            <div className="loading-panel" role="status"><span className="spinner" />Finding available doctors…</div>
          ) : loadError ? (
            <div className="inline-error" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                className="retry-button"
                onClick={() => {
                  setIsLoading(true)
                  setLoadError('')
                  setReloadKey((key) => key + 1)
                }}
              >Try again</button>
            </div>
          ) : doctors.length === 0 ? (
            <div className="empty-inline">No doctors are available right now. Please check back soon.</div>
          ) : (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="doctor">Choose a specialist</label>
                <select id="doctor" name="doctor" value={form.doctor} onChange={handleChange} required>
                  <option value="" disabled>Select a doctor</option>
                  {doctors.map((doctor) => (
                    <option key={getDoctorId(doctor)} value={getDoctorId(doctor)}>
                      Dr. {doctor.name} · {doctor.specialization}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-grid">
                <div className="field-group">
                  <label className="field-label" htmlFor="date">Preferred date</label>
                  <input id="date" name="date" type="date" value={form.date} onChange={handleChange} required />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="timeSlot">Available time</label>
                  <select id="timeSlot" name="timeSlot" value={form.timeSlot} onChange={handleChange} required>
                    <option value="" disabled>Select a time</option>
                    {TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                  </select>
                </div>
              </div>

              <fieldset className="visit-options">
                <legend className="field-label">How would you like to meet?</legend>
                <label className={form.visitType === 'in-person' ? 'visit-option selected' : 'visit-option'}>
                  <input type="radio" name="visitType" value="in-person" checked={form.visitType === 'in-person'} onChange={handleChange} />
                  <span className="option-icon" aria-hidden="true">⌂</span>
                  <span><strong>In person</strong><small>At the clinic</small></span>
                </label>
                <label className={form.visitType === 'video' ? 'visit-option selected' : 'visit-option'}>
                  <input type="radio" name="visitType" value="video" checked={form.visitType === 'video'} onChange={handleChange} />
                  <span className="option-icon video-icon" aria-hidden="true">▻</span>
                  <span><strong>Video visit</strong><small>From wherever you are</small></span>
                </label>
              </fieldset>

              {submitError && <p className="form-error" role="alert">{submitError}</p>}
              {bookingComplete && (
                <div className="success-message" role="status">
                  {confirmedAppointmentNo
                    ? <>Appointment confirmed: <strong>{confirmedAppointmentNo}</strong>. </>
                    : 'Your appointment request is in. '}
                  <Link to="/my-appointments">View your appointments</Link>
                </div>
              )}

              <div className="booking-form-footer">
                <div className="payable-fee">
                  <span>Payable fee</span>
                  <strong>{payableFee === null ? '₹—' : `₹${payableFee.toLocaleString('en-IN')}`}</strong>
                  {form.visitType === 'video' && payableFee !== null && <small>20% video visit saving applied</small>}
                </div>
                <button className="primary-button" type="submit" disabled={!selectedDoctor || isSubmitting}>
                  {isSubmitting ? 'Booking…' : 'Confirm appointment'} <span aria-hidden="true">↗</span>
                </button>
              </div>
            </>
          )}
        </form>

        <aside className="booking-aside">
          <div className="care-card">
            <div className="care-card-top"><span className="care-spark" aria-hidden="true">✳</span><span>YOUR CARE, IN GOOD HANDS</span></div>
            <h2>A little more ease, at every step.</h2>
            <p>Choose an in-clinic appointment or meet your doctor over video. Your visit details stay together here.</p>
            <div className="care-line"><span>01</span><span>Choose your specialist</span><i /></div>
            <div className="care-line"><span>02</span><span>Find a time that fits</span><i /></div>
            <div className="care-line"><span>03</span><span>We’ll take it from here</span><i /></div>
          </div>
          <div className="help-card"><span className="help-icon" aria-hidden="true">?</span><div><strong>Need a hand?</strong><p>Our clinic team can help you find the right appointment.</p></div></div>
        </aside>
      </div>
    </section>
  )
}

export default BookAppointmentPage
