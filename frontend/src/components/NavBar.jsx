import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

function NavBar() {
  const { user, role, token, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const isCurrent = (path) => location.pathname === path
  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <header className="site-header">
      <Link className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">
          <span />
          <span />
        </span>
        <span className="brand-wordmark">
          <strong>MediSlot</strong>
          <small>CARE, ON YOUR TIME</small>
        </span>
      </Link>

      <nav className="primary-nav" aria-label="Main navigation">
        {token && role !== 'doctor' && (
          <>
            <Link className={isCurrent('/book') ? 'nav-link active' : 'nav-link'} to="/book">
              Book a visit
            </Link>
            <Link
              className={isCurrent('/my-appointments') ? 'nav-link active' : 'nav-link'}
              to="/my-appointments"
            >
              My appointments
            </Link>
          </>
        )}
        {token && role === 'doctor' && (
          <Link className={isCurrent('/doctor') ? 'nav-link active' : 'nav-link'} to="/doctor">
            Doctor panel
          </Link>
        )}
      </nav>

      <div className="header-account">
        {token ? (
          <>
            <span className="account-name">{user?.name || user?.email || 'Your account'}</span>
            <button className="text-button" type="button" onClick={handleLogout}>
              Sign out
            </button>
          </>
        ) : (
          <Link className="header-login" to="/">
            Sign in <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </header>
  )
}

export default NavBar
