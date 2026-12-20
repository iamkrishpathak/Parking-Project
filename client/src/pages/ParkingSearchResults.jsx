import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import api, { getApiAssetUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import MapView from '../components/MapView';

const toApiDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
};

const ParkingSearchResults = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { isDriver } = useAuth();
  const [spaces, setSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const query = useMemo(() => ({
    hasCoordinates: Boolean(searchParams.get('lat') && searchParams.get('lng')),
    lat: Number(searchParams.get('lat')),
    lng: Number(searchParams.get('lng')),
    startTime: searchParams.get('startTime') || '',
    endTime: searchParams.get('endTime') || '',
  }), [searchParams]);
  const placeLabel = [searchParams.get('place'), searchParams.get('city'), searchParams.get('state')]
    .filter(Boolean)
    .join(', ');

  useEffect(() => {
    let active = true;
    if (!query.hasCoordinates || !Number.isFinite(query.lat) || query.lat < -90 || query.lat > 90
      || !Number.isFinite(query.lng) || query.lng < -180 || query.lng > 180) {
      setError('Choose a location from the parking search form to see nearby spaces.');
      setLoading(false);
      setSpaces([]);
      return () => { active = false; };
    }

    if (Boolean(query.startTime) !== Boolean(query.endTime)) {
      setError('Choose both a start time and an end time to check availability.');
      setLoading(false);
      setSpaces([]);
      return () => { active = false; };
    }

    if (query.startTime) {
      const start = new Date(query.startTime);
      const end = new Date(query.endTime);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start < new Date()) {
        setError('This search time is invalid or has already passed. Return to the form and choose a future time.');
        setLoading(false);
        setSpaces([]);
        return () => { active = false; };
      }
      if (end <= start) {
        setError('The end time must be after the start time. Return to the form to update it.');
        setLoading(false);
        setSpaces([]);
        return () => { active = false; };
      }
    }

    const params = new URLSearchParams({ lat: String(query.lat), lng: String(query.lng) });
    const startTime = toApiDate(query.startTime);
    const endTime = toApiDate(query.endTime);
    if (startTime && endTime) {
      params.set('startTime', startTime);
      params.set('endTime', endTime);
    }
    setLoading(true);
    setError('');
    api.get(`/api/spaces/search?${params.toString()}`)
      .then(({ data }) => {
        if (active) setSpaces(Array.isArray(data) ? data : []);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.response?.data?.message || 'Parking results could not be loaded. Please try again.');
        setSpaces([]);
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [query]);

  const driverDestination = `/driver${location.search}`;
  const loginDestination = `/login?role=driver&returnTo=${encodeURIComponent(driverDestination)}`;

  return (
    <main className="min-h-[calc(100svh-5rem)] bg-gradient-to-br from-white via-blue-50 to-white px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-4 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-sky-700">Parking search</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-park-navy sm:text-4xl">
              Spaces near {placeLabel || 'your destination'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {query.startTime && query.endTime
                ? `Showing availability for ${new Date(query.startTime).toLocaleString()} to ${new Date(query.endTime).toLocaleString()}.`
                : 'Choose a time to check availability for your visit.'}
            </p>
          </div>
          <Link to="/" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full border border-blue-100 px-5 text-sm font-bold text-sky-700 hover:bg-sky-50 sm:self-auto">
            <Search size={16} /> Change search
          </Link>
        </header>

        {error && <p role="alert" className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {loading ? (
          <p role="status" className="rounded-2xl border border-blue-100 bg-white p-6 text-slate-600">Searching nearby verified listings…</p>
        ) : spaces.length === 0 && !error ? (
          <section className="rounded-3xl border border-dashed border-blue-200 bg-white p-8 text-center sm:p-12">
            <MapPin className="mx-auto text-sky-600" size={28} />
            <h2 className="mt-4 text-xl font-extrabold text-park-navy">No spaces are listed here yet</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600">
              Try a nearby landmark or another time. We’ll show verified parking here as hosts add listings.
            </p>
            <Link to="/" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-park-blue px-5 font-bold text-white hover:bg-sky-600">Try another location</Link>
          </section>
        ) : spaces.length > 0 ? (
          <div className="grid items-start gap-5 xl:grid-cols-[1.1fr_.9fr]">
            <section className="overflow-hidden rounded-3xl border border-blue-100 bg-white p-3 shadow-sm sm:p-4" aria-label="Parking results map">
              <div className="flex items-center justify-between px-2 pb-3">
                <h2 className="font-extrabold text-park-navy">Map</h2>
                <span className="text-sm text-slate-500">{spaces.length} {spaces.length === 1 ? 'space' : 'spaces'}</span>
              </div>
              <MapView spaces={spaces} center={[query.lat, query.lng]} height="min(62vh, 560px)" />
            </section>
            <section className="space-y-3" aria-label="Nearby parking spaces">
              {spaces.map((space) => {
                const photo = space.photos?.[0];
                return (
                  <article key={space._id} className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm">
                    {photo && <img src={getApiAssetUrl(photo)} alt={`Parking space at ${space.address || space.title}`} loading="lazy" className="h-40 w-full object-cover" />}
                    <div className="p-5">
                      <h2 className="text-lg font-extrabold text-park-navy">{space.title || 'Verified parking space'}</h2>
                      <p className="mt-1 flex items-start gap-2 text-sm text-slate-600"><MapPin size={15} className="mt-0.5 shrink-0 text-sky-600" />{space.address}</p>
                      <p className="mt-3 font-bold text-park-navy">₹{Number(space.pricePerHour || 0).toLocaleString('en-IN')} <span className="font-normal text-slate-500">per hour</span></p>
                      <Link to={isDriver ? driverDestination : loginDestination} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-park-blue px-5 text-sm font-bold text-white hover:bg-sky-600">
                        {isDriver ? 'Open to book' : 'Sign in to book'} <ArrowRight size={15} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
};

export default ParkingSearchResults;
