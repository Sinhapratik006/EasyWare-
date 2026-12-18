// The visitor's own Anthropic API key. It is kept in this browser and sent only with AI requests.
const STORAGE_KEY = 'anthropicApiKey';
const listeners = new Set();
let memoryKey = ''; // Used when the browser's storage is turned off.

export function getApiKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memoryKey;
  } catch {
    return memoryKey;
  }
}

// An empty key removes the saved one.
export function setApiKey(key) {
  memoryKey = key;
  try {
    if (key) localStorage.setItem(STORAGE_KEY, key);
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* storage is off: the key lasts until the page is reloaded */ }
  listeners.forEach(listener => listener());
}

export function onApiKeyChange(listener) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export const isApiKey = key => /^sk-ant-[\w-]{20,}$/.test(key);
