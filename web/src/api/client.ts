import { ApiError, getStoredAuth } from './auth';

export const createAuthenticatedRequest = (baseUrl: string, fallbackError: string) => {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');

  return async <T>(path: string, options?: RequestInit): Promise<T> => {
    const accessToken = getStoredAuth()?.accessToken;
    const response = await fetch(`${normalizedBaseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options?.headers,
      },
    });

    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) throw new ApiError(data.error || fallbackError, response.status);
    return data;
  };
};
