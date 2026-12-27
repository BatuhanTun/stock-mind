export interface User {
  id: string;
  email: string;
  username: string;
  password: string;
}

export interface UserPage {
  items: Omit<User, 'password'>[];
  nextCursor: string | null;
}

export interface PasswordChange {
  oldPassword: string;
  newPassword: string;
}

export interface PutUser extends PasswordChange {
  email: string;
  username: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RefreshTokenInput {
  refreshToken: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresIn: number;
}
