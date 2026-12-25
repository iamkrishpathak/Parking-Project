import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin, ShieldCheck } from 'lucide-react';
import LocationAutocomplete from '../components/LocationAutocomplete';

const steps = [
  { title: 'Choose a location', description: 'Search for a city or landmark near your destination.', icon: MapPin },
  { title: 'Set your time', description: 'Choose when you need a space to see available listings.', icon: CalendarDays },
  { title: 'Review and book', description: 'Check the details of a verified space before reserving it.', icon: ShieldCheck },
];

const Home = () => {
  const navigate = useNavigate();
  const [searchForm, setSearchForm] = useState({
    locationQuery: '',
    startTime: '',
    endTime: '',
  });
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [searchError, setSearchError] = useState('');

  const handleSearch = (event) => {
    event.preventDefault();
    if (!selectedLocation) {
      setSearchError('Choose a city or area from the location suggestions before searching.');
      return;
    }

    const hasStart = Boolean(searchForm.startTime);
    const hasEnd = Boolean(searchForm.endTime);
    const start = new Date(searchForm.startTime);
    const end = new Date(searchForm.endTime);
    if (hasStart !== hasEnd || (hasStart && (
      !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())
      || start.getTime() < Date.now() || end <= start
    ))) {
      setSearchError('Choose a future start time and a later end time, or leave both fields empty.');
      return;
    }

    setSearchError('');
    const params = new URLSearchParams({
      lat: String(selectedLocation.lat),
      lng: String(selectedLocation.lng),
      state: selectedLocation.state,
      city: selectedLocation.city,
      place: selectedLocation.place,
    });
    if (hasStart) {
      params.set('startTime', searchForm.startTime);
      params.set('endTime', searchForm.endTime);
    }

    const driverDestination = `/driver?${params.toString()}`;
    navigate(`/login?role=driver&returnTo=${encodeURIComponent(driverDestination)}`);
  };

  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">ParkBandhu</p>
          <h1 id="home-title">Find parking with confidence.</h1>
          <p className="home-lead">Discover verified spaces near your destination.</p>
          <div className="home-actions">
            <a href="#find-parking" className="action-primary">Find parking <ArrowRight size={17} aria-hidden="true" /></a>
            <Link to="/host" className="action-link">List your space <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
        <div className="home-hero-image">
          <img src="/Media/parking-rooftop.jpg" alt="Aerial view of cars parked on a rooftop parking deck" loading="eager" decoding="async" />
        </div>
      </section>

      <section id="find-parking" className="home-search" aria-labelledby="search-title">
        <div className="home-search-inner">
          <div className="home-section-intro">
            <p className="home-eyebrow">For drivers</p>
            <h2 id="search-title">Find parking near you</h2>
            <p>Enter a destination and optionally choose your parking times.</p>
          </div>
          <form onSubmit={handleSearch} className="home-search-form">
            <div className="search-location">
              <label htmlFor="homepage-parking-location">Destination</label>
              <LocationAutocomplete
                id="homepage-parking-location"
                value={searchForm.locationQuery}
                onChange={(locationQuery) => {
                  setSearchForm((current) => ({ ...current, locationQuery }));
                  setSelectedLocation(null);
                }}
                onSelect={(location) => setSelectedLocation(location)}
                placeholder="City or landmark"
              />
            </div>
            <div>
              <label htmlFor="parking-start-time">From</label>
              <input id="parking-start-time" type="datetime-local" value={searchForm.startTime}
                onChange={(event) => setSearchForm((current) => ({ ...current, startTime: event.target.value }))} />
            </div>
            <div>
              <label htmlFor="parking-end-time">Until</label>
              <input id="parking-end-time" type="datetime-local" value={searchForm.endTime}
                onChange={(event) => setSearchForm((current) => ({ ...current, endTime: event.target.value }))} />
            </div>
            <button type="submit" className="action-primary">Show spaces <ArrowRight size={17} aria-hidden="true" /></button>
            {searchError && <p role="alert" className="search-error">{searchError}</p>}
          </form>
        </div>
      </section>

      <section className="home-steps" aria-labelledby="steps-title">
        <div className="home-content">
          <p className="home-eyebrow">How it works</p>
          <h2 id="steps-title">From search to parking.</h2>
          <div className="steps-grid">
            {steps.map(({ title, description, icon: Icon }, index) => (
              <article key={title} className="step-item">
                <div className="step-icon"><Icon size={25} strokeWidth={1.6} aria-hidden="true" /></div>
                <p className="step-number">0{index + 1}</p>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-host">
        <p className="home-eyebrow">For hosts</p>
        <h2>Put your space to work.</h2>
        <p>List your parking space, set your rates, and manage reservations.</p>
        <Link to="/host" className="action-primary">Explore hosting <ArrowRight size={17} aria-hidden="true" /></Link>
      </section>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>© {new Date().getFullYear()} ParkBandhu</p>
          <nav aria-label="Footer navigation">
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
            <Link to="/contact">Contact</Link>
          </nav>
          <p className="photo-credit">Parking photo by <a href="https://commons.wikimedia.org/wiki/File:12_Parking_garage_rooftop_in_Chicago_-_many_cars_in_a_car_park.jpg">Marek Ślusarczyk</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, resized.</p>
        </div>
      </footer>
    </main>
  );
};

export default Home;
