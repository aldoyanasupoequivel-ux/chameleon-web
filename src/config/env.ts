export type LogLevel = 'error' | 'warn' | 'info';

export interface AppEnv {
  publicSiteUrl: string;
  logLevel: LogLevel;
}

function normalizeLogLevel(value: string | undefined): LogLevel {
  if (value === 'error' || value === 'warn' || value === 'info') {
    return value;
  }
  return 'warn';
}

export const appEnv: AppEnv = {
  publicSiteUrl:
    import.meta.env.VITE_PUBLIC_SITE_URL?.trim() ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://chameleon-web.example'),
  logLevel: normalizeLogLevel(import.meta.env.VITE_LOG_LEVEL),
};
