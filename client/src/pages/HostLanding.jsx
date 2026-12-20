import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  IndianRupee,
  ParkingCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const hostBenefits = [
  {
    title: 'List your parking space',
    body: 'Share your location and the details drivers need before they arrive.',
    icon: ParkingCircle,
  },
  {
    title: 'Set rates and availability',
    body: 'Choose your hourly price and the times your space is available.',
    icon: IndianRupee,
  },
  {
    title: 'Manage reservations',
    body: 'Keep upcoming bookings and driver details together in one place.',
    icon: CalendarDays,
  },
];

const HostLanding = () => {
  const { user, isHost } = useAuth();

  if (isHost) return <Navigate to="/host/dashboard" replace />;

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-gradient-to-br from-white via-blue-50 to-white px-4 py-12 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-6xl space-y-7">
        <section className="relative isolate overflow-hidden rounded-[2rem] border border-blue-100 bg-gradient-to-br from-white via-sky-50 to-cyan-50 p-6 shadow-sm sm:p-10">
          <div aria-hidden="true" className="absolute -right-12 -top-20 -z-10 h-64 w-64 rounded-full bg-sky-200/40 blur-3xl" />
          <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-12">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-100 bg-white/90 px-3 py-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-sky-700 shadow-sm">
                <ParkingCircle size={15} /> ParkBandhu for hosts
              </div>
              <h1 className="mt-5 max-w-2xl text-4xl font-black leading-tight tracking-tight text-park-navy sm:text-5xl">
                Make more of your parking space.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
                List your available parking, set your rates, and manage reservations from one place.
              </p>
              {user && (
                <p className="mt-4 inline-flex items-start gap-2 rounded-2xl border border-blue-100 bg-white/80 px-4 py-3 text-sm leading-5 text-slate-600">
                  <ShieldCheck size={17} className="mt-0.5 shrink-0 text-sky-600" />
                  You’re signed in as a {user.role}. Use a host account to manage parking listings.
                </p>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/register?role=host" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-park-blue px-6 py-3 text-sm font-bold text-white shadow-md shadow-sky-100 transition hover:bg-sky-500">
                  Register as a host <ArrowRight size={16} />
                </Link>
                <Link to="/login?returnTo=%2Fhost&role=host" className="inline-flex min-h-12 items-center rounded-full border border-blue-100 bg-white px-6 py-3 text-sm font-bold text-sky-700 transition hover:bg-sky-50">
                  Sign in as a host
                </Link>
              </div>
            </div>

            <aside className="rounded-[1.75rem] border border-white bg-white/90 p-5 shadow-lg shadow-blue-100/50 backdrop-blur-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[.18em] text-sky-600">Your host toolkit</p>
                  <h2 className="mt-1 text-xl font-black text-park-navy">Parking made easier to manage</h2>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700"><ParkingCircle size={21} /></span>
              </div>
              <div className="mt-5 space-y-3">
                <div className="flex items-center gap-3 rounded-2xl border border-blue-50 bg-sky-50/60 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm"><CheckCircle2 size={19} /></span>
                  <div><p className="text-sm font-bold text-park-navy">Build a verified listing</p><p className="text-xs text-slate-500">Give drivers useful space details.</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-blue-50 bg-sky-50/60 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm"><Clock3 size={19} /></span>
                  <div><p className="text-sm font-bold text-park-navy">Control availability</p><p className="text-xs text-slate-500">Choose when drivers can book.</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-blue-50 bg-sky-50/60 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm"><CalendarDays size={19} /></span>
                  <div><p className="text-sm font-bold text-park-navy">Track your bookings</p><p className="text-xs text-slate-500">Review upcoming reservations.</p></div>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section aria-label="How hosting works" className="grid gap-4 md:grid-cols-3">
          {hostBenefits.map(({ title, body, icon: Icon }, index) => (
            <article key={title} className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Icon size={20} /></span>
                <span className="text-sm font-extrabold text-sky-300">0{index + 1}</span>
              </div>
              <h3 className="mt-4 font-extrabold text-park-navy">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">{body}</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
};

export default HostLanding;
