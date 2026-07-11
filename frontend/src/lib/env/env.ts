function readEnv(name: keyof ImportMetaEnv, fallback: string) {
  const value = import.meta.env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export const env = {
  appName: readEnv('VITE_APP_NAME', 'Omni CRM'),
  apiUrl: readEnv('VITE_API_URL', 'http://localhost:3000'),
};
