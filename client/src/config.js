export const API_BASE = import.meta.env.VITE_API_URL || '';

export const getMediaUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  // Ensure base URL and path combine without double slashes or missing slashes
  const base = API_BASE.endsWith('/') ? API_BASE.slice(0, -1) : API_BASE;
  const relativePath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${relativePath}`;
};
