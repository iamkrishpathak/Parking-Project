import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import './App.css';
import Header from './components/Header';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import HostDashboard from './pages/HostDashboard';
import HostLanding from './pages/HostLanding';
import DriverDashboard from './pages/DriverDashboard';
import DriverProfile from './pages/DriverProfile';
import HostProfile from './pages/HostProfile';
import HostKYC from './pages/HostKYC';
import AdminDashboard from './pages/AdminDashboard';
import ParkingSearchResults from './pages/ParkingSearchResults';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';

const pageMetadata = {
  '/': ['ParkBandhu | Find verified parking near you', 'Search verified parking spaces by destination and time with ParkBandhu.'],
  '/parking-search': ['Parking search | ParkBandhu', 'Nearby verified parking results from ParkBandhu.'],
  '/contact': ['Contact ParkBandhu', 'Send the ParkBandhu team a message about your account, booking, or parking space.'],
  '/login': ['Log in | ParkBandhu', 'Sign in to manage bookings or parking listings on ParkBandhu.'],
  '/register': ['Create an account | ParkBandhu', 'Create a driver or host account with ParkBandhu.'],
  '/forgot-password': ['Reset your password | ParkBandhu', 'Request a secure password reset link for your ParkBandhu account.'],
  '/reset-password': ['Choose a new password | ParkBandhu', 'Set a new password for your ParkBandhu account.'],
  '/verify-email': ['Verify your email | ParkBandhu', 'Confirm the email address on your ParkBandhu account.'],
  '/driver': ['Driver dashboard | ParkBandhu', 'Search parking spaces and manage your reservations.'],
  '/driver/profile': ['Driver profile | ParkBandhu', 'Manage your ParkBandhu driver profile and parking history.'],
  '/host': ['Host spaces | ParkBandhu', 'List a parking space, set availability, and manage reservations with ParkBandhu.'],
  '/host/dashboard': ['Host dashboard | ParkBandhu', 'Manage your parking listings, availability, and bookings.'],
  '/host/profile': ['Host profile | ParkBandhu', 'Manage your ParkBandhu host profile.'],
  '/host-kyc': ['Host verification | ParkBandhu', 'Submit and check host identity verification.'],
  '/admin': ['Admin dashboard | ParkBandhu', 'Review account and parking listing verification.'],
};

const updateMeta = (selector, attribute, key, value) => {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', value);
};

const PageMetadata = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const [title, description] = pageMetadata[pathname] || ['Page not found | ParkBandhu', 'The requested ParkBandhu page could not be found.'];
    document.title = title;
    updateMeta('meta[name="description"]', 'name', 'description', description);
    updateMeta('meta[property="og:title"]', 'property', 'og:title', title);
    updateMeta('meta[property="og:description"]', 'property', 'og:description', description);
    updateMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
    updateMeta('meta[property="og:url"]', 'property', 'og:url', `${window.location.origin}${pathname}`);
    updateMeta('meta[name="robots"]', 'name', 'robots', pathname === '/' || pathname === '/parking-search' ? 'index,follow' : 'noindex,follow');
  }, [pathname]);

  return null;
};

const App = () => (
  <BrowserRouter>
    <div className="App bg-slate-50">
      <Header />
      <PageMetadata />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/parking-search" element={<ParkingSearchResults />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/driver" element={<DriverDashboard />} />
        <Route element={<ProtectedRoute roles={['driver']} />}>
          <Route path="/driver/profile" element={<DriverProfile />} />
        </Route>
        <Route path="/host" element={<HostLanding />} />
        <Route element={<ProtectedRoute roles={['host']} />}>
          <Route path="/host/dashboard" element={<HostDashboard />} />
          <Route path="/host/profile" element={<HostProfile />} />
          <Route path="/host-kyc" element={<HostKYC />} />
        </Route>
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  </BrowserRouter>
);

export default App;
