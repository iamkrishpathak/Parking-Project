import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

const Login = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const requestedRole = ['host', 'driver'].includes(searchParams.get('role'))
    ? searchParams.get('role')
    : null;
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const safeReturnTo = (() => {
    const candidate = searchParams.get('returnTo');
    if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) return null;
    try {
      const url = new URL(candidate, window.location.origin);
      return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : null;
    } catch {
      return null;
    }
  })();

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const completeLogin = (data) => {
    const accountRole = data.user?.role;
    if (requestedRole && accountRole !== requestedRole && accountRole !== 'admin') {
      setError(`This account is registered as a ${accountRole}. Use a ${requestedRole} account to continue.`);
      return;
    }

    login(data);
    if (data.user?.emailVerified === false && accountRole !== 'admin') {
      navigate(`/verify-email${safeReturnTo ? `?returnTo=${encodeURIComponent(safeReturnTo)}` : ''}`);
      return;
    }
    if (safeReturnTo) {
      navigate(safeReturnTo);
    } else if (accountRole === 'admin') {
      navigate('/admin');
    } else if (accountRole === 'host') {
      navigate('/host');
    } else {
      navigate('/driver');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', { email: form.email, password: form.password, role: requestedRole || undefined });
      completeLogin(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to login');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/google', { credential, role: requestedRole || 'driver' });
      completeLogin(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in with Google');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100svh-4.5rem)] items-start bg-gradient-to-br from-white via-blue-50 to-white py-6 sm:items-center sm:py-10">
      <div className="mx-auto grid w-full max-w-4xl gap-6 px-4 sm:gap-10 sm:px-6 md:grid-cols-2">
        <div className="rounded-[1.5rem] border border-blue-100 bg-white p-5 shadow-xl shadow-blue-100/70 sm:rounded-[2rem] sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-black text-park-navy">
              {requestedRole === 'host' ? 'Host login to ParkBandhu' : requestedRole === 'driver' ? 'Driver login to ParkBandhu' : 'Login to ParkBandhu'}
            </h2>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="login-email" className="mb-1 block text-sm font-semibold text-slate-600">Email</label>
              <input
                id="login-email"
                type="email"
                name="email"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
                className="w-full border border-blue-100 rounded-2xl px-4 py-3"
                required
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1 block text-sm font-semibold text-slate-600">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  value={form.password}
                  onChange={handleChange}
                  className="w-full border border-blue-100 rounded-2xl px-4 py-3 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
              <div className="mt-2 text-right">
                <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-park-blue hover:underline">
                  Forgot password?
                </Link>
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-park-blue text-white font-semibold py-3 hover:bg-sky-500 disabled:opacity-70"
            >
              {loading ? 'Signing in...' : 'Login'}
            </button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            <span>or continue with</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <GoogleSignInButton onCredential={handleGoogleCredential} onError={setError} disabled={loading} />
          <p className="text-sm text-center text-slate-500 mt-4">
            Need a {requestedRole === 'host' ? 'host' : 'driver'} account?{' '}
            <Link to={`/register?role=${requestedRole === 'host' ? 'host' : 'driver'}`} className="text-park-blue font-semibold hover:underline">
              Register as a {requestedRole === 'host' ? 'host' : 'driver'}
            </Link>
          </p>
        </div>
        <div className="hidden md:flex flex-col justify-center space-y-4">
          <div className="bg-white border border-blue-100 rounded-3xl p-6 shadow-lg">
            <p className="text-sm uppercase font-semibold text-park-blue">{requestedRole === 'host' ? 'Why hosts choose ParkBandhu' : 'Why drivers choose ParkBandhu'}</p>
            <h3 className="text-2xl font-black text-park-navy mt-2">Tap, Park, Relax</h3>
            <p className="text-slate-500 mt-3">
              We pair verified hosts with drivers in real time. Cashless, queue-less, stress-less parking experiences across crowded cities.
              We believe in making your Park experience hassle-free and make it democratic.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;

