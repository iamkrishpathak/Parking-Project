const TOKEN_KEY = 'parkbandhu_token';
const USER_KEY = 'parkbandhu_user';
const LEGACY_TOKEN_KEY = 'parksetu_token';
const LEGACY_USER_KEY = 'parksetu_user';

const migrateValue = (currentKey, legacyKey) => {
  const currentValue = localStorage.getItem(currentKey);
  if (currentValue !== null) return currentValue;
  const legacyValue = localStorage.getItem(legacyKey);
  if (legacyValue !== null) {
    localStorage.setItem(currentKey, legacyValue);
    localStorage.removeItem(legacyKey);
  }
  return legacyValue;
};

export const getStoredToken = () => migrateValue(TOKEN_KEY, LEGACY_TOKEN_KEY);

export const setStoredToken = (token) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
};

export const getStoredUser = () => {
  const serialized = migrateValue(USER_KEY, LEGACY_USER_KEY);
  if (!serialized) return null;
  try {
    return JSON.parse(serialized);
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
};

export const setStoredUser = (user) => {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
};
