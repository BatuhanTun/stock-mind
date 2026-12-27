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
