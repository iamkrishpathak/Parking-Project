import { useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { getLocationOptions } from '../data/locations';

const locationOptions = getLocationOptions();

const LocationAutocomplete = ({
  value,
  onChange,
  onSelect,
  id = 'parking-location',
  placeholder = 'Search a city or area',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const results = useMemo(() => {
    const query = value.trim().toLocaleLowerCase();
    if (!query) return [];
    return locationOptions
      .filter((option) => option.label.toLocaleLowerCase().includes(query))
      .sort((a, b) => {
        const aStarts = a.label.toLocaleLowerCase().startsWith(query) ? 0 : 1;
        const bStarts = b.label.toLocaleLowerCase().startsWith(query) ? 0 : 1;
        return aStarts - bStarts || a.label.localeCompare(b.label);
      })
      .slice(0, 8);
  }, [value]);

  const selectOption = (option) => {
    onChange(option.label);
    onSelect(option);
    setIsOpen(false);
    setActiveIndex(0);
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen && results.length > 0}
          aria-controls={`${id}-suggestions`}
          aria-activedescendant={isOpen && results[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onBlur={() => setIsOpen(false)}
          onKeyDown={(event) => {
            if (!isOpen || !results.length) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActiveIndex((index) => (index + 1) % results.length);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((index) => (index - 1 + results.length) % results.length);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              selectOption(results[activeIndex]);
            } else if (event.key === 'Escape') {
              setIsOpen(false);
            }
          }}
          className={`w-full min-w-0 rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-100 ${className}`}
        />
      </div>
      {isOpen && value.trim() && (
        <div className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-blue-100 bg-white p-1.5 shadow-xl">
          {results.length ? (
            <ul id={`${id}-suggestions`} role="listbox" aria-label="Location suggestions">
              {results.map((option, index) => (
                <li key={`${option.state}-${option.city}-${option.place}`} role="presentation">
                  <button
                    id={`${id}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(option)}
                    className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${index === activeIndex ? 'bg-sky-50' : 'hover:bg-slate-50'}`}
                  >
                    <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-sky-700" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">{option.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{option.type}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-3 text-sm text-slate-500">No matching locations. Try a city or landmark.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default LocationAutocomplete;
