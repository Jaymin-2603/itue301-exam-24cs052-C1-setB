import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

function ProtectedRoute({ children, requiredRole }) {
  const { token, role } = useAuth()

  if (!token) return <Navigate to="/" replace />
  if (requiredRole && role !== requiredRole) {
    return <Navigate to={role === 'doctor' ? '/doctor' : '/book'} replace />
  }
  return children
}

export default ProtectedRoute
