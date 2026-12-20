import { Link } from 'react-router-dom';

const NotFound = () => (
  <main className="flex min-h-[calc(100svh-5rem)] items-center justify-center bg-gradient-to-br from-white via-blue-50 to-white px-4 py-16">
    <section className="w-full max-w-xl rounded-3xl border border-blue-100 bg-white p-8 text-center shadow-lg sm:p-12">
      <p className="text-sm font-extrabold uppercase tracking-[.18em] text-sky-700">404 · Page not found</p>
      <h1 className="mt-3 text-3xl font-black text-park-navy sm:text-4xl">We couldn’t find that page</h1>
      <p className="mt-3 text-slate-600">The address may be out of date, or the page may have moved.</p>
      <Link to="/" className="mt-7 inline-flex min-h-11 items-center justify-center rounded-full bg-park-blue px-6 font-bold text-white hover:bg-sky-600">
        Back to ParkBandhu
      </Link>
    </section>
  </main>
);

export default NotFound;
