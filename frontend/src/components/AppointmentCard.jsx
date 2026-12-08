import { formatAppointmentDate } from '../utils/appointment.js'

const statusColors = {
  booked: 'blue',
  'checked-in': 'teal',
  'in-consultation': 'orange',
  completed: 'green',
  cancelled: 'grey',
}

const statusLabels = {
  booked: 'Booked',
  'checked-in': 'Checked in',
  'in-consultation': 'In consultation',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
}) {
  const statusColor = statusColors[status] || 'grey'

  return (
    <article className="appointment-card">
      <div className="appointment-card-top">
        <div>
          <p className="eyebrow">Appointment {appointmentNo}</p>
          <h2>{doctorName}</h2>
        </div>
        <span className={`status-pill status-${statusColor}`}>
          <span className="status-dot" aria-hidden="true" />
          {statusLabels[status] || status}
        </span>
      </div>

      <div className="appointment-details">
        <div>
          <span className="detail-label">Date</span>
          <strong>{formatAppointmentDate(date)}</strong>
        </div>
        <div>
          <span className="detail-label">Time</span>
          <strong>{timeSlot}</strong>
        </div>
        <div>
          <span className="detail-label">Visit type</span>
          <strong className="visit-type-value">
            {visitType === 'video' ? (
              <>
                Video <span className="video-tag">VIDEO</span>
              </>
            ) : (
              'In person'
            )}
          </strong>
        </div>
        <div>
          <span className="detail-label">Fee</span>
          <strong>₹{Number(fee || 0).toLocaleString('en-IN')}</strong>
        </div>
      </div>

      {status === 'booked' && (
        <div className="appointment-card-actions">
          <button className="cancel-button" type="button" onClick={() => onCancel?.(appointmentNo)}>
            Cancel appointment
          </button>
        </div>
      )}
    </article>
  )
}

export default AppointmentCard
