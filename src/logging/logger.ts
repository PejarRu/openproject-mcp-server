import { redactSecrets, sanitizeForLogs } from './redaction.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const priorities: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
  redact(value: string): string;
}

export function createLogger(level: LogLevel, secrets: string[]): Logger {
  function shouldLog(target: LogLevel): boolean {
    return priorities[target] >= priorities[level];
  }

  function log(target: LogLevel, message: string, meta?: unknown): void {
    if (!shouldLog(target)) {
      return;
    }

    const timestamp = new Date().toISOString();
    const base = `[${timestamp}] ${target.toUpperCase()} ${redactSecrets(message, secrets)}`;
    const line = meta === undefined ? base : `${base} ${sanitizeForLogs(meta, secrets)}`;
    const writer = target === 'error' ? console.error : target === 'warn' ? console.warn : console.log;
    writer(line);
  }

  return {
    debug: (message, meta) => log('debug', message, meta),
    info: (message, meta) => log('info', message, meta),
    warn: (message, meta) => log('warn', message, meta),
    error: (message, meta) => log('error', message, meta),
    redact: (value) => redactSecrets(value, secrets),
  };
}
