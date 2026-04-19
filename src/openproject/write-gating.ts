import type { HttpMethod } from '../openapi/types.js';

const READ_METHODS = new Set<HttpMethod>(['GET', 'HEAD', 'OPTIONS']);

export function isWriteMethod(method: HttpMethod): boolean {
  return !READ_METHODS.has(method);
}

export function assertWriteAllowed(method: HttpMethod, writeEnabled: boolean, label: string): void {
  if (isWriteMethod(method) && !writeEnabled) {
    throw new Error(
      `${label} is blocked because OPENPROJECT_WRITE_ENABLED=false. Enable writes explicitly to allow ${method} operations.`,
    );
  }
}
