function DoctorPanel() {
  return (
    <section className="page-container doctor-page">
      <p className="breadcrumb">MEDISLOT <span>/</span> DOCTOR WORKSPACE</p>
      <div className="page-heading-row">
        <div>
          <p className="section-kicker">DOCTOR TOOLS</p>
          <h1>Doctor panel.</h1>
          <p className="page-subtitle">A focused space for the people in your care.</p>
        </div>
      </div>
      <div className="empty-queue status-placeholder">
        <span aria-hidden="true">✳</span>
        <div>
          <strong>Status updates</strong>
          <p>Appointment status controls will appear here.</p>
        </div>
      </div>
    </section>
  )
}

export default DoctorPanel
