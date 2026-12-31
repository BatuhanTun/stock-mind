export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: AuthUser;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export const AUTH_STORAGE_KEY = 'stockmind.auth';
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

// This only controls client navigation. The API verifies the JWT signature.
const hasValidAccessToken = (auth: LoginResponse) => {
  if (!auth?.user?.id || !auth.accessToken) return false;

  try {
    const [, payload] = auth.accessToken.split('.');
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof exp === 'number' && exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

export const getStoredAuth = (): LoginResponse | null => {
  for (const storage of [localStorage, sessionStorage]) {
    const storedAuth = storage.getItem(AUTH_STORAGE_KEY);
    if (!storedAuth) continue;

    try {
      return JSON.parse(storedAuth) as LoginResponse;
    } catch {
      storage.removeItem(AUTH_STORAGE_KEY);
    }
  }

  return null;
};

export const updateStoredUser = (user: AuthUser) => {
  const auth = getStoredAuth();
  if (auth?.user.id !== user.id) return;
  const storage = localStorage.getItem(AUTH_STORAGE_KEY) ? localStorage : sessionStorage;
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ ...auth, user }));
};

export const clearStoredAuth = () => {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
};

export const SESSION_EXPIRED = 'stockmind:session-expired';

export const expireSession = (auth: LoginResponse | null): never => {
  if (getStoredAuth()?.refreshToken === auth?.refreshToken) {
    clearStoredAuth();
    window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new ApiError('Session expired', 401);
  }
  throw new Error('Session changed');
};

const rotateSession = async (auth: LoginResponse): Promise<LoginResponse> => {
  // Another tab or a concurrent request may have rotated this session while we waited.
  const current = getStoredAuth();
  if (current?.refreshToken !== auth.refreshToken) {
    if (
      current?.user?.id === auth.user.id &&
      current?.refreshToken?.split('.')[0] === auth.refreshToken.split('.')[0]
    ) {
      return current;
    }
    throw new Error('Session changed');
  }

  const response = await fetch(`${apiBaseUrl}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: auth.refreshToken }),
  });
  if (response.status === 400 || response.status === 401) return expireSession(auth);
  if (!response.ok) throw new ApiError('Session refresh failed', response.status);

  const tokens: Omit<LoginResponse, 'user'> = await response.json();
  if (!tokens.accessToken || !tokens.refreshToken) throw new Error('Invalid refresh response');
  const latest = getStoredAuth();
  if (latest?.refreshToken !== auth.refreshToken) throw new Error('Session changed');

  const updated = { ...tokens, user: latest.user };
  const storage = localStorage.getItem(AUTH_STORAGE_KEY) ? localStorage : sessionStorage;
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  return updated;
};

const pending = new Map<string, Promise<LoginResponse>>();

export const ensureSession = async (rejected?: LoginResponse): Promise<LoginResponse> => {
  const auth = rejected ?? getStoredAuth();
  if (!auth?.user?.id) return expireSession(auth);
  if (!rejected && hasValidAccessToken(auth)) return auth;
  if (typeof auth.refreshToken !== 'string' || !auth.refreshToken) return expireSession(auth);

  const existing = pending.get(auth.refreshToken);
  if (existing) return existing;
  const rotate = () => rotateSession(auth);
  const request = Promise.resolve(
    navigator.locks ? navigator.locks.request('stockmind.auth.refresh', rotate) : rotate()
  );
  pending.set(auth.refreshToken, request);
  try {
    return await request;
  } finally {
    pending.delete(auth.refreshToken);
  }
};

export const login = async (credentials: LoginCredentials): Promise<LoginResponse> => {
  const response = await fetch(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<LoginResponse> & { error?: string };

  if (!response.ok) {
    throw new ApiError(data.error || 'Giriş işlemi tamamlanamadı.', response.status);
  }

  return data as LoginResponse;
};
