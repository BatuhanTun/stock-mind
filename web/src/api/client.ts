import { ApiError, ensureSession, expireSession } from './auth';

export const createAuthenticatedRequest = (baseUrl: string, fallbackError: string) => {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');

  return async <T>(path: string, options?: RequestInit): Promise<T> => {
    const send = (accessToken: string) =>
      fetch(`${normalizedBaseUrl}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
          Authorization: `Bearer ${accessToken}`,
        },
      });

    const auth = await ensureSession();
    let response = await send(auth.accessToken);
    if (response.status === 401) {
      options?.signal?.throwIfAborted();
      const renewed = await ensureSession(auth);
      response = await send(renewed.accessToken);
      if (response.status === 401) return expireSession(renewed);
    }

    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) throw new ApiError(data.error || fallbackError, response.status);
    return data;
  };
};
