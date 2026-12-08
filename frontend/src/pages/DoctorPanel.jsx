function DoctorPanel() {
  return (
    <section className="page-container doctor-page">
      <div className="page-heading-row">
        <div>
          <p className="breadcrumb">MEDISLOT <span>/</span> DOCTOR WORKSPACE</p>
          <h1>Your day, at a glance.</h1>
          <p className="page-subtitle">A focused space for the people in your care.</p>
        </div>
        <div className="doctor-status"><span /> Clinic workspace</div>
      </div>

      <div className="doctor-welcome-card">
        <div className="welcome-orb" aria-hidden="true">✳</div>
        <div>
          <p className="section-kicker">DOCTOR PANEL</p>
          <h2>Good care starts with a clear view.</h2>
          <p>Your patient queue and visit updates will appear here when clinic appointments are connected.</p>
        </div>
        <div className="queue-stats">
          <div><strong>—</strong><span>Waiting</span></div>
          <div><strong>—</strong><span>In progress</span></div>
          <div><strong>—</strong><span>Completed</span></div>
        </div>
      </div>

      <div className="queue-heading"><div><p className="section-kicker">TODAY</p><h2>Patient queue</h2></div><span className="queue-date">Clinic appointments</span></div>
      <div className="empty-queue"><span aria-hidden="true">✳</span><div><strong>Your queue will appear here.</strong><p>When patients book a visit, you can follow each appointment through check-in and consultation.</p></div></div>
    </section>
  )
}

export default DoctorPanel
