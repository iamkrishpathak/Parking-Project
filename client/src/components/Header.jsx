import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Header = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDriverRoute = location.pathname.startsWith('/driver');
  const isHostRoute = location.pathname.startsWith('/host');
  const loginPath = isHostRoute
    ? '/login?returnTo=%2Fhost&role=host'
    : isDriverRoute
      ? '/login?returnTo=%2Fdriver&role=driver'
      : '/login';
  const accountPath = user?.role === 'host' ? '/host/profile' : user?.role === 'driver' ? '/driver/profile' : '/admin';
  const userName = user?.name?.trim() || 'Account';
  const userInitial = Array.from(userName)[0].toLocaleUpperCase();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileMenuOpen]);

  const goTo = (path) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  const navigation = (
    <>
      <button type="button" className={isDriverRoute ? 'nav-current' : ''} onClick={() => goTo('/driver')}>Driver</button>
      <button type="button" className={isHostRoute ? 'nav-current' : ''} onClick={() => goTo('/host')}>Host</button>
      {user ? (
        <>
          {user.emailVerified !== true && user.role !== 'admin' && (
            <Link to="/verify-email" onClick={() => setMobileMenuOpen(false)}>Verify email</Link>
          )}
          <Link to={accountPath} className="site-account" onClick={() => setMobileMenuOpen(false)}>
            <span className="site-account-avatar" aria-hidden="true">{userInitial}</span>
            <span>{userName}</span>
          </Link>
          <button type="button" onClick={() => { setMobileMenuOpen(false); logout(); }}>Log out</button>
        </>
      ) : (
        <Link to={loginPath} onClick={() => setMobileMenuOpen(false)}>Log in</Link>
      )}
    </>
  );

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="site-brand" onClick={() => setMobileMenuOpen(false)} aria-label="ParkBandhu home">
          <img src="/Media/ParkBandhu_Header_Icon.png" alt="" />
          <span><strong>Park</strong>Bandhu</span>
        </Link>
        <nav aria-label="Main navigation" className="site-nav">{navigation}</nav>
        <button
          type="button"
          className="site-menu-toggle"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-main-navigation"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d={mobileMenuOpen ? 'm6 6 12 12M18 6 6 18' : 'M4 8h16M4 15h16'} />
          </svg>
        </button>
      </div>
      {mobileMenuOpen && <nav id="mobile-main-navigation" aria-label="Mobile navigation" className="site-mobile-nav">{navigation}</nav>}
    </header>
  );
};

export default Header;
