export type OpenProjectAuthMode = 'bearer' | 'basic';

export interface AuthConfig {
  authMode: OpenProjectAuthMode;
  apiToken?: string;
  basicUsername: string;
}

export function buildOpenProjectAuthHeaders(config: AuthConfig): Record<string, string> {
  if (!config.apiToken) {
    return {};
  }

  if (config.authMode === 'basic') {
    const basicValue = Buffer.from(`${config.basicUsername}:${config.apiToken}`, 'utf8').toString('base64');
    return {
      Authorization: `Basic ${basicValue}`,
    };
  }

  return {
    Authorization: `Bearer ${config.apiToken}`,
  };
}
