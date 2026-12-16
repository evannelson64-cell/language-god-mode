const configuredApi = new URLSearchParams(location.search).get('api')
  || window.LGM_API_BASE_URL
  || '';
const apiBaseUrl = configuredApi.trim().replace(/\/+$/, '');

if (apiBaseUrl) {
  const parsed = new URL(apiBaseUrl, location.href);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !localHost) {
    throw new Error('The speech backend URL must use HTTPS.');
  }
}

// Flipped by api.js once it knows whether a backend or the static API is active.
export const runtime = {
  static: false,
  apiBaseUrl,
};
