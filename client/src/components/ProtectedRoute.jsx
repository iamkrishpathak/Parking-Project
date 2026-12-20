import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ roles }) => {
  const { user, token } = useAuth();
  const location = useLocation();

  if (!user || !token) {
    const returnTo = `${location.pathname}${location.search}`;
    const requestedRole = roles?.length === 1 && ['host', 'driver'].includes(roles[0])
      ? `&role=${roles[0]}`
      : '';
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}${requestedRole}`} replace />;
  }

  if (user.emailVerified === false && user.role !== 'admin') {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/verify-email?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (roles?.length && !roles.includes(user.role)) {
    const homeByRole = {
      host: '/host',
      driver: '/driver',
      admin: '/admin',
    };
    return <Navigate to={homeByRole[user.role] || '/'} replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
